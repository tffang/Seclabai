const mysql = require('mysql2/promise');

async function testDatabaseConnection() {
  // 直接使用配置（不依赖dotenv）
  const dbConfig = {
    host: '127.0.0.1',
    user: 'root',
    password: '1128',  // 这里写您的MySQL密码
    database: 'seclab_ai'
  };

  try {
    console.log('正在测试数据库连接...');
    console.log('配置信息：');
    console.log(`  主机: ${dbConfig.host}`);
    console.log(`  用户: ${dbConfig.user}`);
    console.log(`  数据库: ${dbConfig.database}`);
    console.log(`  密码: ${dbConfig.password ? '***' : '未设置'}`);
    console.log();

    const connection = await mysql.createConnection(dbConfig);
    console.log('✅ 数据库连接成功！');
    await connection.end();
  } catch (error) {
    console.error('❌ 数据库连接失败：');
    console.error('错误代码：', error.code);
    console.error('错误信息：', error.message);

    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('\n💡 提示：密码不正确，请检查密码是否正确');
    } else if (error.code === 'ECONNREFUSED') {
      console.log('\n💡 提示：MySQL服务未启动，请先启动MySQL服务');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      console.log('\n💡 提示：数据库seclab_ai不存在，请先创建数据库');
      console.log('执行SQL: CREATE DATABASE seclab_ai CHARACTER SET utf8mb4;');
    }
  }
}

testDatabaseConnection();
