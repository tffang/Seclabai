#!/usr/bin/env python3
"""
Parse a teaching DOCX into structured JSON that can be imported into the platform DB.

Output schema (simplified):
{
  "source_file": "...",
  "courses": [...],
  "experiments": [...]
}
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional

import docx


COURSE_RE = re.compile(r"^课程[一二三四五六七八九十百0-9]+[：:]\s*(.+)$")
MODULE_RE = re.compile(r"^模块[一二三四五六七八九十百0-9]+[：:]\s*(.+)$")
SECTION_RE = re.compile(r"^（[一二三四五六七八九十百0-9]+）\s*(.+)$")
DIFFICULTY_RE = re.compile(r"^难度\s*[：:]\s*(.+)$")
QUESTION_START_RE = re.compile(r"^问题\s*[0-9一二三四五六七八九十]+\s*[：:].*")
ANSWER_RE = re.compile(r"^(答案|参考答案)\s*[：:]\s*(.*)$")
POINT_RE = re.compile(r"[（(]\s*(\d+)\s*分\s*[)）]")


@dataclass
class Question:
    question_text: str
    answer: str
    score: int = 0


@dataclass
class Section:
    title: str
    lines: List[str] = field(default_factory=list)


@dataclass
class Module:
    title: str
    notes: List[str] = field(default_factory=list)
    sections: List[Section] = field(default_factory=list)
    difficulty_raw: str = ""
    score: int = 0


@dataclass
class Course:
    title: str
    notes: List[str] = field(default_factory=list)
    modules: List[Module] = field(default_factory=list)


def clean_text(raw: str) -> str:
    text = re.sub(r"\s+", " ", raw or "").strip()
    return text


def split_title(text: str) -> str:
    for sep in ("：", ":"):
        if sep in text:
            return text.split(sep, 1)[1].strip()
    return text.strip()


def normalize_difficulty(raw_value: str) -> str:
    value = (raw_value or "").strip()
    if not value:
        return "中等"
    match = re.search(r"([1-5])\s*/\s*5", value)
    if not match:
        return value
    level = int(match.group(1))
    if level <= 2:
        return "简单"
    if level <= 4:
        return "中等"
    return "困难"


def best_description(lines: List[str], max_lines: int = 3) -> str:
    if not lines:
        return ""
    blocked_prefixes = (
        "任务点",
        "问题",
        "答案",
        "参考答案",
        "类型",
        "难度",
        "A.",
        "B.",
        "C.",
        "D.",
    )
    picked: List[str] = []
    for line in lines:
        if not line:
            continue
        if any(line.startswith(prefix) for prefix in blocked_prefixes):
            continue
        picked.append(line)
        if len(picked) >= max_lines:
            break
    return " ".join(picked).strip()


def extract_questions(lines: List[str]) -> List[Question]:
    questions: List[Question] = []
    current_title: Optional[str] = None
    current_body: List[str] = []
    current_answer = ""

    def flush() -> None:
        nonlocal current_title, current_body, current_answer
        if not current_title:
            return
        question_text = "\n".join([current_title, *current_body]).strip()
        answer = current_answer.strip()
        if not answer:
            for line in current_body:
                if "本题为开放题" in line:
                    answer = line
                    break
        questions.append(Question(question_text=question_text, answer=answer))
        current_title = None
        current_body = []
        current_answer = ""

    for line in lines:
        if QUESTION_START_RE.match(line):
            flush()
            current_title = line
            continue

        if not current_title:
            continue

        answer_match = ANSWER_RE.match(line)
        if answer_match:
            current_answer = answer_match.group(2).strip() or answer_match.group(1)
            continue

        current_body.append(line)

    flush()
    return questions


def module_score(lines: List[str]) -> int:
    scores = [int(match.group(1)) for line in lines for match in POINT_RE.finditer(line)]
    if not scores:
        return 0
    return min(sum(scores), 100)


def parse_document(doc: docx.document.Document) -> List[Course]:
    courses: List[Course] = []

    current_course: Optional[Course] = None
    current_module: Optional[Module] = None
    current_section: Optional[Section] = None

    def ensure_course() -> Course:
        nonlocal current_course
        if current_course is None:
            current_course = Course(title="未分类课程")
            courses.append(current_course)
        return current_course

    def ensure_module() -> Module:
        nonlocal current_module
        course = ensure_course()
        if current_module is None:
            current_module = Module(title="默认模块")
            course.modules.append(current_module)
        return current_module

    def close_section() -> None:
        nonlocal current_section
        if current_section is None:
            return
        module = ensure_module()
        module.sections.append(current_section)
        current_section = None

    def close_module() -> None:
        nonlocal current_module
        if current_module is None:
            return
        close_section()
        current_module.score = module_score(current_module.notes + [line for s in current_module.sections for line in s.lines])
        current_module = None

    def close_course() -> None:
        nonlocal current_course
        if current_course is None:
            return
        close_module()
        current_course = None

    for para in doc.paragraphs:
        text = clean_text(para.text)
        if not text:
            continue

        course_match = COURSE_RE.match(text)
        module_match = MODULE_RE.match(text)
        section_match = SECTION_RE.match(text)

        if course_match:
            close_course()
            current_course = Course(title=course_match.group(1).strip())
            courses.append(current_course)
            continue

        if module_match:
            close_module()
            course = ensure_course()
            current_module = Module(title=module_match.group(1).strip())
            course.modules.append(current_module)
            continue

        if section_match:
            close_section()
            module = ensure_module()
            current_section = Section(title=section_match.group(1).strip())
            # Keep explicit marker in module notes for traceability
            module.notes.append(f"小节: {current_section.title}")
            continue

        difficulty_match = DIFFICULTY_RE.match(text)
        if difficulty_match and current_module is not None:
            current_module.difficulty_raw = difficulty_match.group(1).strip()

        if current_section is not None:
            current_section.lines.append(text)
        elif current_module is not None:
            current_module.notes.append(text)
        else:
            ensure_course().notes.append(text)

    close_course()
    return courses


def build_export(courses: List[Course], source_file: Path) -> dict:
    export_courses = []
    export_experiments = []

    for c_idx, course in enumerate(courses, start=1):
        course_desc = best_description(course.notes, max_lines=4)
        export_courses.append(
            {
                "title": course.title,
                "description": course_desc or f"{course.title}课程导入内容",
                "status": "published",
            }
        )

        for m_idx, module in enumerate(course.modules, start=1):
            section_steps = []
            all_question_lines: List[str] = list(module.notes)

            for s_idx, section in enumerate(module.sections, start=1):
                step_content = "\n".join(section.lines).strip()
                section_steps.append(
                    {
                        "title": section.title,
                        "content": step_content,
                        "sort_order": s_idx,
                    }
                )
                all_question_lines.extend(section.lines)

            questions = extract_questions(all_question_lines)
            if questions:
                per_question = max(1, int((module.score or 0) / len(questions))) if module.score else 0
                for q in questions:
                    q.score = per_question

            module_desc_lines = list(module.notes)
            for sec in module.sections:
                if sec.lines:
                    module_desc_lines.append(sec.lines[0])
            module_desc = best_description(module_desc_lines, max_lines=4)

            digest = hashlib.md5(f"{course.title}-{module.title}-{c_idx}-{m_idx}".encode("utf-8")).hexdigest()[:10]
            lab_key = f"doc-{c_idx:02d}-{m_idx:02d}-{digest}"

            export_experiments.append(
                {
                    "lab_key": lab_key,
                    "lab_status": "published",
                    "title": f"{course.title} - {module.title}",
                    "description": module_desc or f"{module.title}教学模块导入内容",
                    "difficulty": normalize_difficulty(module.difficulty_raw),
                    "score": module.score,
                    "course_title": course.title,
                    "steps": section_steps,
                    "questions": [
                        {
                            "question_text": q.question_text,
                            "answer": q.answer,
                            "score": q.score,
                        }
                        for q in questions
                    ],
                }
            )

    return {
        "source_file": str(source_file),
        "courses": export_courses,
        "experiments": export_experiments,
    }


def resolve_docx_path(single_docx: Optional[str], docx_dir: Optional[str]) -> Path:
    if single_docx:
        path = Path(single_docx).expanduser().resolve()
        if not path.exists():
            raise FileNotFoundError(f"DOCX文件不存在: {path}")
        return path

    if not docx_dir:
        raise ValueError("请提供 --docx 或 --docx-dir")

    directory = Path(docx_dir).expanduser().resolve()
    if not directory.exists():
        raise FileNotFoundError(f"DOCX目录不存在: {directory}")

    docx_files = sorted(directory.glob("*.docx"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not docx_files:
        raise FileNotFoundError(f"目录中未找到DOCX: {directory}")
    return docx_files[0]


def main() -> None:
    parser = argparse.ArgumentParser(description="Parse teaching DOCX into importable JSON.")
    parser.add_argument("--docx", help="single docx file path")
    parser.add_argument("--docx-dir", help="directory to auto-pick latest docx")
    parser.add_argument(
        "--output",
        default=str((Path(__file__).resolve().parent.parent / "data" / "teaching_doc_import.json")),
        help="output json file path",
    )
    args = parser.parse_args()

    docx_path = resolve_docx_path(args.docx, args.docx_dir)
    output_path = Path(args.output).expanduser().resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    document = docx.Document(str(docx_path))
    courses = parse_document(document)
    export = build_export(courses, docx_path)

    with output_path.open("w", encoding="utf-8") as fp:
        json.dump(export, fp, ensure_ascii=False, indent=2)

    print(f"[ok] source: {docx_path}")
    print(f"[ok] output: {output_path}")
    print(f"[ok] courses: {len(export['courses'])}")
    print(f"[ok] experiments: {len(export['experiments'])}")


if __name__ == "__main__":
    main()
