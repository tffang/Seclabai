from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Pt


OUTPUT_PATH = Path("seclab-ai-platform/output/doc/chapter6_acknowledgement.docx")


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
    paragraph.add_run(text)
    return paragraph


def build_document():
    template_path = find_template()
    document = Document(template_path)
    clear_document_body(document)

    add_heading(document, "第六章 总结与展望", "Heading 1")

    add_heading(document, "6.1 工作总结", "Heading 2")
    add_body_paragraph(
        document,
        "本文围绕网络安全实验教学场景，设计并实现了一个集课程学习、实验训练、靶机实训、社区互动与智能辅助于一体的 SecLab 网络安全实验教学平台。系统以前后端分离架构为基础，前端采用 Vue 3 与 Vite 构建用户交互界面，后端采用 Node.js 与 Express 组织业务逻辑，并结合 MySQL 完成教学业务数据的统一管理，从而实现了课程、实验、学习记录、实验实例、问答记录等信息的结构化存储。"
    )
    add_body_paragraph(
        document,
        "在教学业务实现方面，本文完成了学生端和管理端两条核心业务链路的设计与实现。学生端支持用户注册登录、课程学习、实验详情查看、实验步骤引导、Flag 提交判定、社区互动以及反馈与成就管理等功能，能够较好支撑学生从理论学习到实验操作的完整过程。管理端支持课程维护、学生管理、实验配置、知识文档维护、反馈处理与成就配置等功能，能够满足教师与管理员在教学组织和资源管理方面的基本需求。"
    )
    add_body_paragraph(
        document,
        "在实验环境构建方面，本文基于 Docker Compose 实现了在线靶机环境的动态调度。系统能够根据实验配置完成实例创建、端口分配、访问地址返回、运行状态维护和环境回收，并结合并发限制、冷却时间和自动回收等机制提升实验环境的稳定性与可控性。该设计有效降低了学生本地搭建实验环境的复杂度，也提高了平台在网络安全实验教学中的可用性。"
    )
    add_body_paragraph(
        document,
        "在智能辅助方面，本文完成了 AI 聊天接口、聊天记录管理以及知识文档维护等基础能力建设，为后续接入检索增强生成技术奠定了数据基础。虽然当前版本的 AI 回复功能仍处于基础实现阶段，但系统已经形成了从知识文档维护到问答记录留存的基本链路，为后续智能问答优化和教学辅助能力增强提供了扩展空间。"
    )
    add_body_paragraph(
        document,
        "通过系统测试可以看出，平台在课程学习、实验操作、靶机部署和后台管理等主要功能上均能够稳定运行，基本达到了毕业设计预期目标。总体而言，本文完成了一个面向网络安全实验教学场景的综合性平台实现，并在容器化实验环境和智能辅助教学结合方面进行了有益探索。"
    )

    add_heading(document, "6.2 展望", "Heading 2")
    add_body_paragraph(
        document,
        "尽管本文已经完成系统的主要功能实现，但从实际应用和后续优化角度来看，仍有进一步完善的空间。首先，在 AI 辅助能力方面，当前系统已经完成问答接口、知识文档管理和聊天记录存储，但完整的 RAG 检索增强链路尚未正式接入。后续可引入向量数据库、文本分块与嵌入模型，对实验手册、漏洞知识和教学文档进行语义索引，从而提高回答内容的针对性与准确性，减少通用化回答带来的指导偏差。"
    )
    add_body_paragraph(
        document,
        "其次，在实验管理与教学运营方面，当前系统虽然已经具备实验配置与课程资源管理能力，但教师端部分管理页面仍有进一步优化空间。后续可继续完善实验配置页面的一体化程度，增强实验发布、步骤配置和题目管理的可视化体验，并结合学习记录、实验提交和社区互动数据，提供更加细致的教学分析能力。"
    )
    add_body_paragraph(
        document,
        "再次，在系统性能与稳定性方面，本文当前测试主要以功能验证和基础运行验证为主，尚未开展多用户并发场景下的系统级压力测试。未来可以结合自动化测试和压力测试工具，对课程访问、实验实例启动、数据库访问与容器调度等核心环节开展更深入的性能评估，以提升平台在真实教学环境中的可靠性。"
    )
    add_body_paragraph(
        document,
        "最后，在用户体验方面，后续还可围绕 AI 助手的流式交互、实验过程中的阶段性提示、知识推荐以及移动端访问适配等方向继续优化，使系统在保持教学严谨性的同时，具备更好的交互友好性和实际推广价值。"
    )

    add_heading(document, "致  谢", "Heading 1")
    add_body_paragraph(
        document,
        "本论文及毕业设计工作的完成，离不开许多老师、同学和家人的帮助与支持。在课题选题、系统实现和论文撰写的整个过程中，我得到了来自学院和指导教师的悉心指导。老师们在研究思路、技术实现和论文规范等方面给予了我耐心的帮助，使我能够逐步完成本次毕业设计工作。在此，谨向所有给予我指导和帮助的老师表示衷心的感谢。"
    )
    add_body_paragraph(
        document,
        "同时，也要感谢在项目开发和测试过程中给予我帮助的同学和朋友。大家在系统使用、问题讨论和功能改进建议等方面提供了许多宝贵意见，使本系统能够不断完善。正是这些交流与协作，让我在毕业设计过程中不仅提高了工程实现能力，也加深了对相关专业知识的理解。"
    )
    add_body_paragraph(
        document,
        "此外，还要感谢家人在学习和生活上的支持与鼓励。正是他们的理解与陪伴，使我能够以更加稳定的状态投入到毕业设计和论文写作之中。"
    )
    add_body_paragraph(
        document,
        "毕业设计的完成既是对大学阶段学习成果的一次总结，也是新的起点。未来我将继续保持认真严谨的学习态度，不断提升专业能力，以实际行动回应老师、同学和家人给予的关心与帮助。"
    )

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    document.save(OUTPUT_PATH)


if __name__ == "__main__":
    build_document()
