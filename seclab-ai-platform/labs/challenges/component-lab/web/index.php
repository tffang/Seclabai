<?php
const LAB_FLAG = 'flag{component_deserialize_master_2026}';

class UserCard {
  public $name = 'guest';
  public $role = 'student';
  public $token = '';
}

$payload = $_POST['profile'] ?? '';
$message = '';
$solved = false;

if ($payload !== '') {
  try {
    // Vulnerability: unsafe unserialize on user-controlled input.
    $obj = @unserialize(base64_decode($payload), ['allowed_classes' => true]);
    if (is_object($obj)) {
      $name = property_exists($obj, 'name') ? $obj->name : 'unknown';
      $role = property_exists($obj, 'role') ? $obj->role : 'unknown';
      $message = "欢迎 {$name}，当前角色：{$role}";

      if (property_exists($obj, 'token') && $obj->token === 'admin-component-token') {
        $message .= "\n组件鉴权绕过成功，泄露密钥：" . LAB_FLAG;
      }
    } else {
      $message = '反序列化失败：payload 无效';
    }
  } catch (Throwable $e) {
    $message = '处理异常：' . $e->getMessage();
  }
}

if (strpos($message, LAB_FLAG) !== false) {
  $solved = true;
}

$demo = base64_encode(serialize(new UserCard()));
?>
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>组件漏洞</title>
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
  <h1>组件漏洞靶机</h1>
  <p class="tip">目标：通过不安全反序列化伪造组件对象，绕过鉴权。<br>
  默认示例 payload（普通用户）：<code><?php echo htmlspecialchars($demo, ENT_QUOTES, 'UTF-8'); ?></code></p>

  <form method="post">
    <textarea name="profile" placeholder="输入 base64 序列化对象 payload"><?php echo htmlspecialchars($payload, ENT_QUOTES, 'UTF-8'); ?></textarea>
    <button type="submit">提交</button>
  </form>

  <pre><?php echo htmlspecialchars($message ?: '[暂无输出]', ENT_QUOTES, 'UTF-8'); ?></pre>
  <?php if ($solved): ?>
    <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
  <?php endif; ?>
</div>
</body>
</html>
