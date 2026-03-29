from pathlib import Path

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt


OUTPUT_PATH = Path("seclab-ai-platform/output/doc/chapter5_test_analysis.docx")


USER_TEST_ROWS = [
    ["用户认证模块", "注册、登录、登录态校验", "用户能够正常完成注册与登录，并进入学生端页面", "符合预期测试结果"],
    ["课程学习模块", "课程列表、课程详情、课程资源查看、学习进度更新", "已发布课程能够正常显示，学习进度可记录", "符合预期测试结果"],
    ["实验中心模块", "查看实验详情、实验步骤、实验题目、提交 flag", "实验信息能够正常展示，flag 提交后能够返回判定结果", "符合预期测试结果"],
    ["靶机实训模块", "启动实验实例、查看运行实例、关闭实验实例", "靶机实例能够正常启动、访问与关闭", "符合预期测试结果"],
    ["社区互动模块", "发帖、评论、点赞、取消点赞", "社区交互功能能够正常使用，相关数据可同步更新", "符合预期测试结果"],
    ["ai 辅助模块", "提交问题、查看问答历史", "问题能够成功提交，历史记录能够正常读取", "符合预期测试结果"],
    ["反馈与成就模块", "提交反馈、查看反馈、查看个人成就、解锁成就", "反馈和成就相关功能能够正常运行", "符合预期测试结果"],
]

ADMIN_TEST_ROWS = [
    ["基本功能模块", "后台登录、角色访问控制", "教师和管理员能够正常登录，并进入对应管理页面", "符合预期测试结果"],
    ["课程管理模块", "新增课程、编辑课程、删除课程、修改课程状态", "课程信息能够正常维护，课程状态可正确控制学生可见性", "符合预期测试结果"],
    ["课程资源模块", "上传视频、ppt、实验手册", "课程资源能够成功上传并与课程建立关联", "符合预期测试结果"],
    ["学生管理模块", "查询、新增、编辑、删除学生信息", "学生数据能够正常维护和更新", "符合预期测试结果"],
    ["实验配置模块", "创建实验、配置步骤、配置题目、设置实验状态", "实验基础信息和实验流程能够正常维护", "符合预期测试结果"],
    ["反馈管理模块", "查看反馈列表、更新反馈状态", "管理端能够查看用户反馈并完成状态处理", "符合预期测试结果"],
    ["知识文档模块", "新增知识文档、查看知识文档", "文档能够正常写入和读取，为 ai 辅助提供数据基础", "符合预期测试结果"],
    ["成就管理模块", "配置成就、查看用户成就信息", "成就配置与用户成就记录能够正常维护", "符合预期测试结果"],
]

DEPLOY_TEST_ROWS = [
    ["实验资源导入", "导入实验清单与实验文档", "实验基础信息和实验步骤能够正确写入系统", "符合预期测试结果"],
    ["实例启动", "点击“开始做题”创建实验实例", "系统能够完成端口分配、实例创建并返回访问地址", "符合预期测试结果"],
    ["实例复用", "同一用户重复进入同一实验", "若已有运行实例，系统能够优先复用已有环境", "符合预期测试结果"],
    ["状态限制", "启动草稿实验、超出并发限制、处于冷却时间的实验", "系统能够拒绝启动并给出相应提示", "符合预期测试结果"],
    ["实例关闭", "手动关闭实验实例", "系统能够正常停止容器并更新实例状态", "符合预期测试结果"],
    ["自动回收", "超过运行时长的实验实例", "系统能够根据策略自动回收实验环境", "符合预期测试结果"],
    ["实验访问", "通过 target_url 进入实验环境", "用户能够正常访问实验环境并进行操作", "符合预期测试结果"],
]

PERF_TEST_ROWS = [
    ["登录与课程访问", "登录后访问课程列表和课程详情", "页面能够正常加载，无明显异常", "符合预期测试结果"],
    ["实验详情加载", "加载实验描述、步骤与题目", "实验数据能够正确返回并稳定展示", "符合预期测试结果"],
    ["靶机实例启动", "创建实验实例并返回访问地址", "启动流程稳定，实例信息可正确写入", "符合预期测试结果"],
    ["社区数据加载", "查询帖子、评论与活跃用户", "社区数据能够正常返回并完成展示", "符合预期测试结果"],
    ["ai 历史记录查询", "查询用户历史问答记录", "数据能够正常读取并展示", "符合预期测试结果"],
    ["前端构建验证", "执行生产环境构建", "系统能够成功完成构建并生成部署文件", "符合预期测试结果"],
]


