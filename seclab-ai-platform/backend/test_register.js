const axios = require('axios');

async function testRegister() {
  try {
    // 测试注册请求
    const response = await axios.post('http://localhost:8080/api/auth/register', {
      studentId: '2023001',
      name: '测试学生',
      password: 'a123456',
      gender: '女'
    });
    
    console.log('注册成功:', response.data);
  } catch (error) {
    console.error('注册失败:', error.response ? error.response.data : error.message);
  }
}

testRegister();