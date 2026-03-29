from copy import deepcopy
from pathlib import Path
import re

from docx import Document
from docx.oxml.ns import qn
from docx.shared import Pt


SOURCE_DOC = Path(
    r"E:\01毕业设计\初步文档\00毕业论文1.0\基于RAG的智能网络安全实验平台的设计与实现-2.0.docx"
)
OUTPUT_DOC = Path(
    r"E:\01毕业设计\Saclabai\seclab-ai-platform\output\doc\基于RAG的智能网络安全实验平台的设计与实现-2.0_参考文献标注版.docx"
)


def set_run_font(run, size=None, bold=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "宋体")
    if size is not None:
        run.font.size = size
    if bold is not None:
        run.bold = bold


def clear_paragraph(paragraph):
    p = paragraph._element
    for child in list(p):
        if child.tag != qn("w:pPr"):
            p.remove(child)


def set_paragraph_text(paragraph, text):
    sample_run = paragraph.runs[0] if paragraph.runs else None
    sample_size = sample_run.font.size if sample_run and sample_run.font.size else Pt(10.5)
    sample_bold = sample_run.bold if sample_run else None

    clear_paragraph(paragraph)
    run = paragraph.add_run(text)
    set_run_font(run, size=sample_size, bold=sample_bold)


def replace_fragment(paragraph, old, new):
    if old not in paragraph.text:
        raise ValueError(f"未找到待替换文本：{old}")
    set_paragraph_text(paragraph, paragraph.text.replace(old, new, 1))


def insert_citation(paragraph, citation):
    text = paragraph.text.strip()
    if not text or citation in text:
        return

    if re.search(r"[。！？；.]$", text):
        new_text = text[:-1] + citation + text[-1]
    else:
        new_text = text + citation

    set_paragraph_text(paragraph, new_text)


def copy_numbering(source_paragraph, target_paragraph):
    source_ppr = source_paragraph._p.get_or_add_pPr()
    source_numpr = source_ppr.numPr
    if source_numpr is None:
        raise ValueError("源段落不包含自动编号信息")

    target_ppr = target_paragraph._p.get_or_add_pPr()
    if target_ppr.numPr is not None:
        target_ppr.remove(target_ppr.numPr)
    target_ppr.append(deepcopy(source_numpr))


def remove_numbering(paragraph):
    ppr = paragraph._p.get_or_add_pPr()
    if ppr.numPr is not None:
        ppr.remove(ppr.numPr)


def find_reference_bounds(doc):
    ref_heading = None
    thanks_heading = None

    for i, para in enumerate(doc.paragraphs):
        text = para.text.strip()
        style_name = para.style.name if para.style else ""
        if "参考文献" in text and style_name == "Heading 1":
            ref_heading = i

    if ref_heading is None:
        raise ValueError("未找到参考文献标题")

    for i in range(ref_heading + 1, len(doc.paragraphs)):
        para = doc.paragraphs[i]
        text = para.text.strip()
        style_name = para.style.name if para.style else ""
        if text.startswith("致") and "谢" in text and style_name == "Heading 1":
            thanks_heading = i
            break

    if ref_heading is None or thanks_heading is None:
        raise ValueError("未找到参考文献或致谢部分")

    return ref_heading, thanks_heading


def build_references():
    return [
        "Vectara. Hallucination Leaderboard[EB/OL]. (2025-10-16)[2026-03-30]. https://github.com/vectara/hallucination-leaderboard.",
        "周云, 刘克斌, 苏辉, 等. 基于虚拟化的网络空间综合靶场建设研究[J]. 网络安全与数据治理, 2024, 43(08): 1-8.",
        "Andreolini M, Colacino G V, Colajanni M, et al. A Framework for the Evaluation of Trainee Performance in Cyber Range Exercises[J]. Mobile Networks and Applications, 2020, 25(1): 236-247.",
        "Lewis P, Perez E, Piktus A, et al. Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks[C]//Advances in Neural Information Processing Systems. 2020, 33: 9459-9474.",
        "Gao Y, Xiong Y, Gao X, et al. Retrieval-Augmented Generation for Large Language Models: A Survey[EB/OL]. (2023-12-17)[2026-03-30]. https://arxiv.org/abs/2312.10997.",
        "刘梦娟, 傅翀, 张翔. 计算机网络课程的实验教学改革与研究[J]. 实验科学与技术, 2024, 22(06): 90-97.",
        "Vue.js. Vue.js Documentation[EB/OL]. [2026-03-30]. https://vuejs.org/.",
        "Vite. Vite Documentation[EB/OL]. [2026-03-30]. https://vite.dev/guide/.",
        "Tilkov S, Vinoski S. Node.js: Using JavaScript to Build High-Performance Network Programs[J]. IEEE Internet Computing, 2010, 14(6): 80-83.",
        "Merkel D. Docker: Lightweight Linux Containers for Consistent Development and Deployment[J]. Linux Journal, 2014(239): 2.",
        "Docker Inc. Docker Compose Documentation[EB/OL]. [2026-03-30]. https://docs.docker.com/compose/.",
        "Oracle. MySQL 8.0 Reference Manual[EB/OL]. [2026-03-30]. https://dev.mysql.com/doc/refman/8.0/en/.",
    ]


