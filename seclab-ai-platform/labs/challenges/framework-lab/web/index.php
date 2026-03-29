<?php
const LAB_FLAG = 'flag{framework_ssti_master_2026}';

$tpl = $_POST['tpl'] ?? 'Hello, {{user}}';
$user = $_GET['user'] ?? 'student';
$output = '';
$solved = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  $output = preg_replace_callback('/\{\{(.*?)\}\}/', function ($m) use ($user) {
    $expr = trim($m[1]);
    if ($expr === 'user') {
      return $user;
    }

    // Vulnerability: template expression is directly eval'ed.
    try {
      ob_start();
      $result = eval('return ' . $expr . ';');
      $buffer = ob_get_clean();
      return (string)$result . (string)$buffer;
    } catch (Throwable $e) {
      return '[error:' . $e->getMessage() . ']';
    }
  }, $tpl);
}

if (strpos($output, LAB_FLAG) !== false) {
  $solved = true;
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>框架漏洞</title>
  <style>
    body{margin:0;background:#081226;color:#dbeafe;font-family:"Microsoft YaHei",sans-serif}
    .wrap{max-width:960px;margin:32px auto;padding:24px;border:1px solid #2a4d85;border-radius:16px;background:#0b1a35}
    textarea{width:100%;min-height:130px;background:#071835;color:#dbeafe;border:1px solid #2f4f83;border-radius:10px;padding:10px}
    button{margin-top:10px;padding:10px 16px;border:0;border-radius:10px;background:#3b82f6;color:#fff;cursor:pointer}
    pre{background:#071835;border:1px solid #2f4f83;border-radius:10px;padding:12px;white-space:pre-wrap}
    .tip{color:#9fb4d6;line-height:1.8}
    .flag{margin-top:12px;padding:12px;border:1px solid #22c55e66;background:#22c55e1f;color:#86efac;border-radius:10px}
  </style>
</head>
<body>
<div class="wrap">
  <h1>框架漏洞靶机</h1>
  <p class="tip">目标：利用不安全模板渲染（SSTI/RCE）读取敏感信息。<br>
  例子：<code>{{phpinfo()}}</code> 或 <code>{{file_get_contents('/var/www/html/flag.php')}}</code></p>

  <form method="post">
    <textarea name="tpl"><?php echo htmlspecialchars($tpl, ENT_QUOTES, 'UTF-8'); ?></textarea>
    <button type="submit">渲染模板</button>
  </form>

  <pre><?php echo htmlspecialchars($output ?: '[暂无输出]', ENT_QUOTES, 'UTF-8'); ?></pre>
  <?php if ($solved): ?>
    <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
  <?php endif; ?>
</div>
</body>
</html>
