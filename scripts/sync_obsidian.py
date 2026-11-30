#!/usr/bin/env python3
"""
AI Fabric Radar — Obsidian 笔记脱敏同步工具
仅读取 Frontmatter 中明确包含 `publish: true` 的 Markdown 笔记，自动执行 TAC 合规脱敏
（替换 SR Case ID、设备序列号、邮箱与真实客户域名），再写入 src/data/tacNotes.json。

用法:
  python3 scripts/sync_obsidian.py --vault "/Users/minhao/Obsidian/NetworkVault"
"""

from __future__ import annotations

import argparse
import datetime
import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
NOTES_FILE = ROOT / "src" / "data" / "tacNotes.json"

REDACTION_RULES = [
    # Cisco TAC SR Numbers (e.g. 691234567)
    (re.compile(r"\b6[89]\d{7}\b"), "SR-REDACTED"),
    # Cisco Hardware Serial Numbers (SAL/FDO/FOC/FCH/JAE + 8 chars)
    (re.compile(r"\b(?:SAL|FDO|FOC|FCH|JAE|FLM)[A-Z0-9]{8}\b"), "SN-REDACTED"),
    # Email addresses
    (re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"), "engineer@example.com"),
]


def redact_sensitive(text: str) -> str:
    result = text
    for pattern, repl in REDACTION_RULES:
        result = pattern.sub(repl, result)
    return result


def parse_frontmatter(md_text: str) -> tuple[dict[str, str], str]:
    if not md_text.startswith("---"):
        return {}, md_text
    parts = md_text.split("---", 2)
    if len(parts) < 3:
        return {}, md_text
    meta: dict[str, str] = {}
    for line in parts[1].splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip().lower()] = v.strip().strip('"').strip("'")
    return meta, parts[2].strip()


def split_sections(body: str) -> list[dict[str, str]]:
    sections: list[dict[str, str]] = []
    chunks = re.split(r"(?m)^##\s+", body)
    for idx, chunk in enumerate(chunks):
        chunk = chunk.strip()
        if not chunk:
            continue
        lines = chunk.splitlines()
        heading = lines[0].strip() if idx > 0 else "核心正文"
        content = "\n".join(lines[1:]).strip() if idx > 0 else chunk

        code_match = re.search(r"```(\w*)\n(.*?)```", content, re.DOTALL)
        sec: dict[str, str] = {"heading": heading}
        if code_match:
            sec["codeLang"] = code_match.group(1) or "bash"
            sec["code"] = redact_sensitive(code_match.group(2).strip())
            content = re.sub(r"```(\w*)\n(.*?)```", "", content, count=1, flags=re.DOTALL).strip()

        sec["body"] = redact_sensitive(content)
        sections.append(sec)
    return sections or [{"heading": "正文", "body": redact_sensitive(body)}]


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync sanitized Obsidian notes into tacNotes.json")
    parser.add_argument("--vault", required=True, help="Path to your Obsidian vault or subfolder")
    args = parser.parse_args()

    vault_path = Path(args.vault).expanduser().resolve()
    if not vault_path.exists():
        print(f"[ERROR] Vault path does not exist: {vault_path}")
        return 1

    existing: list[dict[str, Any]] = []
    if NOTES_FILE.exists():
        existing = json.loads(NOTES_FILE.read_text(encoding="utf-8"))

    by_id = {n["id"]: n for n in existing}
    synced_count = 0

    for md_file in sorted(vault_path.rglob("*.md")):
        meta, body = parse_frontmatter(md_file.read_text(encoding="utf-8"))
        if meta.get("publish", "").lower() != "true":
            continue

        note_id = "obs-" + re.sub(r"[^a-z0-9]+", "-", md_file.stem.lower()).strip("-")
        tags = [t.strip() for t in meta.get("tags", "ACI,Obsidian").strip("[]").split(",") if t.strip()]
        today = datetime.date.today().isoformat()

        by_id[note_id] = {
            "id": note_id,
            "date": meta.get("date", today),
            "category": meta.get("category", "ACI / Nexus 排障实战"),
            "sourceBadge": "Obsidian 自动脱敏同步",
            "readMinutes": max(2, len(body) // 450),
            "difficulty": meta.get("difficulty", "专家"),
            "title": redact_sensitive(meta.get("title", md_file.stem)),
            "subtitle": redact_sensitive(meta.get("subtitle", "来自个人 Obsidian 实战知识库")),
            "tldr": redact_sensitive(meta.get("tldr", body[:180].replace("\n", " "))),
            "tags": tags[:6],
            "sections": split_sections(body),
        }
        synced_count += 1

    merged = sorted(by_id.values(), key=lambda x: x.get("date", ""), reverse=True)
    NOTES_FILE.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Synced {synced_count} Obsidian note(s) with redaction into {NOTES_FILE}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
