export type NavSection = 'intel' | 'notes' | 'tools' | 'lab';

export type IntelCategory =
  | 'Spectrum-X vs Nexus'
  | 'UEC & 协议演进'
  | 'RoCEv2 & 无损网络'
  | '800G/1.6T 光模块'
  | 'AI 安全与可观测性';

export interface IntelItem {
  id: string;
  date: string;
  source: 'Cisco Blog' | 'NVIDIA Networking' | 'UEC / Ethernet' | 'Broadcom' | 'Arista' | 'ServeTheHome';
  category: IntelCategory;
  priority: 'P0' | 'P1';
  readMinutes: number;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  architectTake: string;
  keyTakeaways: string[];
  tags: string[];
  url: string;
}

export interface DailyIntelDataset {
  updatedAt: string;
  pipeline: string;
  model: string;
  totalSources: number;
  items: IntelItem[];
}

export type NoteCategory =
  | 'AI 实战项目 (Obsidian)'
  | 'ACI / Nexus 排障实战'
  | '传统 DC → AI DC 演进'
  | 'AI 网络可观测性 (HPE 视角)'
  | '转型与架构方法论';

export interface TacNoteSection {
  heading: string;
  body: string;
  code?: string;
  codeLang?: string;
  callout?: string;
}

export interface TacNote {
  id: string;
  date: string;
  category: NoteCategory;
  sourceBadge: string;
  readMinutes: number;
  difficulty: '进阶' | '专家' | '架构' | '实战';
  title: string;
  subtitle: string;
  tldr: string;
  tags: string[];
  sections: TacNoteSection[];
}

export interface LocalAiModel {
  id: string;
  name: string;
  sizeGb: number;
  quant: string;
  role: string;
  speedTokSec: string;
  bestFor: string[];
  usedBy: string[];
  category: 'general' | 'reasoning' | 'coding' | 'embedding';
}

export interface LocalAiComponent {
  id: string;
  name: string;
  role: string;
  modelBinding: string;
  channel: string;
  description: string;
  status: string;
}

export interface LocalAiLog {
  id: string;
  episode: string;
  date: string;
  readMinutes: number;
  title: string;
  summary: string;
  tags: string[];
  highlights: string[];
  snippet?: string;
  snippetTitle?: string;
}

export interface LocalAiDataset {
  hardware: {
    machine: string;
    chip: string;
    unifiedMemoryGb: number;
    safeGpuBudgetGb: number;
    osOverheadGb: number;
    backend: string;
  };
  models: LocalAiModel[];
  stack: LocalAiComponent[];
  logs: LocalAiLog[];
}
