import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import {
  PLANTS, LINES, MACHINES, PLAN, oeeByPlant, plantById, plantTrend,
  SAFETY_BY_PLANT, QUALITY_BY_PLANT, COST_BY_PLANT, SUSTAINABILITY_BY_PLANT,
} from "@/lib/mock-data";
import { PROD_LINES } from "@/data/production";
import { useShift } from "@/lib/shift";
import {
  ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area,
} from "recharts";
import { Shield, ShieldCheck, IndianRupee, TrendingUp, Leaf } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";

export const Route = createFileRoute("/cxo")({
  head: () => ({ meta: [{ title: "CXO Operations — FMCG MES" }] }),
  component: CXODashboard,
});

type Status = "green" | "amber" | "red";
type Severity = "good" | "warn" | "bad";

const STATUS_TOKEN: Record<Status, string> = {
  green: "var(--chart-fill-green)",
  amber: "var(--chart-fill-amber)",
  red:   "var(--chart-fill-red)",
};

const PLANT_CODE: Record<string, string> = {
  P1: "MUM", P2: "IND", P3: "NSK", P4: "PUN", P5: "BLR",
};
const CODE_TO_PID: Record<string, string> = Object.fromEntries(
  Object.entries(PLANT_CODE).map(([pid, code]) => [code, pid]),
);

type PillarId = "safety" | "quality" | "cost" | "productivity" | "sustainability";

interface PlantValue { code: string; value: number; status: Status; }
interface SubChip { label: string; value: string; }
interface TrendPoint { label: string; value: number; status: Status; }
interface Pillar {
  id: PillarId;
  name: string;
  icon: React.ReactNode;
  heroValue: string;
  heroUnit: string;
  heroLabel: string;
  heroDelta: string;
  heroSeverity?: Severity;
  badgeCount: number;
  badgeLabel: string;
  badgeStatus: Status;
  plants: PlantValue[];
  chartTitle: string;
  chartYRange?: { min: number; max: number };
  chartYFormat?: (v: number) => string;
  subChips: SubChip[];
  trend7d: TrendPoint[];
  insightText: React.ReactNode;
  insightSeverity: Severity;
}

const statusFor = (
  thresholds: { red: (v: number) => boolean; amber: (v: number) => boolean },
  v: number,
): Status => (thresholds.red(v) ? "red" : thresholds.amber(v) ? "amber" : "green");

const worstStatus = (rows: { status: Status }[]): Status =>
  rows.some((r) => r.status === "red") ? "red"
  : rows.some((r) => r.status === "amber") ? "amber"
  : "green";

const countByStatus = (rows: { status: Status }[], ...wanted: Status[]) =>
  rows.filter((r) => wanted.includes(r.status)).length;

