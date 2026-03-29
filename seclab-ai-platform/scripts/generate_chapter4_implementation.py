from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Pt


SOURCE_DOC = Path(r"E:\01毕业设计\初步文档\00毕业论文1.0\第四章 系统实现.docx")
MEDIA_DIR = Path(r"E:\01毕业设计\Saclabai\tmp\docs\ch4_media")
OUTPUT_PATH = Path(r"E:\01毕业设计\Saclabai\seclab-ai-platform\output\doc\chapter4_system_implementation.docx")


def clear_document_body(document: Document) -> None:
    body = document._element.body
    for child in list(body):
        if child.tag != qn("w:sectPr"):
            body.remove(child)


def set_mixed_font(run, size_pt=10.5, bold=False):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
    run.font.size = Pt(size_pt)
    run.bold = bold


def apply_body_format(paragraph):
    paragraph.style = "Normal"
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.first_line_indent = Pt(21)
    paragraph.paragraph_format.line_spacing = 1.3


def add_heading(document: Document, text: str, level: int = 1):
    paragraph = document.add_paragraph(style=f"Heading {level}")
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=14 if level == 1 else 12, bold=True)
    return paragraph


def add_subheading(document: Document, text: str):
    paragraph = document.add_paragraph()
    paragraph.style = "Normal"
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.first_line_indent = Pt(0)
    paragraph.paragraph_format.line_spacing = 1.3
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=10.5, bold=True)
    return paragraph


def add_item_title(document: Document, text: str):
    paragraph = document.add_paragraph()
    paragraph.style = "Normal"
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.first_line_indent = Pt(0)
    paragraph.paragraph_format.line_spacing = 1.3
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=10.5, bold=True)
    return paragraph


def add_body_paragraph(document: Document, text: str):
    paragraph = document.add_paragraph()
    apply_body_format(paragraph)
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=10.5, bold=False)
    return paragraph


def add_figure(document: Document, image_name: str, caption: str, width_cm: float):
    image_path = MEDIA_DIR / image_name

    if not image_path.exists():
        placeholder = document.add_paragraph()
        placeholder.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = placeholder.add_run(f"[图片缺失：{caption}]")
        set_mixed_font(run, size_pt=10.5, bold=False)
        return

    image_paragraph = document.add_paragraph()
    image_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    image_paragraph.add_run().add_picture(str(image_path), width=Cm(width_cm))

    caption_paragraph = document.add_paragraph()
    caption_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption_run = caption_paragraph.add_run(caption)
    set_mixed_font(caption_run, size_pt=10.5, bold=False)


