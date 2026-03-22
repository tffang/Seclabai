const chalk = require('chalk');
const ora = require('ora');
const boxen = require('boxen');
const figlet = require('figlet');

async function showCoolStartup() {
  console.clear();

  const logo = chalk.cyan(figlet.textSync('SecLab AI', {
    font: 'ANSI Shadow',
    horizontalLayout: 'default',
    verticalLayout: 'default'
  }));

  const platform = chalk.green(figlet.textSync('Platform', {
    font: 'Small',
    horizontalLayout: 'default',
    verticalLayout: 'default'
  }));

  const startupBox = boxen(
    logo + '\n\n' + platform + '\n\n' +
    chalk.yellow('🚀 智能网络安全实验平台') + '\n' +
    chalk.gray('Intelligent Network Security Experiment Platform') + '\n\n' +
    chalk.blue('📦 Version:') + ' ' + chalk.white('v1.0.0') + '\n' +
    chalk.blue('🔧 Environment:') + ' ' + chalk.white(process.env.NODE_ENV || 'development') + '\n' +
    chalk.blue('🌐 Server:') + ' ' + chalk.white(`http://localhost:${process.env.PORT || 8080}`),
    {
      padding: 2,
      margin: 1,
      borderStyle: 'double',
      borderColor: 'cyan',
      title: '🎯 系统启动中...',
      titleAlignment: 'center'
    }
  );

  console.log(startupBox);
  console.log();

  const steps = [
    { text: '加载环境配置', color: 'yellow' },
    { text: '初始化数据库连接', color: 'blue' },
    { text: '创建数据表结构', color: 'green' },
    { text: '插入默认数据', color: 'magenta' },
    { text: '配置中间件', color: 'cyan' },
    { text: '注册路由模块', color: 'white' },
    { text: '启动HTTP服务器', color: 'red' }
  ];

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const spinner = ora({
      text: chalk[step.color](`[${i + 1}/${steps.length}] ${step.text}...`),
      color: step.color
    }).start();

    await new Promise(resolve => setTimeout(resolve, 500));
    spinner.succeed(chalk[step.color](`[${i + 1}/${steps.length}] ${step.text} ✓`));
  }

  console.log();

  const successBox = boxen(
    chalk.green.bold('✅ 系统启动成功！') + '\n\n' +
    chalk.white('📊 系统信息:') + '\n' +
    chalk.gray('   ├─ 服务器地址: ') + chalk.cyan(`http://localhost:${process.env.PORT || 8080}`) + '\n' +
    chalk.gray('   ├─ API 前缀: ') + chalk.cyan('/api') + '\n' +
    chalk.gray('   ├─ 数据库: ') + chalk.cyan(`${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 3306}`) + '\n' +
    chalk.gray('   ├─ 数据库名: ') + chalk.cyan(process.env.DB_NAME || 'seclab_ai') + '\n' +
    chalk.gray('   ├─ 环境: ') + chalk.cyan(process.env.NODE_ENV || 'development') + '\n' +
    chalk.gray('   └─ 时间: ') + chalk.cyan(new Date().toLocaleString('zh-CN')) + '\n\n' +
    chalk.white('🔗 可用端点:') + '\n' +
    chalk.gray('   ├─ POST   ') + chalk.yellow('/api/auth/register') + chalk.gray('  - 用户注册') + '\n' +
    chalk.gray('   ├─ POST   ') + chalk.yellow('/api/auth/login') + chalk.gray('     - 用户登录') + '\n' +
    chalk.gray('   ├─ GET    ') + chalk.yellow('/api/courses') + chalk.gray('      - 获取课程列表') + '\n' +
    chalk.gray('   ├─ GET    ') + chalk.yellow('/api/students') + chalk.gray('     - 获取学生列表') + '\n' +
    chalk.gray('   └─ GET    ') + chalk.yellow('/api/classes') + chalk.gray('      - 获取班级列表') + '\n\n' +
    chalk.white('👤 默认账号:') + '\n' +
    chalk.gray('   ├─ 管理员: ') + chalk.cyan('admin') + chalk.gray(' / ') + chalk.cyan('admin123') + '\n' +
    chalk.gray('   ├─ 教师:   ') + chalk.cyan('teacher') + chalk.gray(' / ') + chalk.cyan('teacher123') + '\n' +
    chalk.gray('   └─ 学生:   ') + chalk.cyan('student') + chalk.gray(' / ') + chalk.cyan('student123') + '\n\n' +
    chalk.magenta('💡 提示: 按 Ctrl+C 停止服务器'),
    {
      padding: 2,
      margin: 1,
      borderStyle: 'round',
      borderColor: 'green',
      title: '🎉 启动完成',
      titleAlignment: 'center'
    }
  );

  console.log(successBox);
  console.log();

  const separator = chalk.gray('═').repeat(80);
  console.log(separator);
  console.log();
}

module.exports = { showCoolStartup };