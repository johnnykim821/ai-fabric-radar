import React, { useState } from 'react';
import { Radio, BookOpen, Wrench, Cpu, Terminal, RefreshCw } from 'lucide-react';
import { NavSection } from '../types';

interface NavbarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  intelUpdatedAt: string;
}

const NAV_ITEMS: { id: NavSection; label: string; shortLabel: string; icon: React.ReactNode; badge?: string }[] = [
  { id: 'intel', label: '每日 AI DC 情报局', shortLabel: '情报局', icon: <Radio className="w-4 h-4" />, badge: '日更' },
  { id: 'notes', label: 'TAC 排障与演进笔记', shortLabel: 'TAC 笔记', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'tools', label: 'DC 工程小工具', shortLabel: '工具箱', icon: <Wrench className="w-4 h-4" />, badge: '3合1' },
  { id: 'lab', label: '本地 AI 实验室', shortLabel: 'Local AI', icon: <Cpu className="w-4 h-4" />, badge: 'M4 Pro' },
];

export const Navbar: React.FC<NavbarProps> = ({ activeSection, onSelectSection, intelUpdatedAt }) => {
  const [refreshing, setRefreshing] = useState(false);

  const handleHardRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    setTimeout(() => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('r', String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    }, 180);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectSection('intel')}
            className="flex items-center gap-3 text-left group shrink-0"
          >
            <div className="relative flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/40 text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.18)] group-hover:border-cyan-400 transition-colors">
              <Terminal className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#070B14]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold tracking-tight text-slate-100 text-sm sm:text-base">
                  AI FABRIC RADAR
                </span>
                <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                  v1.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-tight">
                智算网络 · Cisco TAC · 本地 AI 实战志
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-900/70 p-1 rounded-xl border border-slate-800/80">
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/35 shadow-[0_0_15px_rgba(6,182,212,0.12)]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                        active ? 'bg-cyan-400/20 text-cyan-200' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Actions: Telemetry Status Pill + Global Refresh Button */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden xl:flex items-center gap-2 text-xs font-mono text-slate-400 bg-slate-900/60 border border-slate-800 px-2.5 py-1.5 rounded-lg">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-300">SYNC:</span>
              <span className="text-cyan-300 tabular-nums">{intelUpdatedAt}</span>
            </div>

            <button
              type="button"
              onClick={handleHardRefresh}
              disabled={refreshing}
              title="强制刷新整个网站（清除缓存拉取最新内容）"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-500/40 hover:border-cyan-400 transition-all cursor-pointer disabled:opacity-70"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? '刷新中...' : '刷新'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className="flex md:hidden items-center gap-1.5 pb-2.5 overflow-x-auto no-scrollbar">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/40'
                    : 'bg-slate-900/70 text-slate-400 border border-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
