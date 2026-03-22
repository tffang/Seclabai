<?php
$title = '框架漏洞';
$description = '学习 Web 框架路由、模板与序列化相关漏洞的排查与防护。';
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
        <li>关注路由参数与模板渲染入口</li>
<li>检查调试模式与错误回显</li>
<li>结合框架版本核对漏洞公告</li>
      </ul>
    </div>
    <p>当前为平台模板版本，后续会升级为完整实战靶场逻辑。</p>
  </div>
</body>
</html>