function buildPillars(factor: number): Pillar[] {
  const codes = PLANTS.map((p) => PLANT_CODE[p.id]);
  // Inverse factor for "lower-is-better" metrics (cost variance, carbon intensity).
  const invFactor = factor === 0 ? 1 : 1 / factor;

  // Safety · incidents in last 30 days · lower = better → off-shifts trend worse (inverse)
  const safetyV: Record<string, number> = {};
  PLANTS.forEach((p) => {
    const base = SAFETY_BY_PLANT[p.id]?.incidents30d ?? 0;
    safetyV[PLANT_CODE[p.id]] = Math.round(base * invFactor);
  });
  const safetyPlants: PlantValue[] = codes.map((c) => ({
    code: c, value: safetyV[c],
    status: statusFor({ red: (v) => v > 5, amber: (v) => v > 2 }, safetyV[c]),
  }));
  const groupIncidents = safetyPlants.reduce((s, p) => s + p.value, 0);

  // Quality · first-pass yield · higher = better → multiply by factor
  const qualityV: Record<string, number> = { MUM: 96.8, IND: 96.5, NSK: 95.1, PUN: 93.4, BLR: 97.2 };
  const qualityPlants: PlantValue[] = codes.map((c) => {
    const v = +(qualityV[c] * factor).toFixed(1);
    return { code: c, value: v, status: statusFor({ red: (vv) => vv < 95, amber: (vv) => vv < 97 }, v) };
  });
  const groupFPY = +(qualityPlants.reduce((s, p) => s + p.value, 0) / qualityPlants.length).toFixed(1);

  // Cost · budget variance MTD · lower = better → off-shifts run worse (inverse)
  const costV: Record<string, number> = { MUM: -0.8, IND: 1.6, NSK: 2.4, PUN: 6.2, BLR: -1.2 };
  const costPlants: PlantValue[] = codes.map((c) => {
    const v = +(costV[c] * invFactor).toFixed(1);
    return { code: c, value: v, status: statusFor({ red: (vv) => vv > 5, amber: (vv) => vv > 1 }, v) };
  });
  const groupCost = +(costPlants.reduce((s, p) => s + p.value, 0) / costPlants.length).toFixed(1);

  // Productivity · OEE (derived from mock-data) · higher = better → multiply by factor
  const oeePct: Record<string, number> = {};
  PLANTS.forEach((p) => { oeePct[PLANT_CODE[p.id]] = +(oeeByPlant(p.id).oee * 100 * factor).toFixed(1); });
  const productivityPlants: PlantValue[] = codes.map((c) => ({
    code: c, value: oeePct[c],
    status: statusFor({ red: (v) => v < 70, amber: (v) => v < 75 }, oeePct[c]),
  }));
  const groupOEE = +(
    productivityPlants.reduce((s, p) => s + p.value, 0) / productivityPlants.length
  ).toFixed(1);

  // Sustainability · carbon intensity · lower = better → off-shifts pollute more (inverse)
  const sustPlants: PlantValue[] = codes.map((c) => {
    const pid = CODE_TO_PID[c];
    const v = +((SUSTAINABILITY_BY_PLANT[pid]?.carbon ?? 0) * invFactor).toFixed(2);
    return { code: c, value: v, status: statusFor({ red: (vv) => vv > 2.2, amber: (vv) => vv > 1.9 }, v) };
  });
  const groupSust = +(sustPlants.reduce((s, p) => s + p.value, 0) / sustPlants.length).toFixed(2);

  // ─── Group rollups for sub-chips & per-plant mini-table rows ────────────
  // Safety
  const sfSum = (k: "openCAPA" | "overdueCAPA" | "nearMiss") =>
    PLANTS.reduce((s, p) => s + (SAFETY_BY_PLANT[p.id]?.[k] ?? 0), 0);
  const sfAvgPPE = Math.round(
    PLANTS.reduce((s, p) => s + (SAFETY_BY_PLANT[p.id]?.ppe ?? 0), 0) / PLANTS.length,
  );

  // Quality
  const qAvg = (k: "rejectRate" | "labPass") => +(
    PLANTS.reduce((s, p) => s + (QUALITY_BY_PLANT[p.id]?.[k] ?? 0), 0) / PLANTS.length
  ).toFixed(1);
  const qSum = (k: "holds" | "complaints") =>
    PLANTS.reduce((s, p) => s + (QUALITY_BY_PLANT[p.id]?.[k] ?? 0), 0);

  // Cost
  const cAvg = (k: "materialVar" | "energyVar" | "laborVar") => +(
    PLANTS.reduce((s, p) => s + (COST_BY_PLANT[p.id]?.[k] ?? 0), 0) / PLANTS.length
  ).toFixed(1);
  const cOT = PLANTS.reduce((s, p) => s + (COST_BY_PLANT[p.id]?.otHours ?? 0), 0);

  // Productivity
  const linesOnline = LINES.length;
  const machinesOnline = MACHINES.filter((m) => m.status !== "down").length;
  const planTotal = PLAN.filter((pl) => pl.status === "active" || pl.status === "completed");
  const planTarget = planTotal.reduce((s, pl) => s + pl.targetQty, 0);
  const planActual = Math.round(planTotal.reduce((s, pl) => s + pl.actualQty, 0) * factor);
  const planAttain = planTarget ? Math.round((planActual / planTarget) * 100) : 0;
  const changeovers = PLAN.length; // demo proxy: total batches scheduled MTD

  // Sustainability — production-weighted so the value matches the Sustainability
  // dashboard headline (which uses the same weighting from PROD_LINES.outputNow).
  const sAvg = (k: "energy" | "water" | "wasteDiv" | "renewable") => {
    const weights = PLANTS.map((p) =>
      PROD_LINES.filter((l) => l.plant === plantById(p.id)?.name).reduce((s, l) => s + l.outputNow, 0) || 1,
    );
    const tw = weights.reduce((s, w) => s + w, 0) || 1;
    const v = PLANTS.reduce((s, p, i) => s + (SUSTAINABILITY_BY_PLANT[p.id]?.[k] ?? 0) * weights[i], 0) / tw;
    return +v.toFixed(2);
  };
  const sRenewable = Math.round(sAvg("renewable"));

  const sign = (v: number) => `${v > 0 ? "+" : ""}${v}`;

  // ─── 7-day group trends per pillar (cumulative across plants) ───────────
  const groupTrend7 = (
    baseline: Record<string, number>,
    thresholds: { red: (v: number) => boolean; amber: (v: number) => boolean },
    opts: { aggregate?: "avg" | "sum"; variance?: number; seed?: number; decimals?: number } = {},
  ): TrendPoint[] =>
    plantTrend(baseline, { days: 7, aggregate: opts.aggregate ?? "avg", variance: opts.variance ?? 0.06, seed: opts.seed ?? 1, decimals: opts.decimals ?? 1 })
      .map((p) => ({ label: p.label, value: p.group, status: statusFor(thresholds, p.group) }));

  // For each pillar, thresholds match the per-plant chart bands defined above.
  // Safety / Cost / Sustainability — lower is better → "red: v > X, amber: v > Y".
  // Quality / Productivity — higher is better → "red: v < X, amber: v < Y".

  const safetyBaseline: Record<string, number> = {};
  PLANTS.forEach((p) => { safetyBaseline[p.id] = SAFETY_BY_PLANT[p.id]?.incidents30d ?? 0; });
  // For sum aggregate (group total of incidents per day across 5 plants).
  const safetyTrend7 = groupTrend7(
    safetyBaseline,
    { red: (v) => v > 10, amber: (v) => v > 5 },
    { aggregate: "sum", variance: 0.4, seed: 41, decimals: 1 },
  );

  const qualityBaseline: Record<string, number> = {};
  PLANTS.forEach((p) => { qualityBaseline[p.id] = QUALITY_BY_PLANT[p.id]?.fpy ?? 0; });
  const qualityTrend7 = groupTrend7(
    qualityBaseline,
    { red: (v) => v < 95, amber: (v) => v < 97 },
    { aggregate: "avg", variance: 0.03, seed: 23, decimals: 2 },
  );

  const costBaseline: Record<string, number> = {};
  PLANTS.forEach((p) => { costBaseline[p.id] = COST_BY_PLANT[p.id]?.budgetVar ?? 0; });
  const costTrend7 = groupTrend7(
    costBaseline,
    { red: (v) => v > 5, amber: (v) => v > 1 },
    { aggregate: "avg", variance: 0.3, seed: 31, decimals: 2 },
  );

  const productivityBaseline: Record<string, number> = {};
  PLANTS.forEach((p) => { productivityBaseline[p.id] = oeeByPlant(p.id).oee * 100; });
  const productivityTrend7 = groupTrend7(
    productivityBaseline,
    { red: (v) => v < 70, amber: (v) => v < 75 },
    { aggregate: "avg", variance: 0.06, seed: 11, decimals: 1 },
  );

  const sustBaseline: Record<string, number> = {};
  PLANTS.forEach((p) => { sustBaseline[p.id] = SUSTAINABILITY_BY_PLANT[p.id]?.carbon ?? 0; });
  const sustTrend7 = groupTrend7(
    sustBaseline,
    { red: (v) => v > 2.2, amber: (v) => v > 1.9 },
    { aggregate: "avg", variance: 0.06, seed: 67, decimals: 3 },
  );

  return [
    {
      id: "safety", name: "Safety", icon: <Shield className="size-3.5" />,
      heroValue: String(groupIncidents), heroUnit: "incidents", heroLabel: "Group incidents · last 30 days",
      heroDelta: "↑ 3 vs prior 30 days",
      heroSeverity: groupIncidents > 10 ? "bad" : groupIncidents > 5 ? "warn" : "good",
      badgeCount: countByStatus(safetyPlants, "red"),
      badgeLabel: "at risk", badgeStatus: worstStatus(safetyPlants),
      plants: safetyPlants,
      chartTitle: "Incidents · last 30 days · by plant",
      subChips: [
        { label: "Open CAPA", value: String(sfSum("openCAPA")) },
        { label: "Overdue", value: String(sfSum("overdueCAPA")) },
        { label: "Near-miss · 30d", value: String(sfSum("nearMiss")) },
        { label: "PPE compliance", value: `${sfAvgPPE}%` },
      ],
      trend7d: safetyTrend7,
      insightText: <><b className="font-semibold">Pune</b> · {safetyV.PUN} incidents · CAPA overdue from March</>,
      insightSeverity: "bad",
    },
    {
      id: "quality", name: "Quality", icon: <ShieldCheck className="size-3.5" />,
      heroValue: groupFPY.toFixed(1), heroUnit: "%", heroLabel: "Group first-pass yield",
      heroDelta: "↓ 0.4% vs last month · target 97%",
      heroSeverity: "warn",
      badgeCount: countByStatus(qualityPlants, "red", "amber"),
      badgeLabel: "below", badgeStatus: worstStatus(qualityPlants),
      plants: qualityPlants,
      chartTitle: "First-pass yield · by plant",
      chartYRange: { min: 92, max: 100 },
      chartYFormat: (v) => `${v}%`,
      subChips: [
        { label: "Reject rate", value: `${qAvg("rejectRate")}%` },
        { label: "QA holds", value: String(qSum("holds")) },
        { label: "Complaints · 30d", value: String(qSum("complaints")) },
        { label: "Lab pass · 1st try", value: `${qAvg("labPass")}%` },
      ],
      trend7d: qualityTrend7,
      insightText: <><b className="font-semibold">Pune</b> · FPY 93.4% · masala packer dragging group yield</>,
      insightSeverity: "warn",
    },
    {
      id: "cost", name: "Cost", icon: <IndianRupee className="size-3.5" />,
      heroValue: `${groupCost > 0 ? "+" : ""}${groupCost.toFixed(1)}`, heroUnit: "%", heroLabel: "Group budget variance MTD",
      heroDelta: "↑ 1.1% worsening vs last month",
      heroSeverity: "bad",
      badgeCount: countByStatus(costPlants, "red"),
      badgeLabel: "over", badgeStatus: worstStatus(costPlants),
      plants: costPlants,
      chartTitle: "Budget variance · by plant",
      chartYFormat: (v) => `${v > 0 ? "+" : ""}${v}%`,
      subChips: [
        { label: "Material var", value: `${sign(cAvg("materialVar"))}%` },
        { label: "Energy var", value: `${sign(cAvg("energyVar"))}%` },
        { label: "Labor var", value: `${sign(cAvg("laborVar"))}%` },
        { label: "Overtime hrs", value: cOT.toLocaleString() },
      ],
      trend7d: costTrend7,
      insightText: <><b className="font-semibold">Pune</b> · +6.2% · raw material price + yield drop hit</>,
      insightSeverity: "bad",
    },
    {
      id: "productivity", name: "Productivity", icon: <TrendingUp className="size-3.5" />,
      heroValue: String(groupOEE), heroUnit: "%", heroLabel: "Group OEE · target 75%",
      heroDelta: "↑ 1.2% vs last month",
      heroSeverity: groupOEE >= 75 ? "good" : groupOEE >= 70 ? "warn" : "bad",
      badgeCount: countByStatus(productivityPlants, "red", "amber"),
      badgeLabel: "below", badgeStatus: worstStatus(productivityPlants),
      plants: productivityPlants,
      chartTitle: "OEE · by plant",
      chartYRange: { min: 50, max: 90 },
      chartYFormat: (v) => `${v}%`,
      subChips: [
        { label: "Plan attainment", value: `${planAttain}%` },
        { label: "Output MTD", value: planActual.toLocaleString() },
        { label: "Batches", value: String(changeovers) },
        { label: "Machines up", value: `${machinesOnline}/${MACHINES.length}` },
      ],
      trend7d: productivityTrend7,
      insightText: <><b className="font-semibold">Pune</b> · OEE 60% · sachet packer down · PM due now</>,
      insightSeverity: "warn",
    },
    {
      id: "sustainability", name: "Sustainability", icon: <Leaf className="size-3.5" />,
      heroValue: groupSust.toFixed(2), heroUnit: "tCO₂e/t", heroLabel: "Group carbon intensity",
      heroDelta: "↓ 8% YoY · -30% target by 2030",
      badgeCount: countByStatus(sustPlants, "red", "amber"),
      badgeLabel: "off track", badgeStatus: worstStatus(sustPlants),
      plants: sustPlants,
      chartTitle: "Carbon intensity · by plant",
      chartYRange: { min: 1.0, max: 2.5 },
      chartYFormat: (v) => v.toFixed(2),
      subChips: [
        { label: "Energy / kg", value: `${sAvg("energy")} kWh` },
        { label: "Water / L", value: `${sAvg("water")} L` },
        { label: "Waste diverted", value: `${sAvg("wasteDiv")}%` },
        { label: "Renewable share", value: `${sAvg("renewable")}%` },
      ],
      trend7d: sustTrend7,
      insightText: <><b className="font-semibold">Group</b> · renewable {sRenewable}% · pace below 50% target 2027</>,
      insightSeverity: "warn",
    },
  ];
}

