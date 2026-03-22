<?php
declare(strict_types=1);

const LAB_FLAG = 'flag{file-include_master_2026}';

$pageInput = (string) ($_GET['page'] ?? 'pages/home.php');
$pageInput = trim($pageInput) === '' ? 'pages/home.php' : trim($pageInput);

$target = str_starts_with($pageInput, '/') ? $pageInput : __DIR__ . '/' . $pageInput;

ob_start();
if (file_exists($target)) {
    include $target;
} else {
    echo '目标文件不存在：' . htmlspecialchars($target, ENT_QUOTES, 'UTF-8');
}
$includeOutput = (string) ob_get_clean();

$solved = strpos($includeOutput, LAB_FLAG) !== false;
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>文件包含漏洞靶场</title>
  <style>
    body { margin: 0; font-family: "Microsoft YaHei", sans-serif; background: #071328; color: #e8effc; }
    .wrap { max-width: 980px; margin: 32px auto; padding: 0 16px; }
    .card { background: #0b1a35; border: 1px solid #2a4d87; border-radius: 14px; padding: 18px; margin-bottom: 14px; }
    h1 { margin: 0; color: #79b2ff; }
    p { color: #adc3e2; line-height: 1.75; }
    .links a { color: #93c6ff; margin-right: 10px; }
    .field { margin: 12px 0; }
    input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid #3a5e96; background: #081a34; color: #e8f0ff; }
    button { border: 0; border-radius: 10px; padding: 10px 16px; background: #3a84ff; color: #fff; cursor: pointer; }
    button:hover { background: #2b75ef; }
    .path { margin-top: 10px; color: #cfe0ff; background: #081a34; border: 1px dashed #3d69a6; border-radius: 10px; padding: 10px; }
    .result { margin-top: 10px; border: 1px solid #355b95; border-radius: 10px; padding: 12px; background: #081a33; color: #d7e6ff; }
    .flag { margin-top: 10px; border: 1px solid #38d39c; border-radius: 10px; background: rgba(11, 84, 55, 0.26); color: #7ef7c0; padding: 12px; font-weight: bold; }
    code { color: #89c3ff; }
  </style>
</head>
<body>
<div class="wrap">
  <section class="card">
    <h1>文件包含漏洞靶场（真实可利用版）</h1>
    <p>页面会直接包含你提供的文件路径，存在典型 LFI 风险。尝试读取隐藏的 Flag 文件。</p>
    <p>提示 Payload：<code>/opt/include_flag.php</code> 或 <code>../../../../etc/passwd</code></p>
    <div class="links">
      <a href="?page=pages/home.php">首页</a>
      <a href="?page=pages/help.php">帮助</a>
      <a href="?page=pages/news.php">新闻</a>
    </div>
    <?php if ($solved): ?>
      <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
    <?php endif; ?>
  </section>

  <section class="card">
    <form method="get">
      <div class="field">
        <label for="page">包含文件路径（危险：未限制）</label>
        <input id="page" name="page" value="<?php echo htmlspecialchars($pageInput, ENT_QUOTES, 'UTF-8'); ?>" placeholder="例如 /opt/include_flag.php">
      </div>
      <button type="submit">加载文件</button>
    </form>

    <div class="path">当前 include 路径：<?php echo htmlspecialchars($target, ENT_QUOTES, 'UTF-8'); ?></div>
    <div class="result"><?php echo $includeOutput; ?></div>
  </section>
</div>
</body>
</html>