# 教学文档导入说明

## 1) 将 DOCX 解析为结构化 JSON

```powershell
python scripts/parse-teaching-doc.py --docx "D:\Fun\xwechat_files\wxid_few89ke2xlsr22_259c\msg\file\2026-03\教学文档.docx"
```

默认输出：

```text
backend/data/teaching_doc_import.json
```

也可以指定目录自动选最新 DOCX：

```powershell
python scripts/parse-teaching-doc.py --docx-dir "D:\Fun\xwechat_files\wxid_few89ke2xlsr22_259c\msg\file\2026-03"
```

## 2) 先做 Dry Run 检查（不写库）

```powershell
node scripts/import-teaching-doc.js
```

## 3) 正式导入数据库

```powershell
node scripts/import-teaching-doc.js --apply
```

可选指定教师ID（用于课程 teacher_id）：

```powershell
node scripts/import-teaching-doc.js --apply --teacher-id=2
```

可选指定 JSON 文件：

```powershell
node scripts/import-teaching-doc.js --apply --json="E:\01毕业设计\Saclabai\seclab-ai-platform\backend\data\teaching_doc_import.json"
```

## 4) 导入结果

- 课程：写入 `course`（默认状态 draft）
- 模块：写入 `experiment`（默认 lab_status draft）
- 小节：写入 `experiment_step`
- 题目：写入 `question`
