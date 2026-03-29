param(
  [switch]$SkipDocker,
  [switch]$NoBrowser,
  [switch]$AutoReindex,
  [switch]$DryRun,
  [int]$DockerTimeoutSec = 180,
  [int]$BackendTimeoutSec = 90,
  [int]$FrontendTimeoutSec = 60
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
  Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Write-Info([string]$Message) {
  Write-Host " - $Message" -ForegroundColor Gray
}

function Write-Ok([string]$Message) {
  Write-Host " [OK] $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
  Write-Host " [WARN] $Message" -ForegroundColor Yellow
}

function Write-Fail([string]$Message) {
  Write-Host " [FAIL] $Message" -ForegroundColor Red
}

function Parse-IntOrDefault([string]$Value, [int]$DefaultValue) {
  $parsed = 0
  if ([int]::TryParse($Value, [ref]$parsed)) {
    return $parsed
  }
  return $DefaultValue
}

function Read-DotEnv([string]$Path) {
  $values = @{}
  if (-not (Test-Path -LiteralPath $Path)) {
    return $values
  }

  foreach ($line in Get-Content -LiteralPath $Path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) {
      continue
    }

    $sep = $trimmed.IndexOf('=')
    if ($sep -lt 1) {
      continue
    }

    $key = $trimmed.Substring(0, $sep).Trim()
    $value = $trimmed.Substring($sep + 1).Trim()
    $values[$key] = $value
  }

  return $values
}

function Is-Truthy([string]$Value) {
  if ([string]::IsNullOrWhiteSpace($Value)) {
    return $false
  }
  return @('1', 'true', 'yes', 'on') -contains $Value.Trim().ToLowerInvariant()
}

function Test-TcpPort([string]$TargetHost, [int]$Port, [int]$TimeoutMs = 1000) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $asyncResult = $client.BeginConnect($TargetHost, $Port, $null, $null)
    if (-not $asyncResult.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
      return $false
    }
    $client.EndConnect($asyncResult) | Out-Null
    return $true
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Wait-TcpPort([string]$TargetHost, [int]$Port, [int]$TimeoutSec) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-TcpPort -TargetHost $TargetHost -Port $Port) {
      return $true
    }
    Start-Sleep -Seconds 2
  }
  return $false
}

function Wait-HttpOk([string]$Url, [int]$TimeoutSec) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      $resp = Invoke-WebRequest -Uri $Url -Method Get -TimeoutSec 3 -UseBasicParsing
      if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 300) {
        return $true
      }
    } catch {
      # ignore and retry
    }
    Start-Sleep -Seconds 2
  }
  return $false
}

function Ensure-DockerReady([int]$TimeoutSec, [switch]$DryRunMode) {
  try {
    docker info --format '{{.ServerVersion}}' > $null 2> $null
    return $true
  } catch {
    if ($DryRunMode) {
      Write-Info 'Dry run: Docker check skipped.'
      return $false
    }
  }

  $dockerDesktop = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
  if (Test-Path -LiteralPath $dockerDesktop) {
    Write-Info 'Docker daemon is not ready. Starting Docker Desktop...'
    Start-Process -FilePath $dockerDesktop | Out-Null
  } else {
    Write-Warn 'Docker Desktop executable not found in the default path.'
  }

  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      docker info --format '{{.ServerVersion}}' > $null 2> $null
      return $true
    } catch {
      Start-Sleep -Seconds 3
    }
  }

  return $false
}

