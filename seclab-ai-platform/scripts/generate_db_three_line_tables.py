import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt


DEFAULT_OUTPUT_PATH = Path("seclab-ai-platform/output/doc/db_three_line_tables.docx")


TABLES = [
    {
        "no": "表3-2",
        "title": "user 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "用户编号"],
            ["student_id", "varchar(20)", "not null", "唯一", "学号"],
            ["name", "varchar(50)", "not null", "", "姓名"],
            ["gender", "varchar(10)", "null", "", "性别"],
            ["major", "varchar(50)", "null", "", "专业"],
            ["password", "varchar(255)", "not null", "", "密码"],
            ["role", "varchar(20)", "not null", "默认值 student", "角色"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-3",
        "title": "course 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "课程编号"],
            ["title", "varchar(100)", "not null", "", "课程标题"],
            ["description", "text", "null", "", "课程描述"],
            ["status", "varchar(20)", "not null", "默认值 draft", "课程状态"],
            ["video_url", "varchar(255)", "null", "", "视频资源地址"],
            ["ppt_url", "varchar(255)", "null", "", "ppt 资源地址"],
            ["manual_url", "varchar(255)", "null", "", "实验手册地址"],
            ["teacher_id", "bigint", "null", "外键", "授课教师编号"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-4",
        "title": "experiment 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "实验编号"],
            ["lab_key", "varchar(64)", "null", "唯一", "实验标识"],
            ["lab_status", "varchar(20)", "not null", "默认值 manual", "实验状态"],
            ["title", "varchar(100)", "not null", "", "实验标题"],
            ["description", "text", "null", "", "实验描述"],
            ["difficulty", "varchar(20)", "null", "", "实验难度"],
            ["flag", "varchar(100)", "null", "", "实验 flag"],
            ["score", "int", "null", "默认值 0", "实验分值"],
            ["course_id", "bigint", "null", "外键", "所属课程编号"],
            ["docker_image", "varchar(255)", "null", "", "docker 镜像"],
            ["manifest_path", "varchar(255)", "null", "", "实验清单路径"],
            ["compose_path", "varchar(255)", "null", "", "编排文件路径"],
            ["entry_path", "varchar(255)", "null", "", "访问入口路径"],
            ["host_port", "int", "null", "", "宿主机端口"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-5",
        "title": "experiment_step 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "步骤编号"],
            ["experiment_id", "bigint", "not null", "外键", "实验编号"],
            ["title", "varchar(100)", "not null", "", "步骤标题"],
            ["content", "text", "null", "", "步骤内容"],
            ["sort_order", "int", "null", "默认值 0", "步骤顺序"],
        ],
    },
    {
        "no": "表3-6",
        "title": "question 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "题目编号"],
            ["experiment_id", "bigint", "not null", "外键", "实验编号"],
            ["question_text", "text", "null", "", "题目内容"],
            ["answer", "varchar(255)", "null", "", "标准答案"],
            ["score", "int", "null", "默认值 0", "题目分值"],
        ],
    },
    {
        "no": "表3-7",
        "title": "user_course_record 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "记录编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["course_id", "bigint", "not null", "外键", "课程编号"],
            ["progress", "int", "null", "默认值 0", "学习进度"],
            ["last_video_time", "int", "null", "默认值 0", "最近学习位置"],
            ["finish_status", "tinyint(1)", "null", "默认值 0", "完成状态"],
            ["update_time", "datetime", "not null", "自动更新时间", "更新时间"],
        ],
    },
    {
        "no": "表3-8",
        "title": "lab_instance 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "实例编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["experiment_id", "bigint", "not null", "外键", "实验编号"],
            ["container_id", "varchar(255)", "null", "", "容器编号"],
            ["container_ip", "varchar(255)", "null", "", "容器 ip"],
            ["status", "varchar(20)", "null", "", "实例状态"],
            ["start_time", "datetime", "not null", "默认当前时间", "启动时间"],
            ["stop_time", "datetime", "null", "", "停止时间"],
            ["update_time", "datetime", "not null", "自动更新时间", "更新时间"],
        ],
    },
    {
        "no": "表3-9",
        "title": "flag_submission 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "提交记录编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["experiment_id", "bigint", "not null", "外键", "实验编号"],
            ["submitted_flag", "varchar(255)", "null", "", "提交内容"],
            ["is_correct", "tinyint(1)", "null", "", "是否正确"],
            ["submit_time", "datetime", "not null", "默认当前时间", "提交时间"],
        ],
    },
    {
        "no": "表3-10",
        "title": "ai_chat_record 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "聊天记录编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["question", "text", "null", "", "提问内容"],
            ["answer", "text", "null", "", "回答内容"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-11",
        "title": "knowledge_document 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "文档编号"],
            ["title", "varchar(200)", "not null", "", "文档标题"],
            ["content", "text", "null", "", "文档内容"],
            ["source", "varchar(100)", "null", "", "文档来源"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-12",
        "title": "feedback 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "反馈编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["content", "text", "null", "", "反馈内容"],
            ["status", "varchar(20)", "null", "", "处理状态"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-13",
        "title": "achievement 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "成就编号"],
            ["name", "varchar(100)", "not null", "", "成就名称"],
            ["description", "text", "null", "", "成就描述"],
            ["icon", "varchar(255)", "null", "", "成就图标"],
        ],
    },
    {
        "no": "表3-14",
        "title": "user_achievement 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "记录编号"],
            ["user_id", "bigint", "not null", "外键", "用户编号"],
            ["achievement_id", "bigint", "not null", "外键", "成就编号"],
            ["unlock_time", "datetime", "not null", "默认当前时间", "解锁时间"],
        ],
    },
    {
        "no": "表3-15",
        "title": "post 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "帖子编号"],
            ["user_id", "bigint", "not null", "外键", "发帖用户编号"],
            ["title", "varchar(200)", "not null", "", "帖子标题"],
            ["content", "text", "null", "", "帖子内容"],
            ["like_count", "int", "null", "默认值 0", "点赞数"],
            ["comment_count", "int", "null", "默认值 0", "评论数"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-16",
        "title": "comment 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "评论编号"],
            ["post_id", "bigint", "not null", "外键", "帖子编号"],
            ["user_id", "bigint", "not null", "外键", "评论用户编号"],
            ["content", "text", "null", "", "评论内容"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
    {
        "no": "表3-17",
        "title": "post_like 表",
        "rows": [
            ["id", "bigint", "not null", "主键，自增", "点赞编号"],
            ["post_id", "bigint", "not null", "外键", "帖子编号"],
            ["user_id", "bigint", "not null", "外键", "点赞用户编号"],
            ["create_time", "datetime", "not null", "默认当前时间", "创建时间"],
        ],
    },
]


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


def set_mixed_font(run, size_pt=9, bold=False):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "SimSun")
    run.font.size = Pt(size_pt)
    run.bold = bold


def set_song_font(run, size_pt=9, bold=False):
    run.font.name = "SimSun"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "SimSun")
    run.font.size = Pt(size_pt)
    run.bold = bold


def add_body_paragraph(document, text):
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.first_line_indent = Cm(0.74)
    run = paragraph.add_run(text)
    set_mixed_font(run, size_pt=10.5, bold=False)


def set_doc_defaults(document):
    styles = document.styles
    normal = styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "SimSun")
    normal.font.size = Pt(10.5)

    section = document.sections[0]
    section.top_margin = Cm(2.54)
    section.bottom_margin = Cm(2.54)
    section.left_margin = Cm(3.18)
    section.right_margin = Cm(3.18)
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.start_type = WD_SECTION.NEW_PAGE


