import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { KpiCard } from "@/components/KpiCard";
import {
  PLANTS, SAFETY_BY_PLANT, plantById, LINES, lineById, plantTrend,
} from "@/lib/mock-data";
import { PlantTrendChart } from "@/components/PlantTrendChart";
import {
  ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area, ReferenceLine, LineChart, Line, Legend, ComposedChart,
} from "recharts";
import {
  Shield, ShieldCheck, AlertTriangle, Flame,
  Wind, HardHat, Activity,
} from "lucide-react";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { PlantSelector } from "@/components/PlantSelector";
import { LineCarousel } from "@/components/LineCarousel";
import { SafetyIncidentsModal, type IncidentCategory } from "@/components/SafetyIncidentsModal";
import { ParetoChart } from "@/components/ParetoChart";
import { DateRangePicker, DEFAULT_RANGE, type DateRange } from "@/components/DateRangePicker";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { SAFETY_RECS, STANDARD_COLUMNS } from "@/data/recommendations";
import { cn } from "@/lib/utils";

const search = z.object({ plant: z.string().optional(), line: z.string().optional() });
export const Route = createFileRoute("/safety")({
  head: () => ({ meta: [{ title: "Safety — FMCG MES" }] }),
  validateSearch: search,
  component: SafetyPage,
});

// Sharp colors for table-cell text and dots.
const STATUS_TOKEN = {
  red:   "var(--status-down)",
  amber: "var(--status-warning)",
  green: "var(--status-running)",
} as const;
// Softer fills for large coloured areas (chart bars, plant tiles).
const FILL_TOKEN = {
  red:   "var(--chart-fill-red)",
  amber: "var(--chart-fill-amber)",
  green: "var(--chart-fill-green)",
} as const;

function statusFor(v: number, thresholds: { red: (v: number) => boolean; amber: (v: number) => boolean }) {
  return thresholds.red(v) ? "red" : thresholds.amber(v) ? "amber" : "green";
}

