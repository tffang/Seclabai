const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..', '..');
const challengesRoot = path.join(projectRoot, 'labs', 'challenges');

const defaultDockerfile = `FROM php:8.2-apache

COPY ./web/ /var/www/html/
RUN chown -R www-data:www-data /var/www/html \\
  && chmod -R 755 /var/www/html

EXPOSE 80
CMD ["apache2-foreground"]
`;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeFileIfMissing(filePath, content) {
  if (fs.existsSync(filePath)) {
    return false;
  }
  fs.writeFileSync(filePath, content, 'utf8');
  return true;
}

function renderCompose(hostPort) {
  return `version: "3.8"

services:
  web:
    build: .
    ports:
      - "${hostPort}:80"
`;
}

function renderIndexPhp(title, description, hints) {
  const hintHtml = hints.map((hint) => `<li>${hint}</li>`).join('\n');

  return `<?php
$title = '${title.replace(/'/g, "\\'")}';
$description = '${description.replace(/'/g, "\\'")}';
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
        ${hintHtml}
      </ul>
    </div>
    <p>当前为平台模板版本，后续会升级为完整实战靶场逻辑。</p>
  </div>
</body>
</html>
`;
}

const challengeDefs = [
  {
    slug: 'xss-lab',
    labKey: 'web-xss-001',
    title: 'XSS 漏洞',
    vulnerabilityType: 'xss',
    difficulty: 'easy',
    score: 100,
    hostPort: 8101,
    description: '学习反射型与存储型 XSS 的触发条件、利用方式与安全修复思路。',
    hints: ['从输入回显点开始排查可控参数', '尝试事件属性与脚本标签组合', '对比过滤前后响应差异']
  },
  {
    slug: 'command-exec-lab',
    labKey: 'web-command-exec-001',
    title: '命令执行漏洞',
    vulnerabilityType: 'command-execution',
    difficulty: 'medium',
    score: 130,
    hostPort: 8102,
    description: '学习系统命令拼接导致的 RCE 风险，掌握输入限制与命令隔离方案。',
    hints: ['关注系统工具调用参数的拼接逻辑', '测试分隔符与管道符', '验证执行回显与权限边界']
  },
  {
    slug: 'file-include-lab',
    labKey: 'web-file-include-001',
    title: '文件包含漏洞',
    vulnerabilityType: 'file-include',
    difficulty: 'medium',
    score: 120,
    hostPort: 8103,
    description: '学习本地/远程文件包含漏洞利用路径，掌握白名单与路径规范化防护。',
    hints: ['检查 include/require 的输入来源', '尝试目录穿越拼接路径', '观察包装器与协议处理差异']
  },
  {
    slug: 'xxe-lab',
    labKey: 'web-xxe-001',
    title: 'XXE 漏洞',
    vulnerabilityType: 'xxe',
    difficulty: 'medium',
    score: 130,
    hostPort: 8104,
    description: '学习 XML 外部实体注入的触发场景、敏感文件读取方式与禁用策略。',
    hints: ['确认是否启用外部实体解析', '构造包含 DTD 的 payload', '关注报错信息中的实体展开结果']
  },
  {
    slug: 'middleware-lab',
    labKey: 'web-middleware-001',
    title: '中间件漏洞',
    vulnerabilityType: 'middleware',
    difficulty: 'hard',
    score: 150,
    hostPort: 8105,
    description: '学习常见中间件配置暴露与默认路径问题，建立最小暴露面防护策略。',
    hints: ['从默认管理端点开始探测', '关注版本信息与公开组件清单', '验证未授权访问路径']
  },
  {
    slug: 'component-lab',
    labKey: 'web-component-001',
    title: '组件漏洞',
    vulnerabilityType: 'component',
    difficulty: 'hard',
    score: 150,
    hostPort: 8106,
    description: '学习第三方组件历史漏洞利用链与补丁验证方法，提升依赖治理能力。',
    hints: ['识别组件版本并比对已知漏洞', '构建最小化复现请求', '验证补丁前后行为差异']
  },
  {
    slug: 'framework-lab',
    labKey: 'web-framework-001',
    title: '框架漏洞',
    vulnerabilityType: 'framework',
    difficulty: 'hard',
    score: 150,
    hostPort: 8107,
    description: '学习 Web 框架路由、模板与序列化相关漏洞的排查与防护。',
    hints: ['关注路由参数与模板渲染入口', '检查调试模式与错误回显', '结合框架版本核对漏洞公告']
  },
  {
    slug: 'cms-lab',
    labKey: 'web-cms-001',
    title: 'CMS 漏洞',
    vulnerabilityType: 'cms',
    difficulty: 'hard',
    score: 160,
    hostPort: 8108,
    description: '学习 CMS 插件与后台接口风险，覆盖弱口令、文件管理与权限绕过等问题。',
    hints: ['先识别 CMS 指纹与插件信息', '检查默认后台与弱口令策略', '关注上传、模板编辑与插件执行点']
  },
  {
    slug: 'database-lab',
    labKey: 'web-database-001',
    title: '数据库漏洞',
    vulnerabilityType: 'database',
    difficulty: 'hard',
    score: 160,
    hostPort: 8109,
    description: '学习数据库配置不当、权限过大与审计缺失导致的数据风险治理。',
    hints: ['检查数据库连接账号权限', '评估敏感操作是否审计', '验证备份与恢复链路安全']
  }
];

function buildChallengeJson(def) {
  return {
    version: '1.0',
    labKey: def.labKey,
    slug: def.slug,
    status: 'active',
    title: def.title,
    category: 'web',
    vulnerabilityType: def.vulnerabilityType,
    difficulty: def.difficulty,
    score: def.score,
    description: def.description,
    entry: {
      type: 'web',
      service: 'web',
      urlPath: '/index.php',
      hostPort: def.hostPort,
      containerPort: 80
    },
    runtime: {
      type: 'docker-compose',
      composeFile: 'docker-compose.yml',
      workingDir: '.',
      maxConcurrentPerUser: 1,
      cooldownSeconds: 120,
      autoStopMinutes: 60
    },
    flags: [
      {
        value: `flag{${def.vulnerabilityType}_master_2026}`,
        caseSensitive: true
      }
    ],
    hints: def.hints,
    tags: ['web', def.vulnerabilityType, 'ctf']
  };
}

function main() {
  ensureDir(challengesRoot);
  let createdCount = 0;

  for (const def of challengeDefs) {
    const challengeDir = path.join(challengesRoot, def.slug);
    const webDir = path.join(challengeDir, 'web');
    ensureDir(webDir);

    const changed = [
      writeFileIfMissing(path.join(challengeDir, 'Dockerfile'), defaultDockerfile),
      writeFileIfMissing(path.join(challengeDir, 'docker-compose.yml'), renderCompose(def.hostPort)),
      writeFileIfMissing(path.join(webDir, 'index.php'), renderIndexPhp(def.title, def.description, def.hints))
    ];

    const challengeJsonPath = path.join(challengeDir, 'challenge.json');
    if (!fs.existsSync(challengeJsonPath)) {
      fs.writeFileSync(challengeJsonPath, JSON.stringify(buildChallengeJson(def), null, 2), 'utf8');
      createdCount += 1;
    }

    if (changed.some(Boolean)) {
      writeFileIfMissing(
        path.join(challengeDir, 'README.md'),
        `# ${def.title}\n\n该目录由脚手架自动生成，后续可在 web/ 中补充完整题目逻辑。\n`
      );
    }
  }

  console.log(`Scaffold 完成：新增 challenge.json ${createdCount} 个。`);
}

main();

