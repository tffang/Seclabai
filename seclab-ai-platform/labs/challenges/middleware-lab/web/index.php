<?php
const LAB_FLAG = 'flag{middleware_misconfig_master_2026}';

$path = $_GET['path'] ?? '/';
$action = $_GET['action'] ?? '';
$forwardedFor = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
$debugMode = isset($_GET['debug']) && $_GET['debug'] === '1';

// Vulnerability: trust X-Forwarded-For directly as internal source.
$isInternal = str_starts_with(trim($forwardedFor), '127.0.0.1') || str_starts_with(trim($forwardedFor), '10.');

$result = '';
$solved = false;

if ($path === '/admin/debug' && $action === 'dump') {
  if ($isInternal || $debugMode) {
    $result = "[debug middleware] internal dump enabled\nSECRET=" . LAB_FLAG;
  } else {
    $result = '[deny] only internal network can access /admin/debug';
  }
}

if (strpos($result, LAB_FLAG) !== false) {
  $solved = true;
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>中间件漏洞</title>
  <style>
    body{margin:0;background:#081226;color:#dbeafe;font-family:"Microsoft YaHei",sans-serif}
    .wrap{max-width:960px;margin:32px auto;padding:24px;border:1px solid #2a4d85;border-radius:16px;background:#0b1a35}
    .tip{color:#9fb4d6;line-height:1.8}
    pre{background:#071835;border:1px solid #2f4f83;border-radius:10px;padding:12px;white-space:pre-wrap}
    code{color:#7dd3fc}
    .flag{margin-top:12px;padding:12px;border:1px solid #22c55e66;background:#22c55e1f;color:#86efac;border-radius:10px}
  </style>
</head>
<body>
<div class="wrap">
  <h1>中间件漏洞靶机</h1>
  <p class="tip">目标：绕过“仅内网可访问”的调试中间件，读取敏感信息。<br>
  测试入口：<code>?path=/admin/debug&action=dump</code><br>
  提示：应用错误信任了 <code>X-Forwarded-For</code> 请求头。</p>
  <pre><?php echo htmlspecialchars($result ?: '[暂无输出，先触发请求]', ENT_QUOTES, 'UTF-8'); ?></pre>
  <?php if ($solved): ?>
    <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
  <?php endif; ?>
</div>
</body>
</html>
