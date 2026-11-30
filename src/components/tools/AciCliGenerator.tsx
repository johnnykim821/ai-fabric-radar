import React, { useMemo, useState } from 'react';
import { Terminal, Copy, Check, CheckSquare, Wrench } from 'lucide-react';

type ScenarioId = 'endpoint' | 'contract' | 'elam' | 'l3out' | 'apic' | 'drops';

interface ScenarioDef {
  id: ScenarioId;
  title: string;
  badge: string;
  summary: string;
  checklist: string[];
}

const SCENARIOS: ScenarioDef[] = [
  {
    id: 'endpoint',
    title: 'Endpoint / EPG 丢包与位置追踪',
    badge: 'EPM / COOP',
    summary: '排查主机不通、Endpoint Bounce、Stale IP 或 COOP 表项不同步。',
    checklist: [
      '确认源/目的 IP 是否在正确 Leaf 和正确 VRF/BD 下被学到',
      '核对 Endpoint Flag（L = Local, R = Remote, B = Bounce, V = VPC）',
      '若怀疑软硬件表项不同步，比对 Leaf EPM 与 vsh_lc HAL 表项',
    ],
  },
  {
    id: 'contract',
    title: 'Contract / vzAny 策略放行排查',
    badge: 'Zoning-Rule',
    summary: '核查 APIC 配置的 Contract 是否正确下发到 Leaf 硬件 TCAM 并命中。',
    checklist: [
      '先取出源/目的 EPG 的 pcTag（sClass / dClass）与 VRF VNID',
      '在 Leaf 检查 zoning-rule 与 hit 计数，排查 implicit deny (rule 4100/4101)',
      '检查 TCAM 利用率，避免触发 Fault F1385 导致规则静默丢弃',
    ],
  },
  {
    id: 'elam',
    title: 'Cloud Scale ASIC 硬件抓包 (ELAM)',
    badge: 'TAC 杀手锏',
    summary: '在 EX/FX/GX 系列 Leaf 硬件流水线捕获单包并精准定位 Drop Vector。',
    checklist: [
      '入向直连主机流量用 in-select 6（查 outer ipv4）；从 Spine 进的 VXLAN 包用 in-select 7（查 inner ipv4）',
      '查看 report detail 中的 drop_vector、sclass/dclass 与 rw_bd 字段',
      '排查完毕后无需重启任何进程，ELAM 对生产业务零性能影响',
    ],
  },
  {
    id: 'l3out',
    title: 'L3Out / BGP / BFD 外部路由排障',
    badge: 'Border Leaf',
    summary: '定位南北向 L3Out 路由缺失、BGP 邻居震荡、Transit 路由未下发或非对称路径。',
    checklist: [
      '在 Border Leaf 核对指定 VRF 下的 BGP / OSPF 邻居与路由表',
      '验证 External EPG (l3extInstP) 的子网掩码是否勾选 Export/Import/Security Scope',
      '用 show bgp vpnv4 unicast 确认路由是否通过 MP-BGP 反射到了其他 Compute Leaf',
    ],
  },
  {
    id: 'apic',
    title: 'APIC 集群健康与 Critical Fault 巡检',
    badge: 'Cluster / DB',
    summary: 'APIC 集群脑裂（Diverged）、分片异常、升级前体检与高频严重告警采集。',
    checklist: [
      '严禁同时重启两台 APIC！先确认哪台处于 Minority 状态',
      '通过 acidiag avread 确认所有 APIC health=255 且 fully-fit',
      '通过 acidiag rvread 确认各 Shard 副本状态均为 3/3 一致',
    ],
  },
  {
    id: 'drops',
    title: 'Leaf 物理口 CRC / 队列丢包与 ftriage 追踪',
    badge: 'Data Plane',
    summary: '核查物理光模块误码、硬件队列尾丢包以及跨 Fabric 逐跳路径追踪。',
    checklist: [
      '检查接口 CRC / Stomp / Input Discard 及光模块收发光功率',
      '在 Leaf 查看 plat internal tah 硬件队列 drop 计数',
      '在 APIC 运行 ftriage route 自动追踪源目流量经过的 Ingress/Spine/Egress 节点',
    ],
  },
];

