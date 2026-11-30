#!/usr/bin/env python3
"""
AI Fabric Radar — 每日 AI DC 情报自动抓取与本地 Ollama 提炼脚本
Zero third-party dependencies (standard library only).

用法:
  python3 scripts/fetch_daily_intel.py --model qwen3.5:9b --max-items 8
  python3 scripts/fetch_daily_intel.py --no-ollama  # GitHub Actions 无本地模型兜底模式
"""

from __future__ import annotations

import argparse
import datetime
import html
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "src" / "data" / "dailyIntel.json"

FEEDS = [
    ("Cisco Blog", "https://blogs.cisco.com/datacenter/feed"),
    ("Cisco Blog", "https://blogs.cisco.com/sp/feed"),
    ("NVIDIA Networking", "https://blogs.nvidia.com/feed/"),
    ("ServeTheHome", "https://www.servethehome.com/feed/"),
    ("Arista", "https://blogs.arista.com/blog/rss.xml"),
    ("Broadcom", "https://www.broadcom.com/company/news/rss"),
]

KEYWORDS = [
    "ai fabric",
    "roce",
    "pfc",
    "ecn",
    "spectrum-x",
    "spectrum",
    "silicon one",
    "hyperfabric",
    "nexus",
    "aci",
    "ultra ethernet",
    "uec",
    "tomahawk",
    "800g",
    "1.6t",
    "optics",
    "usfp",
    "switch",
    "ethernet",
    "infiniband",
    "dpu",
    "bluefield",
    "gpu",
    "data center",
    "telemetry",
    "clos",
    "fat-tree",
    "nvlink",
]

CATEGORIES = [
    "Spectrum-X vs Nexus",
    "UEC & 协议演进",
    "RoCEv2 & 无损网络",
    "800G/1.6T 光模块",
    "AI 安全与可观测性",
]


def clean_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def fetch_url(url: str, timeout: int = 12) -> bytes | None:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "AI-Fabric-Radar/1.0 (+https://github.com)",
            "Accept": "application/rss+xml, application/xml, text/xml, */*",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except Exception as exc:
        print(f"[WARN] Failed to fetch {url}: {exc}", file=sys.stderr)
        return None


def parse_feed(source_name: str, xml_bytes: bytes) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    try:
        root = ET.fromstring(xml_bytes)
    except ET.ParseError:
        return items

    # Support RSS 2.0 <item> and Atom <entry>
    entries = root.findall(".//item")
    if not entries:
        entries = root.findall(".//{http://www.w3.org/2005/Atom}entry")

    for entry in entries[:25]:
        title = (
            entry.findtext("title")
            or entry.findtext("{http://www.w3.org/2005/Atom}title")
            or ""
        )
        link = entry.findtext("link") or ""
        if not link:
            link_el = entry.find("{http://www.w3.org/2005/Atom}link")
            if link_el is not None:
                link = link_el.attrib.get("href", "")

        desc = (
            entry.findtext("description")
            or entry.findtext("{http://www.w3.org/2005/Atom}summary")
            or entry.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
            or ""
        )
        pub = (
            entry.findtext("pubDate")
            or entry.findtext("{http://www.w3.org/2005/Atom}updated")
            or ""
        )

        title_clean = clean_html(title)
        desc_clean = clean_html(desc)[:900]
        haystack = f"{title_clean} {desc_clean}".lower()

        score = sum(1 for kw in KEYWORDS if kw in haystack)
        if score == 0:
            continue

        items.append(
            {
                "source": source_name,
                "title": title_clean,
                "summary": desc_clean,
                "url": link.strip(),
                "pub": pub.strip(),
                "score": str(score),
            }
        )
    return items


def guess_category(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ["800g", "1.6t", "optic", "usfp", "transceiver", "tomahawk", "cpo"]):
        return "800G/1.6T 光模块"
    if any(k in low for k in ["uec", "ultra ethernet", "packet spray", "uet"]):
        return "UEC & 协议演进"
    if any(k in low for k in ["roce", "pfc", "ecn", "dcqcn", "lossless", "congestion"]):
        return "RoCEv2 & 无损网络"
    if any(k in low for k in ["security", "dpu", "firewall", "telemetry", "observability", "defense"]):
        return "AI 安全与可观测性"
    return "Spectrum-X vs Nexus"


def distill_with_ollama(
    raw_item: dict[str, str], model: str, endpoint: str
) -> dict[str, Any] | None:
    prompt = f"""你是一位拥有 10 年 Cisco ACI/Nexus TAC Tech Lead 经验、双 CCIE (DC/SP) 且转型 AI DC 智算网络的资深架构师。
请将下面这条英文行业动态提炼为 JSON，供网络架构师 3 分钟速读（中英对照）。

信源: {raw_item['source']}
原标题: {raw_item['title']}
原摘要: {raw_item['summary']}

严格输出合法 JSON 对象，字段如下：
{{
  "titleZh": "精准专业的中文标题（20-40字）",
  "titleEn": "{raw_item['title']}",
  "category": "从以下5选1: Spectrum-X vs Nexus | UEC & 协议演进 | RoCEv2 & 无损网络 | 800G/1.6T 光模块 | AI 安全与可观测性",
  "priority": "P0 或 P1",
  "summaryZh": "120-180字中文核心技术提炼，保留关键芯片/协议/指标英文缩写",
  "summaryEn": "60-90 words concise English technical summary",
  "architectTake": "80-130字 TAC 老兵/架构师视角的犀利点评（结合传统 DC/ACI 向 AI Fabric 演进体会）",
  "keyTakeaways": ["要点1", "要点2", "要点3"],
  "tags": ["标签1", "标签2", "标签3", "标签4"]
}}"""

    payload = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "options": {"temperature": 0.3},
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        f"{endpoint.rstrip('/')}/api/generate",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            parsed = json.loads(body.get("response", "{}"))
            if parsed.get("titleZh") and parsed.get("summaryZh"):
                return parsed
    except Exception as exc:
        print(f"[WARN] Ollama call failed ({model}): {exc}", file=sys.stderr)
    return None


