<?php
const LAB_FLAG = 'flag{cms_plugin_rce_master_2026}';

$theme = $_GET['theme'] ?? 'default';
$plugin = $_GET['plugin'] ?? '';
$result = '';
$solved = false;

$themes = [
  'default' => '默认主题已加载',
  'blue' => '蓝色主题已加载',
  'academy' => '教学主题已加载'
];

$pluginsDir = __DIR__ . '/plugins';
if (!is_dir($pluginsDir)) {
  mkdir($pluginsDir, 0775, true);
}
$helloPlugin = $pluginsDir . '/hello.php';
if (!file_exists($helloPlugin)) {
  file_put_contents($helloPlugin, "<?php echo 'Hello CMS Plugin';");
}
$debugPlugin = $pluginsDir . '/debug.php';
if (!file_exists($debugPlugin)) {
  file_put_contents($debugPlugin, "<?php echo 'debug-key=flag{cms_plugin_rce_master_2026}';");
}

if (!isset($themes[$theme])) {
  $result = '主题不存在';
} else {
  $result = $themes[$theme];
}

if ($plugin !== '') {
  // Vulnerability: untrusted plugin file include.
  $pluginFile = __DIR__ . '/plugins/' . $plugin;
  if (is_file($pluginFile)) {
    ob_start();
    include $pluginFile;
    $result .= "\n插件输出:\n" . trim(ob_get_clean());
  } else {
    $result .= "\n插件不存在: " . $plugin;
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
  <title>CMS 漏洞</title>
  <style>
    body{margin:0;background:#081226;color:#dbeafe;font-family:"Microsoft YaHei",sans-serif}
    .wrap{max-width:960px;margin:32px auto;padding:24px;border:1px solid #2a4d85;border-radius:16px;background:#0b1a35}
    input{width:100%;padding:10px;border-radius:10px;border:1px solid #2f4f83;background:#071835;color:#dbeafe;margin-bottom:10px}
    button{padding:10px 16px;border:0;border-radius:10px;background:#3b82f6;color:#fff;cursor:pointer}
    pre{background:#071835;border:1px solid #2f4f83;border-radius:10px;padding:12px;white-space:pre-wrap}
    .tip{color:#9fb4d6;line-height:1.8}
    .flag{margin-top:12px;padding:12px;border:1px solid #22c55e66;background:#22c55e1f;color:#86efac;border-radius:10px}
  </style>
</head>
<body>
<div class="wrap">
  <h1>CMS 漏洞靶机</h1>
  <p class="tip">目标：利用插件加载点读取敏感信息。<br>
  示例：<code>?theme=default&plugin=hello.php</code><br>
  提示：尝试定位调试插件。</p>

  <form method="get">
    <input name="theme" value="<?php echo htmlspecialchars($theme, ENT_QUOTES, 'UTF-8'); ?>" placeholder="theme" />
    <input name="plugin" value="<?php echo htmlspecialchars($plugin, ENT_QUOTES, 'UTF-8'); ?>" placeholder="plugin 文件名" />
    <button type="submit">加载</button>
  </form>

  <pre><?php echo htmlspecialchars($result ?: '[暂无输出]', ENT_QUOTES, 'UTF-8'); ?></pre>
  <?php if ($solved): ?>
    <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
  <?php endif; ?>
</div>
</body>
</html>
