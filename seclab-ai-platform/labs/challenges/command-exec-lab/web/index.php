<?php
declare(strict_types=1);

const LAB_FLAG = 'flag{command-execution_master_2026}';

$target = trim((string) ($_GET['dir'] ?? 'public'));
$baseDir = '/var/www/html/labdata';
$command = "ls -la {$baseDir}/{$target} 2>&1";
$output = '';

if (isset($_GET['run'])) {
    $output = shell_exec($command) ?? '';
}

$solved = $output !== '' && strpos($output, LAB_FLAG) !== false;
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>命令执行漏洞靶场</title>
  <style>
    body { margin: 0; font-family: "Microsoft YaHei", sans-serif; background: #071328; color: #e6eefc; }
    .wrap { max-width: 980px; margin: 32px auto; padding: 0 16px; }
    .card { background: #0b1a35; border: 1px solid #2a4c86; border-radius: 14px; padding: 18px; margin-bottom: 14px; }
    h1 { margin: 0; color: #79b2ff; }
    p { color: #a9bfdf; line-height: 1.75; }
    .cmd { background: #0a1a33; border: 1px dashed #3e67a6; border-radius: 10px; padding: 10px; color: #cfe2ff; }
    .field { margin: 12px 0; }
    input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid #3a5e96; background: #081a34; color: #e8f0ff; }
    button { border: 0; border-radius: 10px; padding: 10px 16px; background: #3a84ff; color: #fff; cursor: pointer; }
    button:hover { background: #2b75ef; }
    pre { margin: 10px 0 0; background: #081a33; border: 1px solid #355a93; border-radius: 10px; padding: 12px; min-height: 160px; color: #d4e4ff; overflow: auto; }
    .flag { margin-top: 10px; border: 1px solid #38d39c; border-radius: 10px; background: rgba(11, 84, 55, 0.26); color: #7ef7c0; padding: 12px; font-weight: bold; }
    code { color: #89c3ff; }
    ul { color: #cfe1ff; line-height: 1.8; }
  </style>
</head>
<body>
<div class="wrap">
  <section class="card">
    <h1>命令执行漏洞靶场（真实可利用版）</h1>
    <p>该页面会把输入直接拼接进系统命令，存在典型命令注入风险。请尝试读取系统中的隐藏 Flag。</p>
    <ul>
      <li>基础目录：<code>public</code></li>
      <li>测试 Payload：<code>public;cat /opt/cmd_flag.txt</code></li>
      <li>执行命令（危险）：<code><?php echo htmlspecialchars($command, ENT_QUOTES, 'UTF-8'); ?></code></li>
    </ul>
    <?php if ($solved): ?>
      <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
    <?php endif; ?>
  </section>

  <section class="card">
    <form method="get">
      <div class="field">
        <label for="dir">目录参数（未过滤）</label>
        <input id="dir" name="dir" value="<?php echo htmlspecialchars($target, ENT_QUOTES, 'UTF-8'); ?>" placeholder="例如 public;cat /opt/cmd_flag.txt">
      </div>
      <input type="hidden" name="run" value="1">
      <button type="submit">执行命令</button>
    </form>

    <div class="cmd">当前命令：<?php echo htmlspecialchars($command, ENT_QUOTES, 'UTF-8'); ?></div>
    <pre><?php echo htmlspecialchars($output === '' ? '尚未执行命令。' : $output, ENT_QUOTES, 'UTF-8'); ?></pre>
  </section>
</div>
</body>
</html>