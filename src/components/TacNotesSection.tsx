import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Copy,
  Check,
  Terminal,
  Lightbulb,
  ArrowLeftRight,
  Eye,
  ChevronRight,
} from 'lucide-react';
import { NoteCategory, TacNote } from '../types';

interface TacNotesSectionProps {
  notes: TacNote[];
}

const NOTE_CATEGORIES: ('全部' | NoteCategory)[] = [
  '全部',
  'AI 网络可观测性 (HPE 视角)',
  'ACI / Nexus 排障实战',
  '传统 DC → AI DC 演进',
  '转型与架构方法论',
];

const EVOLUTION_MATRIX = [
  {
    dim: '流量模型',
    trad: '海量短连接“老鼠流”(Web/RPC/DB)，统计复用率高',
    ai: '极少量同步“大象流”(RDMA AllReduce)，瞬间打满 400G/800G',
  },
  {
    dim: '接入拓扑',
    trad: '双上行 vPC / MLAG 到成对 Leaf，主打链路高可用',
    ai: 'Rail-Optimized 轨道优化：8 卡分接 8 台独立 Rail Leaf，1 跳同轨直连',
  },
  {
    dim: '负载均衡',
    trad: '静态 5-Tuple ECMP 哈希，少量冲突可容忍',
    ai: 'Adaptive Routing / Packet Spraying (UEC / Spectrum-X)，严防哈希极化',
  },
  {
    dim: '丢包与拥塞',
    trad: 'Tail-Drop 尾丢包 + TCP 窗口慢重传，对抖动不敏感',
    ai: 'RoCEv2 极度畏惧丢包：ECN 早期标记 + PFC 无损兜底 + Watchdog 防死锁',
  },
  {
    dim: '监控与排障',
    trad: '5 分钟 SNMP 轮询 + Syslog + 接口 Up/Down 告警',
    ai: '亚秒级 gNMI Telemetry + 微突发 Queue Depth + ECN/PFC 与 JCT 联动',
  },
];

