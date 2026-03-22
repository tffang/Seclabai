<?php
// 步骤式 SQL 注入演示页面

$servername = "db";  // 修改为docker-compose.yml中的服务名
$username = "root";
$password = "123456";  // 修改为docker-compose.yml中设置的密码
$dbname = "sqli_lab";  // 修改为init.sql中设置的数据库名

// 创建连接
$conn = new mysqli($servername, $username, $password, $dbname);

// 检查连接
if ($conn->connect_error) {
    die("连接失败: " . $conn->connect_error);
}

// 确保数据库中存在管理员账户和flag
$setupQuery = "INSERT IGNORE INTO users (id, username, email) VALUES (999, 'admin_hidden', 'admin@secret.local')";
$conn->query($setupQuery);

// 更新管理员用户的邮箱，包含flag
$updateQuery = "UPDATE users SET email = 'admin@secret.local [flag{sql_injection_master_2024}]' WHERE username = 'admin_hidden'";
$conn->query($updateQuery);

// 步骤控制变量
$step = isset($_GET['step']) ? intval($_GET['step']) : 1;
if ($step < 1) $step = 1;
if ($step > 3) $step = 3;

// 查询参数
$input = isset($_GET['input']) ? $_GET['input'] : '';
$query = '';
$error = '';
$results = [];
$success = false;

// 预处理输入，修复常见的注释符号问题
$fixedInput = $input;
if (strpos($fixedInput, "--") !== false && !strpos($fixedInput, "-- ")) {
    $fixedInput = str_replace("--", "-- ", $fixedInput);
}

// 根据不同步骤处理查询
if (!empty($input)) {
    switch ($step) {
        case 1:
            // 基础注入 - 字符型
            if (strpos($input, "'") !== false && stripos($input, "or") !== false) {
                $success = true;
            }
            $query = "SELECT * FROM users WHERE id = '$input'";
            try {
                $result = $conn->query($query);
                if ($result) {
                    while($row = $result->fetch_assoc()) {
                        $results[] = $row;
                    }
                } else {
                    $query = "SELECT * FROM users WHERE id = '$fixedInput'";
                    $result = $conn->query($query);
                    if ($result) {
                        while($row = $result->fetch_assoc()) {
                            $results[] = $row;
                        }
                    } else {
                        $error = "查询错误: " . $conn->error;
                    }
                }
            } catch (Exception $e) {
                $error = "查询异常: " . $e->getMessage();
            }
            break;
        case 2:
            // 整数型注入
            if (stripos($input, "or") !== false) {
                $success = true;
            }
            $query = "SELECT * FROM users WHERE id = $input";
            try {
                $result = $conn->query($query);
                if ($result) {
                    while($row = $result->fetch_assoc()) {
                        $results[] = $row;
                    }
                } else {
                    $error = "查询错误: " . $conn->error;
                }
            } catch (Exception $e) {
                $error = "查询异常: " . $e->getMessage();
            }
            break;
        case 3:
            // 注释和过滤绕过
            if (strpos($input, "--") !== false || strpos($input, "#") !== false) {
                $success = true;
            }
            $query = "SELECT * FROM users WHERE username = '$input' AND active = 1";
            try {
                $result = $conn->query($query);
                if ($result) {
                    while($row = $result->fetch_assoc()) {
                        $results[] = $row;
                    }
                } else {
                    $query = "SELECT * FROM users WHERE username = '$fixedInput' AND active = 1";
                    $result = $conn->query($query);
                    if ($result) {
                        while($row = $result->fetch_assoc()) {
                            $results[] = $row;
                        }
                    } else {
                        $error = "查询错误: " . $conn->error;
                    }
                }
            } catch (Exception $e) {
                $error = "查询异常: " . $e->getMessage();
            }
            break;
    }
}

$conn->close();

