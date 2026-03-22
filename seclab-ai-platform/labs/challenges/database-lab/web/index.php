<?php
$title = '数据库漏洞';
$description = '学习数据库配置不当、权限过大与审计缺失导致的数据风险治理。';
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title><?php echo $title; ?></title>
  <style>
    body { margin: 0; font-family: "Microsoft YaHei", sans-serif; background: #081226; color: #e6eefc; }
    .wrap { max-width: 960px; margin: 40px auto; padding: 24px; border-radius: 16px; border: 1px solid #274a83; background: #0b1a35; }
    h1 { margin-top: 0; color: #7ab4ff; }
    p { color: #b9cbeb; line-height: 1.8; }
    ul { color: #cfe0ff; }
    .tip { margin-top: 20px; padding: 12px; border-radius: 10px; background: rgba(66, 133, 244, 0.12); border: 1px solid rgba(66, 133, 244, 0.35); }
  </style>
</head>
<body>
  <div class="wrap">
    <h1><?php echo $title; ?></h1>
    <p><?php echo $description; ?></p>
    <div class="tip">
      <strong>练习提示：</strong>
      <ul>
        <li>检查数据库连接账号权限</li>
<li>评估敏感操作是否审计</li>
<li>验证备份与恢复链路安全</li>
      </ul>
    </div>
    <p>当前为平台模板版本，后续会升级为完整实战靶场逻辑。</p>
  </div>
</body>
</html>