export const TacNotesSection: React.FC<TacNotesSectionProps> = ({ notes }) => {
  const [selectedCategory, setSelectedCategory] = useState<'全部' | NoteCategory>('全部');
  const [activeNoteId, setActiveNoteId] = useState<string>(notes[0]?.id || '');
  const [showEvolutionTable, setShowEvolutionTable] = useState<boolean>(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    if (selectedCategory === '全部') return notes;
    return notes.filter((n) => n.category === selectedCategory);
  }, [notes, selectedCategory]);

  const activeNote = useMemo(() => {
    return filteredNotes.find((n) => n.id === activeNoteId) || filteredNotes[0] || notes[0];
  }, [filteredNotes, activeNoteId, notes]);

  const handleCopy = (code: string, key: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(key);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              TAC 老兵的 ACI / Nexus 排障与 AI Fabric 演进笔记
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400">
            沉淀自 Obsidian 脱敏知识库：融合 10 年 Cisco ACI/Nexus 排障实战与早期 HPE BSM/SiteScope 监控 L3 独家视角。
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowEvolutionTable((v) => !v)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-500/50 transition-colors self-start lg:self-auto cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          {showEvolutionTable ? '收起' : '展开'} 传统 DC vs AI DC 架构速查表
        </button>
      </div>

      {/* Collapsible Evolution Comparison Matrix */}
      {showEvolutionTable && (
        <div className="rounded-xl border border-cyan-500/25 bg-[#0B1120] overflow-hidden">
          <div className="px-4 py-3 bg-cyan-500/10 border-b border-cyan-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-cyan-200">
              <Eye className="w-4 h-4 text-cyan-400" />
              一图看懂：传统企业 DC (Cisco ACI / EVPN) → AI 智算 Fabric (RoCEv2 / UEC) 底层认知对比
            </div>
            <span className="hidden sm:inline text-[11px] font-mono text-cyan-300/80">
              Dual CCIE Cheat Sheet
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400 font-mono text-xs">
                  <th className="py-2.5 px-4 w-28">维度</th>
                  <th className="py-2.5 px-4">传统企业 DC (ACI / Nexus EVPN)</th>
                  <th className="py-2.5 px-4 text-cyan-300">AI 智算网络 (AI Fabric / RoCEv2 / UEC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {EVOLUTION_MATRIX.map((row) => (
                  <tr key={row.dim} className="hover:bg-slate-900/40">
                    <td className="py-2.5 px-4 font-semibold text-slate-200 whitespace-nowrap">{row.dim}</td>
                    <td className="py-2.5 px-4 text-slate-400">{row.trad}</td>
                    <td className="py-2.5 px-4 text-slate-200 font-medium">{row.ai}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {NOTE_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Master-Detail Reader Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Note List */}
        <div className="lg:col-span-4 space-y-2.5">
          {filteredNotes.map((note) => {
            const selected = activeNote?.id === note.id;
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => setActiveNoteId(note.id)}
                className={`w-full text-left rounded-xl p-4 border transition-all cursor-pointer ${
                  selected
                    ? 'bg-emerald-500/10 border-emerald-500/45 shadow-[0_0_20px_rgba(16,185,129,0.08)]'
                    : 'bg-[#0B1120] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[11px] font-mono text-emerald-300/90">{note.category}</span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">{note.date}</span>
                </div>
                <div className="font-semibold text-sm text-slate-100 leading-snug mb-2">{note.title}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono">
                    {note.difficulty} · {note.readMinutes}m
                  </span>
                  <ChevronRight className={`w-4 h-4 ${selected ? 'text-emerald-400' : 'text-slate-600'}`} />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Full Article Reader */}
        {activeNote && (
          <article className="lg:col-span-8 rounded-xl border border-slate-800 bg-[#0B1120] p-5 sm:p-7 space-y-6">
            {/* Article Meta */}
            <div className="space-y-3 pb-5 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  {activeNote.sourceBadge}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-800">
                  {activeNote.category}
                </span>
                <span className="inline-flex items-center gap-1 text-slate-400 ml-auto tabular-nums">
                  <Clock className="w-3.5 h-3.5" /> {activeNote.readMinutes} min · {activeNote.date}
                </span>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug">
                {activeNote.title}
              </h3>
              <p className="text-sm text-slate-400">{activeNote.subtitle}</p>

              {/* TL;DR Box */}
              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-4">
                <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-400 mb-1">
                  TL;DR · 核心结论
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{activeNote.tldr}</p>
              </div>
            </div>

            {/* Sections */}
            <div className="space-y-6">
              {activeNote.sections.map((sec, idx) => {
                const copyKey = `${activeNote.id}-${idx}`;
                return (
                  <div key={idx} className="space-y-3">
                    <h4 className="text-base sm:text-lg font-bold text-slate-100">{sec.heading}</h4>
                    <p className="text-sm sm:text-[15px] text-slate-300 leading-7 whitespace-pre-line">
                      {sec.body}
                    </p>

                    {sec.callout && (
                      <div className="rounded-lg border-l-2 border-l-amber-400 bg-amber-500/10 border border-amber-500/20 p-3.5 flex items-start gap-2.5">
                        <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <p className="text-sm text-amber-100/90 leading-relaxed">{sec.callout}</p>
                      </div>
                    )}

                    {sec.code && (
                      <div className="rounded-lg border border-slate-800 bg-[#050811] overflow-hidden">
                        <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 text-xs font-mono text-slate-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                            {sec.codeLang || 'cli'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(sec.code!, copyKey)}
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300 cursor-pointer"
                          >
                            {copiedCode === copyKey ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" /> 已复制
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> 复制命令
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-4 text-xs sm:text-[13px] font-mono text-cyan-100/90 overflow-x-auto leading-6">
                          <code>{sec.code}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tags Footer */}
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2">
              {activeNote.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-0.5 rounded text-xs font-mono bg-slate-900 text-slate-400 border border-slate-800"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </article>
        )}
      </div>
    </div>
  );
};
