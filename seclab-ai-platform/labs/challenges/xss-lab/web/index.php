<?php
declare(strict_types=1);

const LAB_FLAG = 'flag{xss_master_2026}';

$dataDir = __DIR__ . '/data';
$messageFile = $dataDir . '/messages.json';

if (!is_dir($dataDir)) {
    mkdir($dataDir, 0775, true);
}

if (!file_exists($messageFile)) {
    file_put_contents($messageFile, json_encode([], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}

function loadMessages(string $messageFile): array
{
    $raw = file_get_contents($messageFile);
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function saveMessages(string $messageFile, array $messages): void
{
    file_put_contents($messageFile, json_encode($messages, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}

function looksLikeXss(string $value): bool
{
    return (bool) preg_match('/<\s*script|onerror\s*=|onload\s*=|javascript:|<\s*svg|<\s*iframe|<\s*img/i', $value);
}

$messages = loadMessages($messageFile);
$notice = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['post_message'])) {
    $nickname = trim((string) ($_POST['nickname'] ?? '匿名用户'));
    $content = trim((string) ($_POST['content'] ?? ''));

    if ($content === '') {
        $notice = '内容不能为空。';
    } else {
        $messages[] = [
            'nickname' => $nickname === '' ? '匿名用户' : $nickname,
            'content' => $content,
            'created_at' => date('Y-m-d H:i:s')
        ];
        saveMessages($messageFile, $messages);
        header('Location: /index.php?posted=1');
        exit;
    }
}

if (isset($_GET['posted']) && $_GET['posted'] === '1') {
    $notice = '留言已发布（未做任何过滤）。';
}

$reflectInput = (string) ($_GET['q'] ?? '');
$xssDetected = looksLikeXss($reflectInput);
foreach ($messages as $item) {
    if (looksLikeXss((string) ($item['content'] ?? ''))) {
        $xssDetected = true;
        break;
    }
}
?>
<!doctype html>
<html lang="zh-CN">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>XSS 漏洞靶场</title>
    <style>
        :root {
            --bg: #081226;
            --panel: #0b1a35;
            --line: #274a83;
            --primary: #67a8ff;
            --text: #e6eefc;
            --sub: #a8bfdf;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: "Microsoft YaHei", sans-serif;
            background: radial-gradient(circle at top right, #143b7a, var(--bg) 46%);
            color: var(--text);
        }
        .wrap {
            max-width: 1080px;
            margin: 32px auto;
            padding: 0 16px 28px;
        }
        .card {
            background: linear-gradient(180deg, rgba(11, 26, 53, 0.96), rgba(10, 23, 45, 0.96));
            border: 1px solid var(--line);
            border-radius: 14px;
            padding: 18px;
            margin-bottom: 14px;
        }
        h1 {
            margin: 0 0 10px;
            font-size: 28px;
            color: var(--primary);
        }
        h2 {
            margin: 0 0 10px;
            color: #cfe0ff;
            font-size: 22px;
        }
        p { margin: 6px 0; color: var(--sub); line-height: 1.7; }
        .tips {
            margin: 10px 0 0;
            padding-left: 20px;
            color: #cfe1ff;
            line-height: 1.8;
        }
        .row {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 14px;
        }
        .field {
            margin-bottom: 10px;
        }
        .field label {
            display: block;
            margin-bottom: 6px;
            color: #bfd2f1;
        }
        .field input, .field textarea {
            width: 100%;
            border: 1px solid #355a96;
            border-radius: 10px;
            background: #081a34;
            color: #e8f0ff;
            padding: 10px 12px;
            outline: none;
        }
        .field textarea {
            min-height: 120px;
            resize: vertical;
        }
        .btn {
            border: 0;
            border-radius: 10px;
            padding: 10px 14px;
            background: #3a84ff;
            color: #fff;
            cursor: pointer;
        }
        .btn:hover { background: #2a74ef; }
        .notice {
            margin-top: 10px;
            color: #8dd3ff;
        }
        .unsafe-box {
            margin-top: 10px;
            padding: 10px;
            border: 1px dashed #3f6ea7;
            border-radius: 10px;
            background: rgba(9, 30, 62, 0.72);
        }
        .message-item {
            border: 1px solid #345b94;
            border-radius: 10px;
            padding: 12px;
            margin-bottom: 10px;
            background: rgba(8, 25, 52, 0.76);
        }
        .meta {
            color: #92afd8;
            font-size: 12px;
            margin-bottom: 6px;
        }
        .flag-box {
            margin-top: 8px;
            border: 1px solid #35d39a;
            background: rgba(11, 84, 55, 0.26);
            border-radius: 10px;
            color: #7ef6bf;
            padding: 12px;
            font-weight: bold;
        }
        @media (max-width: 900px) {
            .row { grid-template-columns: 1fr; }
        }
    </style>
</head>
<body>
<div class="wrap">
    <section class="card">
        <h1>XSS 漏洞靶场（真实可触发版）</h1>
        <p>本实验同时包含反射型 XSS 与存储型 XSS。页面故意不做输出编码，便于观察脚本执行行为。</p>
        <ul class="tips">
            <li>反射型测试样例：<code>&lt;script&gt;alert('xss')&lt;/script&gt;</code></li>
            <li>存储型测试样例：<code>&lt;img src=x onerror=alert('stored')&gt;</code></li>
            <li>当系统检测到可执行脚本特征时，会显示本题 Flag。</li>
        </ul>
        <?php if ($xssDetected): ?>
            <div class="flag-box">攻击链已触发，获取 Flag：<?php echo LAB_FLAG; ?></div>
        <?php endif; ?>
    </section>

    <section class="row">
        <article class="card">
            <h2>1) 反射型 XSS</h2>
            <form method="get">
                <div class="field">
                    <label for="q">搜索关键词（原样回显）</label>
                    <input id="q" name="q" value="<?php echo htmlspecialchars($reflectInput, ENT_QUOTES, 'UTF-8'); ?>" placeholder="输入后会在下方未过滤回显">
                </div>
                <button class="btn" type="submit">执行搜索</button>
            </form>

            <?php if ($reflectInput !== ''): ?>
                <div class="unsafe-box">
                    <div>搜索结果（危险输出）：</div>
                    <div><?php echo $reflectInput; ?></div>
                </div>
            <?php endif; ?>
        </article>

        <article class="card">
            <h2>2) 存储型 XSS</h2>
            <form method="post">
                <div class="field">
                    <label for="nickname">昵称</label>
                    <input id="nickname" name="nickname" placeholder="昵称（可为空）">
                </div>
                <div class="field">
                    <label for="content">留言内容（危险：原样存储并原样渲染）</label>
                    <textarea id="content" name="content" placeholder="例如：<img src=x onerror=alert(1)>"></textarea>
                </div>
                <button class="btn" type="submit" name="post_message" value="1">发布留言</button>
                <?php if ($notice !== ''): ?>
                    <div class="notice"><?php echo htmlspecialchars($notice, ENT_QUOTES, 'UTF-8'); ?></div>
                <?php endif; ?>
            </form>
        </article>
    </section>

    <section class="card">
        <h2>留言墙（故意未过滤）</h2>
        <?php if (count($messages) === 0): ?>
            <p>暂无留言，先发一条测试脚本吧。</p>
        <?php else: ?>
            <?php foreach (array_reverse($messages) as $item): ?>
                <div class="message-item">
                    <div class="meta">
                        <?php echo htmlspecialchars((string) ($item['nickname'] ?? '匿名用户'), ENT_QUOTES, 'UTF-8'); ?>
                        · <?php echo htmlspecialchars((string) ($item['created_at'] ?? ''), ENT_QUOTES, 'UTF-8'); ?>
                    </div>
                    <div><?php echo (string) ($item['content'] ?? ''); ?></div>
                </div>
            <?php endforeach; ?>
        <?php endif; ?>
    </section>
</div>
</body>
</html>