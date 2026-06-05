// Mock data for the /production console.
// Lines, machines, parameter snapshots, recommendations.
import {
  LINES as MD_LINES,
  MACHINES as MD_MACHINES,
  plantById,
  type MachineStatus,
} from "@/lib/mock-data";

export type LineStatus = "running" | "slow" | "ccp_alert" | "changeover" | "down";
export type MachineDot = "green" | "amber" | "red" | "grey" | "purple";
export type RecCategory =
  | "process_parameter"
  | "deviation_response"
  | "quality_optimisation"
  | "maintenance_forecast"
  | "changeover_cleaning";
export type RecPriority = "high" | "med" | "low";

export interface ParamSnap {
  name: string;
  value: string;
  unit?: string;
  spec?: string;
  ok: boolean;
  warn?: boolean;
  trend?: number[]; // last 60 min, ~12 pts
}

export interface ProdMachine {
  id: string;
  name: string;
  step: number;
  type: "CCP" | "Prod" | "Pack" | "QC";
  ccp: boolean;
  status: MachineDot;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  parameters: ParamSnap[];
}

export interface ProdLine {
  id: string;
  name: string;
  plant: string;
  product: string;
  oee: number;
  status: LineStatus;
  outputNow: number;
  outputTarget: number;
  rateNow: number;
  rateTarget: number;
  availability: number;
  performance: number;
  quality: number;
  spark: number[]; // last hour throughput
  machines: ProdMachine[];
  alerts: { time: string; severity: "high" | "med" | "low"; text: string }[];
}

// Deterministic seeded helpers (SSR-stable).
function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 0xffffffff;
}
const trend = (base: number, n = 12, jitter = 0.04, seed = "x") =>
  Array.from({ length: n }, (_, i) => {
    const r = hashStr(`${seed}-${i}`);
    return base * (1 + Math.sin(i * 0.6) * jitter + (r - 0.5) * jitter);
  });
const spark = (base: number, n = 30, jitter = 0.08, seed = "x") =>
  Array.from({ length: n }, (_, i) => {
    const r = hashStr(`${seed}-${i}`);
    return Math.max(0, base * (1 + Math.sin(i * 0.7) * jitter + (r - 0.5) * jitter));
  });

const machineDot = (s: MachineStatus): MachineDot =>
  s === "running" ? "green" : s === "warning" ? "amber" : s === "down" ? "red"
  : s === "changeover" ? "purple" : "grey";

// Build PROD_LINES from mock-data so new lines flow through automatically.
export const PROD_LINES: ProdLine[] = MD_LINES.map((line) => {
  const machines = MD_MACHINES.filter((m) => m.lineId === line.id);
  const plant = plantById(line.plantId);
  const active = machines.filter((m) => m.status !== "down" && m.status !== "idle");
  const a = active.length ? active.reduce((s, m) => s + m.availability, 0) / active.length : 0;
  const perf = active.length ? active.reduce((s, m) => s + m.performance, 0) / active.length : 0;
  const q = active.length ? active.reduce((s, m) => s + m.quality, 0) / active.length : 0;
  const oee = a * perf * q;

  const hasDown = machines.some((m) => m.status === "down");
  const hasChange = machines.some((m) => m.status === "changeover");
  const hasWarn = machines.some((m) => m.status === "warning");
  const status: LineStatus = hasDown ? "down" : hasChange ? "changeover" : hasWarn ? "slow" : "running";

  const rateTarget = 1500 + Math.floor(hashStr(line.id + "rt") * 1500);
  const rateNow = Math.round(rateTarget * (0.55 + perf * 0.45));
  const outputTarget = rateTarget * 8;
  const outputNow = Math.round(outputTarget * (oee || 0.5));

  const alerts: ProdLine["alerts"] = [];
  machines.forEach((m) => {
    if (m.status === "down") alerts.push({ time: "just now", severity: "high", text: `${m.name} stopped` });
    else if (m.status === "warning") alerts.push({ time: "few min ago", severity: "med", text: `${m.name} parameter drift` });
    else if (m.status === "changeover") alerts.push({ time: "now", severity: "low", text: `${m.name} in changeover` });
  });

  return {
    id: line.id,
    name: line.name,
    plant: plant?.name ?? line.plantId,
    product: line.product,
    oee, status,
    availability: a, performance: perf, quality: q,
    outputNow, outputTarget, rateNow, rateTarget,
    spark: spark(rateNow || 1500, 30, 0.08, line.id),
    machines: machines.map((m, i) => ({
      id: m.id,
      name: m.name,
      step: i + 1,
      type: (m.type === "CCP" || m.type === "Prod" || m.type === "Pack" || m.type === "QC") ? m.type : "Prod",
      ccp: m.ccp,
      status: machineDot(m.status),
      oee: m.oee,
      availability: m.availability,
      performance: m.performance,
      quality: m.quality,
      parameters: (m.parameters.length ? m.parameters : [
        { name: "Status", value: m.status, unit: "", spec: "—", ok: m.status === "running" },
      ]).map((pp) => {
        const num = parseFloat(pp.value);
        const base = Number.isFinite(num) && num !== 0 ? num : 50;
        return {
          name: pp.name,
          value: pp.value,
          unit: pp.unit,
          spec: pp.spec,
          ok: pp.ok,
          warn: false,
          trend: trend(base, 12, 0.06, m.id + pp.name),
        };
      }),
    })),
    alerts,
  };
});