// 步骤标题和说明
$steps = [
    1 => [
        'title' => '基础SQL注入 - 字符型',
        'desc' => '在字符型SQL注入中，输入的参数会被单引号包围。尝试使用单引号闭合，然后加入一个永真条件来获取所有用户信息。',
        'hint' => "尝试输入: <code>1' OR '1'='1</code>",
        'goal' => '目标：获取所有用户信息',
        'form_label' => '用户ID'
    ],
    2 => [
        'title' => '基础SQL注入 - 整数型',
        'desc' => '在整数型SQL注入中，输入直接被放入查询而不加引号。尝试添加一个条件来获取所有用户。',
        'hint' => "尝试输入: <code>1 OR 1=1</code>",
        'goal' => '目标：使用整数型注入获取所有用户信息',
        'form_label' => '用户ID'
    ],
    3 => [
        'title' => '注释和过滤绕过',
        'desc' => '使用注释符号（--或#）可以注释掉SQL查询的后半部分。尝试使用注释绕过AND条件。',
        'hint' => "尝试输入: <code> admin_hidden' --  </code>",
        'goal' => '目标：绕过active=1的限制，查询用户',
        'form_label' => '用户名'
    ]
];

// 检查是否找到flag
$flagFound = false;
foreach ($results as $row) {
    if (isset($row['email']) && strpos($row['email'], 'flag{') !== false) {
        $flagFound = true;
        break;
    }
}
?>

