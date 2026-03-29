from pathlib import Path
from typing import List, Tuple

from docx import Document
from docx.enum.text import WD_COLOR_INDEX
from docx.oxml.ns import qn
from docx.shared import Pt


SOURCE_PATH = Path(r"E:\01毕业设计\初步文档\00毕业论文1.0\基于RAG的智能网络安全实验平台的设计与实现-2.0.docx")
OUTPUT_PATH = Path(r"E:\01毕业设计\Saclabai\seclab-ai-platform\output\doc\基于RAG的智能网络安全实验平台的设计与实现-2.0_高亮修订版.docx")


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


def rebuild_paragraph(paragraph, parts: List[Tuple[str, bool]]):
    sample_run = paragraph.runs[0] if paragraph.runs else None
    sample_size = sample_run.font.size if sample_run and sample_run.font.size else Pt(10.5)
    sample_bold = sample_run.bold if sample_run else False

    clear_paragraph(paragraph)
    for text, highlighted in parts:
        run = paragraph.add_run(text)
        set_run_font(run, size=sample_size, bold=sample_bold)
        if highlighted:
            run.font.highlight_color = WD_COLOR_INDEX.YELLOW


def build_parts(full_text: str, replacements: List[Tuple[str, str]]) -> List[Tuple[str, bool]]:
    parts: List[Tuple[str, bool]] = [(full_text, False)]

    for old, new in replacements:
        next_parts: List[Tuple[str, bool]] = []
        replaced = False
        for text, highlighted in parts:
            if highlighted or old not in text or replaced:
                next_parts.append((text, highlighted))
                continue

            start = text.index(old)
            before = text[:start]
            after = text[start + len(old):]
            if before:
                next_parts.append((before, False))
            next_parts.append((new, True))
            if after:
                next_parts.append((after, False))
            replaced = True

        if not replaced:
            raise ValueError(f"未找到待替换文本：{old}")
        parts = next_parts

    return parts


def apply_revision(paragraph, replacements: List[Tuple[str, str]]):
    original = paragraph.text
    parts = build_parts(original, replacements)
    rebuild_paragraph(paragraph, parts)


def main():
    doc = Document(str(SOURCE_PATH))

    revisions = {
        112: [
            (
                "同时平台引入 WebSocket 技术，实现前后端之间的双向通信，使实验终端与对话系统能够保持低延迟同步，从而增强整体使用体验。",
                "同时，平台当前主要通过基于 HTTP 的 RESTful API 完成前后端数据交互，课程查询、实验详情加载、Flag 提交以及 AI 问答记录等功能均通过异步请求实现，从而在保证页面响应性的同时保持系统实现结构的清晰性。"
            )
        ],
        177: [
            (
                "利用 Redis 提供缓存支持，以提升高频数据访问性能；",
                "当前实现中未单独引入 Redis 等缓存中间件，系统主要依靠 MySQL 完成业务数据持久化，并结合文件上传目录管理课程视频、PPT、实验手册等资源文件；"
            )
        ],
        182: [
            (
                "在实验环境创建完成后，前端通过 WebSocket 等通信机制与后端建立连接，将容器内的实验环境映射至浏览器端。",
                "在实验环境创建完成后，后端会将实验实例对应的 target_url 返回给前端，前端再通过浏览器新窗口直接访问靶机环境。"
            )
        ],
        470: [
            (
                "在实现层面，平台采用前后端分离的微服务架构，通过 RESTful API 确保了各功能组件之间的高内聚与低耦合。",
                "在实现层面，平台采用前后端分离的分层架构，前端负责课程、实验、社区与 AI 助手等交互界面，后端以 Node.js + Express 作为统一业务中枢，并通过 RESTful API 完成业务编排与数据交互。"
            )
        ]
    }

    for index, replacements in revisions.items():
        apply_revision(doc.paragraphs[index], replacements)

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUTPUT_PATH))


if __name__ == "__main__":
    main()
