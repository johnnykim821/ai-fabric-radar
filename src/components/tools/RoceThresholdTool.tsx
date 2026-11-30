import React, { useMemo, useState } from 'react';
import { Gauge, Copy, Check, ShieldAlert, Terminal } from 'lucide-react';

type Platform = 'nxos' | 'sonic' | 'cumulus';

export const RoceThresholdTool: React.FC = () => {
  const [speedGbps, setSpeedGbps] = useState<number>(400);
  const [mtu, setMtu] = useState<number>(4200);
  const [distanceM, setDistanceM] = useState<number>(100);
  const [platform, setPlatform] = useState<Platform>('nxos');
  const [dscp, setDscp] = useState<number>(26);
  const [copied, setCopied] = useState<boolean>(false);

  const metrics = useMemo(() => {
    // 1. Fiber propagation RTT: ~5 ns/m * 2 * distanceM (in ns)
    const propRttNs = distanceM * 10;
    // 2. Serialization + Pause reaction delay (switch ASIC + NIC MAC ~ 1.8 us + 2 * MTU serialization)
    const serDelayNs = Math.round(((mtu * 8) / speedGbps) * 2.2);
    const reactionNs = 1800;
    const totalRttNs = propRttNs + serDelayNs + reactionNs;

    // 3. In-flight Headroom bytes = Speed (Gbps) * totalRttNs / 8  (since Gbps * ns = bits)
    const bdpBytes = Math.ceil((speedGbps * totalRttNs) / 8);
    // Add 2x MTU safety margin + round up to nearest 16 KB
    const headroomKb = Math.ceil((bdpBytes + mtu * 2) / 1024 / 16) * 16;

    // 4. Recommended WRED ECN & PFC Watermarks (KB)
    // Iron rule: Kmin < Kmax < PFC XOFF < Headroom Limit
    const speedFactor = speedGbps / 100;
    const kminKb = Math.round(128 * Math.sqrt(speedFactor)); // 100G: 128KB, 400G: 256KB, 800G: 360KB
    const kmaxKb = Math.round(kminKb * 2.5);
    const pmaxPct = speedGbps >= 400 ? 15 : 10;
    const pfcXoffKb = Math.max(Math.round(kmaxKb * 1.45), headroomKb + 128);
    const pfcXonKb = Math.round(pfcXoffKb * 0.72);
    const totalQueueLimitKb = pfcXoffKb + headroomKb;
    const watchdogDetectMs = 100;
    const watchdogRestoreMs = 400;

    return {
      totalRttUs: (totalRttNs / 1000).toFixed(2),
      headroomKb,
      kminKb,
      kmaxKb,
      pmaxPct,
      pfcXoffKb,
      pfcXonKb,
      totalQueueLimitKb,
      watchdogDetectMs,
      watchdogRestoreMs,
    };
  }, [speedGbps, mtu, distanceM]);

  const generatedConfig = useMemo(() => {
    if (platform === 'nxos') {
      return `! === Cisco NX-OS (Nexus 9300-GX2 / 9364D) RoCEv2 无损队列模板 ===
! 参数基线: ${speedGbps}G | MTU ${mtu} | 线缆 ${distanceM}m | RoCE DSCP ${dscp} (CoS 3) | CNP DSCP 48

class-map type qos match-all ROCE-DATA
  match dscp ${dscp}
class-map type qos match-all ROCE-CNP
  match dscp 48

policy-map type qos AI-FABRIC-IN
  class ROCE-DATA
    set qos-group 3
  class ROCE-CNP
    set qos-group 6

! 1. 开启 CoS 3 (qos-group 3) PFC 与 Watchdog 防死锁保护
class-map type network-qos c-nq3
  match qos-group 3
policy-map type network-qos AI-NQOS
  class type network-qos c-nq3
    mtu ${mtu}
    pause pfc-cos 3
  class type network-qos class-default
    mtu ${mtu}

priority-flow-control watch-dog-interval on
priority-flow-control watch-dog shutdown-multiplier 1
! 检测阈值 ~${metrics.watchdogDetectMs}ms，自动恢复 ~${metrics.watchdogRestoreMs}ms

! 2. 配置 ECN 早期标记 (严守 Kmin ${metrics.kminKb}KB < Kmax ${metrics.kmaxKb}KB < PFC XOFF ${metrics.pfcXoffKb}KB)
policy-map type queuing AI-QUEUING-OUT
  class type queuing c-out-8q-q3
    bandwidth remaining percent 70
    random-detect minimum-threshold ${metrics.kminKb} kbytes maximum-threshold ${metrics.kmaxKb} kbytes drop-probability ${metrics.pmaxPct} weight 0 ecn
  class type queuing c-out-8q-q6
    priority level 1
  class type queuing c-out-8q-q-default
    bandwidth remaining percent 30

! 3. 全局与接口应用
system qos
  service-policy type network-qos AI-NQOS
interface ethernet 1/1-32
  mtu ${mtu}
  priority-flow-control mode on
  service-policy type qos input AI-FABRIC-IN
  service-policy type queuing output AI-QUEUING-OUT`;
    }

    if (platform === 'sonic') {
      return `# === Enterprise SONiC / Cisco Silicon One RoCEv2 阈值参考 (JSON / CLI) ===
# 基线: ${speedGbps}G | MTU ${mtu} | 线缆 ${distanceM}m | DSCP ${dscp} -> TC 3

config interface mtu Ethernet0 ${mtu}
config qos dscp-to-tc add AZURE_DSCP_TO_TC ${dscp} 3
config qos dscp-to-tc add AZURE_DSCP_TO_TC 48 6

# WRED ECN 门限 (Bytes): Kmin=${metrics.kminKb * 1024} / Kmax=${metrics.kmaxKb * 1024} / Pmax=${metrics.pmaxPct}%
config ecn -profile AZURE_LOSSLESS -gmin ${metrics.kminKb * 1024} -gmax ${metrics.kmaxKb * 1024} -gdrop ${metrics.pmaxPct}

# PFC Headroom & Watchdog (${metrics.watchdogDetectMs}ms 检测 / ${metrics.watchdogRestoreMs}ms 恢复)
config interface pfc asymmetric Ethernet0 off
config interface pfc priority Ethernet0 3 on
config pfcwd start --action drop --restoration-time ${metrics.watchdogRestoreMs} Ethernet0 ${metrics.watchdogDetectMs}`;
    }

    return `# === NVIDIA Spectrum-X / Cumulus Linux (NVUE) RoCEv2 配置参考 ===
# 基线: ${speedGbps}G | MTU ${mtu} | 线缆 ${distanceM}m | DSCP ${dscp} (PG 3)

nv set qos roce enable on
nv set qos roce mode lossless
nv set interface swp1-64 link mtu ${mtu}

# WRED ECN 早期拥塞标记 (严格低于 PFC XOFF ${metrics.pfcXoffKb} KB)
nv set qos traffic-pool lossless-pool memory-percent 50
nv set qos ecn-red traffic-class 3 min-threshold ${metrics.kminKb}kb
nv set qos ecn-red traffic-class 3 max-threshold ${metrics.kmaxKb}kb
nv set qos ecn-red traffic-class 3 probability ${metrics.pmaxPct}

# PFC Watchdog 防死锁保护
nv set qos pfc-watchdog polling-interval ${metrics.watchdogDetectMs}
nv set qos pfc-watchdog restore-time ${metrics.watchdogRestoreMs}
nv config apply`;
  }, [platform, speedGbps, mtu, distanceM, dscp, metrics]);

  const copyConfig = () => {
    navigator.clipboard.writeText(generatedConfig);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // Visual bar percentages
  const maxBar = metrics.totalQueueLimitKb;
  const kminPct = Math.min(95, Math.round((metrics.kminKb / maxBar) * 100));
  const kmaxPct = Math.min(95, Math.round((metrics.kmaxKb / maxBar) * 100));
  const xoffPct = Math.min(96, Math.round((metrics.pfcXoffKb / maxBar) * 100));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Controls */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-5">
          <div>
            <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-amber-400" />
              RoCEv2 无损以太网 (MTU / ECN / PFC) 参数速查
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              输入端口速率、MTU 与线缆距离，自动计算 Headroom BDP 与安全水线，并生成 NX-OS / SONiC / Spectrum-X 模板。
            </p>
          </div>

          {/* Link Speed */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300 font-medium">端口速率</label>
            <div className="grid grid-cols-4 gap-1.5">
              {[100, 200, 400, 800].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeedGbps(s)}
                  className={`py-2 rounded-lg text-xs font-mono border cursor-pointer ${
                    speedGbps === s
                      ? 'bg-amber-500/20 text-amber-200 border-amber-400/60 font-semibold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {s}G
                </button>
              ))}
            </div>
          </div>

          {/* MTU & DSCP */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">L2/L3 接口 MTU</label>
              <div className="grid grid-cols-2 gap-1.5">
                {[4200, 9216].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMtu(m)}
                    className={`py-2 rounded-lg text-xs font-mono border cursor-pointer ${
                      mtu === m
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {m}B
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-medium">RoCEv2 DSCP 标记</label>
              <div className="grid grid-cols-2 gap-1.5">
                {[26, 24].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDscp(d)}
                    className={`py-2 rounded-lg text-xs font-mono border cursor-pointer ${
                      dscp === d
                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    DSCP {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Distance */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <label className="text-slate-300 font-medium">单跳光纤长度（影响 PFC Headroom）</label>
              <span className="font-mono text-cyan-300">{distanceM} 米</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[30, 100, 300, 1000].map((dist) => (
                <button
                  key={dist}
                  type="button"
                  onClick={() => setDistanceM(dist)}
                  className={`py-2 rounded-lg text-xs font-mono border cursor-pointer ${
                    distanceM === dist
                      ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  {dist >= 1000 ? '1km' : `${dist}m`}
                </button>
              ))}
            </div>
          </div>

          {/* Switch OS */}
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300 font-medium">目标交换机系统 CLI 模板</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'nxos', label: 'Cisco NX-OS' },
                  { id: 'sonic', label: 'SONiC' },
                  { id: 'cumulus', label: 'Cumulus NVUE' },
                ] as { id: Platform; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlatform(p.id)}
                  className={`py-2 rounded-lg text-xs font-mono border cursor-pointer ${
                    platform === p.id
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50 font-semibold'
                      : 'bg-slate-900 text-slate-400 border-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Iron Rule Callout */}
          <div className="rounded-lg border-l-2 border-l-amber-400 bg-amber-500/10 border border-amber-500/20 p-3.5 text-xs text-amber-100/90 space-y-1">
            <div className="font-mono font-semibold text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              TAC 调优铁律：ECN 先减速，PFC 后兜底
            </div>
            <p className="leading-relaxed">
              严格保持 <code className="font-mono text-amber-200">ECN Kmin &lt; ECN Kmax &lt; PFC XOFF</code>。CNP（拥塞通知包
              DSCP 48）必须放入独立 Strict Priority 队列，确保不被数据突发阻塞。
            </p>
          </div>
        </div>

        {/* Right Gauge + Generated CLI */}
        <div className="lg:col-span-7 space-y-4">
          {/* Visual Buffer Watermark Gauge */}
          <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-100">队列缓存水线可视化 (Buffer Watermarks)</span>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                估算环路响应 RTT: <strong className="text-cyan-300">{metrics.totalRttUs} μs</strong>
              </span>
            </div>

            {/* Precision Watermark Bar */}
            <div className="space-y-2">
              <div className="relative h-7 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden flex">
                <div
                  style={{ width: `${kminPct}%` }}
                  className="bg-emerald-500/30 border-r border-emerald-400/70 flex items-center justify-center text-[10px] font-mono text-emerald-200"
                >
                  正常区
                </div>
                <div
                  style={{ width: `${Math.max(8, kmaxPct - kminPct)}%` }}
                  className="bg-cyan-500/35 border-r border-cyan-400/70 flex items-center justify-center text-[10px] font-mono text-cyan-100"
                >
                  ECN 标记
                </div>
                <div
                  style={{ width: `${Math.max(8, xoffPct - kmaxPct)}%` }}
                  className="bg-amber-500/30 border-r border-amber-400/80 flex items-center justify-center text-[10px] font-mono text-amber-200"
                >
                  缓冲裕量
                </div>
                <div className="flex-1 bg-rose-500/35 flex items-center justify-center text-[10px] font-mono text-rose-200">
                  PFC Headroom
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center font-mono">
                <div className="rounded bg-slate-950/90 border border-slate-800 p-2">
                  <div className="text-[10px] text-emerald-400">ECN Kmin</div>
                  <div className="text-sm font-bold text-slate-100 tabular-nums">{metrics.kminKb} KB</div>
                </div>
                <div className="rounded bg-slate-950/90 border border-slate-800 p-2">
                  <div className="text-[10px] text-cyan-400">ECN Kmax</div>
                  <div className="text-sm font-bold text-slate-100 tabular-nums">{metrics.kmaxKb} KB</div>
                </div>
                <div className="rounded bg-slate-950/90 border border-slate-800 p-2">
                  <div className="text-[10px] text-cyan-300">WRED Pmax</div>
                  <div className="text-sm font-bold text-slate-100 tabular-nums">{metrics.pmaxPct}%</div>
                </div>
                <div className="rounded bg-slate-950/90 border border-slate-800 p-2">
                  <div className="text-[10px] text-amber-400">PFC XOFF / XON</div>
                  <div className="text-sm font-bold text-slate-100 tabular-nums">
                    {metrics.pfcXoffKb}/{metrics.pfcXonKb}
                  </div>
                </div>
                <div className="rounded bg-slate-950/90 border border-slate-800 p-2 col-span-2 sm:col-span-1">
                  <div className="text-[10px] text-rose-400">Headroom 需求</div>
                  <div className="text-sm font-bold text-slate-100 tabular-nums">{metrics.headroomKb} KB</div>
                </div>
              </div>
            </div>
          </div>

          {/* Generated CLI Box */}
          <div className="rounded-xl border border-slate-800 bg-[#050811] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
              <span className="inline-flex items-center gap-2 text-xs font-mono text-slate-300">
                <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                {platform === 'nxos'
                  ? 'Cisco NX-OS RoCEv2 Configuration'
                  : platform === 'sonic'
                  ? 'SONiC RoCEv2 CLI'
                  : 'NVIDIA Cumulus NVUE CLI'}
              </span>
              <button
                type="button"
                onClick={copyConfig}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono bg-cyan-500/15 text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/25 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '已复制配置' : '一键复制'}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono text-cyan-100/90 overflow-x-auto leading-6 max-h-[380px]">
              <code>{generatedConfig}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
