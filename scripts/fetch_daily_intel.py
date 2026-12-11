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

VALID_SOURCES = {
    "Cisco Blog",
    "NVIDIA Networking",
    "UEC / Ethernet",
    "Broadcom",
    "Arista",
    "ServeTheHome",
}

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
            "User-Agent": "AI-Fabric-Radar/1.0 (+https://github.com/johnnykim821/ai-fabric-radar)",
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
                "source": source_name if source_name in VALID_SOURCES else "ServeTheHome",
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


def extract_json_object(raw_text: str) -> dict[str, Any] | None:
    text = (raw_text or "").strip()
    if not text:
        return None
    # Strip markdown code fences or <think> blocks if present
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.DOTALL).strip()
    try:
        obj = json.loads(text)
        return obj if isinstance(obj, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if match:
            try:
                obj = json.loads(match.group(0))
                return obj if isinstance(obj, dict) else None
            except json.JSONDecodeError:
                return None
    return None


def distill_with_ollama(
    raw_item: dict[str, str], model: str, endpoint: str
) -> dict[str, Any] | None:
    prompt = f"""你是一位拥有 10 年 Cisco ACI/Nexus TAC Tech Lead 经验、双 CCIE (DC/SP) 且转型 AI DC 智算网络的资深架构师。
请将下面这条英文行业动态提炼为严格 JSON，供网络架构师做「中英对照 + 3 分钟速读」。

信源: {raw_item['source']}
原标题: {raw_item['title']}
原摘要: {raw_item['summary']}

要求：
1. 必须仅输出合法 JSON 对象，不要附加任何解释或 Markdown。
2. 保留关键技术术语英文缩写（如 RoCEv2、PFC、ECN、UEC、Silicon One、Spectrum-X、800G/1.6T、ACI、NX-OS 等），严格忠于原文的厂商与产品归属，切勿张冠李戴（例如 Spectrum-X 属于 NVIDIA，Silicon One/Nexus 属于 Cisco，EOS/7060X 属于 Arista）。
3. architectTake 必须有鲜明的 10 年思科 TAC 老兵与数据中心架构师实战视角，犀利务实，切忌空话套话。

严格字段格式：
{{
  "titleZh": "精准专业的中文标题（18-38字）",
  "titleEn": "{raw_item['title']}",
  "category": "必须从以下5选1: Spectrum-X vs Nexus | UEC & 协议演进 | RoCEv2 & 无损网络 | 800G/1.6T 光模块 | AI 安全与可观测性",
  "priority": "P0 或 P1",
  "summaryZh": "120-180字中文核心技术提炼",
  "summaryEn": "55-85 words concise English technical summary",
  "architectTake": "80-130字 TAC 老兵/架构师视角的深度点评（结合传统 DC/ACI 向 AI Fabric 演进或监控排障实战体会）",
  "keyTakeaways": ["要点1（简明扼要）", "要点2（简明扼要）", "要点3（简明扼要）"],
  "tags": ["标签1", "标签2", "标签3", "标签4"]
}}"""

    body_dict: dict[str, Any] = {
        "model": model,
        "prompt": prompt,
        "format": "json",
        "stream": False,
        "think": False,
        "options": {"temperature": 0.3, "num_predict": 900},
    }

    def _call(payload_dict: dict[str, Any]) -> dict[str, Any] | None:
        payload = json.dumps(payload_dict).encode("utf-8")
        req = urllib.request.Request(
            f"{endpoint.rstrip('/')}/api/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
            parsed = extract_json_object(body.get("response", ""))
            if parsed and parsed.get("titleZh") and parsed.get("summaryZh"):
                return parsed
        return None

    try:
        return _call(body_dict)
    except urllib.error.HTTPError as exc:
        # Older Ollama versions might reject `think: false`; retry without it
        if exc.code == 400:
            body_dict.pop("think", None)
            try:
                return _call(body_dict)
            except Exception as inner_exc:
                print(f"[WARN] Ollama retry failed ({model}): {inner_exc}", file=sys.stderr)
        else:
            print(f"[WARN] Ollama HTTP {exc.code} ({model}): {exc}", file=sys.stderr)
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


def sanitize_list(val: Any, default: list[str], limit: int) -> list[str]:
    if not isinstance(val, list):
        return default[:limit]
    cleaned = [str(x).strip() for x in val if str(x).strip()]
    return (cleaned or default)[:limit]


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & distill daily AI DC intel.")
    parser.add_argument("--model", default="qwen3.5:9b", help="Local Ollama model name")
    parser.add_argument("--fallback-model", default="qwen2.5:14b", help="Backup Ollama model")
    parser.add_argument("--ollama-url", default="http://127.0.0.1:11434", help="Ollama base URL")
    parser.add_argument("--max-items", type=int, default=8, help="Max items to keep")
    parser.add_argument("--no-ollama", action="store_true", help="Skip local Ollama (cloud fallback)")
    args = parser.parse_args()

    tz_myt = datetime.timezone(datetime.timedelta(hours=8))
    today_str = datetime.datetime.now(tz_myt).strftime("%Y-%m-%d")
    now_label = datetime.datetime.now(tz_myt).strftime("%Y-%m-%d %H:%M MYT")

    existing: dict[str, Any] = {}
    if DATA_FILE.exists():
        existing = json.loads(DATA_FILE.read_text(encoding="utf-8"))

    # Guard: Never let GitHub Actions cloud fallback overwrite today's Local Ollama bilingual digest!
    if args.no_ollama:
        prev_updated = str(existing.get("updatedAt", ""))
        prev_pipeline = str(existing.get("pipeline", ""))
        if prev_updated.startswith(today_str) and "Local Ollama" in prev_pipeline:
            print(
                f"[INFO] Today's intel ({prev_updated}) was already distilled by {prev_pipeline}; "
                "skipping cloud fallback to preserve bilingual quality."
            )
            return 0

    collected: list[dict[str, str]] = []
    for source_name, feed_url in FEEDS:
        raw_bytes = fetch_url(feed_url)
        if raw_bytes:
            parsed = parse_feed(source_name, raw_bytes)
            print(f"[INFO] {source_name}: matched {len(parsed)} AI DC entries")
            collected.extend(parsed)

    seen_urls: set[str] = set()
    unique_items: list[dict[str, str]] = []
    for item in sorted(collected, key=lambda x: int(x["score"]), reverse=True):
        if item["url"] and item["url"] not in seen_urls:
            seen_urls.add(item["url"])
            unique_items.append(item)

    if not unique_items:
        print("[INFO] No new matching RSS entries fetched; keeping existing curated dataset.")
        return 0

    # Reuse already-Ollama-distilled items by URL to save time if unchanged
    existing_ollama_by_url: dict[str, dict[str, Any]] = {}
    if not args.no_ollama and "Local Ollama" in str(existing.get("pipeline", "")):
        for old in existing.get("items", []):
            if old.get("url") and not str(old.get("summaryZh", "")).startswith("（云端自动抓取"):
                existing_ollama_by_url[old["url"]] = old

    new_records: list[dict[str, Any]] = []
    used_ollama = False
    active_model = args.model

    target_items = unique_items[: args.max_items]
    for idx, raw in enumerate(target_items, start=1):
        if not args.no_ollama and raw["url"] in existing_ollama_by_url:
            cached = dict(existing_ollama_by_url[raw["url"]])
            cached["id"] = f"intel-{today_str.replace('-', '')}-{idx:02d}"
            new_records.append(cached)
            used_ollama = True
            print(f"[{idx}/{len(target_items)}] Reused local Ollama digest: {cached['titleZh'][:40]}")
            continue

        distilled = None
        if not args.no_ollama:
            print(f"[{idx}/{len(target_items)}] Distilling via {args.model}: {raw['title'][:60]}...")
            distilled = distill_with_ollama(raw, args.model, args.ollama_url)
            if not distilled and args.fallback_model and args.fallback_model != args.model:
                print(f"[{idx}/{len(target_items)}] Retrying with fallback {args.fallback_model}...")
                distilled = distill_with_ollama(raw, args.fallback_model, args.ollama_url)
                if distilled:
                    active_model = args.fallback_model
            if distilled:
                used_ollama = True

        if not distilled:
            distilled = fallback_distill(raw)

        cat = str(distilled.get("category", "")).strip()
        if cat not in CATEGORIES:
            cat = guess_category(f"{raw['title']} {raw['summary']}")

        new_records.append(
            {
                "id": f"intel-{today_str.replace('-', '')}-{idx:02d}",
                "date": today_str,
                "source": raw["source"],
                "category": cat,
                "priority": "P0" if distilled.get("priority") == "P0" else "P1",
                "readMinutes": 3,
                "titleZh": str(distilled["titleZh"]).strip(),
                "titleEn": str(distilled.get("titleEn") or raw["title"]).strip(),
                "summaryZh": str(distilled["summaryZh"]).strip(),
                "summaryEn": str(distilled.get("summaryEn") or raw["summary"][:260]).strip(),
                "architectTake": str(distilled.get("architectTake") or "").strip(),
                "keyTakeaways": sanitize_list(
                    distilled.get("keyTakeaways"),
                    [f"信源：{raw['source']}", f"核心方向：{cat}"],
                    4,
                ),
                "tags": sanitize_list(
                    distilled.get("tags"),
                    [raw["source"].split()[0], "AI DC"],
                    6,
                ),
                "url": raw["url"],
            }
        )

    merged = new_records
    if len(merged) < args.max_items and existing.get("items"):
        existing_urls = {i["url"] for i in merged}
        for old in existing["items"]:
            if old.get("url") not in existing_urls and len(merged) < args.max_items:
                merged.append(old)

    output = {
        "updatedAt": now_label,
        "pipeline": (
            f"Local Ollama ({active_model} · M4 Pro 24GB)"
            if used_ollama
            else "GitHub Actions Cloud Auto-Sync"
        ),
        "model": active_model if used_ollama else "Cloud RSS Parser (Ollama Fallback)",
        "totalSources": len(set(src for src, _ in FEEDS)),
        "items": merged,
    }

    DATA_FILE.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] Updated {DATA_FILE} with {len(merged)} items (used_ollama={used_ollama}, model={output['model']}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