def apply_reference_section(doc):
    ref_heading_idx, thanks_heading_idx = find_reference_bounds(doc)
    set_paragraph_text(doc.paragraphs[ref_heading_idx], "参考文献")

    refs = build_references()
    first_ref_idx = ref_heading_idx + 2
    available = thanks_heading_idx - first_ref_idx
    if len(refs) > available:
        for _ in range(len(refs) - available):
            doc.paragraphs[thanks_heading_idx].insert_paragraph_before("")
        ref_heading_idx, thanks_heading_idx = find_reference_bounds(doc)
        first_ref_idx = ref_heading_idx + 2

    source_number_para = None
    for idx in range(first_ref_idx, thanks_heading_idx):
        ppr = doc.paragraphs[idx]._p.get_or_add_pPr()
        if ppr.numPr is not None:
            source_number_para = doc.paragraphs[idx]
            break
    if source_number_para is None:
        raise ValueError("未找到可复用的参考文献自动编号段落")

    for offset, ref_text in enumerate(refs):
        paragraph = doc.paragraphs[first_ref_idx + offset]
        set_paragraph_text(paragraph, ref_text)
        copy_numbering(source_number_para, paragraph)

    for idx in range(first_ref_idx + len(refs), thanks_heading_idx):
        paragraph = doc.paragraphs[idx]
        clear_paragraph(paragraph)
        remove_numbering(paragraph)


def main():
    doc = Document(str(SOURCE_DOC))

    corrections = {
        112: [
            (
                "同时平台引入 WebSocket 技术，实现前后端之间的双向通信，使实验终端与对话系统能够保持低延迟同步，从而增强整体使用体验。",
                "同时，平台当前主要通过基于 HTTP 的 RESTful API 完成前后端数据交互，课程查询、实验详情加载、Flag 提交以及 AI 问答记录等功能均通过异步请求实现，从而在保证页面响应性的同时保持系统实现结构的清晰性。",
            )
        ],
        177: [
            (
                "利用 Redis 提供缓存支持，以提升高频数据访问性能；",
                "当前实现中未单独引入 Redis 等缓存中间件，系统主要依靠 MySQL 完成业务数据持久化，并结合文件上传目录管理课程视频、PPT、实验手册等资源文件；",
            )
        ],
        182: [
            (
                "在实验环境创建完成后，前端通过 WebSocket 等通信机制与后端建立连接，将容器内的实验环境映射至浏览器端。",
                "在实验环境创建完成后，后端会将实验实例对应的 target_url 返回给前端，前端再通过浏览器新窗口直接访问靶机环境。",
            )
        ],
        470: [
            (
                "在实现层面，平台采用前后端分离的微服务架构，通过 RESTful API 确保了各功能组件之间的高内聚与低耦合。",
                "在实现层面，平台采用前后端分离的分层架构，前端负责课程、实验、社区与 AI 助手等交互界面，后端以 Node.js + Express 作为统一业务中枢，并通过 RESTful API 完成业务编排与数据交互。",
            )
        ],
    }

    for index, replacements in corrections.items():
        for old, new in replacements:
            replace_fragment(doc.paragraphs[index], old, new)

    citations = {
        92: "[1]",
        96: "[2-3]",
        97: "[4-5]",
        101: "[6]",
        112: "[7-8]",
        113: "[9]",
        117: "[4-5]",
        123: "[10-11]",
        173: "[7-8]",
        174: "[9]",
        177: "[12]",
        215: "[4-5]",
        218: "[4-5]",
    }

    for index, citation in citations.items():
        insert_citation(doc.paragraphs[index], citation)

    apply_reference_section(doc)

    OUTPUT_DOC.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUTPUT_DOC))


if __name__ == "__main__":
    main()
