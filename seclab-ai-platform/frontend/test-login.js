import axios from 'axios';

// 测试登录API
async function testLogin() {
  try {
    const response = await axios.post('http://localhost:8080/api/auth/login', {
      studentId: '2023001',
      password: 'a123456',
      role: 'student'
    }, {
      headers: {
        'Content-Type': 'application/json'
      }
    });

    console.log('登录成功:', response.data);
    return response.data;
  } catch (error) {
    console.error('登录失败:', error.response ? error.response.data : error.message);
    throw error;
  }
}

// 执行测试
testLogin().then(() => {
  console.log('测试完成');
}).catch(() => {
  console.log('测试失败');
});
