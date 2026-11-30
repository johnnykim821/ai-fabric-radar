import React, { useMemo, useState } from 'react';
import { Network, Layers, Cable, Gauge, Server, Info } from 'lucide-react';

interface SwitchProfile {
  id: string;
  label: string;
  asic: string;
  capacityTbps: number;
  portsBySpeed: Record<number, number>;
  powerWatts: number;
  rackU: number;
}

const SWITCH_PROFILES: SwitchProfile[] = [
  {
    id: 'n9332d-gx2b',
    label: '32×400G · Cisco N9332D-GX2B (12.8T)',
    asic: 'Cisco Cloud Scale GX2B',
    capacityTbps: 12.8,
    portsBySpeed: { 200: 64, 400: 32, 800: 0 },
    powerWatts: 750,
    rackU: 1,
  },
  {
    id: 'n9364d-gx2a',
    label: '64×400G · Cisco N9364D / 8102 (25.6T)',
    asic: 'Cisco Cloud Scale / Silicon One',
    capacityTbps: 25.6,
    portsBySpeed: { 200: 128, 400: 64, 800: 0 },
    powerWatts: 1250,
    rackU: 2,
  },
  {
    id: 'silicon-51t',
    label: '64×800G · Silicon One G200 / TH5 / Spectrum-4 (51.2T)',
    asic: '51.2T High-Radix ASIC',
    capacityTbps: 51.2,
    portsBySpeed: { 200: 128, 400: 128, 800: 64 },
    powerWatts: 1850,
    rackU: 2,
  },
  {
    id: 'th6-102t',
    label: '128×800G · Tomahawk 6 / Cisco N9164F-NS6 (102.4T)',
    asic: '102.4T Next-Gen AI Silicon',
    capacityTbps: 102.4,
    portsBySpeed: { 200: 256, 400: 256, 800: 128 },
    powerWatts: 2800,
    rackU: 2,
  },
];

const GPU_PRESETS = [64, 128, 256, 512, 1024, 2048, 4096];