def fallback_distill(raw_item: dict[str, str]) -> dict[str, Any]:
    cat = guess_category(f"{raw_item['title']} {raw_item['summary']}")
    return {
        "titleZh": f"[{raw_item['source']}] {raw_item['title']}",
        "titleEn": raw_item["title"],
        "category": cat,
        "priority": "P1",
        "summaryZh": f"（云端自动抓取快讯 · 待本地 Ollama 精译）{raw_item['summary'][:220]}",
        "summaryEn": raw_item["summary"][:280] or raw_item["title"],
        "architectTake": "该动态由 GitHub Actions 自动捕获，建议关注其中与 AI 集群网络架构、无损以太网或高密度光互连相关的落地进展。",
        "keyTakeaways": [
            f"信源：{raw_item['source']}，归属板块：{cat}",
            "点击右下角信源入口可查看完整英文原文与技术白皮书",
            "本地 MacBook 唤醒运行 Ollama 脚本后将自动替换为深度双语架构精评",
        ],
        "tags": [raw_item["source"].split()[0], "AI DC", "Daily Feed"],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & distill daily AI DC intel.")
    parser.add_argument("--model", default="qwen3.5:9b", help="Local Ollama model name")
    parser.add_argument("--ollama-url", default="http://127.0.0.1:11434", help="Ollama base URL")
    parser.add_argument("--max-items", type=int, default=8, help="Max items to keep")
    parser.add_argument("--no-ollama", action="store_true", help="Skip local Ollama (cloud fallback)")
    args = parser.parse_args()

    existing: dict[str, Any] = {}
    if DATA_FILE.exists():
        existing = json.loads(DATA_FILE.read_text(encoding="utf-8"))

    collected: list[dict[str, str]] = []
    for source_name, feed_url in FEEDS:
        raw_bytes = fetch_url(feed_url)
        if raw_bytes:
            collected.extend(parse_feed(source_name, raw_bytes))

    # Deduplicate by URL and rank by keyword relevance
    seen_urls: set[str] = set()
    unique_items: list[dict[str, str]] = []
    for item in sorted(collected, key=lambda x: int(x["score"]), reverse=True):
        if item["url"] and item["url"] not in seen_urls:
            seen_urls.add(item["url"])
            unique_items.append(item)

    if not unique_items:
        print("[INFO] No new matching RSS entries fetched; keeping existing curated dataset.")
        return 0

    today_str = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d")
    now_label = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime("%Y-%m-%d %H:%M MYT")

    new_records: list[dict[str, Any]] = []
    used_ollama = False
    for idx, raw in enumerate(unique_items[: args.max_items], start=1):
        distilled = None
        if not args.no_ollama:
            distilled = distill_with_ollama(raw, args.model, args.ollama_url)
            if distilled:
                used_ollama = True
        if not distilled:
            distilled = fallback_distill(raw)

        cat = distilled.get("category")
        if cat not in CATEGORIES:
            cat = guess_category(raw["title"])

        new_records.append(
            {
                "id": f"intel-{today_str.replace('-', '')}-{idx:02d}",
                "date": today_str,
                "source": raw["source"],
                "category": cat,
                "priority": "P0" if distilled.get("priority") == "P0" else "P1",
                "readMinutes": 3,
                "titleZh": distilled["titleZh"],
                "titleEn": distilled.get("titleEn", raw["title"]),
                "summaryZh": distilled["summaryZh"],
                "summaryEn": distilled.get("summaryEn", raw["summary"][:260]),
                "architectTake": distilled.get("architectTake", ""),
                "keyTakeaways": distilled.get("keyTakeaways", [])[:4],
                "tags": distilled.get("tags", [])[:6],
                "url": raw["url"],
            }
        )

    # Preserve existing curated items if we fetched fewer than max_items
    merged = new_records
    if len(merged) < args.max_items and existing.get("items"):
        existing_urls = {i["url"] for i in merged}
        for old in existing["items"]:
            if old.get("url") not in existing_urls and len(merged) < args.max_items:
                merged.append(old)

    output = {
        "updatedAt": now_label,
        "pipeline": (
            f"Local Ollama ({args.model} · M4 Pro 24GB)"
            if used_ollama
            else "GitHub Actions Cloud Auto-Sync"
        ),
        "model": args.model if used_ollama else "Cloud RSS Parser (Ollama Fallback)",
        "totalSources": len(set(src for src, _ in FEEDS)),
        "items": merged,
    }

    DATA_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Updated {DATA_FILE} with {len(merged)} items (used_ollama={used_ollama}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