/* ─────────── ANALYSIS DATA ─────────── */
export const oeeTrend = (days = 7) =>
  Array.from({ length: days }, (_, i) => {
    const base = 0.78 + Math.sin(i * 0.7) * 0.05;
    return {
      label: `D-${days - 1 - i}`,
      OEE: +(base).toFixed(3),
      A: +(0.86 + Math.sin(i) * 0.04).toFixed(3),
      P: +(0.91 + Math.cos(i) * 0.03).toFixed(3),
      Q: +(0.97 + Math.sin(i * 1.3) * 0.01).toFixed(3),
      Target: 0.75,
    };
  });

export const productionVsPlan = (days = 7) =>
  Array.from({ length: days }, (_, i) => {
    const plan = 18000;
    const good = Math.round(plan * (0.78 + Math.sin(i) * 0.08));
    const reject = Math.round(plan * 0.02);
    return {
      label: `D-${days - 1 - i}`,
      Good: good,
      Rejected: reject,
      Shortfall: Math.max(0, plan - good - reject),
      Plan: plan,
    };
  });

export const hoursAnalysis = (days = 7) =>
  Array.from({ length: days }, (_, i) => ({
    label: `D-${days - 1 - i}`,
    Run: 380 + Math.round(Math.sin(i) * 30),
    PlannedDT: 30,
    UnplannedDT: 40 + Math.round(Math.cos(i) * 15),
    Changeover: 25,
    Idle: 15,
  }));

export const downtimePareto = [
  { reason: "Mechanical Stop",      planned: 0,   unplanned: 220 },
  { reason: "Changeover",           planned: 180, unplanned: 0   },
  { reason: "No Material",          planned: 0,   unplanned: 140 },
  { reason: "Operator Inefficiency",planned: 0,   unplanned: 95  },
  { reason: "Electrical",           planned: 0,   unplanned: 78  },
  { reason: "Quality Hold",         planned: 0,   unplanned: 60  },
  { reason: "Planned PM",           planned: 90,  unplanned: 0   },
  { reason: "Micro Stop",           planned: 0,   unplanned: 42  },
  { reason: "Break",                planned: 30,  unplanned: 0   },
].map((r) => ({ ...r, total: r.planned + r.unplanned }));

export const rejectionPareto = [
  { reason: "Under-weight",  qty: 412 },
  { reason: "Seal failure",  qty: 318 },
  { reason: "Over-weight",   qty: 240 },
  { reason: "Vision reject", qty: 198 },
  { reason: "Date code",     qty: 142 },
  { reason: "Shape defect",  qty: 96  },
  { reason: "Foreign matter",qty: 48  },
  { reason: "Other",         qty: 22  },
];

export const plantCompare = [
  { name: "Mumbai",      oee: 0.83, a: 0.88, p: 0.95, q: 0.99, mtbf: 5.2, output: 122000 },
  { name: "Indore",    oee: 0.71, a: 0.82, p: 0.87, q: 0.99, mtbf: 3.4, output: 64000  },
  { name: "Nashik",    oee: 0.82, a: 0.92, p: 0.91, q: 0.97, mtbf: 6.1, output: 84000  },
  { name: "Pune",    oee: 0.78, a: 0.85, p: 0.92, q: 0.97, mtbf: 4.8, output: 48000  },
  { name: "Bangalore", oee: 0.68, a: 0.81, p: 0.84, q: 0.99, mtbf: 3.1, output: 138000 },
];