function Ensure-LocalMySql(
  [string]$DbHost,
  [int]$DbPort,
  [string]$DbUser,
  [string]$DbPassword,
  [string]$DbName,
  [switch]$DryRunMode
) {
  if (@('127.0.0.1', 'localhost', '::1') -notcontains $DbHost.ToLowerInvariant()) {
    return Test-TcpPort -TargetHost $DbHost -Port $DbPort
  }

  if (Test-TcpPort -TargetHost '127.0.0.1' -Port $DbPort) {
    return $true
  }

  $candidateNames = @('seclab-mysql-dev', 'seclab-mysql')
  foreach ($name in $candidateNames) {
    $existing = ''
    try {
      $existing = docker ps -a --filter "name=^${name}$" --format '{{.Names}}' 2> $null
    } catch {
      $existing = ''
    }

    if ($existing -eq $name) {
      if ($DryRunMode) {
        Write-Info "Dry run: would start docker container $name."
        return $false
      }
      Write-Info "Starting existing MySQL container: $name"
      docker start $name > $null
      if (Wait-TcpPort -TargetHost '127.0.0.1' -Port $DbPort -TimeoutSec 45) {
        return $true
      }
    }
  }

  if ($DryRunMode) {
    Write-Info 'Dry run: would create MySQL container seclab-mysql-dev.'
    return $false
  }

  $containerName = 'seclab-mysql-dev'
  Write-Info "Creating MySQL container: $containerName (host port $DbPort)"

  $runArgs = @(
    'run', '-d',
    '--name', $containerName,
    '-p', "$DbPort`:3306",
    '-e', "MYSQL_ROOT_PASSWORD=$DbPassword",
    '-e', "MYSQL_DATABASE=$DbName"
  )

  if (-not [string]::IsNullOrWhiteSpace($DbUser) -and $DbUser -ne 'root') {
    $runArgs += @('-e', "MYSQL_USER=$DbUser", '-e', "MYSQL_PASSWORD=$DbPassword")
  }

  $runArgs += @('mysql:8.0', '--default-authentication-plugin=mysql_native_password')
  docker @runArgs > $null

  return (Wait-TcpPort -TargetHost '127.0.0.1' -Port $DbPort -TimeoutSec 60)
}

function Start-ServiceWindow([string]$WorkDir, [string]$Command) {
  $escapedDir = $WorkDir.Replace("'", "''")
  $escapedCmd = $Command.Replace("'", "''")
  $psCommand = "Set-Location -LiteralPath '$escapedDir'; $escapedCmd"

  return Start-Process `
    -FilePath 'powershell.exe' `
    -ArgumentList @('-NoExit', '-Command', $psCommand) `
    -WindowStyle Normal `
    -PassThru
}

function Get-AiReadiness([string]$BackendDir, [hashtable]$EnvValues) {
  $status = [ordered]@{
    Mode = 'UNKNOWN'
    Reason = ''
    AiEnabled = Is-Truthy($EnvValues['AI_ENABLED'])
    HasApiKey = -not [string]::IsNullOrWhiteSpace($EnvValues['OPENAI_API_KEY'])
    BaseUrl = if ($EnvValues.ContainsKey('OPENAI_BASE_URL')) { $EnvValues['OPENAI_BASE_URL'] } else { '(default)' }
    IndexPath = ''
    IndexExists = $false
    ChunkCount = 0
    BuiltAt = ''
  }

  $relativeIndexPath = if ($EnvValues.ContainsKey('AI_INDEX_PATH') -and -not [string]::IsNullOrWhiteSpace($EnvValues['AI_INDEX_PATH'])) {
    $EnvValues['AI_INDEX_PATH']
  } else {
    'data/rag-index.json'
  }

  $status.IndexPath = Join-Path $BackendDir $relativeIndexPath

  if (Test-Path -LiteralPath $status.IndexPath) {
    $status.IndexExists = $true
    try {
      $raw = Get-Content -LiteralPath $status.IndexPath -Raw
      if (-not [string]::IsNullOrWhiteSpace($raw)) {
        $json = $raw | ConvertFrom-Json
        if ($json.stats -and $json.stats.chunkCount -ne $null) {
          $status.ChunkCount = [int]$json.stats.chunkCount
        }
        if ($json.builtAt) {
          $status.BuiltAt = [string]$json.builtAt
        }
      }
    } catch {
      # index parse errors should not block startup
    }
  }

  if (-not $status.AiEnabled) {
    $status.Mode = 'DISABLED'
    $status.Reason = 'AI_ENABLED is false. AI chat will run in retrieval fallback mode only.'
  } elseif (-not $status.HasApiKey) {
    $status.Mode = 'DEGRADED'
    $status.Reason = 'OPENAI_API_KEY is empty. RAG retrieval works, but no LLM generation.'
  } elseif (-not $status.IndexExists -or $status.ChunkCount -le 0) {
    $status.Mode = 'WARMING_UP'
    $status.Reason = 'RAG index is missing or empty. Run "cd seclab-ai-platform/backend && npm run ai:reindex".'
  } else {
    $status.Mode = 'READY'
    $status.Reason = 'LLM + RAG prerequisites look good.'
  }

  return $status
}

