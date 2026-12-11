#!/bin/zsh
set -euo pipefail

# Ensure Homebrew, Ollama, and system binaries are on PATH inside macOS launchd
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
export LANG="en_US.UTF-8"

REPO_DIR="/Users/minhao/AI projects/Antigravity/ai-fabric-radar"
MODEL="${OLLAMA_INTEL_MODEL:-qwen3.5:9b}"
MAX_ITEMS="${OLLAMA_INTEL_MAX_ITEMS:-8}"

echo "============================================================"
echo "[AI Fabric Radar] Local Ollama daily run started at $(date '+%Y-%m-%d %H:%M:%S %Z')"
echo "============================================================"

cd "$REPO_DIR"

# 1. Verify Ollama is reachable (start Ollama app if asleep after reboot)
if ! curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
  echo "[INFO] Ollama not responding on 127.0.0.1:11434; attempting to launch Ollama.app..."
  open -a Ollama >/dev/null 2>&1 || true
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 2
    if curl -sf http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
      echo "[OK] Ollama is now online."
      break
    fi
  done
fi

# 2. Sync latest remote commits (e.g. cloud fallback runs) before generating
git pull --rebase --autostash origin main || echo "[WARN] git pull skipped or offline; continuing..."

# 3. Fetch RSS + distill with local M4 Pro Ollama qwen3.5:9b
python3 scripts/fetch_daily_intel.py --model "$MODEL" --fallback-model "qwen2.5:14b" --max-items "$MAX_ITEMS"

# 4. Commit and push if dailyIntel.json changed (triggers GitHub Pages auto-deploy)
git add src/data/dailyIntel.json
if git diff --cached --quiet; then
  echo "[INFO] No new changes to src/data/dailyIntel.json."
else
  git commit -m "chore(intel): local Ollama (${MODEL}) daily AI DC digest"
  git push origin main
  echo "[OK] Pushed local Ollama bilingual digest to origin/main (GitHub Pages deploying)."
fi

echo "[DONE] Finished at $(date '+%Y-%m-%d %H:%M:%S %Z')"