def find_template() -> Path:
    search_root = Path.cwd().parent / "初步文档"
    candidates = sorted(search_root.rglob("*论文正文*注意事项.docx"))
    if not candidates:
        raise FileNotFoundError("未找到论文正文模板文件。")
    return candidates[0]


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


def set_song_font(run, size_pt=9, bold=False):
    run.font.name = "宋体"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
    run.font.size = Pt(size_pt)
    run.bold = bold


def apply_body_format(paragraph):
    paragraph.style = "Normal"
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.first_line_indent = Pt(21)
    paragraph.paragraph_format.line_spacing = 1.3


def add_body_paragraph(document: Document, text: str):
    paragraph = document.add_paragraph()
    apply_body_format(paragraph)
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=10.5, bold=False)
    return paragraph


def add_heading(document: Document, text: str, style_name: str):
    paragraph = document.add_paragraph(style=style_name)
    run = paragraph.add_run(text)
    return paragraph, run


def set_cell_border(cell, **kwargs):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_borders = tc_pr.first_child_found_in("w:tcBorders")
    if tc_borders is None:
        tc_borders = OxmlElement("w:tcBorders")
        tc_pr.append(tc_borders)

    for edge in ("left", "top", "right", "bottom"):
        edge_data = kwargs.get(edge)
        if not edge_data:
            continue
        tag = f"w:{edge}"
        element = tc_borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            tc_borders.append(element)
        for key, value in edge_data.items():
            element.set(qn(f"w:{key}"), str(value))


def set_table_three_line_borders(table):
    tbl = table._tbl
    tbl_pr = tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)

    border_map = {
        "top": {"val": "single", "sz": "12", "color": "000000"},
        "left": {"val": "nil"},
        "bottom": {"val": "single", "sz": "12", "color": "000000"},
        "right": {"val": "nil"},
        "insideH": {"val": "nil"},
        "insideV": {"val": "nil"},
    }
    for edge, attrs in border_map.items():
        tag = f"w:{edge}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        for key, value in attrs.items():
            element.set(qn(f"w:{key}"), value)

    for row_index, row in enumerate(table.rows):
        for cell in row.cells:
            if row_index == 0:
                set_cell_border(
                    cell,
                    top={"val": "nil"},
                    left={"val": "nil"},
                    right={"val": "nil"},
                    bottom={"val": "single", "sz": "8", "color": "000000"},
                )
            else:
                set_cell_border(
                    cell,
                    top={"val": "nil"},
                    left={"val": "nil"},
                    right={"val": "nil"},
                    bottom={"val": "nil"},
                )


def add_test_table(document: Document, table_no: str, table_title: str, rows):
    title_paragraph = document.add_paragraph()
    title_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title_run = title_paragraph.add_run(f"{table_no} {table_title}")
    set_song_font(title_run, size_pt=9, bold=True)

    headers = ["测试模块", "测试内容", "预期测试结果", "测试结果"]
    widths = [Cm(3.0), Cm(5.0), Cm(6.0), Cm(2.8)]

    table = document.add_table(rows=1, cols=4)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    for col, width in zip(table.columns, widths):
        for cell in col.cells:
            cell.width = width

    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.width = widths[index]
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        paragraph = cell.paragraphs[0]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = paragraph.add_run(header)
        set_mixed_font(run, size_pt=9, bold=False)

    for row_data in rows:
        row = table.add_row()
        for index, value in enumerate(row_data):
            cell = row.cells[index]
            cell.width = widths[index]
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            paragraph = cell.paragraphs[0]
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = paragraph.add_run(value)
            set_mixed_font(run, size_pt=9, bold=False)

    set_table_three_line_borders(table)
    document.add_paragraph()