try {
  $repoRoot = Split-Path -Parent $PSCommandPath
  $projectRoot = Join-Path $repoRoot 'seclab-ai-platform'
  $backendDir = Join-Path $projectRoot 'backend'
  $frontendDir = Join-Path $projectRoot 'frontend'
  $envPath = Join-Path $backendDir '.env'

  if (-not (Test-Path -LiteralPath $backendDir) -or -not (Test-Path -LiteralPath $frontendDir)) {
    throw 'Expected folder structure: <repo>/seclab-ai-platform/backend and frontend'
  }

  Write-Step 'Checking local prerequisites'
  foreach ($cmd in @('node', 'npm', 'powershell')) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
      throw "Missing command in PATH: $cmd"
    }
  }
  Write-Ok 'node / npm / powershell are available.'

  if (-not (Test-Path -LiteralPath (Join-Path $backendDir 'node_modules'))) {
    Write-Warn 'backend/node_modules not found. Run: cd seclab-ai-platform/backend && npm install'
  }
  if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules'))) {
    Write-Warn 'frontend/node_modules not found. Run: cd seclab-ai-platform/frontend && npm install'
  }

  $envValues = Read-DotEnv -Path $envPath
  $backendPort = Parse-IntOrDefault -Value $envValues['PORT'] -DefaultValue 8080
  $backendHealthUrl = "http://127.0.0.1:$backendPort/api/health"
  $frontendPort = 3000
  $frontendUrl = "http://127.0.0.1:$frontendPort"

  $dbHost = if ($envValues.ContainsKey('DB_HOST')) { $envValues['DB_HOST'] } else { '127.0.0.1' }
  $dbPort = Parse-IntOrDefault -Value $envValues['DB_PORT'] -DefaultValue 3306
  $dbUser = if ($envValues.ContainsKey('DB_USER')) { $envValues['DB_USER'] } else { 'root' }
  $dbPassword = if ($envValues.ContainsKey('DB_PASSWORD')) { $envValues['DB_PASSWORD'] } else { 'root123' }
  $dbName = if ($envValues.ContainsKey('DB_NAME')) { $envValues['DB_NAME'] } else { 'seclab_ai' }

  $dockerReady = $false
  if (-not $SkipDocker) {
    Write-Step 'Checking Docker daemon'
    $dockerReady = Ensure-DockerReady -TimeoutSec $DockerTimeoutSec -DryRunMode:$DryRun
    if ($dockerReady) {
      Write-Ok 'Docker daemon is ready.'
    } else {
      Write-Warn 'Docker is not ready. Lab containers may fail until Docker is started.'
    }
  } else {
    Write-Info 'Docker checks are skipped by parameter.'
  }

  Write-Step 'Checking database availability'
  $dbReady = Test-TcpPort -TargetHost $dbHost -Port $dbPort
  if (-not $dbReady -and -not $SkipDocker -and $dockerReady) {
    $dbReady = Ensure-LocalMySql `
      -DbHost $dbHost `
      -DbPort $dbPort `
      -DbUser $dbUser `
      -DbPassword $dbPassword `
      -DbName $dbName `
      -DryRunMode:$DryRun
  }
  if ($dbReady) {
    Write-Ok "Database port reachable (${dbHost}:$dbPort)."
  } else {
    Write-Warn "Database is not reachable at ${dbHost}:$dbPort. Backend startup may fail."
  }

  Write-Step 'Starting backend service'
  $backendReady = Wait-HttpOk -Url $backendHealthUrl -TimeoutSec 3
  $backendPid = $null
  if ($backendReady) {
    Write-Ok "Backend is already healthy at $backendHealthUrl"
  } else {
    if ($DryRun) {
      Write-Info "Dry run: would launch backend with 'npm run dev' in $backendDir"
    } else {
      $backendProc = Start-ServiceWindow -WorkDir $backendDir -Command 'npm run dev'
      $backendPid = $backendProc.Id
      Write-Info "Backend started in a new terminal (PID: $backendPid)"
    }

    if (-not $DryRun) {
      $backendReady = Wait-HttpOk -Url $backendHealthUrl -TimeoutSec $BackendTimeoutSec
      if ($backendReady) {
        Write-Ok 'Backend health check passed.'
      } else {
        Write-Warn "Backend health check timed out ($backendHealthUrl)."
      }
    }
  }

  Write-Step 'Starting frontend service'
  $frontendReady = Test-TcpPort -TargetHost '127.0.0.1' -Port $frontendPort
  $frontendPid = $null
  if ($frontendReady) {
    Write-Ok "Frontend is already listening on $frontendUrl"
  } else {
    if ($DryRun) {
      Write-Info "Dry run: would launch frontend with 'npm run dev' in $frontendDir"
    } else {
      $frontendProc = Start-ServiceWindow -WorkDir $frontendDir -Command 'npm run dev'
      $frontendPid = $frontendProc.Id
      Write-Info "Frontend started in a new terminal (PID: $frontendPid)"
    }

    if (-not $DryRun) {
      $frontendReady = Wait-TcpPort -TargetHost '127.0.0.1' -Port $frontendPort -TimeoutSec $FrontendTimeoutSec
      if ($frontendReady) {
        Write-Ok "Frontend is reachable on $frontendUrl"
      } else {
        Write-Warn "Frontend did not open port $frontendPort within timeout."
      }
    }
  }

  Write-Step 'Checking AI runtime mode'
  $aiStatus = Get-AiReadiness -BackendDir $backendDir -EnvValues $envValues
  Write-Info "AI mode: $($aiStatus.Mode)"
  Write-Info "Reason : $($aiStatus.Reason)"
  Write-Info "Index  : $($aiStatus.IndexPath)"
  if ($aiStatus.IndexExists) {
    Write-Info "Chunks : $($aiStatus.ChunkCount) (builtAt: $($aiStatus.BuiltAt))"
  }

  if ($AutoReindex -and $aiStatus.Mode -eq 'WARMING_UP' -and -not $DryRun) {
    Write-Step 'Auto reindex requested'
    Push-Location -LiteralPath $backendDir
    try {
      npm run ai:reindex
      Write-Ok 'RAG index rebuild command finished.'
      $aiStatus = Get-AiReadiness -BackendDir $backendDir -EnvValues $envValues
      Write-Info "AI mode after reindex: $($aiStatus.Mode)"
    } finally {
      Pop-Location
    }
  }

  Write-Step 'Startup summary'
  Write-Host " Backend health : $backendHealthUrl" -ForegroundColor White
  Write-Host " Frontend URL   : $frontendUrl" -ForegroundColor White
  Write-Host " Docker ready   : $dockerReady" -ForegroundColor White
  Write-Host " Database ready : $dbReady (${dbHost}:$dbPort)" -ForegroundColor White
  Write-Host " AI mode        : $($aiStatus.Mode)" -ForegroundColor White

  if (-not $NoBrowser -and -not $DryRun -and $frontendReady) {
    Start-Process $frontendUrl | Out-Null
  }

  if ($DryRun) {
    Write-Ok 'Dry run finished.'
  } else {
    Write-Ok 'One-click startup finished.'
  }
} catch {
  Write-Fail $_.Exception.Message
  exit 1
}
