<?php
$title = '中间件漏洞';
$description = '学习常见中间件配置暴露与默认路径问题，建立最小暴露面防护策略。';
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
        <li>从默认管理端点开始探测</li>
<li>关注版本信息与公开组件清单</li>
<li>验证未授权访问路径</li>
      </ul>
    </div>
    <p>当前为平台模板版本，后续会升级为完整实战靶场逻辑。</p>
  </div>
</body>
</html>
