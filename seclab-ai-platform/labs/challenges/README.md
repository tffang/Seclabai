# Web 靶机目录规范（v1）

这个目录用于存放可批量导入的平台化实验靶机。每个题目一个文件夹，最少包含：

1. `challenge.json`：题目元数据（平台读取）
2. 容器运行文件：`Dockerfile` + `docker-compose.yml`（或后续扩展到 k8s）
3. 初始化文件：如 `init.sql`、`files/`、`uploads/`

## 字段约定

- `labKey`：全局唯一键，建议格式 `web-类型-编号`
- `status`：`active` 或 `draft`
- `entry`：前端打开实验时展示的入口信息
- `runtime`：容器启动规则（单人单实例、冷却时间、自动回收）
- `flags`：判题使用 Flag（后续可以切换成动态 flag）
- `hints`：引导步骤，导入后会写入实验步骤表

## 当前题目清单（15）

- `sqli-lab`（active）
- `csrf-lab`（active）
- `directory-traversal-lab`（active）
- `file-upload-lab`（active）
- `xss-lab`（active）
- `command-exec-lab`（active）
- `file-include-lab`（active）
- `xxe-lab`（active）
- `middleware-lab`（active）
- `component-lab`（active）
- `framework-lab`（active）
- `cms-lab`（active）
- `database-lab`（active）
- `dir-lab`（draft，当前缺少容器文件）
- `upload-lab`（draft，当前缺少题目内容）

> 说明：`draft` 题目默认不导入到实验库，补齐容器文件后再切换为 `active`。