function SafetyPage() {
  const loading = useInitialLoad(400);
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/safety" });
  const plantId = s.plant && PLANTS.some((p) => p.id === s.plant) ? s.plant : undefined;
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);

  if (loading) return <PageSkeleton kpis={6} rows={5} />;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Safety</h1>
        <PlantSelector value={plantId} onChange={setPlant} label="" />
      </div>

      <Tabs defaultValue="live">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <TabsList>
            <TabsTrigger value="live">Live</TabsTrigger>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
            <TabsTrigger value="recommend">Recommendations</TabsTrigger>
          </TabsList>
          <DateRangePicker value={range} onChange={setRange} />
        </div>
        <TabsContent value="live" className="mt-4 space-y-4">
          {plantId ? <SinglePlantView plantId={plantId} /> : <AllPlantsView onPickPlant={setPlant} />}
        </TabsContent>
        <TabsContent value="analysis" className="mt-4 space-y-4">
          <SafetyAnalysisTab plantId={plantId} />
        </TabsContent>
        <TabsContent value="recommend" className="mt-4 space-y-4">
          <SafetyRecommendationsTab plantId={plantId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ───────────────────────── All Plants view ─────────────────────────────── */

function AllPlantsView({ onPickPlant }: { onPickPlant: (id: string) => void }) {
  const [modal, setModal] = useState<{ category: IncidentCategory; count: number } | null>(null);
  const openModal = (category: IncidentCategory, count: number) => setModal({ category, count });
  const rows = useMemo(() => PLANTS.map((p) => {
    const k = SAFETY_BY_PLANT[p.id];
    return {
      plant: p, ...k,
      violationsStatus:  statusFor(k.violations30d, { red: (v) => v > 15, amber: (v) => v > 5 }),
      incidentsStatus:   statusFor(k.incidents30d, { red: (v) => v >  5, amber: (v) => v > 2 }),
      ltifrStatus:       statusFor(k.ltifr, { red: (v) => v > 1.0, amber: (v) => v > 0.5 }),
      ppeStatus:         statusFor(k.ppe,   { red: (v) => v < 90,  amber: (v) => v < 95 }),
    };
  }), []);

  // Group aggregates
  const totalViolations = rows.reduce((s, r) => s + r.violations30d, 0);
  const groupLTIFR  = +(rows.reduce((s, r) => s + r.ltifr, 0) / rows.length).toFixed(2);
  const totalNear   = rows.reduce((s, r) => s + r.nearMiss, 0);
  const avgPPE      = +(rows.reduce((s, r) => s + r.ppe, 0) / rows.length).toFixed(0);
  const totalCAPA   = rows.reduce((s, r) => s + r.openCAPA, 0);
  const overdueCAPA = rows.reduce((s, r) => s + r.overdueCAPA, 0);
  const totalPermits = rows.reduce((s, r) => s + r.activePermits, 0);
  const expiredPermits = rows.reduce((s, r) => s + r.expiredPermits, 0);

  // 30-day incidents trend per plant. Each plant's daily incident is sparse but we
  // generate a continuous trend that ends near each plant's incidents30d for context.
  const incidentsTrend = useMemo(() => {
    const baseline: Record<string, number> = {};
    rows.forEach((r) => { baseline[r.plant.id] = r.incidents30d; });
    return plantTrend(baseline, { days: 30, variance: 0.4, seed: 41, decimals: 1 });
  }, [rows]);

  // 6-month near-miss trend (synthesized)
  const nearTrend = Array.from({ length: 6 }, (_, i) => {
    const month = new Date(2025, 11 + i, 1).toLocaleString("default", { month: "short" });
    return { month, NearMiss: 110 + i * 8 + Math.round(Math.sin(i) * 12) };
  });

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard label="Violations · 30d" value={totalViolations.toString()}
          accent={totalViolations <= 15 ? "running" : totalViolations <= 30 ? "warning" : "down"}
          icon={<Shield className="size-4" />} hint="PPE · permit · SOP breaches"
          onClick={() => openModal("violations", totalViolations)} drillHint={`View ${totalViolations} violations`} />
        <KpiCard label="Incidents · 30d" value={rows.reduce((s, r) => s + r.incidents30d, 0).toString()}
          accent={rows.reduce((s, r) => s + r.incidents30d, 0) <= 5 ? "running" : rows.reduce((s, r) => s + r.incidents30d, 0) <= 15 ? "warning" : "down"}
          icon={<ShieldCheck className="size-4" />} hint="first-aid + recordable cases"
          onClick={() => openModal("incidents", rows.reduce((s, r) => s + r.incidents30d, 0))} drillHint="View incident records" />
        <KpiCard label="Near-miss · 30d" value={totalNear.toString()} accent="running" icon={<AlertTriangle className="size-4" />}
          hint="target ≥30/plant · higher = better"
          onClick={() => openModal("nearMiss", totalNear)} drillHint={`View ${totalNear} near-miss reports`} />
        <KpiCard label="PPE Compliance" value={`${avgPPE}%`} accent={avgPPE >= 95 ? "running" : "warning"}
          icon={<HardHat className="size-4" />} hint="target ≥95%"
          onClick={() => openModal("ppe", 100 - avgPPE)} drillHint={`View ${100 - avgPPE} non-compliance records`} />
      </div>
      <SafetyIncidentsModal
        category={modal?.category ?? null}
        count={modal?.count ?? 0}
        open={modal !== null}
        onOpenChange={(o) => { if (!o) setModal(null); }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Incidents · last 30 days · by plant</CardTitle></CardHeader>
          <CardContent>
            <PlantTrendChart
              data={incidentsTrend}
              plants={rows.map((r) => ({ id: r.plant.id, name: r.plant.name, code: r.plant.name.replace(" Plant", "") }))}
              yDomain={[0, "auto"]}
              yFormat={(v) => `${v.toFixed(0)}`}
              valueFormat={(v) => `${v.toFixed(1)} incidents`}
              ucl={5}
              lcl={0}
              height={240}
            />
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Near-miss Reporting · 6 months</CardTitle></CardHeader>
          <CardContent>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={nearTrend} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gNear" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--status-running)" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="var(--status-running)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                  <Area type="monotone" dataKey="NearMiss" stroke="var(--status-running)" strokeWidth={2} fill="url(#gNear)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <PillarStatusRow />

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Plants · drill down</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground border-b border-border">
                <th className="text-left font-medium py-2 pr-3">Plant</th>
                <th className="text-right font-medium py-2 pr-3">Incidents · 30d</th>
                <th className="text-right font-medium py-2 pr-3">Violations · 30d</th>
                <th className="text-right font-medium py-2 pr-3">LTIFR</th>
                <th className="text-right font-medium py-2 pr-3">Near-miss</th>
                <th className="text-right font-medium py-2 pr-3">PPE %</th>
                <th className="text-right font-medium py-2 pr-3">Open CAPA</th>
                <th className="text-right font-medium py-2 pr-3">Permits</th>
                <th className="text-right font-medium py-2 pr-3">Training %</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.plant.id} onClick={() => onPickPlant(r.plant.id)}
                  className="border-b border-border last:border-0 hover:bg-sidebar-accent/40 cursor-pointer transition">
                  <td className="py-3 pr-3 font-medium">{r.plant.name}</td>
                  <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.incidentsStatus as keyof typeof STATUS_TOKEN] }}>{r.incidents30d}</td>
                  <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.violationsStatus as keyof typeof STATUS_TOKEN] }}>{r.violations30d}</td>
                  <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.ltifrStatus as keyof typeof STATUS_TOKEN] }}>{r.ltifr.toFixed(2)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{r.nearMiss}</td>
                  <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.ppeStatus as keyof typeof STATUS_TOKEN] }}>{r.ppe}%</td>
                  <td className="py-3 pr-3 text-right num">
                    {r.openCAPA}
                    {r.overdueCAPA > 0 && <span className="text-status-down ml-1">·{r.overdueCAPA}o</span>}
                  </td>
                  <td className="py-3 pr-3 text-right num">
                    {r.activePermits}
                    {r.expiredPermits > 0 && <span className="text-status-down ml-1">·{r.expiredPermits}x</span>}
                  </td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{r.trainingCurrent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <RecommendationsTable title="Top Safety Recommendations · All Plants" rows={SAFETY_RECS} columns={STANDARD_COLUMNS} />
    </>
  );
}