<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SQL注入CTF挑战 - 步骤 <?php echo $step; ?></title>
    <link rel="stylesheet" href="night-theme.css">
    <style>
        .flag-container {
            background-color: #1a1e2e;
            border: 2px solid var(--accent-color);
            border-radius: 8px;
            padding: 15px;
            margin: 20px 0;
            text-align: center;
            animation: glow 2s infinite alternate;
            display: none;
        }
        
        @keyframes glow {
            from {
                box-shadow: 0 0 5px var(--accent-color);
            }
            to {
                box-shadow: 0 0 20px var(--accent-color);
            }
        }
        
        .step-navigation {
            display: flex;
            justify-content: space-between;
            margin-bottom: 20px;
        }
        
        .goal-box {
            background-color: rgba(59, 130, 246, 0.1);
            border-left: 4px solid var(--primary-color);
            padding: 12px;
            margin: 16px 0;
            font-weight: bold;
        }
        
        .success-message {
            background-color: rgba(16, 185, 129, 0.1);
            border-left: 4px solid var(--success-color);
            padding: 15px;
            margin: 16px 0;
            animation: fadeIn 0.5s;
            position: relative;
        }
        
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(-10px); }
            to { opacity: 1; transform: translateY(0); }
        }
        
        /* 添加关闭按钮样式 */
        .close-btn {
            position: absolute;
            top: 10px;
            right: 10px;
            background: none;
            border: none;
            color: var(--text-color);
            cursor: pointer;
            font-size: 1.2em;
            opacity: 0.7;
            transition: opacity 0.3s;
        }
        
        .close-btn:hover {
            opacity: 1;
        }
        
        /* 通知样式 */
        .notification {
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 15px 20px;
            border-radius: 4px;
            background-color: rgba(16, 185, 129, 0.2);
            border: 1px solid var(--success-color);
            color: var(--text-color);
            z-index: 1000;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            animation: slideIn 0.5s forwards;
            display: none;
            min-width: 250px;
            max-width: 350px;
            opacity: 0;
            transform: translateY(-20px);
            transition: opacity 0.3s, transform 0.3s;
        }
        
        .notification.show {
            opacity: 1;
            transform: translateY(0);
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        
        .notification-content {
            flex: 1;
        }
        
        .notification-close {
            background: none;
            border: none;
            cursor: pointer;
            font-size: 16px;
            color: var(--text-color);
            opacity: 0.7;
            padding: 0;
            margin-left: 10px;
        }
        
        .notification-close:hover {
            opacity: 1;
        }
        
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        
        /* 修复悬浮样式问题 */
        .btn:hover {
            background-color: var(--accent-color) !important;
            color: #fff !important;
            transition: all 0.3s ease;
        }
        
        /* 改进表格样式 */
        .results table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
        }
        
        .results th, .results td {
            padding: 8px 12px;
            text-align: left;
            border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        }
        
        .results th {
            background-color: rgba(59, 130, 246, 0.1);
            font-weight: bold;
        }
        
        .results tr:hover {
            background-color: rgba(255, 255, 255, 0.05);
        }
    </style>
    <script>
    // 添加JavaScript函数用于关闭通知和自动隐藏
    document.addEventListener('DOMContentLoaded', function() {
        // 为所有关闭按钮添加事件监听器
        document.querySelectorAll('.close-btn').forEach(function(btn) {
            btn.addEventListener('click', function() {
                this.parentElement.style.display = 'none';
            });
        });
        
        // 自动隐藏flag通知
        setTimeout(function() {
            const flagNotification = document.getElementById('flag-notification');
            if (flagNotification) {
                flagNotification.style.display = 'block';
                setTimeout(function() {
                    const closeBtn = document.createElement('button');
                    closeBtn.className = 'close-btn';
                    closeBtn.innerHTML = '&times;';
                    closeBtn.addEventListener('click', function() {
                        flagNotification.style.display = 'none';
                    });
                    flagNotification.appendChild(closeBtn);
                }, 1000);
            }
        }, 500);
    });
    
    // 显示通知函数
    function showNotification(message, duration = 5000) {
        // 移除旧的通知
        const oldNotification = document.getElementById('dynamic-notification');
        if (oldNotification) {
            oldNotification.remove();
        }
        
        // 创建新通知
        const notification = document.createElement('div');
        notification.id = 'dynamic-notification';
        notification.className = 'notification';
        
        // 设置通知内容
        notification.innerHTML = `
            <div class="notification-content">${message}</div>
            <button class="notification-close">&times;</button>
        `;
        
        // 添加到页面
        document.body.appendChild(notification);
        
        // 添加关闭按钮事件
        notification.querySelector('.notification-close').addEventListener('click', function() {
            notification.classList.remove('show');
            setTimeout(() => {
                if (notification.parentNode === document.body) {
                    document.body.removeChild(notification);
                }
            }, 300);
        });
        
        // 显示通知
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        
        // 自动关闭
        if (duration) {
            setTimeout(() => {
                if (notification.parentNode === document.body) {
                    notification.classList.remove('show');
                    setTimeout(() => {
                        if (notification.parentNode === document.body) {
                            document.body.removeChild(notification);
                        }
                    }, 300);
                }
            }, duration);
        }
        
        return notification;
    }
    
    // 复制Flag到剪贴板
    function copyFlag(text) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        
        // 显示复制成功通知
        showNotification('<span style="color: var(--success-color);">✓</span> Flag已成功复制到剪贴板');
    }
    </script>
