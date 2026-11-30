# AI Fabric Radar · 智算网络与本地 AI 实战志

> 传统数据中心网络老兵（双 CCIE DC/SP · 10 年 Cisco Nexus/ACI TAC Tech Lead · 前 HPE BSM/SiteScope 监控 L3）转战 **AI DC 智算网络** 与 **个人本地 AI 基础设施** 的实战阵地。

---

## 核心四大板块（v1.0 已全部落地）

1. **每日 AI DC 情报局（自动日更 + 中英对照）**
   - 聚合 **Cisco Blog、NVIDIA Networking、Ultra Ethernet Consortium (UEC)、Broadcom、Arista、ServeTheHome** 等核心信源。
   - 支持 **中英对照 / 仅中文 / English** 一键切换，附 **TAC 老兵 / 架构师视角点评** 与 3 分钟关键要点。
2. **TAC 老兵的 ACI / Nexus 排障与演进笔记**
   - 内置 **传统企业 DC (ACI/EVPN) → AI 智算 Fabric (RoCEv2/UEC) 5 维对比速查表**。
   - 包含独家差异化专题：**《从 HPE SiteScope/BSM 到 AI 智算集群网络可观测性》**、ACI Cloud Scale ASIC `ELAM` 硬件抓包黄金路径、Nexus 9000 RoCEv2 无损队列排查清单、ACI 高频 Fault Top 5。
3. **DC 工程师实用在线工具箱（3 合 1 离线交互）**
   - **AI 集群胖树（Fat-Tree / Rail-Optimized）计算器**：支持 64~4096 GPU、200G/400G/800G 网卡、Nexus 9332D/9364D / 51.2T Silicon One / 102.4T Tomahawk 6 平台选型，自动输出 2-Tier / 3-Tier 架构、交换机/光模块 BOM、对分带宽及实时 SVG 拓扑图。
   - **RoCEv2 无损以太网 (MTU / ECN / PFC) 参数速查与 CLI 生成器**：可视化展示 `Kmin < Kmax < PFC XOFF < Headroom` 水线，一键生成 Cisco NX-OS / SONiC / NVIDIA Cumulus NVUE 配置。
   - **Cisco ACI TAC 排障命令生成器**：6 大高频场景 + 动态参数注入，一键复制 APIC / Leaf `vsh_lc` 命令与 TAC 核查清单。
4. **子栏目：思科老兵的「本地 AI 折腾日志」（Local AI Lab）**
   - 《用 MacBook Pro (M4 Pro 24GB) 打造个人 AI 基础设施》。
   - 内置 **M4 Pro 24GB 统一内存并发模拟器**（实测 `qwen3.5:9b`、`qwen2.5:14b`、`deepseek-r1:14b`、`qwen2.5-coder:14b`、`mistral-nemo`、`gemma2:9b`、`bge-m3` 组合加载红线）。
   - 完整呈现 **Ollama + OpenClaw + AnythingLLM (MiYO) + Obsidian + Telegram** 联动架构与实战日志。

---

## 本地开发与预览

```bash
npm install
npm run dev      # 启动开发预览
npm run build    # 构建纯静态 dist/（零 Google Fonts / 零境外阻塞 CDN，中国大陆免 VPN 秒开）
npm run preview  # 本地预览生产构建
```

---

## 每日自动更新（双保险架构）

### 方式 A：本地 M4 Pro + Ollama（深度中英提炼 + TAC 点评，零 API 费用）
手动执行一次或交由 OpenClaw 通过 Telegram 远程触发：
```bash
python3 scripts/fetch_daily_intel.py --model qwen3.5:9b --max-items 8
```
开启每天早上 07:30 自动定时运行（macOS `launchd`）：
```bash
cp scripts/com.jmh.aifabric.daily.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.jmh.aifabric.daily.plist
```

### 方式 B：Obsidian 脱敏笔记一键同步
在你的 Obsidian 笔记顶部加入 `publish: true` 后执行（自动脱敏 SR 号、设备序列号、邮箱）：
```bash
python3 scripts/sync_obsidian.py --vault "/你的/Obsidian/目录"
```

### 方式 C：GitHub Actions 免费部署 & 云端日更兜底
1. 在 GitHub 新建公开仓库 `ai-fabric-radar` 并推送代码：
   ```bash
   git remote add origin https://github.com/<你的用户名>/ai-fabric-radar.git
   git push -u origin main
   ```
2. 在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**，约 1 分钟即可免费上线（同时支持直接导入 **腾讯云 EdgeOne Pages** 免费版获得国内极速直连）。