def build_document():
    document = Document(str(SOURCE_DOC))
    clear_document_body(document)

    add_heading(document, "第四章 基于 RAG 的智能网络安全实验平台的实现", level=1)
    add_body_paragraph(
        document,
        "本章在前述系统设计基础上，结合平台实际界面、前端页面组件与后端接口实现，对系统主要功能模块的落地过程进行说明。本系统采用 Vue 3 + Vite 构建用户交互界面，Node.js + Express 负责业务编排与数据处理，MySQL 完成课程、实验、实例与学习记录等信息存储，Docker Compose 负责在线靶机环境调度。按照使用对象划分，系统实现主要分为用户端功能模块与管理端功能模块两部分。"
    )

    add_heading(document, "4.1 用户端功能模块的实现", level=2)

    add_subheading(document, "4.1.1 基本功能模块的实现")
    add_body_paragraph(
        document,
        "用户端基本功能主要包括平台首页访问、账号注册与登录、角色识别、个人信息查询以及资料修改等内容。系统在界面层面采用统一的深色视觉风格，在业务层面通过 JWT 登录态和路由权限控制保证不同角色的访问边界。"
    )

    add_item_title(document, "（1）平台首页与登录注册")
    add_body_paragraph(
        document,
        "用户输入平台网址后，首先进入平台首页。首页以平台简介、课程体系和主要功能亮点为核心内容，并在顶部提供登录与注册入口，用于引导新用户完成首次访问和账号创建。平台首页如图4-1所示。"
    )
    add_figure(document, "image1.jpeg", "图4-1 平台首页", 9.5)
    add_body_paragraph(
        document,
        "用户点击注册按钮后进入注册页面。该页面要求用户填写学号、姓名、专业、性别、密码和确认密码等信息，前端通过 Element Plus 表单规则完成必填项、长度范围和两次密码一致性校验，然后调用 useUserStore.register 方法向 /api/auth/register 接口发送请求。后端在 auth.js 中校验 studentId、name 和 password 等必填字段，检测学号是否已存在，并使用 bcrypt 对密码进行散列处理后写入 user 表，从而保证账号信息的安全性。注册界面如图4-2所示。"
    )
    add_figure(document, "image2.png", "图4-2 注册界面", 15.8)
    add_body_paragraph(
        document,
        "注册成功后，系统自动跳转至登录页面。登录页面支持“用户名或学号 + 密码”的方式进行认证，前端通过 useUserStore.login 调用 /api/auth/login 接口；后端根据学号或姓名查询用户信息，完成密码比对后生成 JWT，并将用户角色信息一并返回。前端随后把 token、userInfo 和 isLoggedIn 持久化到本地存储，再由路由守卫根据 requiresAuth 与 role 元信息完成权限校验和角色分流，从而实现学生、教师和管理员的统一认证。登录界面如图4-3所示。"
    )
    add_figure(document, "image3.png", "图4-3 登录界面", 15.8)

    add_item_title(document, "（2）登录后首页与信息查询")
    add_body_paragraph(
        document,
        "用户登录后，系统会依据账号角色自动跳转至对应首页。以学生端为例，登录成功后默认进入学生首页，页面通过功能卡片形式集中提供课程学习、实验训练和社区交流等入口，便于用户快速进入后续学习流程。学生首页如图4-4所示。"
    )
    add_figure(document, "image4.png", "图4-4 学生首页", 15.8)
    add_body_paragraph(
        document,
        "在信息查询方面，用户可通过个人中心查看当前账号的基础资料、个人发帖和学习记录。页面加载时会调用 fetchCurrentUser 获取当前用户信息，同时请求社区接口和学习记录接口加载“我的帖子”和“我的学习记录”，并结合成就区域形成综合展示界面。这一设计使个人中心既承担资料展示功能，也承担学习轨迹回顾功能。个人中心界面如图4-5所示。"
    )
    add_figure(document, "image12.png", "图4-5 个人中心界面", 15.8)

    add_item_title(document, "（3）个人资料修改")
    add_body_paragraph(
        document,
        "用户点击“编辑资料”按钮后，系统弹出资料编辑对话框，允许修改学号、姓名、性别、专业等基础字段，并支持在同一窗口内完成密码修改。前端保存时先调用 /api/user/me 更新用户资料，若用户填写了密码字段，则继续调用 /api/user/change-password 接口修改密码；后端会对学号唯一性和原密码正确性进行校验，并使用 bcrypt 对新密码重新进行散列存储。此外，系统还预留了 /api/user/upload-avatar 头像上传接口，以满足后续个性化资料扩展需求。编辑资料界面如图4-6所示。"
    )
    add_figure(document, "image13.png", "图4-6 编辑资料界面", 15.8)

    add_subheading(document, "4.1.2 课程学习与实验交互模块的实现")
    add_body_paragraph(
        document,
        "课程学习与实验交互是用户端的核心实现部分，其目标是把课程资源浏览、实验说明阅读、靶机启动与结果提交串联为连续的学习闭环。该部分同时体现了前端页面组织能力和后端实验编排能力。"
    )

    add_item_title(document, "（1）课程浏览与资源学习")
    add_body_paragraph(
        document,
        "课程列表页面采用卡片式布局展示已发布课程的封面、标题、简介、教师信息以及视频、PPT、手册等资源标签。页面初始化时调用 listCourses 接口读取课程数据，后端在 /api/courses 中根据当前角色进行过滤，学生仅能看到状态为 published 的课程，从而保证教学内容在正式发布前不会提前暴露。课程列表界面如图4-7所示。"
    )
    add_figure(document, "image5.png", "图4-7 课程列表界面", 15.8)
    add_body_paragraph(
        document,
        "当用户进入课程详情页后，系统会并行加载课程基础信息与关联实验数据，并在页面中分别展示课程视频、PPT、实验手册以及关联实验列表。课程资源部分支持视频在线播放和附件下载，关联实验部分则通过按钮直接跳转到对应实验页面，从而实现“先学理论，再做实验”的教学链路。课程详情界面如图4-8所示。"
    )
    add_figure(document, "image7.png", "图4-8 课程详情界面", 15.8)

    add_item_title(document, "（2）实验列表与实验详情")
    add_body_paragraph(
        document,
        "实验列表页面分别从 /api/experiments 和 /api/experiments/my/progress 两个接口读取实验基础信息与个人进度信息，并在前端合并展示。页面根据已完成、进行中和未开始三种状态生成统计卡片，同时配合难度标签、进度条和最近提交时间帮助用户判断当前学习状态。实验列表界面如图4-9所示。"
    )
    add_figure(document, "image8.png", "图4-9 实验列表界面", 15.8)
    add_body_paragraph(
        document,
        "进入实验详情页后，系统首先加载实验标题、描述、步骤、题目以及个人提交记录，并将页面组织为左右两栏。左侧用于显示实验步骤和题目列表，右侧则集成靶机环境、Flag 输入框与提交记录。通过这种布局，用户能够在同一页面内完成阅读提示、启动环境和提交结果等操作，减少频繁页面跳转。实验详情界面如图4-10所示。"
    )
    add_figure(document, "image9.png", "图4-10 实验详情与靶机交互界面", 15.8)

    add_item_title(document, "（3）靶机启动、访问与关闭")
    add_body_paragraph(
        document,
        "在靶机交互方面，用户点击“开始做题”后，前端调用 labApi.createInstance 请求 /api/labs/instances 接口。后端在 labs.js 中首先校验实验是否存在，并判断当前实验是否为草稿状态、用户是否已存在同实验运行实例、是否超过并发上限以及是否处于冷却时间。校验通过后，系统调用 lab-runtime.js 中的 startLabRuntime 方法，通过 docker compose up -d --build --remove-orphans 启动实验环境，并依据 manifest_path、compose_path、entry_path 和 host_port 等配置生成可访问的 target_url。"
    )
    add_body_paragraph(
        document,
        "对于已经运行的实例，系统支持直接复用已有环境；对于已完成操作的实例，用户可点击“关闭当前实验”按钮调用 /api/labs/instances/:id/status 接口停止环境。后端在关闭时执行 docker compose down -v --remove-orphans，并更新 lab_instance 表中的状态与停止时间。同时，系统还支持超时自动回收机制，以保证实验资源能够被稳定、可控地使用。"
    )

    add_item_title(document, "（4）Flag 提交与结果记录")
    add_body_paragraph(
        document,
        "实验结果提交通过 /api/experiments/:id/submit-flag 接口完成。用户输入 Flag 后，后端读取实验配置中的标准 Flag 进行比对，并将提交内容、正确性和提交时间写入 flag_submission 表。若验证成功，系统返回对应分值；若验证失败，则提示用户继续尝试。与此同时，实验列表页面与个人学习统计也会基于提交记录同步更新用户的完成状态，由此实现了从“读取实验说明”到“启动靶机实操”再到“提交结果记录”的完整实验交互闭环。"
    )

    add_subheading(document, "4.1.3 社区互动与智能辅助模块的实现")
    add_body_paragraph(
        document,
        "为增强学习过程中的交流协作能力，并为实验过程中可能出现的问题提供辅助支持，系统在用户端实现了社区互动模块与 AI 助手模块。两者分别承担同伴讨论和智能答疑两类任务。"
    )

    add_item_title(document, "（1）社区讨论与发帖交互")
    add_body_paragraph(
        document,
        "社区模块主要用于承载实验心得、题解交流和同伴互助。社区首页以帖子流方式展示讨论内容，页面右侧同时提供积分、个人信息和活跃用户统计；用户可以在顶部进行分类切换与关键词搜索，也可以通过“发起讨论”按钮展开发帖表单。社区讨论界面如图4-11所示。"
    )
    add_figure(document, "image10.png", "图4-11 社区讨论界面", 15.8)
    add_body_paragraph(
        document,
        "发帖表单支持“讨论”和“题解”两类帖子类型，用户填写标题和正文后，前端通过 communityApi.createPost 调用 /api/community/posts 接口提交数据，后端完成写库后帖子会立即回显到社区列表中。除发帖外，系统还支持评论、点赞、取消点赞和帖子删除等操作，对应接口分别组织在 /comments 和 /like 等子路由下。帖子发布界面如图4-12所示。"
    )
    add_figure(document, "image11.png", "图4-12 帖子发布界面", 15.8)
    add_body_paragraph(
        document,
        "在帖子详情部分，系统通过弹窗方式展示帖子正文、评论列表和评论输入框，使用户能够在不离开社区主页面的情况下完成阅读与互动。后端同时提供“我的统计”和“活跃用户”接口，用于在社区侧边栏展示曝光量、帖子数量、点赞数及活跃用户排行，从而增强社区参与感和学习粘性。"
    )

    add_item_title(document, "（2）AI 智能辅助")
    add_body_paragraph(
        document,
        "AI 助手模块为用户提供统一的智能问答入口。当前前端页面已经实现快捷提问、聊天记录区域、设置面板和消息滚动渲染等交互能力，用户可以从导航栏直接进入 AI 助手页面进行问题输入。就后端而言，系统已经提供 /api/ai/chat 和 /api/ai/history 接口，并将用户问题与回答内容写入 ai_chat_record 表，以支持问答历史追踪。"
    )
    add_body_paragraph(
        document,
        "需要说明的是，当前版本的 AI 页面仍以界面交互原型和基础记录能力为主，前端回复内容主要采用模拟方式展示，而知识文档维护接口 /api/knowledge-documents 已经为后续接入真正的 RAG 检索增强链路预留了数据基础。因此，该模块在现阶段主要完成了智能辅助界面与数据链路的搭建，而更完整的语义检索与增强生成能力将在后续版本中持续完善。"
    )

    add_heading(document, "4.2 管理端功能模块的实现", level=2)
    add_body_paragraph(
        document,
        "管理端面向教师和管理员，用于完成课程资源组织、实验内容配置和教学管理。结合当前实现情况，管理端部分页面已经接入真实接口，另有部分页面仍处于持续完善阶段，因此本节从“已落地管理能力”和“已实现配置能力”两个角度对其进行说明。"
    )

    add_subheading(document, "4.2.1 基本功能模块的实现")
    add_item_title(document, "（1）后台登录与角色分流")
    add_body_paragraph(
        document,
        "系统管理端与用户端共用统一登录入口。登录成功后，前端路由守卫会依据用户角色自动跳转至教师端或管理员端首页，并限制未授权角色访问相关管理页面。通过这一机制，系统避免了重复维护多套认证逻辑，同时也简化了多角色访问控制实现。"
    )

    add_item_title(document, "（2）课程管理与资源发布")
    add_body_paragraph(
        document,
        "在课程管理方面，管理员端 CourseManage 页面已经完成与真实接口的联动。页面提供课程查询、新建、编辑、删除、发布/下线以及资源上传等功能，管理者可在表格中直接查看课程标题、简介、状态、资源上传情况、教师信息与创建时间。前端通过 createCourse、updateCourse、setCourseStatus 等方法调用 /api/courses 相关接口，后端则在 courses.js 中完成课程数据写入与状态维护。"
    )
    add_body_paragraph(
        document,
        "课程资源上传同样在该页面完成。管理员可分别上传视频、PPT 和实验手册，前端通过 multipart/form-data 调用 /api/courses/:id/upload-video、/upload-ppt 和 /upload-manual 接口，后端使用 multer 将文件保存到上传目录，并把访问地址写回课程记录。课程发布后，学生端课程列表会自动显示对应内容，从而实现管理端与用户端之间的数据联动。"
    )

    add_item_title(document, "（3）学生管理与班级统计")
    add_body_paragraph(
        document,
        "在学生管理方面，教师端页面已实现与学生管理接口的对接。页面支持按姓名或学号查询学生列表，并提供新增、编辑和删除等基础操作；后端通过 /api/students 对 user 表中 role = student 的记录进行统一维护，实现学生账号的集中管理。"
    )
    add_body_paragraph(
        document,
        "班级管理方面，系统当前未单独设计独立班级表，而是由 /api/classes 接口根据学生学号前缀动态聚合班级信息。该处理方式虽然结构较为简洁，但已经能够满足当前阶段的班级统计与展示需求，同时也为后续扩展独立班级实体保留了实现空间。"
    )

    add_subheading(document, "4.2.2 课程与实验配置模块的实现")
    add_item_title(document, "（1）实验基础信息与步骤题目配置")
    add_body_paragraph(
        document,
        "实验配置的核心数据结构已经在后端实现。experiments.js 提供实验新增、更新、删除、步骤管理、题目管理以及 Flag 提交等接口，支持维护 lab_key、lab_status、title、description、difficulty、score、flag、course_id 等基础字段，同时也支持 manifest_path、compose_path、entry_path 和 host_port 等运行参数配置。"
    )
    add_body_paragraph(
        document,
        "其中，实验步骤通过 /api/experiments/:id/steps 接口维护，实验题目通过 /api/experiments/:id/questions 接口维护。这样一来，实验说明、步骤提示、题目内容与运行环境参数都能够围绕同一实验对象统一组织，为学生端实验详情页的完整展示提供数据来源。"
    )

    add_item_title(document, "（2）实验清单导入与靶机参数配置")
    add_body_paragraph(
        document,
        "除手工配置外，系统还提供实验清单导入能力。import-lab-challenges.js 脚本会扫描 labs/challenges 目录下的 challenge.json 文件，读取实验标识、标题、状态、难度、分值、标准 Flag 以及 Compose 编排文件路径，并将这些信息写入 experiment 表。同时，脚本会把提示信息批量导入 experiment_step 表，用于快速生成实验步骤。"
    )
    add_body_paragraph(
        document,
        "import-teaching-doc.js 则面向教学文档导入场景，可将 JSON 形式的课程、实验、步骤和题目批量写入数据库，实现从教学内容到实验配置的快速初始化。通过“后台配置 + 清单导入”两种方式结合，平台能够更高效地完成实验资源上架和靶机参数维护。"
    )

    add_item_title(document, "（3）知识文档维护与 AI 数据准备")
    add_body_paragraph(
        document,
        "在智能辅助相关配置方面，教师与管理员可通过知识文档接口维护知识条目。后端 knowledge-documents.js 提供文档新增和查询能力，用于存储实验手册、教学提示和知识摘要等内容。虽然当前 AI 页面尚未完全接入真实的语义检索流程，但知识文档与聊天记录两类数据已经形成相对完整的数据基础，为后续接入 Embedding、向量检索和增强生成奠定了实现条件。"
    )

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    document.save(str(OUTPUT_PATH))


if __name__ == "__main__":
    build_document()