def build_document():
    template_path = find_template()
    document = Document(template_path)
    clear_document_body(document)

    add_heading(document, "第五章 测试分析", "Heading 1")

    add_body_paragraph(
        document,
        "本章节主要对 SecLab 网络安全实验教学平台进行测试分析。测试内容包括功能测试和基础性能验证两个方面，重点围绕学生学习流程、教师管理流程以及容器化实验环境部署过程展开，用于验证系统功能的正确性、完整性与运行稳定性。",
    )

    add_heading(document, "5.1 测试环境", "Heading 2")
    add_body_paragraph(
        document,
        "本系统测试工作基于实际开发与运行环境开展。测试硬件环境为 x64 架构个人开发主机，处理器为 Intel 平台；操作系统为 Windows 10 家庭中文版 64 位；数据库采用 MySQL；浏览器采用 Google Chrome 146.0.7680.165。系统前端基于 Vue 3 与 Vite 实现，后端基于 Node.js 与 Express 实现，实验环境采用 Docker Compose 进行容器化部署。",
    )

    add_heading(document, "5.2 功能测试", "Heading 2")
    add_body_paragraph(
        document,
        "功能测试主要从用户端、管理端和实验部署三个方面展开，重点验证课程学习、实验训练、后台管理、靶机启动与回收等核心功能是否能够按照预期正常运行。",
    )

    add_heading(document, "5.2.1 用户端功能测试", "标题3")
    add_body_paragraph(
        document,
        "该测试主要针对学生端的登录认证、课程学习、实验操作、靶机实训、社区互动、AI 辅助及反馈等功能进行验证。测试结果表明，用户端主要功能均能够正常运行，能够支撑学生完成从课程学习到实验提交的完整操作流程。",
    )
    add_test_table(document, "表5-1", "用户端功能测试表", USER_TEST_ROWS)
    add_body_paragraph(
        document,
        "从测试结果来看，学生端功能链路较为完整。用户可以完成课程学习、实验进入、靶机启动、结果提交以及交流反馈等操作，能够满足网络安全实验教学的基本使用需求。",
    )

    add_heading(document, "5.2.2 管理端功能测试", "标题3")
    add_body_paragraph(
        document,
        "该测试主要针对教师和管理员端的课程管理、学生管理、实验配置、知识文档维护、反馈处理及成就管理等功能进行验证。测试结果表明，管理端能够完成教学资源维护与实验内容组织，并为学生端正常运行提供支撑。",
    )
    add_test_table(document, "表5-2", "管理端功能测试表", ADMIN_TEST_ROWS)
    add_body_paragraph(
        document,
        "总体来看，管理端已经具备课程维护、实验组织和教学管理等基本能力，能够满足平台当前阶段的教学使用需求。",
    )

    add_heading(document, "5.2.3 实验部署测试", "标题3")
    add_body_paragraph(
        document,
        "实验部署测试主要针对容器化靶机环境的创建、访问、关闭和回收过程进行验证，重点检查实验资源导入、实例启动、实例复用、运行限制以及自动回收等关键环节。",
    )
    add_test_table(document, "表5-3", "实验部署测试表", DEPLOY_TEST_ROWS)
    add_body_paragraph(
        document,
        "测试结果表明，本系统能够较稳定地完成实验环境的动态创建、访问与回收，具备在线实验部署和使用能力。",
    )

    add_heading(document, "5.3 基础性能验证", "Heading 2")
    add_body_paragraph(
        document,
        "考虑到本系统目前仍处于毕业设计实现阶段，尚未开展大规模并发压力测试，因此本章性能测试主要以基础运行验证为主，重点关注课程查询、实验详情加载、靶机实例启动、社区数据加载和前端构建等常见场景。",
    )
    add_test_table(document, "表5-4", "基础性能测试表", PERF_TEST_ROWS)
    add_body_paragraph(
        document,
        "综合功能测试与基础性能验证结果可以看出，SecLab 网络安全实验教学平台能够较稳定地支撑课程学习、实验训练、后台管理和靶机部署等主要业务流程，基本达到预期设计目标。当前性能测试仍以基础验证为主，后续可进一步结合自动化测试与压力测试工具，对系统在多用户教学场景下的稳定性进行更深入分析。",
    )

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    document.save(OUTPUT_PATH)


if __name__ == "__main__":
    build_document()