export const FatTreeCalculator: React.FC = () => {
  const [gpuCount, setGpuCount] = useState<number>(512);
  const [gpusPerServer, setGpusPerServer] = useState<number>(8);
  const [nicSpeedGbps, setNicSpeedGbps] = useState<number>(400);
  const [switchId, setSwitchId] = useState<string>('silicon-51t');
  const [oversubRatio, setOversubRatio] = useState<number>(1); // 1 = 1:1 Non-blocking, 2 = 2:1

  const selectedSwitch = useMemo(
    () => SWITCH_PROFILES.find((s) => s.id === switchId) || SWITCH_PROFILES[2],
    [switchId]
  );

  // Auto-guard if user picked 800G NIC on a 400G-only switch
  const effectiveSpeed = useMemo(() => {
    if (selectedSwitch.portsBySpeed[nicSpeedGbps] > 0) return nicSpeedGbps;
    return 400;
  }, [selectedSwitch, nicSpeedGbps]);

  const result = useMemo(() => {
    const radix = selectedSwitch.portsBySpeed[effectiveSpeed];
    const servers = Math.ceil(gpuCount / gpusPerServer);
    const downlinksPerLeaf = Math.floor((radix * oversubRatio) / (oversubRatio + 1));
    const uplinksPerLeaf = radix - downlinksPerLeaf;

    // Rail-Optimized: each SU (Scalable Unit) holds up to `downlinksPerLeaf` servers across `gpusPerServer` rails
    const suCount = Math.ceil(servers / downlinksPerLeaf);
    const leafCount = suCount * gpusPerServer;

    const max2TierLeaves = radix;
    const is3Tier = leafCount > max2TierLeaves;

    let spineCount = 0;
    let superSpineCount = 0;
    let podCount = 1;
    let leafToSpineLinks = 0;
    let spineToSuperLinks = 0;

    if (!is3Tier) {
      // 2-Tier Rail-Optimized Clos
      leafToSpineLinks = leafCount * uplinksPerLeaf;
      spineCount = Math.max(1, Math.ceil(leafToSpineLinks / radix));
      // Keep spine count an even number or power-friendly for balanced ECMP when > 1
      if (spineCount > 1 && spineCount % 2 !== 0) {
        spineCount += 1;
      }
    } else {
      // 3-Tier Clos (Leaf -> Pod Spine -> Super-Spine)
      const maxLeavesPerPod = Math.floor(radix / 2);
      podCount = Math.ceil(leafCount / maxLeavesPerPod);
      const leavesPerPodAvg = Math.ceil(leafCount / podCount);
      const podSpinesPerPod = Math.max(1, Math.ceil((leavesPerPodAvg * uplinksPerLeaf) / (radix / 2)));
      spineCount = podCount * podSpinesPerPod;
      leafToSpineLinks = leafCount * uplinksPerLeaf;

      const spineUplinksEach = Math.floor(radix / 2);
      spineToSuperLinks = spineCount * spineUplinksEach;
      superSpineCount = Math.max(1, Math.ceil(spineToSuperLinks / radix));
    }

    const totalSwitches = leafCount + spineCount + superSpineCount;
    const gpuToLeafLinks = gpuCount;
    const totalFabricFiberLinks = leafToSpineLinks + spineToSuperLinks;

    // Optics count: GPU-to-Leaf often uses DAC/AEC/AOC or 2x transceivers; Leaf-Spine-Super uses 2x optical transceivers per fiber link
    const gpuSideOptics = gpuToLeafLinks * 2;
    const fabricOptics = totalFabricFiberLinks * 2;
    const totalTransceivers = gpuSideOptics + fabricOptics;

    const totalBisectionTbps = Number(((gpuCount * effectiveSpeed) / oversubRatio / 1000).toFixed(1));
    const estNetworkPowerKw = Number(
      ((totalSwitches * selectedSwitch.powerWatts + totalTransceivers * (effectiveSpeed === 800 ? 15 : 10)) / 1000).toFixed(1)
    );
    const totalRackU = totalSwitches * selectedSwitch.rackU;
    const max2TierGpus = radix * downlinksPerLeaf;

    return {
      radix,
      servers,
      downlinksPerLeaf,
      uplinksPerLeaf,
      suCount,
      leafCount,
      spineCount,
      superSpineCount,
      podCount,
      is3Tier,
      totalSwitches,
      gpuToLeafLinks,
      leafToSpineLinks,
      spineToSuperLinks,
      totalFabricFiberLinks,
      gpuSideOptics,
      fabricOptics,
      totalTransceivers,
      totalBisectionTbps,
      estNetworkPowerKw,
      totalRackU,
      max2TierGpus,
    };
  }, [gpuCount, gpusPerServer, effectiveSpeed, selectedSwitch, oversubRatio]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Controls */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Network className="w-4 h-4 text-cyan-400" />
              AI 集群胖树 / Rail-Optimized 参数配置
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              基于 8 卡 GPU 节点轨道优化（Rail-Optimized Clos）自动测算交换机台数、层级与光模块 BOM。
            </p>
          </div>

          {/* GPU Count */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label className="text-slate-300 font-medium">GPU 总规模（Backend 计算网）</label>
              <span className="font-mono text-cyan-300 font-bold text-sm tabular-nums">
                {gpuCount.toLocaleString()} GPUs ({result.servers} 节点)
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {GPU_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setGpuCount(n)}
                  className={`py-1.5 rounded text-xs font-mono transition-all cursor-pointer ${
                    gpuCount === n
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/60 font-semibold'
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* GPUs per server & NIC Speed */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">单节点 GPU / Rail 数</label>
              <div className="grid grid-cols-2 gap-1.5">
                {[8, 4].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGpusPerServer(g)}
                    className={`py-2 rounded-lg text-xs font-mono cursor-pointer border ${
                      gpusPerServer === g
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {g}×GPU
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">单卡 RDMA 网卡速率</label>
              <div className="grid grid-cols-3 gap-1.5">
                {[200, 400, 800].map((spd) => {
                  const supported = selectedSwitch.portsBySpeed[spd] > 0;
                  return (
                    <button
                      key={spd}
                      type="button"
                      disabled={!supported}
                      onClick={() => setNicSpeedGbps(spd)}
                      className={`py-2 rounded-lg text-xs font-mono border transition-all ${
                        effectiveSpeed === spd
                          ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                          : supported
                          ? 'bg-slate-900 text-slate-400 border-slate-800 cursor-pointer hover:border-slate-700'
                          : 'bg-slate-950 text-slate-600 border-slate-900 cursor-not-allowed'
                      }`}
                    >
                      {spd}G
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Switch Platform */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300 font-medium">Leaf / Spine 交换机平台（端口 Radix）</label>
            <div className="space-y-1.5">
              {SWITCH_PROFILES.map((sw) => {
                const active = sw.id === switchId;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => setSwitchId(sw.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-all cursor-pointer ${
                      active
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="font-mono font-semibold">{sw.label}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      ASIC: {sw.asic} · 单框 {sw.capacityTbps} Tbps · {sw.rackU}U
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Oversubscription */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300 font-medium">收敛比 (Oversubscription Ratio)</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOversubRatio(1)}
                className={`p-2.5 rounded-lg border text-left text-xs cursor-pointer ${
                  oversubRatio === 1
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-mono font-bold">1:1 无阻塞 (Non-Blocking)</div>
                <div className="text-[11px] opacity-80 mt-0.5">大模型预训练/AllReduce 标配</div>
              </button>
              <button
                type="button"
                onClick={() => setOversubRatio(2)}
                className={`p-2.5 rounded-lg border text-left text-xs cursor-pointer ${
                  oversubRatio === 2
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                <div className="font-mono font-bold">2:1 轻收敛 (Cost-Opt)</div>
                <div className="text-[11px] opacity-80 mt-0.5">推理集群/中小规模微调省光模块</div>
              </button>
            </div>
          </div>
        </div>

        {/* Right BOM & Interactive SVG Topology */}
        <div className="lg:col-span-7 space-y-4">
          {/* Topology Tier Badge + KPI Cards */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                <span className="font-bold text-sm sm:text-base text-slate-100">
                  推荐架构：{result.is3Tier ? '3-Tier Clos 胖树 (含 Super-Spine)' : '2-Tier Rail-Optimized 扁平胖树'}
                </span>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-mono border ${
                  result.is3Tier
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {result.is3Tier
                  ? `已超 2-Tier 极限 (${result.max2TierGpus} 卡)，升级 3-Tier`
                  : `2-Tier 极限容量: ${result.max2TierGpus.toLocaleString()} GPUs`}
              </span>
            </div>

            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400 font-mono">交换机总台数</div>
                <div className="text-2xl font-bold font-mono text-cyan-300 mt-1 tabular-nums">
                  {result.totalSwitches}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Leaf {result.leafCount} · Spine {result.spineCount}
                  {result.is3Tier ? ` · SS ${result.superSpineCount}` : ''}
                </div>
              </div>

              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400 font-mono">光模块 / 端点总数</div>
                <div className="text-2xl font-bold font-mono text-emerald-300 mt-1 tabular-nums">
                  {result.totalTransceivers.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  GPU侧 {result.gpuSideOptics.toLocaleString()} + Fabric {result.fabricOptics.toLocaleString()}
                </div>
              </div>

              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400 font-mono">对分总带宽</div>
                <div className="text-2xl font-bold font-mono text-amber-300 mt-1 tabular-nums">
                  {result.totalBisectionTbps} <span className="text-xs font-normal">Tbps</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  单口 {effectiveSpeed}G · {oversubRatio}:1
                </div>
              </div>

              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-3">
                <div className="text-[11px] text-slate-400 font-mono">网络层估算功耗 / U位</div>
                <div className="text-2xl font-bold font-mono text-violet-300 mt-1 tabular-nums">
                  {result.estNetworkPowerKw} <span className="text-xs font-normal">kW</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">约占 {result.totalRackU}U 机柜空间</div>
              </div>
            </div>

            {/* Live SVG Rail-Optimized Topology Visualizer */}
            <div className="rounded-xl border border-slate-800 bg-[#050912] p-4">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
                <span>LIVE TOPOLOGY BLUEPRINT · {result.is3Tier ? '3-TIER CLOS' : '2-TIER RAIL-OPTIMIZED'}</span>
                <span className="text-cyan-400">
                  单台 Leaf: {result.downlinksPerLeaf} 下行 / {result.uplinksPerLeaf} 上行 ({effectiveSpeed}G)
                </span>
              </div>

              <svg viewBox="0 0 680 260" className="w-full h-auto" role="img" aria-label="AI Fabric Clos Topology Diagram">
                {/* Background subtle grid lines */}
                <defs>
                  <linearGradient id="linkCyan" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.35" />
                  </linearGradient>
                </defs>

                {/* Tier 3: Super-Spine (only visible if 3-Tier) */}
                {result.is3Tier ? (
                  <g>
                    {[150, 260, 370, 480].map((x, idx) => (
                      <g key={idx}>
                        <rect
                          x={x - 36}
                          y={14}
                          width={72}
                          height={28}
                          rx={5}
                          fill="#1e1b4b"
                          stroke="#8b5cf6"
                          strokeWidth="1.2"
                        />
                        <text x={x} y={32} textAnchor="middle" fill="#ddd6fe" fontSize="10" fontFamily="monospace">
                          SS-{idx + 1}
                        </text>
                        {/* Connect to Spine row */}
                        {[115, 235, 355, 475, 565].map((sx, sIdx) => (
                          <line
                            key={sIdx}
                            x1={x}
                            y1={42}
                            x2={sx}
                            y2={76}
                            stroke="#8b5cf6"
                            strokeOpacity="0.24"
                            strokeWidth="1"
                          />
                        ))}
                      </g>
                    ))}
                    <text x="16" y="32" fill="#a78bfa" fontSize="10" fontFamily="monospace">
                      SUPER-SPINE ({result.superSpineCount})
                    </text>
                  </g>
                ) : (
                  <text x="340" y="28" textAnchor="middle" fill="#64748b" fontSize="11" fontFamily="monospace">
                    ✓ 高基数芯片直出 2-Tier 扁平胖树，无需 Super-Spine（节省 ~35% 光模块成本）
                  </text>
                )}

                {/* Tier 2: Spine Plane */}
                <g>
                  <text x="16" y="94" fill="#38bdf8" fontSize="10" fontFamily="monospace">
                    SPINE ({result.spineCount})
                  </text>
                  {[135, 245, 355, 465, 575].map((x, idx) => (
                    <g key={idx}>
                      <rect
                        x={x - 38}
                        y={76}
                        width={76}
                        height={30}
                        rx={5}
                        fill="#0c243a"
                        stroke="#06b6d4"
                        strokeWidth="1.3"
                      />
                      <text x={x} y={95} textAnchor="middle" fill="#bae6fd" fontSize="10" fontFamily="monospace">
                        Spine-{idx + 1}
                      </text>
                      {/* Mesh lines down to Leaf row */}
                      {[120, 210, 300, 390, 480, 570].map((lx, lIdx) => (
                        <line
                          key={lIdx}
                          x1={x}
                          y1={106}
                          x2={lx}
                          y2={148}
                          stroke="url(#linkCyan)"
                          strokeOpacity="0.32"
                          strokeWidth="1"
                        />
                      ))}
                    </g>
                  ))}
                </g>

                {/* Tier 1: Rail-Optimized Leaf Plane */}
                <g>
                  <text x="16" y="166" fill="#34d399" fontSize="10" fontFamily="monospace">
                    RAIL LEAF ({result.leafCount})
                  </text>
                  {[120, 210, 300, 390, 480, 570].map((x, idx) => (
                    <g key={idx}>
                      <rect
                        x={x - 34}
                        y={148}
                        width={68}
                        height={30}
                        rx={5}
                        fill="#06281e"
                        stroke="#10b981"
                        strokeWidth="1.3"
                      />
                      <text x={x} y={167} textAnchor="middle" fill="#a7f3d0" fontSize="10" fontFamily="monospace">
                        {idx < 5 ? `Rail #${idx}` : `Rail #${gpusPerServer - 1}`}
                      </text>
                      {/* Lines down to GPU Servers */}
                      {[170, 340, 510].map((gx, gIdx) => (
                        <line
                          key={gIdx}
                          x1={x}
                          y1={178}
                          x2={gx + (idx - 2.5) * 12}
                          y2={212}
                          stroke="#10b981"
                          strokeOpacity="0.35"
                          strokeWidth="1"
                        />
                      ))}
                    </g>
                  ))}
                </g>

                {/* Tier 0: GPU Compute Nodes */}
                <g>
                  <text x="16" y="233" fill="#fbbf24" fontSize="10" fontFamily="monospace">
                    GPU NODES ({result.servers})
                  </text>
                  {[
                    { x: 170, label: `HGX Node #1 (${gpusPerServer}×GPU)` },
                    { x: 340, label: `HGX Node #2 (${gpusPerServer}×GPU)` },
                    { x: 510, label: `Node #${result.servers} (${gpusPerServer}×GPU)` },
                  ].map((node, idx) => (
                    <g key={idx}>
                      <rect
                        x={node.x - 74}
                        y={212}
                        width={148}
                        height={34}
                        rx={6}
                        fill="#1e170a"
                        stroke="#f59e0b"
                        strokeWidth="1.3"
                      />
                      <text x={node.x} y={233} textAnchor="middle" fill="#fde68a" fontSize="10" fontFamily="monospace">
                        {node.label}
                      </text>
                    </g>
                  ))}
                </g>
              </svg>
            </div>

            {/* Detailed BOM Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3.5 space-y-1.5">
                <div className="font-mono text-cyan-300 font-semibold flex items-center gap-1.5">
                  <Cable className="w-3.5 h-3.5" />
                  线缆与光模块配比清单
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>GPU ↔ Leaf 铜缆/AOC ({effectiveSpeed}G)</span>
                  <span className="font-mono text-slate-100 tabular-nums">{result.gpuToLeafLinks.toLocaleString()} 条</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Leaf ↔ Spine 光纤跳线 ({effectiveSpeed}G DR4/DR8)</span>
                  <span className="font-mono text-slate-100 tabular-nums">{result.leafToSpineLinks.toLocaleString()} 条</span>
                </div>
                {result.is3Tier && (
                  <div className="flex justify-between text-slate-300">
                    <span>Spine ↔ Super-Spine 骨干光纤</span>
                    <span className="font-mono text-slate-100 tabular-nums">{result.spineToSuperLinks.toLocaleString()} 条</span>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-3.5 space-y-1.5">
                <div className="font-mono text-emerald-300 font-semibold flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5" />
                  工程落地提示 (Architect Note)
                </div>
                <p className="text-slate-400 leading-relaxed">
                  当前配置拆分为 <strong className="text-slate-200">{result.suCount} 个 SU（可扩展单元）</strong>，每个 SU 内同轨 GPU
                  均实现 1 跳直连。建议 GPU↔Leaf 优先采用 2~3m AEC/DAC 铜缆省电省预算，Leaf↔Spine 采用 OSFP/QSFP-DD 光模块并预留 5% 备件。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Formula Hint */}
      <div className="rounded-lg bg-slate-900/50 border border-slate-800/80 px-4 py-3 text-xs text-slate-400 flex items-start gap-2">
        <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-200">说明：</strong> 本计算器针对 AI 集群后端（Backend RDMA）计算网；生产交付时还需单独规划 Frontend
          管理/存储网（通常为 2×100G/200G vPC 接入）与 OOB 带外管理网（1G/10G）。
        </span>
      </div>
    </div>
  );
};
