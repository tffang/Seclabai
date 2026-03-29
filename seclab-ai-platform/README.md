# SecLab AI Platform

SecLab AI Platform 是一个面向网络安全教学与实验的智能化实验平台。本项目旨在结合 **AI 辅助学习、网络安全实验环境与实验管理系统**，为学生提供一个集 **学习、实验、评估与智能问答** 于一体的综合平台。

该项目目前处于开发阶段，作为毕业设计项目持续迭代。

---

# 项目目标

构建一个现代化的网络安全实验平台，提供以下能力：

* 网络安全实验课程管理
* 实验任务发布与管理
* 学生实验进度记录
* AI 实验助手与问答系统
* 实验报告记录与评估
* 实验数据管理
* 用户权限与角色管理

---

# 技术栈

## 后端

* Node.js
* Express.js
* MySQL
* RESTful API

## 前端

* Vue 3
* Vite
* Axios
* Element Plus
* Pinia (状态管理)
* Vue Router

## 其他技术

* Git + GitHub
* Docker（计划用于实验环境）

---

# 项目结构

```
seclab-ai-platform
│
├── backend
│   ├── server.js              # 后端主入口文件
│   ├── db-config.js           # 数据库配置
│   ├── db.js                  # 数据库连接管理
│   ├── package.json           # 后端依赖
│   └── node_modules           # 后端依赖安装目录
│
├── frontend
│   ├── src
│   │   ├── assets             # 静态资源
│   │   ├── components         # 公共组件
│   │   ├── pages              # 页面组件
│   │   │   ├── Access         # 登录注册页面
│   │   │   ├── Student        # 学生端页面
│   │   │   ├── Teacher        # 教师端页面
│   │   │   └── Admin          # 管理员端页面
│   │   ├── router             # 路由配置
│   │   ├── store              # 状态管理
│   │   ├── api                # API 接口
│   │   └── main.js            # 前端主入口文件
│   ├── index.html             # HTML 模板
│   ├── package.json           # 前端依赖
│   ├── vite.config.js         # Vite 配置
│   └── node_modules           # 前端依赖安装目录
│
└── README.md                  # 项目说明文档
```

---

# 核心功能

## 1. 用户与权限管理

* 学生、教师、管理员角色分离
* 用户注册、登录、登出功能
* 密码加密存储
* 基于角色的权限控制

## 2. 课程管理

* 课程列表展示
* 课程详情查看
* 课程视频播放

## 3. 学生管理

* 学生列表查询与分页
* 学生信息添加、编辑、删除
* 学生搜索与筛选功能

## 4. 实验管理

* 实验列表展示
* 实验详情查看

---

# 当前开发进度

* [x] 项目基础结构初始化
* [x] 后端 API 框架搭建
* [x] 前端项目框架搭建
* [x] 用户登录与权限管理系统
* [x] 学生端课程浏览功能
* [x] 学生端课程详情页面设计与优化
* [x] 视频播放器功能实现
* [x] 教师端学生管理功能
* [x] 数据库设计与实现
* [x] 个人资料编辑功能修复
* [x] 页脚设计与添加
* [x] 页面布局优化（容器内边距、卡片间距调整）
* [x] API 错误处理与数据格式优化
* [x] 个人主页功能模块调整
* [x] 日志系统实现（Winston）
* [x] 端口管理优化（自动清理占用端口）
* [x] 登录功能修复（字段名匹配）
* [x] 服务器优雅关闭机制
* [ ] AI 实验助手模块
* [ ] 实验环境管理模块
* [ ] 实验报告提交与评分系统

## 今日更新（2026-03-16）

### 1. 后端优化
- ✅ **端口管理**：实现自动检测并清理占用端口的进程，解决端口冲突问题
- ✅ **日志系统**：集成 Winston 日志框架，支持文件日志和控制台日志
- ✅ **优雅关闭**：增强服务器关闭机制，正确释放资源
- ✅ **登录修复**：解决登录API字段名不匹配问题
- ✅ **配置优化**：更新启动脚本，自动处理端口占用

### 2. 技术改进
- 端口从 8080 改为 8999，避免常用端口冲突
- 实现完整的错误处理和日志记录
- 优化服务器启动流程，增加端口检测和清理步骤
- 增强安全性，改进密码处理机制

### 3. 文件变更
- `backend/package.json`：添加端口管理脚本
- `backend/server.js`：集成端口清理和日志系统
- `backend/logger.js`：新增日志配置文件
- `backend/scripts/manage-process.js`：新增端口管理脚本
- `frontend/src/api/config.js`：更新API地址端口

---

# 未来计划

后续将逐步实现以下功能：

* AI 安全学习助手
* 实验报告提交与评分系统
* Docker 靶场环境管理
* 实验进度跟踪与统计
* 更多网络安全实验场景

---

# 运行说明

## 环境要求

* Node.js >= 14.0.0
* MySQL >= 5.7.0

## 后端启动

1. 进入 backend 目录
2. 安装依赖：
   ```bash
   npm install
   ```
3. 复制 `backend/.env.example` 为 `backend/.env` 并填写数据库/JWT配置
4. 启动后端服务（推荐，自动清理端口）：
   ```bash
   npm start  # 或 npm run dev
   ```
   或者直接启动：
   ```bash
   node server.js
   ```
5. 后端服务将运行在 http://localhost:8999

## 前端启动

1. 进入 frontend 目录
2. 安装依赖：
   ```bash
   npm install
   ```
3. 启动前端开发服务器：
   ```bash
   npm run dev
   ```
4. 前端服务将运行在 http://localhost:3000（或其他可用端口）

---

# 项目状态

当前版本：

```
v0.2 (Core Features Implemented)
```

项目正在持续开发中。

---

# One-Click Start (Windows)

From repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-seclab.ps1
```

Or double-click:

```text
start-seclab.bat
```

Details and stability rules:

- `seclab-ai-platform/ONE_CLICK_START.md`

---

# License

This project is for educational and research purposes.
