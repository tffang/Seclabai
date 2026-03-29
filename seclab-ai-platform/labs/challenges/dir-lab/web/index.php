<?php
const LAB_FLAG = 'flag{dir_traversal_master_2026}';

$baseDir = '/var/www/html/files';
$target = $_GET['file'] ?? 'welcome.txt';
$rawPath = $baseDir . '/' . $target;
$content = '';
$error = '';
$solved = false;

if (!is_dir($baseDir)) {
  mkdir($baseDir, 0775, true);
}

$welcomeFile = $baseDir . '/welcome.txt';
if (!file_exists($welcomeFile)) {
  file_put_contents($welcomeFile, "欢迎来到目录遍历实验。\n尝试通过 file 参数读取敏感文件。\n");
}

if (is_readable($rawPath) && is_file($rawPath)) {
  $content = file_get_contents($rawPath);
} else {
  $error = '文件不存在或不可读取';
}

if ($content !== '' && strpos($content, LAB_FLAG) !== false) {
  $solved = true;
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>目录遍历漏洞（进阶）</title>
  <style>
    body{margin:0;background:#081226;color:#dbeafe;font-family:"Microsoft YaHei",sans-serif}
    .wrap{max-width:960px;margin:32px auto;padding:24px;border:1px solid #274a83;border-radius:16px;background:#0b1a35}
    .desc{color:#9fb4d6;line-height:1.8}
    .row{display:flex;gap:10px;margin:16px 0}
    input{flex:1;padding:10px 12px;border-radius:10px;border:1px solid #355b95;background:#071835;color:#dbeafe}
    button{padding:10px 16px;border:0;border-radius:10px;background:#3b82f6;color:#fff;cursor:pointer}
    pre{white-space:pre-wrap;word-break:break-word;background:#071835;border:1px solid #2f4f83;border-radius:12px;padding:12px;min-height:120px}
    .err{color:#fca5a5}
    .ok{margin-top:12px;padding:12px;border:1px solid #22c55e66;background:#22c55e1f;color:#86efac;border-radius:10px}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>目录遍历漏洞（进阶）</h1>
    <p class="desc">本题故意将用户输入直接拼接到文件路径。请通过 <code>file</code> 参数读取敏感文件，触发 Flag。</p>
    <form method="get" class="row">
      <input name="file" value="<?php echo htmlspecialchars($target, ENT_QUOTES, 'UTF-8'); ?>" placeholder="例如: ../../secret/flag.txt" />
      <button type="submit">读取</button>
    </form>

    <?php if ($error): ?>
      <div class="err"><?php echo htmlspecialchars($error, ENT_QUOTES, 'UTF-8'); ?></div>
    <?php endif; ?>

    <pre><?php echo htmlspecialchars($content ?: '[无内容]', ENT_QUOTES, 'UTF-8'); ?></pre>

    <?php if ($solved): ?>
      <div class="ok">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
    <?php endif; ?>
  </div>
</body>
</html>
