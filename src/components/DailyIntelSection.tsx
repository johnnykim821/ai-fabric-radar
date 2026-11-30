import React, { useMemo, useState } from 'react';
import {
  Radio,
  Search,
  ExternalLink,
  Clock,
  Sparkles,
  Languages,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Cpu,
} from 'lucide-react';
import { DailyIntelDataset, IntelCategory } from '../types';

interface DailyIntelSectionProps {
  dataset: DailyIntelDataset;
}

type LangMode = 'bilingual' | 'zh' | 'en';

const CATEGORIES: ('全部' | IntelCategory)[] = [
  '全部',
  'Spectrum-X vs Nexus',
  'UEC & 协议演进',
  'RoCEv2 & 无损网络',
  '800G/1.6T 光模块',
  'AI 安全与可观测性',
];

const SOURCE_STYLE: Record<string, string> = {
  'Cisco Blog': 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'NVIDIA Networking': 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'UEC / Ethernet': 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  Broadcom: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  Arista: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  ServeTheHome: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
};

export const DailyIntelSection: React.FC<DailyIntelSectionProps> = ({ dataset }) => {
  const [selectedCategory, setSelectedCategory] = useState<'全部' | IntelCategory>('全部');
  const [selectedSource, setSelectedSource] = useState<string>('全部源');
  const [langMode, setLangMode] = useState<LangMode>('bilingual');
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'intel-20261130-01': true,
    'intel-20261130-02': true,
  });

  const sources = useMemo(() => {
    const uniq = Array.from(new Set(dataset.items.map((item) => item.source)));
    return ['全部源', ...uniq];
  }, [dataset.items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.items.filter((item) => {
      if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
      if (selectedSource !== '全部源' && item.source !== selectedSource) return false;
      if (!q) return true;
      return (
        item.titleZh.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.summaryZh.toLowerCase().includes(q) ||
        item.architectTake.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [dataset.items, selectedCategory, selectedSource, query]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Pipeline Telemetry Banner */}
      <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-cyan-400" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              每日 AI DC 情报局 · 架构师 3 分钟中英速读
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400">
            自动抓取 Cisco / NVIDIA / UEC / Broadcom / Arista / ServeTheHome，由本地{' '}
            <span className="font-mono text-cyan-300">{dataset.model}</span> 提炼核心技术脉络并附 TAC 视角点评。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            {dataset.pipeline}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 tabular-nums">
            更新于 {dataset.updatedAt}
          </span>
        </div>
      </div>

      {/* Filter & Bilingual Control Bar */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B1120]/80 p-4 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索 RoCEv2, UEC, Silicon One, Spectrum-X, 1.6T..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-slate-950/90 border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500/60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Source dropdown */}
            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="px-3 py-2 text-xs font-mono rounded-lg bg-slate-950 border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-500/60 cursor-pointer"
            >
              {sources.map((src) => (
                <option key={src} value={src}>
                  信源: {src}
                </option>
              ))}
            </select>

            {/* Language Mode Toggle */}
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-950 border border-slate-800">
              <Languages className="w-3.5 h-3.5 text-slate-400 mx-1.5" />
              {(
                [
                  { id: 'bilingual', label: '中英对照' },
                  { id: 'zh', label: '仅中文' },
                  { id: 'en', label: 'English' },
                ] as { id: LangMode; label: string }[]
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setLangMode(mode.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    langMode === mode.id
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/35'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <span className="ml-auto text-xs font-mono text-slate-500 tabular-nums">
            共匹配 {filteredItems.length} / {dataset.items.length} 条情报
          </span>
        </div>
      </div>

      {/* Intel Feed Cards */}
      <div className="grid grid-cols-1 gap-4">
        {filteredItems.map((item) => {
          const isExpanded = !!expandedIds[item.id];
          return (
            <article
              key={item.id}
              className="rounded-xl border border-slate-800/90 bg-[#0B1120] hover:border-slate-700/90 transition-colors overflow-hidden"
            >
              <div className="p-5 sm:p-6 space-y-4">
                {/* Top Meta Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${
                        item.priority === 'P0'
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {item.priority === 'P0' ? 'P0 核心必读' : 'P1 架构关注'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                        SOURCE_STYLE[item.source] || 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {item.source}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[11px] bg-slate-900 text-slate-300 border border-slate-800">
                      {item.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      {item.readMinutes} min
                    </span>
                    <span>{item.date}</span>
                  </div>
                </div>

                {/* Titles */}
                <div className="space-y-1.5">
                  {(langMode === 'bilingual' || langMode === 'zh') && (
                    <h3 className="text-lg sm:text-xl font-bold text-slate-50 leading-snug">
                      {item.titleZh}
                    </h3>
                  )}
                  {(langMode === 'bilingual' || langMode === 'en') && (
                    <p
                      className={`font-mono leading-snug ${
                        langMode === 'en' ? 'text-lg font-semibold text-slate-100' : 'text-xs sm:text-sm text-cyan-300/80'
                      }`}
                    >
                      {item.titleEn}
                    </p>
                  )}
                </div>

                {/* Summaries */}
                <div
                  className={`grid gap-4 ${
                    langMode === 'bilingual' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {(langMode === 'bilingual' || langMode === 'zh') && (
                    <div className="rounded-lg bg-slate-950/60 border border-slate-800/70 p-3.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
                        中文核心提炼 · Ollama Digest
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">{item.summaryZh}</p>
                    </div>
                  )}

                  {(langMode === 'bilingual' || langMode === 'en') && (
                    <div className="rounded-lg bg-slate-950/60 border border-slate-800/70 p-3.5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-1.5">
                        English Architect Summary
                      </div>
                      <p className="text-sm text-slate-300/90 leading-relaxed">{item.summaryEn}</p>
                    </div>
                  )}
                </div>

                {/* Architect / TAC Lead Take */}
                <div className="rounded-lg border-l-2 border-l-cyan-400 bg-gradient-to-r from-cyan-500/10 via-slate-900/80 to-slate-900/40 border border-slate-800/80 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-cyan-300 mb-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    TAC 老兵 / 架构师视角点评
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{item.architectTake}</p>
                </div>

                {/* Expandable 3-Min Key Takeaways */}
                {isExpanded && (
                  <div className="rounded-lg bg-slate-900/50 border border-slate-800/80 p-4 space-y-2">
                    <div className="text-xs font-mono text-emerald-300 font-semibold">
                      3 分钟关键知识点（Key Takeaways）
                    </div>
                    <ul className="space-y-1.5">
                      {item.keyTakeaways.map((point, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-sm text-slate-300">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Footer Tags & Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-900 text-slate-400 border border-slate-800"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      {isExpanded ? (
                        <>
                          收起要点 <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          展开 3 分钟要点 <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-mono text-slate-400 hover:text-slate-100"
                    >
                      信源入口 <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </article>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-10 text-center text-slate-400 text-sm">
            没有匹配当前筛选条件的情报，试试清空关键词或切换分类。
          </div>
        )}
      </div>
    </div>
  );
};
