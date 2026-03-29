<?php
const LAB_FLAG = 'flag{database_misconfig_master_2026}';

$dbFile = '/tmp/database_lab.sqlite';
$pdo = new PDO('sqlite:' . $dbFile);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$pdo->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, role TEXT)');
$pdo->exec('CREATE TABLE IF NOT EXISTS secrets (id INTEGER PRIMARY KEY AUTOINCREMENT, note TEXT)');

$count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
if ($count === 0) {
  $pdo->exec("INSERT INTO users(username,password,role) VALUES ('student','123456','student'),('admin','safe-password','admin')");
  $pdo->exec("INSERT INTO secrets(note) VALUES ('backup_key=DB-LOCAL-2026'), ('flag=flag{database_misconfig_master_2026}')");
}

$username = $_POST['username'] ?? '';
$password = $_POST['password'] ?? '';
$result = '';
$solved = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
  // Vulnerability: SQL injection by string concatenation.
  $sql = "SELECT id, username, role FROM users WHERE username = '$username' AND password = '$password' LIMIT 1";
  $row = $pdo->query($sql)->fetch(PDO::FETCH_ASSOC);

  if ($row) {
    $result = "登录成功: {$row['username']} ({$row['role']})";
    if ($row['role'] === 'admin') {
      $secretRows = $pdo->query('SELECT note FROM secrets')->fetchAll(PDO::FETCH_COLUMN);
      $result .= "\n管理面板泄露:\n" . implode("\n", $secretRows);
    }
  } else {
    $result = '登录失败';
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
  <title>数据库漏洞</title>
  <style>
    body{margin:0;background:#081226;color:#dbeafe;font-family:"Microsoft YaHei",sans-serif}
    .wrap{max-width:960px;margin:32px auto;padding:24px;border:1px solid #2a4d85;border-radius:16px;background:#0b1a35}
    input{display:block;width:100%;margin-bottom:10px;padding:10px;border-radius:10px;border:1px solid #2f4f83;background:#071835;color:#dbeafe}
    button{padding:10px 16px;border:0;border-radius:10px;background:#3b82f6;color:#fff;cursor:pointer}
    pre{background:#071835;border:1px solid #2f4f83;border-radius:10px;padding:12px;white-space:pre-wrap}
    .tip{color:#9fb4d6;line-height:1.8}
    .flag{margin-top:12px;padding:12px;border:1px solid #22c55e66;background:#22c55e1f;color:#86efac;border-radius:10px}
  </style>
</head>
<body>
<div class="wrap">
  <h1>数据库漏洞靶机</h1>
  <p class="tip">目标：利用 SQL 注入登录管理员并读取 secrets 表。<br>提示：尝试在账号输入中构造注入语句。</p>
  <form method="post">
    <input name="username" placeholder="用户名" value="<?php echo htmlspecialchars($username, ENT_QUOTES, 'UTF-8'); ?>" />
    <input name="password" placeholder="密码" value="<?php echo htmlspecialchars($password, ENT_QUOTES, 'UTF-8'); ?>" />
    <button type="submit">登录</button>
  </form>
  <pre><?php echo htmlspecialchars($result ?: '[暂无输出]', ENT_QUOTES, 'UTF-8'); ?></pre>
  <?php if ($solved): ?>
    <div class="flag">漏洞利用成功，获取 Flag：<?php echo LAB_FLAG; ?></div>
  <?php endif; ?>
</div>
</body>
</html>