/* ─────────────────────────── page ─────────────────────────── */

type DrillHandler = (plantCode?: string) => void;

function CXODashboard() {
  const loading = useInitialLoad(300);
  const { factor } = useShift();
  const pillars = useMemo(() => buildPillars(factor), [factor]);
  const navigate = useNavigate();

  const drillTo = useCallback(
    (pillarId: PillarId, plantCode?: string) => {
      const plantId = plantCode ? CODE_TO_PID[plantCode] : undefined;
      const search = plantId ? { plant: plantId } : {};
      switch (pillarId) {
        case "safety":         navigate({ to: "/safety",         search }); break;
        case "quality":        navigate({ to: "/quality",        search }); break;
        case "cost":           navigate({ to: "/cost",           search }); break;
        case "productivity":   navigate({ to: "/production",     search }); break;
        case "sustainability": navigate({ to: "/sustainability", search }); break;
      }
    },
    [navigate],
  );

  if (loading) return <PageSkeleton kpis={5} rows={0} />;

  const month = new Date().toLocaleString("default", { month: "long", year: "numeric" });

  return (
    // min-h-full lets the page fill the viewport at 100% zoom (single row
    // stretches with auto-rows 1fr) but also grow taller than the viewport
    // when content can't compress further (e.g. at 125%+ zoom on a small
    // viewport), so main's overflow-y-auto can scroll. The row uses
    // minmax(min-content, 1fr) so each tile reserves its intrinsic content
    // height as a floor; when that floor exceeds available space the row
    // pushes the page taller instead of clipping.
    <div className="p-3 flex flex-col gap-2 min-h-full">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-base font-semibold tracking-tight">CXO Operations</h1>
        <span className="text-xs text-muted-foreground">{month} · {PLANTS.length} plants</span>
        <StatusLegend />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 sm:grid-cols-3 lg:grid-cols-5 auto-rows-[minmax(min-content,_1fr)] gap-2 items-stretch flex-1 min-h-0">
        {pillars.map((p) => (
          <PillarColumn key={p.id} pillar={p} onDrill={(code) => drillTo(p.id, code)} />
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────── status legend ─────────────────────────── */

function StatusLegend() {
  const items: { color: string; label: string; hint: string }[] = [
    { color: "var(--status-running)", label: "On target", hint: "Within threshold" },
    { color: "var(--status-warning)", label: "Watch", hint: "Approaching threshold" },
    { color: "var(--status-down)", label: "Breach", hint: "Beyond threshold · action needed" },
  ];
  return (
    <div className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5" title={it.hint}>
          <span className="size-2 rounded-full" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

/* ─────────────────────────── pillar column ─────────────────────────── */

function PillarColumn({ pillar, onDrill }: { pillar: Pillar; onDrill: DrillHandler }) {
  return (
    // min-h-full so the tile fills its row at 100% zoom (single-row grid
    // stretches to viewport) AND grows past the row when content's intrinsic
    // height exceeds the row's 1fr share (e.g. at 125%+ zoom on smaller
    // viewports). Growth bubbles up: pillar > row > grid > page wrapper >
    // main's overflow-y-auto, which then scrolls. No overflow-hidden so
    // content can never be clipped — chart uses flex-1 with a min-height
    // floor so it absorbs leftover space without driving a ResizeObserver
    // feedback loop (the floor anchors the row's min-content contribution
    // and the parent's grid-row 1fr gives the chart a parent-side definite
    // height).
    <div className="flex flex-col gap-2 bg-card border border-border rounded-lg p-3 min-w-0 min-h-full group">
      <PillarHead p={pillar} onDrill={onDrill} />
      <PillarHero p={pillar} onDrill={onDrill} />
      <PillarSparkline p={pillar} />
      <PillarChart p={pillar} onDrill={onDrill} />
      <PillarSubChips chips={pillar.subChips} />
      <PillarInsight p={pillar} />
    </div>
  );
}

function PillarHead({ p, onDrill }: { p: Pillar; onDrill: DrillHandler }) {
  const cls = p.badgeStatus === "red"
    ? "bg-status-down/15 border-status-down/40 hover:bg-status-down/25"
    : p.badgeStatus === "amber"
      ? "bg-status-warning/15 border-status-warning/40 hover:bg-status-warning/25"
      : "bg-status-running/15 border-status-running/40 hover:bg-status-running/25";
  const sentimentColor = p.badgeStatus === "red"
    ? "var(--status-down)"
    : p.badgeStatus === "amber"
      ? "var(--status-warning)"
      : "var(--status-running)";
  const atRiskCodes = p.plants
    .filter((pl) => pl.status === (p.badgeStatus === "amber" ? "amber" : "red") || (p.badgeStatus !== "green" && pl.status === "red"))
    .map((pl) => pl.code);
  const badgeTitle = atRiskCodes.length > 0
    ? `Open ${p.name} · ${p.badgeCount} ${p.badgeLabel} (${atRiskCodes.join(", ")})`
    : `Open ${p.name} dashboard`;
  return (
    <div className="flex items-center justify-between gap-2 -mx-1 px-1">
      <button
        onClick={() => onDrill()}
        className="flex items-center gap-1.5 text-sm font-medium py-0.5 rounded hover:text-primary transition text-left"
        title={`Open ${p.name} dashboard · all plants`}
      >
        <span className="text-muted-foreground">{p.icon}</span>
        {p.name}
      </button>
      <button
        onClick={() => onDrill()}
        className={cn(
          "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer transition",
          cls,
        )}
        style={{ color: sentimentColor }}
        title={badgeTitle}
      >
        <span className="size-1.5 rounded-full bg-current" />
        {p.badgeCount} {p.badgeLabel}
      </button>
    </div>
  );
}

function PillarHero({ p, onDrill }: { p: Pillar; onDrill: DrillHandler }) {
  const colorCls =
    p.heroSeverity === "bad"  ? "text-status-down"
    : p.heroSeverity === "warn" ? "text-status-warning"
    : p.heroSeverity === "good" ? "text-status-running"
    : "text-foreground";
  return (
    <button
      onClick={() => onDrill()}
      className="text-left -mx-1 px-1 py-1 rounded hover:bg-accent/30 transition cursor-pointer"
      title={`Open ${p.name} dashboard · all plants`}
    >
      <div className="flex items-baseline gap-1.5 flex-wrap">
        <span className={cn("num text-4xl font-semibold tracking-tight leading-none", colorCls)}>{p.heroValue}</span>
        <span className="text-sm text-muted-foreground">{p.heroUnit}</span>
      </div>
      {/* text-xs heroLabel keeps every tile to a single line so the chart band
          below starts at the same y across all five pillars (Safety's
          "Group incidents · last 30 days" used to wrap to 2 lines at text-sm
          and shift everything below down). */}
      <div className="text-xs text-muted-foreground mt-1.5 leading-snug truncate">{p.heroLabel}</div>
      <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug truncate">{p.heroDelta}</div>
    </button>
  );
}

function PillarChart({ p, onDrill }: { p: Pillar; onDrill: DrillHandler }) {
  const data = p.plants.map((pl) => ({ code: pl.code, value: pl.value, fill: STATUS_TOKEN[pl.status] }));
  return (
    // Chart absorbs leftover vertical space in the tile via flex-1, with a
    // min-height floor (h-32 = 128px on mobile/iPad, h-36 = 144px lg+) that
    // both prevents collapse at >100% zoom and anchors the row's min-content
    // calculation. The chart's height is parent-derived (tile flex column →
    // grid-row 1fr), not content-derived, so Recharts ResponsiveContainer
    // can't drive a feedback loop with its parent.
    <div className="flex flex-col gap-1 flex-1 min-h-0">
      <div className="text-[10px] text-muted-foreground font-medium">{p.chartTitle}</div>
      <div className="flex-1 min-h-32 lg:min-h-36 relative">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis dataKey="code" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
            <YAxis
              domain={p.chartYRange ? [p.chartYRange.min, p.chartYRange.max] : ["auto", "auto"]}
              tickFormatter={p.chartYFormat ?? ((v) => `${v}`)}
              tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
              axisLine={false}
              tickLine={false}
              width={34}
            />
            <Tooltip
              contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12, padding: "4px 8px" }}
              formatter={(v: number) => (p.chartYFormat ? p.chartYFormat(v) : v)}
              labelStyle={{ color: "var(--foreground)" }}
              cursor={{ fill: "var(--accent)", opacity: 0.1 }}
            />
            <Bar
              dataKey="value"
              radius={[3, 3, 0, 0]}
              barSize={16}
              cursor="pointer"
              onClick={(d: { code?: string }) => d?.code && onDrill(d.code)}
            >
              {data.map((d, i) => <Cell key={i} fill={d.fill} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function PillarSubChips({ chips }: { chips: SubChip[] }) {
  return (
    // Always 2×2 grid, every breakpoint. Block layout inside each chip puts
    // the label on top and the value below for consistent alignment across
    // chips regardless of value length. Compact padding + text-xs value so
    // the chip band stays short and the chart band above gets more room.
    <div className="grid grid-cols-2 gap-1 shrink-0">
      {chips.map((c) => (
        <div
          key={c.label}
          className="rounded border border-border bg-background/40 px-1.5 py-1 min-w-0"
          title={c.label}
        >
          <div className="text-[9px] uppercase tracking-wider text-muted-foreground truncate mb-0.5">{c.label}</div>
          <div className="num text-xs font-semibold tabular-nums leading-tight truncate">{c.value}</div>
        </div>
      ))}
    </div>
  );
}

function PillarSparkline({ p }: { p: Pillar }) {
  const heroColor =
    p.heroSeverity === "bad" ? "var(--status-down)"
    : p.heroSeverity === "warn" ? "var(--status-warning)"
    : p.heroSeverity === "good" ? "var(--status-running)"
    : "var(--primary)";
  const gradId = `spark-grad-${p.id}`;
  // Dots match the line + gradient (heroColor) so the whole sparkline reads
  // as one cohesive severity signal aligned with the hero metric above.
  const renderDot = (props: { cx?: number; cy?: number; payload?: TrendPoint; index?: number }) => {
    const { cx, cy, payload, index } = props;
    if (cx == null || cy == null || !payload) return <g key={`spark-dot-${index ?? 0}`} />;
    return (
      <circle
        key={`spark-dot-${index ?? 0}`}
        cx={cx}
        cy={cy}
        r={3}
        fill={heroColor}
        stroke="var(--card)"
        strokeWidth={1.5}
      />
    );
  };
  return (
    <div className="shrink-0">
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground mb-1">
        Last 7 days · all plants
      </div>
      <div className="h-[136px] border border-border rounded overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={p.trend7d} margin={{ top: 6, right: 8, left: 6, bottom: 4 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={heroColor} stopOpacity={0.45} />
                <stop offset="100%" stopColor={heroColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" hide />
            <Tooltip
              contentStyle={{
                background: "var(--popover)", border: "1px solid var(--border)",
                borderRadius: 6, fontSize: 12, padding: "4px 8px",
              }}
              labelStyle={{ color: "var(--foreground)", fontWeight: 600 }}
              formatter={(v: number) => [p.chartYFormat ? p.chartYFormat(v) : v.toFixed(2), p.name]}
              cursor={{ stroke: "var(--border)", strokeWidth: 1 }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={heroColor}
              strokeWidth={1.5}
              fill={`url(#${gradId})`}
              dot={renderDot}
              activeDot={{ r: 4.5, strokeWidth: 1.5, stroke: "var(--card)" }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function PillarInsight({ p }: { p: Pillar }) {
  const cls =
    p.insightSeverity === "bad"  ? "border-l-status-down bg-status-down/10 text-status-down"
    : p.insightSeverity === "warn" ? "border-l-status-warning bg-status-warning/10 text-status-warning"
    : "border-l-status-running bg-status-running/10 text-status-running";
  return (
    <div className={cn(
      "border-l-2 rounded-r px-2 py-1.5 text-[10px] leading-snug mt-auto",
      // Min-height = two lines worth of text at this font size + padding.
      // Guarantees the box is the same height across all five pillars even if
      // one insight wraps and another doesn't at a given zoom level.
      "min-h-[44px] flex items-center",
      cls,
    )}>
      <span>{p.insightText}</span>
    </div>
  );
}
