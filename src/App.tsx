import React, { useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroHeader } from './components/HeroHeader';
import { DailyIntelSection } from './components/DailyIntelSection';
import { TacNotesSection } from './components/TacNotesSection';
import { ToolsSection } from './components/ToolsSection';
import { LocalAiLabSection } from './components/LocalAiLabSection';
import { DailyIntelDataset, LocalAiDataset, NavSection, TacNote } from './types';
import dailyIntelRaw from './data/dailyIntel.json';
import tacNotesRaw from './data/tacNotes.json';
import localAiRaw from './data/localAiLab.json';

const dailyIntel = dailyIntelRaw as DailyIntelDataset;
const tacNotes = tacNotesRaw as TacNote[];
const localAiLab = localAiRaw as LocalAiDataset;

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('intel');

  return (
    <div className="min-h-screen flex flex-col bg-[#070B14] text-slate-100">
      <Navbar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        intelUpdatedAt={dailyIntel.updatedAt}
      />

      <HeroHeader
        intelCount={dailyIntel.items.length}
        notesCount={tacNotes.length}
        modelsCount={localAiLab.models.length}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeSection === 'intel' && <DailyIntelSection dataset={dailyIntel} />}
        {activeSection === 'notes' && <TacNotesSection notes={tacNotes} />}
        {activeSection === 'tools' && <ToolsSection />}
        {activeSection === 'lab' && <LocalAiLabSection dataset={localAiLab} />}
      </main>

      <footer className="border-t border-slate-800/80 bg-[#050811] py-7 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="space-y-1 text-center sm:text-left">
            <div className="font-mono font-semibold text-slate-200">
              AI FABRIC RADAR · 智算网络与本地 AI 实战志
            </div>
            <p className="text-slate-500">
              双 CCIE (DC/SP) · Cisco ACI / Nexus TAC Tech Lead · 前 HPE 监控 L3 · Kuala Lumpur ↔ Dalian
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 font-mono text-[11px] text-slate-500">
            <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-emerald-400/90">
              100% 静态零境外阻塞
            </span>
            <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-cyan-400/90">
              Ollama qwen3.5:9b 自动日更
            </span>
            <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
              GitHub Pages / EdgeOne 免费托管
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