def build_document(output_path: Path):
    document = Document()
    set_doc_defaults(document)

    heading = document.add_paragraph()
    heading.alignment = WD_ALIGN_PARAGRAPH.LEFT
    heading_run = heading.add_run("3.4.3 物理结构设计")
    set_mixed_font(heading_run, size_pt=12, bold=True)

    add_body_paragraph(
        document,
        "根据前两节概念结构设计与逻辑结构设计结果，本文将系统核心实体映射为具体数据表，并采用三线表形式进行展示。",
    )

    headers = ["字段名", "类型", "空值", "约束条件", "备注"]
    widths = [Cm(4.0), Cm(3.0), Cm(2.0), Cm(4.0), Cm(5.0)]

    for table_info in TABLES:
        title = document.add_paragraph()
        title.alignment = WD_ALIGN_PARAGRAPH.CENTER
        title_run = title.add_run(f"{table_info['no']} {table_info['title']}")
        set_song_font(title_run, size_pt=9, bold=True)

        table = document.add_table(rows=1, cols=len(headers))
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        table.autofit = True

        header_cells = table.rows[0].cells
        for index, header in enumerate(headers):
            header_cells[index].width = widths[index]
            header_cells[index].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            paragraph = header_cells[index].paragraphs[0]
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            run = paragraph.add_run(header)
            set_mixed_font(run, size_pt=9, bold=False)

        for row_data in table_info["rows"]:
            row_cells = table.add_row().cells
            for index, value in enumerate(row_data):
                row_cells[index].width = widths[index]
                row_cells[index].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                paragraph = row_cells[index].paragraphs[0]
                paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
                run = paragraph.add_run(str(value).lower())
                set_mixed_font(run, size_pt=9, bold=False)

        set_table_three_line_borders(table)
        document.add_paragraph()

    output_path.parent.mkdir(parents=True, exist_ok=True)
    document.save(output_path)


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT_PATH
    build_document(target)
