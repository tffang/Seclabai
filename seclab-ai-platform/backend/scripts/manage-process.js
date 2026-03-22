const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// 读取配置文件
const config = require('../config');
const port = config.server.port;

// 检查端口是否被占用
function checkPort() {
  try {
    const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf8' });
    const lines = output.trim().split('\n');
    if (lines.length > 0) {
      const pids = new Set();
      lines.forEach(line => {
        const match = line.match(/LISTENING\s+(\d+)$/);
        if (match) {
          pids.add(match[1]);
        }
      });
      return Array.from(pids);
    }
    return [];
  } catch (error) {
    return [];
  }
}

// 终止占用端口的进程
function killProcesses(pids) {
  if (pids.length === 0) {
    console.log(`端口 ${port} 未被占用`);
    return;
  }
  
  console.log(`终止占用端口 ${port} 的进程:`);
  pids.forEach(pid => {
    try {
      execSync(`taskkill /PID ${pid} /F`, { encoding: 'utf8' });
      console.log(`✅ 已终止 PID: ${pid}`);
    } catch (error) {
      console.log(`❌ 终止 PID: ${pid} 失败`);
    }
  });
}

// 主函数
function main() {
  const args = process.argv.slice(2);
  
  if (args.includes('--check') || args.includes('-c')) {
    const pids = checkPort();
    if (pids.length > 0) {
      console.log(`端口 ${port} 被以下进程占用: ${pids.join(', ')}`);
      process.exit(1);
    } else {
      console.log(`端口 ${port} 可用`);
      process.exit(0);
    }
  } else if (args.includes('--kill') || args.includes('-k')) {
    const pids = checkPort();
    killProcesses(pids);
  } else {
    console.log('使用说明:');
    console.log('  node scripts/manage-process.js --check | -c    检查端口是否被占用');
    console.log('  node scripts/manage-process.js --kill | -k     终止占用端口的进程');
  }
}

if (require.main === module) {
  main();
}

module.exports = { checkPort, killProcesses };