#!/usr/bin/env python3
"""
AI Fabric Radar — Obsidian 笔记脱敏同步工具（升级版）
支持：
1. 默认仅同步 Frontmatter 含 `publish: true` 的笔记；加 `--include-all` 可同步指定子目录下的全部 `.md` 文件。
2. 完整解析 Obsidian 多行 YAML Frontmatter（含多行列表 `tags:`、`created`/`updated`、`title` 等）。
3. 自动执行合规脱敏：替换 Cisco SR Case 号、设备序列号、邮箱、以及本机 `/Users/<username>` 路径。
4. 按 `## ` 章节切分并保留原始 Markdown（子标题、加粗、表格、Callout、代码块），供前端富文本渲染。

用法:
  python3 scripts/sync_obsidian.py --vault "/Users/minhao/Documents/baiduwangpansync/TechVault/01-Notes/AI projects" --include-all --category "AI 实战项目 (Obsidian)"
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
NOTES_FILE = ROOT / "src" / "data" / "tacNotes.json"

REDACTION_RULES = [
    # Cisco TAC SR Numbers (e.g. 691234567)
    (re.compile(r"\b6[89]\d{7}\b"), "SR-REDACTED"),
    # Cisco Hardware Serial Numbers (SAL/FDO/FOC/FCH/JAE/FLM + 8 chars)
    (re.compile(r"\b(?:SAL|FDO|FOC|FCH|JAE|FLM)[A-Z0-9]{8}\b"), "SN-REDACTED"),
    # Email addresses
    (re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"), "engineer@example.com"),
    # macOS home directory path redaction
    (re.compile(r"/Users/[a-zA-Z0-9._-]+"), "~"),
]


def redact_sensitive(text: str) -> str:
    result = text
    for pattern, repl in REDACTION_RULES:
        result = pattern.sub(repl, result)
    return result


def parse_frontmatter(md_text: str) -> tuple[dict[str, Any], str]:
    if not md_text.startswith("---"):
        return {}, md_text
    parts = md_text.split("---", 2)
    if len(parts) < 3:
        return {}, md_text

    meta: dict[str, Any] = {}
    current_list_key: str | None = None

    for raw_line in parts[1].splitlines():
        line = raw_line.rstrip()
        if not line.strip():
            continue
        if re.match(r"^\s*-\s+", line) and current_list_key:
            item = re.sub(r"^\s*-\s+", "", line).strip().strip('"').strip("'")
            if item:
                meta.setdefault(current_list_key, []).append(item)
            continue

        if ":" in line:
            k, v = line.split(":", 1)
            key = k.strip().lower()
            val = v.strip().strip('"').strip("'")
            if not val:
                meta[key] = []
                current_list_key = key
            else:
                current_list_key = None
                if val.startswith("[") and val.endswith("]"):
                    meta[key] = [
                        x.strip().strip('"').strip("'")
                        for x in val[1:-1].split(",")
                        if x.strip()
                    ]
                else:
                    meta[key] = val

    return meta, parts[2].strip()


def extract_tldr(body: str) -> str:
    # Prefer Obsidian [!note] callout or first non-heading paragraph
    lines = [ln.strip() for ln in body.splitlines()]
    collected: list[str] = []
    for ln in lines:
        if not ln or ln.startswith("#") or ln == "---" or ln.startswith("> [!"):
            if collected:
                break
            continue
        cleaned = re.sub(r"^>\s*", "", ln)
        cleaned = re.sub(r"\*\*([^*]+)\*\*", r"\1", cleaned)
        cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
        collected.append(cleaned)
        if len(" ".join(collected)) >= 180:
            break
    tldr = " ".join(collected).strip()
    return tldr[:260] + ("..." if len(tldr) > 260 else "")


def split_sections(body: str) -> list[dict[str, str]]:
    # Remove top H1 title if it duplicates note title
    cleaned_body = re.sub(r"^#\s+[^\n]+\n*", "", body.strip(), count=1).strip()

    # Split on level-2 headings `## `
    chunks = re.split(r"(?m)^##\s+", cleaned_body)
    sections: list[dict[str, str]] = []

    for idx, chunk in enumerate(chunks):
        chunk = chunk.strip()
        if not chunk or chunk == "---":
            continue
        if idx == 0:
            # Intro block before first ## heading
            stripped = re.sub(r"^---\s*$", "", chunk, flags=re.MULTILINE).strip()
            if stripped:
                sections.append(
                    {
                        "heading": "导读与背景",
                        "body": redact_sensitive(stripped),
                    }
                )
        else:
            lines = chunk.splitlines()
            heading = redact_sensitive(lines[0].strip())
            content = "\n".join(lines[1:]).strip()
            content = re.sub(r"\n---\s*$", "", content).strip()
            sections.append(
                {
                    "heading": heading,
                    "body": redact_sensitive(content),
                }
            )

    return sections or [{"heading": "正文", "body": redact_sensitive(cleaned_body)}]


def make_note_id(md_file: Path) -> str:
    ascii_slug = re.sub(r"[^a-z0-9]+", "-", md_file.stem.lower()).strip("-")
    short_hash = hashlib.md5(md_file.stem.encode("utf-8")).hexdigest()[:6]
    if ascii_slug:
        return f"obs-{ascii_slug[:36]}-{short_hash}"
    return f"obs-note-{short_hash}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync sanitized Obsidian notes into tacNotes.json")
    parser.add_argument("--vault", required=True, help="Path to your Obsidian vault or subfolder")
    parser.add_argument(
        "--include-all",
        action="store_true",
        help="Sync all .md files inside --vault even without `publish: true` frontmatter",
    )
    parser.add_argument(
        "--category",
        default="",
        help="Default category override (e.g. 'AI 实战项目 (Obsidian)')",
    )
    args = parser.parse_args()

    vault_path = Path(args.vault).expanduser().resolve()
    if not vault_path.exists():
        print(f"[ERROR] Vault path does not exist: {vault_path}")
        return 1

    existing: list[dict[str, Any]] = []
    if NOTES_FILE.exists():
        existing = json.loads(NOTES_FILE.read_text(encoding="utf-8"))

    by_id = {n["id"]: n for n in existing}
    synced_titles: list[str] = []

    md_files = [vault_path] if vault_path.is_file() else sorted(vault_path.rglob("*.md"))

    for md_file in md_files:
        if any(part.startswith(".") for part in md_file.parts):
            continue
        raw_text = md_file.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(raw_text)

        publish_flag = str(meta.get("publish", "")).lower() == "true"
        if not args.include_all and not publish_flag:
            continue

        note_id = make_note_id(md_file)
        raw_tags = meta.get("tags", [])
        if isinstance(raw_tags, str):
            tags = [t.strip() for t in raw_tags.split(",") if t.strip()]
        else:
            tags = [str(t).strip() for t in raw_tags if str(t).strip()]
        if not tags:
            tags = ["Obsidian", "AI实战"]

        today = datetime.date.today().isoformat()
        date_val = str(meta.get("updated") or meta.get("date") or meta.get("created") or today)
        title = redact_sensitive(str(meta.get("title") or md_file.stem))
        category = str(meta.get("category") or args.category or "AI 实战项目 (Obsidian)")

        subtitle_parts: list[str] = []
        if meta.get("version"):
            subtitle_parts.append(f"版本 {meta['version']}")
        if meta.get("commits"):
            subtitle_parts.append(f"{meta['commits']} 次提交")
        if meta.get("loc"):
            subtitle_parts.append(f"{meta['loc']} 行代码")
        if meta.get("repo"):
            subtitle_parts.append(f"Repo: {meta['repo']}")
        default_sub = " · ".join(subtitle_parts) if subtitle_parts else "来自 Obsidian 实战知识库（已自动脱敏）"
        subtitle = redact_sensitive(str(meta.get("subtitle") or default_sub))

        tldr = redact_sensitive(str(meta.get("tldr") or extract_tldr(body)))

        by_id[note_id] = {
            "id": note_id,
            "date": date_val,
            "category": category,
            "sourceBadge": "Obsidian 脱敏同步 · 01-Notes/AI projects",
            "readMinutes": max(3, len(body) // 550),
            "difficulty": str(meta.get("difficulty") or "实战"),
            "title": title,
            "subtitle": subtitle,
            "tldr": tldr,
            "tags": tags[:8],
            "sections": split_sections(body),
        }
        synced_titles.append(title)

    merged = sorted(by_id.values(), key=lambda x: x.get("date", ""), reverse=True)
    NOTES_FILE.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Synced {len(synced_titles)} Obsidian note(s) into {NOTES_FILE}:")
    for t in synced_titles:
        print(f"  - {t}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