/* ─────────── RECOMMENDATIONS ─────────── */
export interface Recommendation {
  id: string;
  category: RecCategory;
  priority: RecPriority;
  lineId: string;
  lineName: string;
  machine: string;
  title: string;
  body: string;
  triggers: { name: string; value: string; spec?: string; trend: number[] }[];
  impact: { units: number; inr: number };
  ageMin: number;
  rule: string;
}

const tr = (b: number) => trend(b, 12, 0.06);

export const RECOMMENDATIONS: Recommendation[] = [
  // Beverage
  { id: "REC-BV-001", category: "deviation_response", priority: "high", lineId: "L2", lineName: "Beverage Line 1", machine: "Carbonator",
    title: "CO₂ vol 3.5 vs 3.8 spec — change CO₂ cylinder",
    body: "Carbonation dropping below recipe; cylinder pressure declining. Replace cylinder before next palette.",
    triggers: [
      { name: "CO₂ vol", value: "3.5 vol", spec: "3.6–4.0", trend: tr(3.6) },
      { name: "Cylinder pressure", value: "42 bar", spec: ">50 bar", trend: tr(45) },
    ],
    impact: { units: 320, inr: 2400 }, ageMin: 4,
    rule: "CO₂ vol < 3.6 for >2min AND cylinder pressure trending down >5%/hr → DEVIATION_RESPONSE/HIGH",
  },
  { id: "REC-BV-002", category: "process_parameter", priority: "med", lineId: "L2", lineName: "Beverage Line 1", machine: "Filler",
    title: "Increase filler speed 52K → 58K bph",
    body: "CO₂ stable for 4 hrs and zero foam events — headroom to push throughput safely.",
    triggers: [
      { name: "CO₂ vol", value: "3.8 (stable 4h)", trend: tr(3.8) },
      { name: "Foam events", value: "0 /hr", trend: tr(0.5) },
    ],
    impact: { units: 1100, inr: 8200 }, ageMin: 12,
    rule: "CO₂ vol ±0.05 for >4h AND foam_events=0 → PROCESS_PARAMETER/MED",
  },
  { id: "REC-BV-003", category: "maintenance_forecast", priority: "med", lineId: "L2", lineName: "Beverage Line 1", machine: "PHE Pasteuriser",
    title: "Tighten CIP frequency 7d → 5d",
    body: "Outlet temp drift and ∆P trend show fouling onset by day 5–6.",
    triggers: [
      { name: "Outlet temp", value: "73.8°C (drift -0.4)", trend: tr(74) },
      { name: "∆P", value: "0.34 bar (+0.06)", trend: tr(0.32) },
    ],
    impact: { units: 0, inr: 4200 }, ageMin: 38,
    rule: "Outlet drift > 0.3°C AND ∆P up > 15% over 7d → MAINTENANCE_FORECAST/MED",
  },
  { id: "REC-BV-004", category: "quality_optimisation", priority: "low", lineId: "L2", lineName: "Beverage Line 1", machine: "Rotary Capper",
    title: "Recalibrate head 4 — torque Cpk 1.18",
    body: "Torque drift +1.5 Ncm on head 4. Check supplier batch and recalibrate.",
    triggers: [
      { name: "Torque H4", value: "16.0 Ncm", spec: "12-18", trend: tr(15) },
      { name: "Cpk", value: "1.18", spec: ">1.33", trend: tr(1.2) },
    ],
    impact: { units: 80, inr: 600 }, ageMin: 75,
    rule: "Cpk < 1.33 over rolling 1000 caps → QUALITY_OPTIMISATION/LOW",
  },
  { id: "REC-BV-005", category: "changeover_cleaning", priority: "low", lineId: "L2", lineName: "Beverage Line 1", machine: "Line",
    title: "Cola → Lemon: full CIP 75 min + taste panel pre-release",
    body: "Recipe & flavour change: full CIP and pre-release sensory panel mandatory.",
    triggers: [{ name: "Next SKU", value: "BEV-LEM-300", trend: tr(1) }],
    impact: { units: 0, inr: 0 }, ageMin: 110,
    rule: "Next batch flavour ≠ current → CHANGEOVER_CLEANING/LOW",
  },

  // Cookie
  { id: "REC-CK-001", category: "deviation_response", priority: "high", lineId: "L3", lineName: "Cookie Line 1", machine: "Tunnel Oven",
    title: "Z3 at 197°C vs 205°C — slow band to 92% until repair",
    body: "Element drawing +18% baseline current; Z3 not holding setpoint. Reduce band speed to 1.28 m/s.",
    triggers: [
      { name: "Z3 temp", value: "197°C", spec: "200-210", trend: tr(198) },
      { name: "Band speed", value: "1.4 m/s", trend: tr(1.4) },
      { name: "Element current", value: "8.2 A (+18%)", spec: "6-7", trend: tr(8) },
    ],
    impact: { units: 220, inr: 1650 }, ageMin: 2,
    rule: "Z3_temp < 200 for >3min AND element_current > 1.15× baseline → DEVIATION/HIGH",
  },
  { id: "REC-CK-002", category: "deviation_response", priority: "high", lineId: "L3", lineName: "Cookie Line 1", machine: "Cooling Conveyor",
    title: "Cookie exit 38°C > 35°C — extend cooling, do NOT package",
    body: "Wrapping above 35°C will cause condensation in seal. Hold at infeed.",
    triggers: [
      { name: "Exit temp", value: "38°C", spec: "<35", trend: tr(37) },
      { name: "Belt speed", value: "0.42 m/s", trend: tr(0.42) },
    ],
    impact: { units: 480, inr: 3600 }, ageMin: 5,
    rule: "exit_temp > 35°C → DEVIATION/HIGH (auto-hold)",
  },
  { id: "REC-CK-003", category: "process_parameter", priority: "med", lineId: "L3", lineName: "Cookie Line 1", machine: "Planetary Mixer",
    title: "Pre-chill flour to 14°C — dough at 22.4°C",
    body: "Dough temp at upper spec; chilled flour will avoid mixer override.",
    triggers: [
      { name: "Dough temp", value: "22.4°C", spec: "18-22", trend: tr(22) },
      { name: "Ambient", value: "27°C", trend: tr(27) },
    ],
    impact: { units: 0, inr: 1200 }, ageMin: 22,
    rule: "dough_temp ≥ 22 AND ambient > 25 → PROCESS_PARAMETER/MED",
  },
  { id: "REC-CK-004", category: "maintenance_forecast", priority: "med", lineId: "L3", lineName: "Cookie Line 1", machine: "Tunnel Oven",
    title: "Replace Z3 element at 14:15 changeover",
    body: "Element drawing +18% current, indicating end of life.",
    triggers: [{ name: "Z3 element current", value: "8.2 A", trend: tr(8) }],
    impact: { units: 0, inr: 18000 }, ageMin: 40,
    rule: "element_current > 1.15× baseline for >24h → MAINTENANCE_FORECAST/MED",
  },
  { id: "REC-CK-005", category: "quality_optimisation", priority: "low", lineId: "L3", lineName: "Cookie Line 1", machine: "Check Weigher",
    title: "Cpk 1.42 → 1.6+ achievable — moulder die inspection",
    body: "Pack weight variance correlates with moulder die wear. Inspect at next stop.",
    triggers: [{ name: "Cpk", value: "1.42", trend: tr(1.4) }],
    impact: { units: 200, inr: 1500 }, ageMin: 95,
    rule: "Cpk plateau < 1.6 over 7d → QUALITY_OPTIMISATION/LOW",
  },

  // Soap
  { id: "REC-SP-001", category: "deviation_response", priority: "high", lineId: "L1", lineName: "Soap Line 1", machine: "Plodder",
    title: "Vacuum 11 mbar > spec — clean pump filter immediately",
    body: "Plodder vacuum out of spec; filter blockage suspected. Soft bars likely without action.",
    triggers: [
      { name: "Vacuum", value: "11 mbar", spec: "<10", trend: tr(10) },
      { name: "Screw torque", value: "82%", trend: tr(80) },
    ],
    impact: { units: 380, inr: 2900 }, ageMin: 1,
    rule: "vacuum > 10 mbar for >2min → DEVIATION/HIGH",
  },
  { id: "REC-SP-002", category: "process_parameter", priority: "med", lineId: "L1", lineName: "Soap Line 1", machine: "Saponification Reactor",
    title: "Reduce reactor temp 92°C → 87°C — free alkali trending up",
    body: "Lower temp to keep free alkali below 0.1%. Recipe still in window.",
    triggers: [
      { name: "Reaction temp", value: "92°C", spec: "80-90", trend: tr(91) },
      { name: "Free alkali", value: "0.092%", spec: "<0.1", trend: tr(0.09) },
      { name: "NaOH dose", value: "+1.2%", trend: tr(1.2) },
    ],
    impact: { units: 0, inr: 2200 }, ageMin: 18,
    rule: "free_alkali > 0.085 AND temp ≥ 90 → PROCESS_PARAMETER/MED",
  },
  { id: "REC-SP-003", category: "maintenance_forecast", priority: "med", lineId: "L1", lineName: "Soap Line 1", machine: "3-Roll Mill",
    title: "Reduce roll 2 speed -6% — surface 48°C nearing scorch",
    body: "Throughput holding; reduce speed to drop surface temp under 45°C.",
    triggers: [
      { name: "Roll 2 surface", value: "48°C", spec: "<45", trend: tr(47) },
      { name: "Throughput", value: "OK", trend: tr(1) },
    ],
    impact: { units: 0, inr: 800 }, ageMin: 12,
    rule: "roll_surface > 45 AND throughput stable → MAINTENANCE_FORECAST/MED",
  },
  { id: "REC-SP-004", category: "changeover_cleaning", priority: "low", lineId: "L1", lineName: "Soap Line 1", machine: "Line",
    title: "Rose → Neem: 90 min full reactor + plodder clean",
    body: "Strong fragrance change; full CIP cycle and plodder strip required.",
    triggers: [{ name: "Next fragrance", value: "Neem", trend: tr(1) }],
    impact: { units: 0, inr: 0 }, ageMin: 130,
    rule: "fragrance change → CHANGEOVER_CLEANING/LOW",
  },

  // Masala
  { id: "REC-MS-001", category: "deviation_response", priority: "high", lineId: "L4", lineName: "Masala Line 1", machine: "VFFS",
    title: "O₂ residual 3.2% > 3% — change N₂ cylinder",
    body: "Sub-spec inert atmosphere risks shelf-life claim. Swap cylinder now.",
    triggers: [
      { name: "O₂ residual", value: "3.2%", spec: "<3", trend: tr(3) },
      { name: "N₂ flow", value: "6.4 L/min", spec: "8-10", trend: tr(7) },
    ],
    impact: { units: 600, inr: 4500 }, ageMin: 8,
    rule: "O2_residual > 3 AND N2_flow < 7 → DEVIATION/HIGH",
  },
  { id: "REC-MS-002", category: "deviation_response", priority: "high", lineId: "L4", lineName: "Masala Line 1", machine: "Pin Mill",
    title: "Mill exit 62°C — engage backup blower",
    body: "Exit temperature beyond cooling capacity; engage backup or cycle product.",
    triggers: [
      { name: "Exit temp", value: "62°C", spec: "<55", trend: tr(60) },
      { name: "Rotor speed", value: "5200 rpm", trend: tr(5200) },
    ],
    impact: { units: 280, inr: 2100 }, ageMin: 1,
    rule: "exit_temp > 55 AND blower_status=primary → DEVIATION/HIGH",
  },
  { id: "REC-MS-003", category: "process_parameter", priority: "med", lineId: "L4", lineName: "Masala Line 1", machine: "Ribbon Blender",
    title: "Reduce blend time 28 → 22 min",
    body: "Homogeneity validated at 22 min for last 5 batches; saves 6 min/batch.",
    triggers: [
      { name: "Blend time", value: "28 min", trend: tr(28) },
      { name: "Paddle torque (steady)", value: "62%", trend: tr(62) },
    ],
    impact: { units: 240, inr: 1800 }, ageMin: 35,
    rule: "homogeneity stable at t<28 over 5 batches → PROCESS_PARAMETER/MED",
  },
  { id: "REC-MS-004", category: "changeover_cleaning", priority: "high", lineId: "L4", lineName: "Masala Line 1", machine: "Line",
    title: "Sesame variant next: 40 min allergen wash + swab + QA",
    body: "Allergen flag on next SKU. Wet wash, lateral flow swab, QA sign-off mandatory.",
    triggers: [{ name: "Allergen flag", value: "Sesame", trend: tr(1) }],
    impact: { units: 0, inr: 0 }, ageMin: 50,
    rule: "next_sku.allergen ≠ current → CHANGEOVER_CLEANING/HIGH",
  },
  { id: "REC-MS-005", category: "quality_optimisation", priority: "low", lineId: "L4", lineName: "Masala Line 1", machine: "Metal Detector",
    title: "MD challenge results drifting up — recalibrate sensitivity",
    body: "Test piece detection moving toward limit. Recalibrate at next break.",
    triggers: [{ name: "MD sensitivity", value: "drift +0.1mm", trend: tr(1.5) }],
    impact: { units: 0, inr: 600 }, ageMin: 120,
    rule: "MD challenge drift > 5% over 24h → QUALITY_OPTIMISATION/LOW",
  },

  // Juice
  { id: "REC-JC-001", category: "deviation_response", priority: "high", lineId: "L5", lineName: "Juice Line 1", machine: "Cartridge Filter",
    title: "Filter ∆P 0.62 bar > 0.5 spec — replace cartridge now",
    body: "Filter saturation; turbidity will rise next. Replace cartridge.",
    triggers: [
      { name: "∆P", value: "0.62 bar", spec: "<0.5", trend: tr(0.6) },
      { name: "Turbidity", value: "1.4 NTU", trend: tr(1.4) },
    ],
    impact: { units: 520, inr: 3900 }, ageMin: 1,
    rule: "deltaP > 0.5 → DEVIATION/HIGH",
  },
  { id: "REC-JC-002", category: "deviation_response", priority: "high", lineId: "L5", lineName: "Juice Line 1", machine: "Tetra Pak Filler",
    title: "H₂O₂ residual 0.45 ppm — raise tunnel temp +4°C",
    body: "Approaching 0.5 ppm regulatory limit. Increasing tunnel evap reduces carry-over.",
    triggers: [
      { name: "H₂O₂ residual", value: "0.45 ppm", spec: "<0.5", trend: tr(0.45) },
      { name: "Tunnel temp", value: "62°C", trend: tr(62) },
    ],
    impact: { units: 0, inr: 0 }, ageMin: 6,
    rule: "H2O2 > 0.4 ppm → DEVIATION/HIGH",
  },
  { id: "REC-JC-003", category: "process_parameter", priority: "med", lineId: "L5", lineName: "Juice Line 1", machine: "UHT",
    title: "Pre-heat pulp to 65°C in buffer tank",
    body: "UHT inlet dropping 2°C; buffer pre-heat smooths outlet temperature.",
    triggers: [
      { name: "Buffer temp", value: "58°C", trend: tr(58) },
      { name: "UHT inlet", value: "67°C (-2)", trend: tr(67) },
    ],
    impact: { units: 0, inr: 800 }, ageMin: 28,
    rule: "UHT_inlet variance > ±2°C → PROCESS_PARAMETER/MED",
  },
  { id: "REC-JC-004", category: "maintenance_forecast", priority: "med", lineId: "L5", lineName: "Juice Line 1", machine: "UHT",
    title: "Steam regulator inspection — 2 divert events this week",
    body: "Steam supply instability triggering diverts. Inspect regulator next PM.",
    triggers: [
      { name: "Divert events", value: "2 /wk", trend: tr(1) },
      { name: "Steam pressure", value: "8.4 bar (±0.6)", trend: tr(8.4) },
    ],
    impact: { units: 0, inr: 5500 }, ageMin: 90,
    rule: "divert_events ≥ 2 /wk → MAINTENANCE_FORECAST/MED",
  },
  { id: "REC-JC-005", category: "changeover_cleaning", priority: "low", lineId: "L5", lineName: "Juice Line 1", machine: "Line",
    title: "Mango → Orange: full CIP 75 + SIP 90 = 165 min",
    body: "Different fruit; full CIP/SIP sequence required before next batch.",
    triggers: [{ name: "Next flavour", value: "Orange", trend: tr(1) }],
    impact: { units: 0, inr: 0 }, ageMin: 140,
    rule: "fruit change → CHANGEOVER_CLEANING/LOW",
  },
];

export const REC_CATEGORY_META: Record<RecCategory, { label: string; color: string; emoji: string }> = {
  process_parameter:    { label: "Process Parameter",    color: "var(--chart-1)", emoji: "🔵" },
  deviation_response:   { label: "Deviation Response",   color: "var(--status-down)", emoji: "🔴" },
  quality_optimisation: { label: "Quality Optimisation", color: "var(--status-running)", emoji: "🟢" },
  maintenance_forecast: { label: "Maintenance Forecast", color: "var(--status-warning)", emoji: "🟡" },
  changeover_cleaning:  { label: "Changeover & Cleaning",color: "var(--status-changeover)", emoji: "🟣" },
};
