import React from 'react';
import { ShieldCheck, Activity, Wrench, Cpu, Radio, ArrowRight } from 'lucide-react';
import { NavSection } from '../types';

interface HeroHeaderProps {
  intelCount: number;
  notesCount: number;
  modelsCount: number;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
}

export const HeroHeader: React.FC<HeroHeaderProps> = ({
  intelCount,
  notesCount,
  modelsCount,
  activeSection,
  onSelectSection,
}) => {
  const quickCards: {
    id: NavSection;
    title: string;
    metric: string;
    desc: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      id: 'intel',
      title: '每日 AI DC 情报局',
      metric: `${intelCount} 篇今日速读`,
      desc: 'Cisco · NVIDIA · UEC · Broadcom 本地 Ollama 中英提炼',
      icon: <Radio className="w-4 h-4 text-cyan-400" />,
      accent: 'from-cyan-500/15 to-transparent border-cyan-500/30',
    },
    {
      id: 'notes',
      title: 'TAC 排障与演进笔记',
      metric: `${notesCount} 篇深度实战`,
      desc: 'ACI/Nexus 排障 · 传统 DC 转型 · HPE 视角 AI 可观测性',
      icon: <Activity className="w-4 h-4 text-emerald-400" />,
      accent: 'from-emerald-500/15 to-transparent border-emerald-500/30',
    },
    {
      id: 'tools',
      title: 'DC 工程师在线工具箱',
      metric: '3 款交互神器',
      desc: 'Fat-Tree 算力拓扑 · RoCEv2 ECN/PFC · ACI CLI 生成器',
      icon: <Wrench className="w-4 h-4 text-amber-400" />,
      accent: 'from-amber-500/15 to-transparent border-amber-500/30',
    },
    {
      id: 'lab',
      title: '本地 AI 折腾日志',
      metric: `${modelsCount} 本地模型池`,
      desc: 'M4 Pro 24GB + Ollama + OpenClaw + AnythingLLM + Telegram',
      icon: <Cpu className="w-4 h-4 text-violet-400" />,
      accent: 'from-violet-500/15 to-transparent border-violet-500/30',
    },
  ];

  return (
    <section className="relative border-b border-slate-800/80 bg-fabric-grid overflow-hidden">
      {/* Subtle radial top glow */}
      <div className="pointer-events-none absolute inset-x-0 -top-24 h-64 bg-gradient-to-b from-cyan-500/10 via-blue-500/5 to-transparent blur-2xl" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Author Credentials Ribbon */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
            <ShieldCheck className="w-3.5 h-3.5" />
            双 CCIE (DC & SP)
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono bg-slate-900/90 text-slate-300 border border-slate-700/80">
            10 年 Cisco ACI / Nexus TAC Tech Lead
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
            前 HPE BSM / SiteScope 监控 L3
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono bg-slate-900/90 text-slate-400 border border-slate-800">
            中国大陆免 VPN 直连 · 0 外部阻塞
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-7">
          <div className="max-w-3xl">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-50 leading-tight">
              传统 DC 专家转战{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-sky-300 to-emerald-300">
                AI Fabric 智算网络
              </span>{' '}
              的实战雷达
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-400 leading-relaxed">
              拒绝千篇一律的新闻搬运。这里融合 20 年一线技术支持底蕴、AI 智算无损网络每日架构速读、可直接落地的 DC 工程计算工具，以及用一台{' '}
              <span className="text-slate-200 font-mono">MacBook Pro (M4 Pro 24GB)</span> 打造的个人本地 AI 基础设施实录。
            </p>
          </div>
        </div>

        {/* 4 Module Jump Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {quickCards.map((card) => {
            const isCurrent = activeSection === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectSection(card.id)}
                className={`group text-left rounded-xl p-4 bg-gradient-to-br ${card.accent} bg-[#0B1120]/90 border transition-all cursor-pointer ${
                  isCurrent
                    ? 'ring-1 ring-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.12)]'
                    : 'border-slate-800/90 hover:border-slate-700 hover:bg-[#0E1629]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-slate-900/90 border border-slate-800">
                      {card.icon}
                    </span>
                    <span className="text-xs font-mono text-slate-300 font-semibold">{card.metric}</span>
                  </div>
                  <ArrowRight
                    className={`w-3.5 h-3.5 transition-transform ${
                      isCurrent ? 'text-cyan-300 translate-x-0.5' : 'text-slate-500 group-hover:translate-x-0.5 group-hover:text-slate-300'
                    }`}
                  />
                </div>
                <div className="font-semibold text-sm text-slate-100">{card.title}</div>
                <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">{card.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