export const AciCliGenerator: React.FC = () => {
  const [scenario, setScenario] = useState<ScenarioId>('elam');
  const [tenant, setTenant] = useState('PROD-TENANT');
  const [vrf, setVrf] = useState('PROD-VRF');
  const [srcIp, setSrcIp] = useState('10.10.1.10');
  const [dstIp, setDstIp] = useState('10.20.2.20');
  const [leafId, setLeafId] = useState('101');
  const [intf, setIntf] = useState('eth1/1');
  const [isVxlanInner, setIsVxlanInner] = useState(false);
  const [copied, setCopied] = useState(false);

  const currentScenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenario) || SCENARIOS[0],
    [scenario]
  );

  const cliOutput = useMemo(() => {
    const t = tenant.trim() || 'PROD-TENANT';
    const v = vrf.trim() || 'PROD-VRF';
    const sip = srcIp.trim() || '10.10.1.10';
    const dip = dstIp.trim() || '10.20.2.20';
    const node = leafId.trim() || '101';
    const port = intf.trim() || 'eth1/1';

    switch (scenario) {
      case 'endpoint':
        return `# === [1] 在 APIC 上定位源/目的 IP 归属的 Leaf 与 EPG ===
show endpoints ip ${sip}
show endpoints ip ${dip}
moquery -c fvCEp -f 'fv.CEp.ip=="${sip}"'

# === [2] 登录 Leaf-${node} 检查本地 Endpoint、VRF 与 Bounce 计数 ===
ssh admin@leaf-${node}
show endpoint ip ${sip}
show endpoint ip ${dip}
show endpoint vrf ${t}:${v} summary

# === [3] 检查 EPM 历史事件（排查 Endpoint 漂移 / Flapping） ===
vsh_lc -c "show system internal epm endpoint ip ${sip}"
vsh_lc -c "show system internal epm endpoint ip ${sip} detail"`;

      case 'contract':
        return `# === [1] 登录 Leaf-${node} 获取 VRF VNID 与 EPG pcTag ===
show vrf ${t}:${v} detail
show system internal epm endpoint ip ${sip} | grep -iE "epg|pctag|vrf"
show system internal epm endpoint ip ${dip} | grep -iE "epg|pctag|vrf"

# === [2] 查看该 VRF 下所有下发到硬件的 Contract Zoning-Rule ===
show zoning-rule scope <VRF-VNID> | grep -E "Rule|permit|deny|${sip}|src|dst"
show zoning-filter

# === [3] 查看实时 Policy Drop 计数与 TCAM 利用率 ===
vsh_lc -c "show platform internal hal policy aclqos stats"
moquery -c eqptcapacityPolUsage5min -f 'eqptcapacity.PolUsage5min.dn*"node-${node}"'`;

      case 'elam':
        return `# === Cisco ACI Cloud Scale (EX/FX/GX) 硬件 ELAM 抓包 ===
# 登录 Leaf-${node}，当前匹配模式: ${isVxlanInner ? 'VXLAN 内层包 (从 Spine 进 Egress Leaf)' : '常规外层 IPv4 (直连主机进 Ingress Leaf)'}
vsh_lc
debug platform internal tah elam asic 0
trigger reset
${
  isVxlanInner
    ? `trigger init in-select 7 out-select 0
set inner ipv4 src_ip ${sip} dst_ip ${dip}`
    : `trigger init in-select 6 out-select 0
set outer ipv4 src_ip ${sip} dst_ip ${dip}`
}
start
status

# 触发显示 "Triggered" 后，解析硬件转发判决与丢包原因：
report detail | grep -iE "drop_vector|rslt|sclass|dclass|rw_bd|src_vrf|permit|redirect"`;

      case 'l3out':
        return `# === [1] Border Leaf-${node} 核查 VRF ${t}:${v} 路由与 BGP/BFD 状态 ===
show ip route ${dip} vrf ${t}:${v}
show bgp ipv4 unicast summary vrf ${t}:${v}
show bgp ipv4 unicast ${dip} vrf ${t}:${v}
show bfd neighbors vrf ${t}:${v}

# === [2] 确认路由已通过 MP-BGP VPNv4 同步至 Fabric 内其他 Leaf ===
show bgp vpnv4 unicast ${dip} vrf overlay-1

# === [3] APIC 侧检查 L3Out External EPG 子网与 Scope 策略 ===
moquery -c l3extSubnet -f 'l3ext.Subnet.dn*"tn-${t}"' | grep -E "dn|ip|scope"`;

      case 'apic':
        return `# === [1] APIC 集群一致性与健康度核心巡检 ===
acidiag avread
acidiag rvread
acidiag fnvread | grep -v "active"

# === [2] 抓取所有未消除的 Critical / Major 告警 ===
moquery -c faultInst -f 'fault.Inst.severity=="critical"' | grep -E "code|dn|descr|occur|lastTransition"
moquery -c faultSummary | grep -E "code|count|severity" | head -n 40

# === [3] 检查 APIC 磁盘、内存与 NTP 时间同步 ===
df -h
ntpq -p`;

      case 'drops':
        return `# === [1] 在 APIC 运行 ftriage 逐跳追踪 ${sip} -> ${dip} 路径 ===
ftriage route -ii LEAF:${node} -dip ${dip} -sip ${sip}

# === [2] 登录 Leaf-${node} 检查接口 ${port} 物理层 CRC、光功率与队列丢包 ===
show interface ${port} counters errors
show interface ${port} transceiver details
show queuing interface ${port}

# === [3] 硬件 ASIC 级 Drop 计数器清查 ===
vsh_lc -c "show platform internal counters port ${port.replace('eth', '')} nz"
vsh_lc -c "show platform internal tah event-history drops"`;
    }
  }, [scenario, tenant, vrf, srcIp, dstIp, leafId, intf, isVxlanInner]);

  const handleCopy = () => {
    navigator.clipboard.writeText(cliOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Scenario Picker & Context Inputs */}
      <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-emerald-400" />
            Cisco ACI TAC 排障命令生成器
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            选择常见故障场景并填入上下文参数，自动拼装 APIC / Leaf `vsh_lc` 精确命令。
          </p>
        </div>

        {/* Scenario List */}
        <div className="space-y-1.5">
          <label className="text-xs text-slate-300 font-medium">1. 选择排障场景</label>
          <div className="space-y-1.5">
            {SCENARIOS.map((sc) => {
              const active = sc.id === scenario;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setScenario(sc.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{sc.title}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/80 text-emerald-300 border border-slate-800">
                      {sc.badge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Parameter Inputs */}
        <div className="space-y-3 pt-2 border-t border-slate-800">
          <label className="text-xs text-slate-300 font-medium block">2. 填入排障参数（实时注入命令）</label>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <span className="text-[11px] font-mono text-slate-400">Tenant</span>
              <input
                value={tenant}
                onChange={(e) => setTenant(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <span className="text-[11px] font-mono text-slate-400">VRF</span>
              <input
                value={vrf}
                onChange={(e) => setVrf(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <span className="text-[11px] font-mono text-slate-400">Source IP</span>
              <input
                value={srcIp}
                onChange={(e) => setSrcIp(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <span className="text-[11px] font-mono text-slate-400">Dest IP</span>
              <input
                value={dstIp}
                onChange={(e) => setDstIp(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <span className="text-[11px] font-mono text-slate-400">Leaf Node ID</span>
              <input
                value={leafId}
                onChange={(e) => setLeafId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
            <div>
              <span className="text-[11px] font-mono text-slate-400">Interface</span>
              <input
                value={intf}
                onChange={(e) => setIntf(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800 font-mono text-slate-100 focus:outline-none focus:border-emerald-500/60"
              />
            </div>
          </div>

          {scenario === 'elam' && (
            <label className="flex items-center gap-2 text-xs text-cyan-200 bg-cyan-500/10 border border-cyan-500/25 rounded-lg px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isVxlanInner}
                onChange={(e) => setIsVxlanInner(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>捕获 VXLAN 封装内层包（Egress Leaf 侧启用 `in-select 7`）</span>
            </label>
          )}
        </div>
      </div>

      {/* Right CLI Output & TAC Checklist */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-xl border border-slate-800 bg-[#050811] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/90 border-b border-slate-800">
            <span className="inline-flex items-center gap-2 text-xs font-mono text-emerald-300">
              <Terminal className="w-3.5 h-3.5" />
              {currentScenario.title}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono bg-emerald-500/15 text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/25 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '已复制 CLI' : '复制全部命令'}
            </button>
          </div>
          <pre className="p-4 text-xs sm:text-[13px] font-mono text-emerald-100/90 overflow-x-auto leading-6">
            <code>{cliOutput}</code>
          </pre>
        </div>

        {/* TAC Escalation Checklist */}
        <div className="rounded-xl border border-slate-800 bg-[#0B1120] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <CheckSquare className="w-4 h-4 text-cyan-400" />
            TAC Tech Lead 排障核查要点 ({currentScenario.badge})
          </div>
          <p className="text-xs text-slate-400">{currentScenario.summary}</p>
          <ul className="space-y-2 pt-1">
            {currentScenario.checklist.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono text-[11px] shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