</head>
<body>
    <div class="container">
        <h1>SQL注入CTF挑战</h1>
        
        <!-- 移除旧的复制通知 -->
        
        <div class="nav" style="margin-bottom: 20px;">
            <a href="index.html">&larr; 返回靶机控制台</a>
        </div>
        
        <!-- 步骤导航 -->
        <div class="step-navigation">
            <?php foreach ([1,2,3] as $i): ?>
                <a href="?step=<?php echo $i; ?>" class="btn" style="<?php echo $i == $step ? 'background-color: #2563eb;' : 'background-color: #64748b;'; ?> flex: 1; margin: 0 5px; text-align: center;">第<?php echo $i; ?>步</a>
            <?php endforeach; ?>
        </div>
        
        <div class="card">
            <h2><?php echo $steps[$step]['title']; ?></h2>
            <p><?php echo $steps[$step]['desc']; ?></p>

            <div class="goal-box">
                <?php echo $steps[$step]['goal']; ?>
            </div>

            <?php if ($success && $step < 3): ?>
                <div class="success-message">
                    <button class="close-btn">&times;</button>
                    <h3>🎓 挑战成功！</h3>
                    <p>恭喜！你成功完成了本步骤的挑战。</p>
                    <a href="?step=<?php echo $step + 1; ?>" class="btn">继续下一步</a>
                </div>
            <?php endif; ?>

            <div class="search-form">
                <h3><?php echo $steps[$step]['form_label']; ?>查询</h3>
                <form method="get" action="index.php">
                    <input type="hidden" name="step" value="<?php echo $step; ?>">
                    <input type="text" name="input" placeholder="输入查询参数" value="<?php echo htmlspecialchars($input); ?>">
                    <button type="submit">执行查询</button>
                </form>
            </div>
        </div>

        <?php if ($query): ?>
            <div class="query">
                <h3>执行的SQL查询：</h3>
                <code><?php echo htmlspecialchars($query); ?></code>
            </div>
        <?php endif; ?>

        <?php if ($error): ?>
            <div class="error"><?php echo $error; ?></div>
        <?php endif; ?>

        <?php if (!empty($results)): ?>
            <div class="results">
                <h3>查询结果：</h3>
                <table>
                    <tr>
                        <?php foreach (array_keys($results[0]) as $key): ?>
                            <th><?php echo htmlspecialchars($key); ?></th>
                        <?php endforeach; ?>
                    </tr>
                    <?php foreach ($results as $row): ?>
                        <tr>
                            <?php foreach ($row as $value): ?>
                                <td><?php echo htmlspecialchars($value); ?></td>
                            <?php endforeach; ?>
                        </tr>
                    <?php endforeach; ?>
                </table>
            </div>
        <?php elseif (isset($_GET['input'])): ?>
            <div class="results">
                <p>没有找到匹配的记录。</p>
            </div>
        <?php endif; ?>

        <?php if ($success && $step == 3 && $flagFound): ?>
            <?php 
                $flagText = '';
                foreach ($results as $row) {
                    if (isset($row['email']) && strpos($row['email'], 'flag{') !== false) {
                        preg_match('/flag{[^}]+}/', $row['email'], $matches);
                        $flagText = $matches[0];
                        break;
                    }
                }
            ?>
            <div id="flag-notification" class="flag-container" style="display: none; font-size: 1em; border-width: 2px; box-shadow: 0 0 10px var(--accent-color); background-color: #1a1e2e; color: #22d3ee;">
                <h2 style="font-size:1.2em; color: #38bdf8;">🏁 恭喜你完成所有挑战！</h2>
                <p style='font-size:1em;color:#22d3ee;font-weight:bold;'>Flag: <code><?php echo $flagText; ?></code>
                    <button onclick="copyFlag('<?php echo $flagText; ?>')" style="background: #38bdf8; color: #1a1e2e; border: none; border-radius: 4px; padding: 2px 8px; margin-left: 10px; cursor: pointer;">
                        复制
                    </button>
                </p>
                <p style="font-size:1em; color:#38bdf8;">将此Flag提交到CTF平台以获得积分</p>
            </div>
        <?php endif; ?>

        <div class="hint">
            <h3>提示：</h3>
            <p><?php echo $steps[$step]['hint']; ?></p>
        </div>
        
        <div class="card">
            <h3>SQL注入技巧</h3>
            <p>SQL注入是一种代码注入技术，用于攻击数据驱动的应用程序。在CTF比赛中，了解以下技巧会很有帮助：</p>
            <ul>
                <li>使用 <code>'OR '1'='1</code> 可以获取所有记录</li>
                <li>使用 <code>--</code> 或 <code>#</code> 可以注释掉查询的后半部分</li>
                <li>查询 <code>information_schema</code> 可以获取数据库结构信息</li>
            </ul>
        </div>
    </div>
</body>
</html>
