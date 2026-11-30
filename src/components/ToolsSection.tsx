import React, { useState } from 'react';
import { Network, Gauge, Terminal, Wrench } from 'lucide-react';
import { FatTreeCalculator } from './tools/FatTreeCalculator';
import { RoceThresholdTool } from './tools/RoceThresholdTool';
import { AciCliGenerator } from './tools/AciCliGenerator';

type ToolTab = 'fattree' | 'roce' | 'aci';

export const ToolsSection: React.FC = () => {
  const [activeTool, setActiveTool] = useState<ToolTab>('fattree');

  const tabs: { id: ToolTab; label: string; desc: string; icon: React.ReactNode }[] = [
    {
      id: 'fattree',
      label: 'AI 集群胖树 / 光模块计算器',
      desc: 'Rail-Optimized 2/3-Tier 拓扑与 BOM 测算',
      icon: <Network className="w-4 h-4" />,
    },
    {
      id: 'roce',
      label: 'RoCEv2 MTU / ECN / PFC 速查器',
      desc: '水线计算 + NX-OS / SONiC / Spectrum-X 模板',
      icon: <Gauge className="w-4 h-4" />,
    },
    {
      id: 'aci',
      label: 'Cisco ACI TAC 排障命令生成器',
      desc: 'ELAM / Endpoint / Contract / APIC 一键生成',
      icon: <Terminal className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg sm:text-xl font-bold text-slate-100">
            DC 工程师实用在线工具箱（纯前端离线计算 · 0 延迟）
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {tabs.map((tab) => {
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400/55 shadow-[0_0_20px_rgba(6,182,212,0.1)]'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-100">
                  <span className={active ? 'text-cyan-300' : 'text-slate-400'}>{tab.icon}</span>
                  <span>{tab.label}</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">{tab.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tool View */}
      {activeTool === 'fattree' && <FatTreeCalculator />}
      {activeTool === 'roce' && <RoceThresholdTool />}
      {activeTool === 'aci' && <AciCliGenerator />}
    </div>
  );
};