/* ───────────────────────── Single plant view ───────────────────────────── */

/**
 * Distribute an integer `total` across `lineIds` deterministically so that the
 * per-line counts SUM EXACTLY to `total`. Uses a salt so different metrics get
 * different but stable distributions. Result is keyed by line id.
 */
function distributeCount(total: number, lineIds: string[], salt: string): Record<string, number> {
  const out: Record<string, number> = {};
  if (lineIds.length === 0) return out;
  // Stable per-line weight in [1, 1.5).
  const hashStr = (s: string) => {
    let x = 2166136261;
    for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); }
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  };
  const weights = lineIds.map((id) => 1 + hashStr(id + salt) * 0.5);
  const sumW = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sumW) * total);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = total - floored.reduce((a, b) => a + b, 0);
  // Hand out the remainder to lines with the largest fractional part — most
  // "deserving" of the extra unit. Stable tiebreaker by index.
  const fracOrder = raw
    .map((v, i) => ({ i, frac: v - floored[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let j = 0; j < remainder && j < fracOrder.length; j++) floored[fracOrder[j].i] += 1;
  // safety: if rounding caused negative (shouldn't), clamp to 0.
  lineIds.forEach((id, i) => { out[id] = Math.max(0, floored[i]); });
  // re-balance if clamping happened (rare)
  const drift = total - Object.values(out).reduce((a, b) => a + b, 0);
  if (drift !== 0 && lineIds[0]) out[lineIds[0]] += drift;
  return out;
}

function SinglePlantView({ plantId }: { plantId: string }) {
  const k = SAFETY_BY_PLANT[plantId];
  const s = Route.useSearch();
  const [lineId, setLineId] = useState<string | undefined>(
    s.line && LINES.some((l) => l.id === s.line && l.plantId === plantId) ? s.line : undefined,
  );
  const line = lineId ? lineById(lineId) : undefined;
  const [modal, setModal] = useState<{ category: IncidentCategory; count: number } | null>(null);
  const openModal = (category: IncidentCategory, count: number) => setModal({ category, count });

  // Deterministic per-line distributions whose sums equal the plant totals.
  // The same maps are used by the LineCarousel KPIs and the top KPI cards
  // (when a line is selected) so the breakdown reconciles end-to-end.
  const plantLineIds = useMemo(
    () => LINES.filter((l) => l.plantId === plantId).map((l) => l.id),
    [plantId],
  );
  const byLine = useMemo(() => ({
    violations30d: distributeCount(k.violations30d, plantLineIds, "v"),
    incidents30d:  distributeCount(k.incidents30d,  plantLineIds, "i"),
    nearMiss:      distributeCount(k.nearMiss,      plantLineIds, "n"),
    openCAPA:      distributeCount(k.openCAPA,      plantLineIds, "c"),
    overdueCAPA:   distributeCount(k.overdueCAPA,   plantLineIds, "o"),
    activePermits: distributeCount(k.activePermits, plantLineIds, "p"),
  }), [k, plantLineIds]);

  // PPE compliance is a percentage — apply a small per-line delta around the
  // plant baseline (doesn't need to sum), clamped 78–100.
  const ppeFor = (lid: string) => {
    let h = 0;
    for (const c of lid + "ppe") h = (h * 31 + c.charCodeAt(0)) | 0;
    const delta = ((h % 9) - 4);
    return Math.max(78, Math.min(100, k.ppe + delta));
  };

  const lineSplit = lineId
    ? {
        violations30d: byLine.violations30d[lineId] ?? 0,
        incidents30d:  byLine.incidents30d[lineId]  ?? 0,
        openCAPA:      byLine.openCAPA[lineId]      ?? 0,
        overdueCAPA:   byLine.overdueCAPA[lineId]   ?? 0,
        activePermits: byLine.activePermits[lineId] ?? 0,
        nearMiss:      byLine.nearMiss[lineId]      ?? 0,
        ppe:           ppeFor(lineId),
      }
    : {
        violations30d: k.violations30d,
        incidents30d:  k.incidents30d,
        openCAPA:      k.openCAPA,
        overdueCAPA:   k.overdueCAPA,
        activePermits: k.activePermits,
        nearMiss:      k.nearMiss,
        ppe:           k.ppe,
      };

  return (
    <>
      <LineCarousel
        plantId={plantId}
        value={lineId}
        onChange={setLineId}
        showOutput={false}
        kpiFor={(l) => {
          // Same per-line map used by the KPI cards — line counts sum exactly to k.incidents30d.
          const incidents = byLine.incidents30d[l.id] ?? 0;
          return {
            label: "Incidents · 30d",
            value: incidents.toString(),
            tone: incidents === 0 ? "green" : incidents <= 2 ? "amber" : "red",
          };
        }}
      />
      {line && (
        <div className="text-xs text-muted-foreground">
          Showing safety signals for <span className="text-foreground font-medium">{line.name}</span>.
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard label={lineId ? "Violations · Line" : "Violations · 30d"} value={lineSplit.violations30d.toString()}
          accent={lineSplit.violations30d <= 5 ? "running" : lineSplit.violations30d <= 15 ? "warning" : "down"}
          icon={<Shield className="size-4" />} hint="PPE · permit · SOP breaches"
          onClick={() => openModal("violations", lineSplit.violations30d)} drillHint={`View ${lineSplit.violations30d} violations`} />
        <KpiCard label={lineId ? "Incidents · Line" : "Incidents · 30d"} value={lineSplit.incidents30d.toString()}
          accent={lineSplit.incidents30d <= 2 ? "running" : lineSplit.incidents30d <= 5 ? "warning" : "down"}
          icon={<ShieldCheck className="size-4" />} hint={`LTIFR ${k.ltifr.toFixed(2)} · target <1.0`}
          onClick={() => openModal("incidents", lineSplit.incidents30d)} drillHint={`View ${lineSplit.incidents30d} incidents`} />
        <KpiCard label={lineId ? "Near-miss · Line" : "Near-miss · 30d"} value={lineSplit.nearMiss.toString()} accent="running"
          icon={<AlertTriangle className="size-4" />} hint="target ≥30/month"
          onClick={() => openModal("nearMiss", lineSplit.nearMiss)} drillHint={`View ${lineSplit.nearMiss} near-miss reports`} />
        <KpiCard label={lineId ? "PPE · Line" : "PPE Compliance"} value={`${lineSplit.ppe}%`}
          accent={lineSplit.ppe >= 95 ? "running" : "warning"} icon={<HardHat className="size-4" />} hint="target ≥95%"
          onClick={() => openModal("ppe", 100 - lineSplit.ppe)} drillHint={`View ${100 - lineSplit.ppe} non-compliance records`} />
      </div>
      <SafetyIncidentsModal
        category={modal?.category ?? null}
        count={modal?.count ?? 0}
        open={modal !== null}
        onOpenChange={(o) => { if (!o) setModal(null); }}
      />

      <LiveSignalsRow plantId={plantId} />

      <PillarStatusRow />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <RecommendationsTable title={`Top Safety Recommendations · ${plantById(plantId)?.name ?? "Plant"}`} rows={SAFETY_RECS} columns={STANDARD_COLUMNS} plantId={plantId} />
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Open CAPA · Safety</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {CAPA_LIST.slice(0, lineSplit.openCAPA).map((c, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-border bg-card p-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight truncate">{c.title}</div>
                  <div className="text-[11px] text-muted-foreground">{c.source} · {c.owner}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className={cn("num text-sm font-semibold", c.overdue ? "text-status-down" : "text-foreground")}>
                    {c.dueIn}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {c.overdue ? "overdue" : "days left"}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/* ───────────────────────── Shared blocks ───────────────────────────────── */

function PillarStatusRow() {
  const pillars = [
    { name: "People",        icon: <HardHat className="size-3.5" />,        open: 4, status: "amber" },
    { name: "Machine",       icon: <Activity className="size-3.5" />,       open: 2, status: "amber" },
    { name: "Chemical",      icon: <Flame className="size-3.5" />,          open: 1, status: "green" },
    { name: "Process",       icon: <Wind className="size-3.5" />,           open: 3, status: "amber" },
    { name: "Fire",          icon: <Flame className="size-3.5" />,          open: 0, status: "green" },
    { name: "Environmental", icon: <AlertTriangle className="size-3.5" />,  open: 1, status: "green" },
  ] as const;
  return (
    <Card className="bg-card">
      <CardHeader className="pb-2"><CardTitle className="text-sm">Pillar Status</CardTitle></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {pillars.map((p) => {
            const cls = p.status === "red" ? "border-status-down/40 bg-status-down/5 text-status-down"
              : p.status === "amber" ? "border-status-warning/40 bg-status-warning/5 text-status-warning"
              : "border-status-running/40 bg-status-running/5 text-status-running";
            return (
              <div key={p.name} className={cn("rounded-md border p-3", cls)}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    {p.icon} {p.name}
                  </div>
                  <span className={cn("size-1.5 rounded-full bg-current")} />
                </div>
                <div className="num text-xl font-semibold mt-1 text-foreground">{p.open}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">open items</div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function LiveSignalsRow({ plantId }: { plantId: string }) {
  // Deterministic plant-specific sensor readings
  const seed = plantId.charCodeAt(1);
  const sensors = [
    { name: "CO₂",   value: 700 + (seed % 7) * 80,   unit: "ppm", limit: 5000, fmt: (v: number) => `${v}` },
    { name: "NH₃",   value: +(2.4 + (seed % 5) * 0.3).toFixed(1),   unit: "ppm", limit: 25,   fmt: (v: number) => v.toFixed(1) },
    { name: "Cl₂",   value: +(0.1 + (seed % 4) * 0.05).toFixed(2),  unit: "ppm", limit: 1.0,  fmt: (v: number) => v.toFixed(2) },
    { name: "O₂",    value: +(20.8 - (seed % 3) * 0.1).toFixed(1),  unit: "%",   limit: 19.5, fmt: (v: number) => v.toFixed(1), invert: true },
    { name: "Dust",  value: +(0.8 + (seed % 6) * 0.2).toFixed(1),   unit: "mg/m³", limit: 5,  fmt: (v: number) => v.toFixed(1) },
    { name: "LPG",   value: 0,                                     unit: "%LEL", limit: 10,  fmt: (v: number) => v.toFixed(1) },
  ];
  const sprinklerBar = +(7.4 - (seed % 4) * 0.1).toFixed(1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card className="bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Gas Detection</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {sensors.map((s) => {
              const ok = s.invert ? s.value > s.limit : s.value < s.limit;
              const warnZone = s.invert
                ? s.value > s.limit && s.value < s.limit * 1.05
                : s.value > s.limit * 0.7 && s.value < s.limit;
              const cls = !ok ? "border-status-down/50 bg-status-down/10 text-status-down"
                : warnZone ? "border-status-warning/40 bg-status-warning/5 text-status-warning"
                : "border-status-running/30 bg-status-running/5 text-status-running";
              return (
                <div key={s.name} className={cn("rounded-md border p-2.5", cls)}>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{s.name}</div>
                  <div className="num text-lg font-semibold text-foreground">{s.fmt(s.value)}<span className="text-[10px] text-muted-foreground ml-1">{s.unit}</span></div>
                  <div className="text-[9px] uppercase tracking-wider">limit {s.fmt(s.limit)}</div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Fire & Egress · Live</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2">
            <SignalTile label="Fire Panel" value="Normal" status="green" />
            <SignalTile label="Sprinkler Press." value={`${sprinklerBar} bar`} status={sprinklerBar >= 7 ? "green" : "amber"} />
            <SignalTile label="Isolated Zones" value="0" status="green" />
            <SignalTile label="E-stops · shift" value="0" status="green" />
            <SignalTile label="Workers in CS" value="2" status="amber" />
            <SignalTile label="Stop-work orders" value="0" status="green" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SignalTile({ label, value, status }: { label: string; value: string; status: "green" | "amber" | "red" }) {
  const cls = status === "red" ? "border-status-down/50 bg-status-down/10 text-status-down"
    : status === "amber" ? "border-status-warning/40 bg-status-warning/5 text-status-warning"
    : "border-status-running/30 bg-status-running/5 text-status-running";
  return (
    <div className={cn("rounded-md border p-2.5", cls)}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="num text-base font-semibold text-foreground">{value}</div>
    </div>
  );
}

const CAPA_LIST = [
  { title: "Install vacuum lifter · L2 bag dump",       source: "Near-miss",  owner: "Engg",   dueIn: 14, overdue: false },
  { title: "Re-coat L4 wet zone · anti-slip",           source: "Audit",      owner: "Facilities", dueIn: 3,  overdue: false },
  { title: "Interlock guard · moulder unjam access",    source: "Incident",   owner: "Maint",  dueIn: -2, overdue: true  },
  { title: "Refresher · confined space rescue · 6 ops", source: "Compliance", owner: "EHS",    dueIn: 7,  overdue: false },
  { title: "Replace dust extraction filter · mill",     source: "Pattern",    owner: "Utilities", dueIn: -5, overdue: true  },
  { title: "Update SOP · syrup tank sampling tap",      source: "Near-miss",  owner: "Process", dueIn: 21, overdue: false },
  { title: "Toolbox refresh · Shift B noise zone PPE",  source: "Audit",      owner: "Supervisor", dueIn: 5, overdue: false },
  { title: "ATEX area audit · masala mill room",        source: "Predictive", owner: "EHS",    dueIn: 28, overdue: false },
] as const;

/* ─────────────────────────── Analysis tab ─────────────────────────────── */

function SafetyAnalysisTab({ plantId }: { plantId?: string }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";

  // 12-month LTIFR multi-line by plant
  const ltifrTrend = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(2025, 5 + i, 1).toLocaleString("default", { month: "short" });
    const row: Record<string, string | number> = { month };
    PLANTS.forEach((p) => {
      const base = SAFETY_BY_PLANT[p.id].ltifr;
      row[p.name.replace(" Plant", "")] = +(base + Math.sin(i + p.id.charCodeAt(1)) * 0.1).toFixed(2);
    });
    return row;
  });
  const lineColors = ["#00AAFF", "#F1893F", "#3CC2C0", "#40BEFF", "#9F7BE0"];

  // Incident category Pareto (ParetoChart handles sort + cumulative line)
  const incidents = [
    { label: "Manual handling", value: 14 },
    { label: "Slips/trips",     value: 11 },
    { label: "Chemical splash", value: 7  },
    { label: "Machine pinch",   value: 6  },
    { label: "Heat / steam",    value: 4  },
    { label: "Other",           value: 3  },
  ];

  // Time-of-day heatmap data (shift × day)
  const tod = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const shifts = ["A · 06–14", "B · 14–22", "C · 22–06"];
  const seed = (plantId ?? "all").charCodeAt(0);
  const grid = shifts.map((s, si) => tod.map((_, di) => Math.abs(Math.sin(si * 7 + di * 3 + seed)) * 6));

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">LTIFR · 12-month trend · {scope}</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={ltifrTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} domain={[0, 2]} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                  <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                  <ReferenceLine y={1} stroke="var(--status-warning)" strokeDasharray="3 3" label={{ value: "target", fontSize: 10, fill: "var(--muted-foreground)" }} />
                  {PLANTS.map((p, i) => (
                    <Line key={p.id} type="monotone" dataKey={p.name.replace(" Plant", "")} stroke={lineColors[i]} strokeWidth={1.5} dot={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Incident Pareto · 30d</CardTitle></CardHeader>
          <CardContent>
            <ParetoChart
              data={incidents}
              valueAxisLabel="Count"
              valueFormat={(v) => `${v}`}
            />
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Risk by shift × day · near-miss frequency (90-day rolling)</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="text-left py-2 pr-3 font-medium w-32"></th>
                  {tod.map((d) => <th key={d} className="text-center font-medium py-2 px-2">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {shifts.map((s, si) => (
                  <tr key={s}>
                    <td className="py-1.5 pr-3 font-medium text-muted-foreground">{s}</td>
                    {grid[si].map((v, di) => {
                      const intensity = Math.min(1, v / 6);
                      const cls = intensity > 0.66 ? "bg-status-down/40 text-status-down"
                        : intensity > 0.33 ? "bg-status-warning/30 text-status-warning"
                        : "bg-status-running/15 text-status-running";
                      return (
                        <td key={di} className="px-1 py-1">
                          <div className={cn("rounded text-center py-1.5 text-xs font-medium num", cls)} title={`${v.toFixed(1)} near-misses`}>
                            {v.toFixed(1)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

/* ─────────────────────────── Recommendations tab ──────────────────────── */

function SafetyRecommendationsTab({ plantId }: { plantId?: string }) {
  const openCAPA = plantId ? CAPA_LIST.slice(0, SAFETY_BY_PLANT[plantId].openCAPA) : CAPA_LIST;

  return (
    <>
      <RecommendationsTable
        title={`Top Safety Recommendations · ${plantId ? plantById(plantId)?.name : "All Plants"}`}
        rows={SAFETY_RECS}
        columns={STANDARD_COLUMNS}
        plantId={plantId}
      />
      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Open CAPA · {plantId ? plantById(plantId)?.name : "all plants"}</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {openCAPA.map((c, i) => (
            <div key={i} className="flex items-center justify-between rounded-md border border-border bg-card p-3">
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight truncate">{c.title}</div>
                <div className="text-[11px] text-muted-foreground">{c.source} · {c.owner}</div>
              </div>
              <div className="text-right shrink-0">
                <div className={cn("num text-sm font-semibold", c.overdue ? "text-status-down" : "text-foreground")}>
                  {c.dueIn}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {c.overdue ? "overdue" : "days left"}
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
