import React, { useMemo, useState } from 'react';
import {
  Cpu,
  HardDrive,
  Layers,
  Terminal,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import { LocalAiDataset } from '../types';

interface LocalAiLabSectionProps {
  dataset: LocalAiDataset;
}

export const LocalAiLabSection: React.FC<LocalAiLabSectionProps> = ({ dataset }) => {
  // Interactive memory simulator: default loaded = qwen3.5:9b + bge-m3
  const [loadedIds, setLoadedIds] = useState<string[]>(['qwen3.5-9b', 'bge-m3']);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toggleModel = (id: string) => {
    setLoadedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const memoryStats = useMemo(() => {
    const selectedModels = dataset.models.filter((m) => loadedIds.includes(m.id));
    const weightsGb = selectedModels.reduce((acc, m) => acc + m.sizeGb, 0);
    // Estimate KV cache + runtime overhead (~12% of weights when context is 8K with q8_0 KV cache)
    const kvCacheGb = Number((weightsGb * 0.12).toFixed(1));
    const totalGpuGb = Number((weightsGb + kvCacheGb).toFixed(1));
    const totalSystemGb = Number((dataset.hardware.osOverheadGb + totalGpuGb).toFixed(1));
    const remainingGb = Number(Math.max(0, dataset.hardware.unifiedMemoryGb - totalSystemGb).toFixed(1));

    let status: 'optimal' | 'tight' | 'swap' = 'optimal';
    let message = '丝滑零 Swap · 可长时间后台常驻，浏览器与 IDE 流畅运行';
    if (totalGpuGb > dataset.hardware.safeGpuBudgetGb || totalSystemGb > 23.2) {
      status = 'swap';
      message = '已突破 M4 Pro 18GB 安全显存红线！macOS 将触发 SSD Swap 并导致生成速度骤降';
    } else if (totalGpuGb > 13.5) {
      status = 'tight';
      message = '接近单机高负载区 · 建议关闭冗余大标签页，单并发推理最佳';
    }

    return {
      selectedModels,
      weightsGb: Number(weightsGb.toFixed(1)),
      kvCacheGb,
      totalGpuGb,
      totalSystemGb,
      remainingGb,
      status,
      message,
    };
  }, [dataset, loadedIds]);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const osPct = (dataset.hardware.osOverheadGb / dataset.hardware.unifiedMemoryGb) * 100;
  const gpuPct = Math.min(100 - osPct, (memoryStats.totalGpuGb / dataset.hardware.unifiedMemoryGb) * 100);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-500/10 via-[#0B1120] to-[#0B1120] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-violet-300">
              <Cpu className="w-4 h-4" />
              子栏目 · LOCAL AI LAB
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-50">
              思科老兵的「本地 AI 折腾日志」：用 MacBook Pro 打造个人 AI 基础设施
            </h2>
            <p className="text-xs sm:text-sm text-slate-300/90 max-w-3xl leading-relaxed">
              一台 <span className="font-mono text-violet-200">{dataset.hardware.chip} ({dataset.hardware.unifiedMemoryGb}GB 统一内存)</span>{' '}
              如何零 API 费驱动每日 AI DC 情报局、Obsidian 私有知识库与 Telegram 远程 Agent？点击下方模型池，实时体验 24GB 内存的并发调度边界。
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-mono shrink-0">
            <span className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 text-violet-300">
              {dataset.hardware.chip} · 24GB
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-slate-950/90 border border-slate-800 text-emerald-300">
              {dataset.models.length} 本地模型就绪
            </span>
          </div>
        </div>
      </div>

      {/* Interactive 24GB Unified Memory Simulator + Model Pool */}
      <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-violet-400" />
              M4 Pro 24GB 统一内存并发模拟器（点击模型卡片切换驻留状态）
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              预估含 macOS 系统常驻 {dataset.hardware.osOverheadGb}GB + Ollama 权重 + Q8_0 KV Cache；macOS GPU 推荐安全线 ≤ {dataset.hardware.safeGpuBudgetGb}GB。
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono">
            <button
              type="button"
              onClick={() => setLoadedIds(['qwen3.5-9b', 'bge-m3'])}
              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-cyan-400/50 cursor-pointer"
            >
              预设: 日常常驻
            </button>
            <button
              type="button"
              onClick={() => setLoadedIds(['qwen2.5-14b', 'bge-m3'])}
              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-cyan-400/50 cursor-pointer"
            >
              预设: 14B 深度写作
            </button>
            <button
              type="button"
              onClick={() => setLoadedIds(['qwen2.5-14b', 'deepseek-r1-14b'])}
              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-rose-300 hover:border-rose-400/50 cursor-pointer"
            >
              演示: 双 14B 爆内存
            </button>
          </div>
        </div>

        {/* Segmented Memory Gauge */}
        <div className="space-y-2.5">
          <div className="h-7 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden flex relative">
            <div
              style={{ width: `${osPct}%` }}
              className="bg-slate-700/70 border-r border-slate-600 flex items-center justify-center text-[10px] font-mono text-slate-200 whitespace-nowrap overflow-hidden"
            >
              macOS {dataset.hardware.osOverheadGb}G
            </div>
            <div
              style={{ width: `${gpuPct}%` }}
              className={`transition-all duration-300 flex items-center justify-center text-[10px] font-mono whitespace-nowrap overflow-hidden ${
                memoryStats.status === 'swap'
                  ? 'bg-rose-500/60 text-rose-100'
                  : memoryStats.status === 'tight'
                  ? 'bg-amber-500/50 text-amber-100'
                  : 'bg-violet-500/50 text-violet-100'
              }`}
            >
              {memoryStats.totalGpuGb > 0 ? `Ollama GPU ${memoryStats.totalGpuGb}G` : ''}
            </div>
            <div className="flex-1 flex items-center justify-center text-[10px] font-mono text-slate-500">
              {memoryStats.remainingGb > 1.5 ? `可用余量 ${memoryStats.remainingGb}G` : ''}
            </div>
          </div>

          <div
            className={`rounded-lg px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 border ${
              memoryStats.status === 'swap'
                ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                : memoryStats.status === 'tight'
                ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {memoryStats.status === 'swap' ? (
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <span>{memoryStats.message}</span>
            </div>
            <span className="font-mono tabular-nums">
              已占 {memoryStats.totalSystemGb} / {dataset.hardware.unifiedMemoryGb} GB（模型权重 {memoryStats.weightsGb}G + KV{' '}
              {memoryStats.kvCacheGb}G）
            </span>
          </div>
        </div>

        {/* Selectable Model Pool Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {dataset.models.map((model) => {
            const loaded = loadedIds.includes(model.id);
            return (
              <button
                key={model.id}
                type="button"
                onClick={() => toggleModel(model.id)}
                className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                  loaded
                    ? 'bg-violet-500/15 border-violet-400/60 shadow-[0_0_18px_rgba(139,92,246,0.14)]'
                    : 'bg-slate-950/70 border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-mono font-bold text-sm text-slate-100 truncate">{model.name}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                      loaded
                        ? 'bg-violet-400/25 text-violet-100'
                        : 'bg-slate-900 text-slate-400 border border-slate-800'
                    }`}
                  >
                    {model.sizeGb} GB
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-snug mb-2">{model.role}</p>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-2 border-t border-slate-800/70">
                  <span>{model.speedTokSec}</span>
                  <span className={loaded ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                    {loaded ? '● 已加载' : '○ 点击模拟加载'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Personal AI Infrastructure Stack Architecture */}
      <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            个人 AI 基础设施四件套联动架构（Ollama + OpenClaw + AnythingLLM + Obsidian）
          </h3>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-cyan-300">
            <MessageSquare className="w-3.5 h-3.5" /> Telegram 手机端随时调度
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {dataset.stack.map((comp) => (
            <div
              key={comp.id}
              className="rounded-xl border border-slate-800 bg-slate-950/75 p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-slate-100">{comp.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {comp.status}
                  </span>
                </div>
                <div className="text-xs font-medium text-cyan-300">{comp.role}</div>
                <p className="text-xs text-slate-400 leading-relaxed">{comp.description}</p>
              </div>

              <div className="pt-2.5 border-t border-slate-800/80 space-y-1 text-[11px] font-mono">
                <div className="text-slate-300 truncate">模型: {comp.modelBinding}</div>
                <div className="text-slate-500 truncate">通道: {comp.channel}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hands-on Journal Logs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-violet-400" />
          <h3 className="text-lg font-bold text-slate-100">实战折腾日志（持续连载）</h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {dataset.logs.map((log) => (
            <article
              key={log.id}
              className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30 font-semibold">
                    {log.episode}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {log.date} · {log.readMinutes} min
                  </span>
                </div>

                <h4 className="text-base sm:text-lg font-bold text-slate-100 leading-snug">{log.title}</h4>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{log.summary}</p>

                <ul className="space-y-1.5 pt-1">
                  {log.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-1" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                {log.snippet && (
                  <div className="rounded-lg border border-slate-800 bg-[#050811] overflow-hidden mt-2">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[11px] font-mono text-slate-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Terminal className="w-3 h-3 text-violet-400" />
                        {log.snippetTitle || 'shell'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(log.snippet!, log.id)}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-violet-300 cursor-pointer"
                      >
                        {copiedId === log.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" /> 已复制
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" /> 复制
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3 text-xs font-mono text-violet-100/90 overflow-x-auto leading-5">
                      <code>{log.snippet}</code>
                    </pre>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-3 border-t border-slate-800/80">
                {log.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-900 text-slate-400 border border-slate-800"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
