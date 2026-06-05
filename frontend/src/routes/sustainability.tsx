import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { KpiCard } from "@/components/KpiCard";
import {
  PLANTS, LINES,
  SUSTAINABILITY_BY_PLANT, plantById, plantTrend,
} from "@/lib/mock-data";
import { PROD_LINES } from "@/data/production";
import { PlantTrendChart } from "@/components/PlantTrendChart";
import { DateRangePicker, DEFAULT_RANGE, type DateRange } from "@/components/DateRangePicker";
import {
  ResponsiveContainer, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid,
  AreaChart, Area, ReferenceLine, LineChart, Line, Legend, PieChart, Pie,
} from "recharts";
import {
  Leaf, Zap, Droplet, Recycle, FileCheck, CalendarClock, TrendingUp,
} from "lucide-react";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { PlantSelector } from "@/components/PlantSelector";
import { LineCarousel } from "@/components/LineCarousel";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { SUSTAINABILITY_RECS, STANDARD_COLUMNS } from "@/data/recommendations";
import { cn } from "@/lib/utils";

const search = z.object({ plant: z.string().optional(), line: z.string().optional() });
export const Route = createFileRoute("/sustainability")({
  head: () => ({ meta: [{ title: "Sustainability — FMCG MES" }] }),
  validateSearch: search,
  component: SustainabilityPage,
});

function statusFor(v: number, thresholds: { red: (v: number) => boolean; amber: (v: number) => boolean }) {
  return thresholds.red(v) ? "red" : thresholds.amber(v) ? "amber" : "green";
}

// Sharp colors for table-cell text.
const STATUS_TOKEN = {
  red:   "var(--status-down)",
  amber: "var(--status-warning)",
  green: "var(--status-running)",
} as const;
// Softer fills for large coloured areas.
const FILL_TOKEN = {
  red:   "var(--chart-fill-red)",
  amber: "var(--chart-fill-amber)",
  green: "var(--chart-fill-green)",
} as const;

function SustainabilityPage() {
  const loading = useInitialLoad(400);
  const s = Route.useSearch();
  const navigate = useNavigate({ from: "/sustainability" });
  const plantId = s.plant && PLANTS.some((p) => p.id === s.plant) ? s.plant : undefined;
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);

  if (loading) return <PageSkeleton kpis={4} rows={5} />;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Sustainability</h1>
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
          <SustainabilityAnalysisTab plantId={plantId} />
        </TabsContent>
        <TabsContent value="recommend" className="mt-4 space-y-4">
          <SustainabilityRecommendationsTab plantId={plantId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ───────────────────────── All Plants (group) view ──────────────────────── */

function AllPlantsView({ onPickPlant }: { onPickPlant: (id: string) => void }) {
  const rows = useMemo(
    () =>
      PLANTS.map((p) => {
        const k = SUSTAINABILITY_BY_PLANT[p.id];
        return {
          plant: p,
          ...k,
          carbonStatus: statusFor(k.carbon, { red: (v) => v > 2.2, amber: (v) => v > 1.9 }),
          waterStatus:  statusFor(k.water,  { red: (v) => v > 3.0,  amber: (v) => v > 2.5  }),
          wasteStatus:  statusFor(k.wasteDiv, { red: (v) => v < 92, amber: (v) => v < 96 }),
          renewStatus:  statusFor(k.renewable, { red: (v) => v < 30, amber: (v) => v < 40 }),
        };
      }),
    [],
  );

  // Production-weighted group aggregates — bigger plants (by PROD_LINES output)
  // dominate the headline numbers, matching how intensity is reported in real
  // FMCG ESG filings. Falls back to equal weight if a plant has no production.
  const plantWeight = (pid: string) =>
    PROD_LINES.filter((l) => l.plant === plantById(pid)?.name).reduce((s, l) => s + l.outputNow, 0) || 1;
  const weights = rows.map((r) => plantWeight(r.plant.id));
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;
  const wAvg = (pick: (r: typeof rows[number]) => number) =>
    rows.reduce((s, r, i) => s + pick(r) * weights[i], 0) / totalWeight;
  const groupCarbon = +wAvg((r) => r.carbon).toFixed(2);
  const groupRenewable = Math.round(wAvg((r) => r.renewable));
  const groupWater = +wAvg((r) => r.water).toFixed(2);
  const groupWaste = +wAvg((r) => r.wasteDiv).toFixed(1);

  // 12-month group trend — anchored to the actual group carbon (not magic 2.2),
  // and the SBTi pathway tapers to a 2030 target of 1.5 tCO₂e/t.
  const trend = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(2025, 5 + i, 1).toLocaleString("default", { month: "short" });
    const startActual = groupCarbon * 1.08; // 12 months ago = 8% higher than today
    const slopeActual = (groupCarbon - startActual) / 11;
    const startSBTi = startActual;
    const sbtiSlope = (1.5 - startSBTi) / (12 + 48); // glide to 1.5 by 2030 (~60 months)
    return {
      month,
      Actual: +(startActual + slopeActual * i + Math.sin(i / 2) * 0.02).toFixed(3),
      SBTi:   +(startSBTi + sbtiSlope * i).toFixed(2),
    };
  });

  const carbonTrend = useMemo(() => {
    const baseline: Record<string, number> = {};
    rows.forEach((r) => { baseline[r.plant.id] = r.carbon; });
    return plantTrend(baseline, { days: 30, variance: 0.06, seed: 67, decimals: 3 });
  }, [rows]);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          label="Carbon Intensity"
          value={groupCarbon.toString()}
          unit="tCO₂e/t"
          accent="primary"
          icon={<Leaf className="size-4" />}
          hint="↓ 8% YoY · target -30% by 2030"
        />
        <KpiCard
          label="Renewable Share"
          value={`${groupRenewable}%`}
          accent={groupRenewable >= 50 ? "running" : "warning"}
          icon={<Zap className="size-4" />}
          hint="target ≥50% by 2027"
        />
        <KpiCard
          label="Water Intensity"
          value={groupWater.toString()}
          unit="L/L"
          accent="warning"
          icon={<Droplet className="size-4" />}
          hint="industry decile <2.5"
        />
        <KpiCard
          label="Waste Diversion"
          value={`${groupWaste}%`}
          accent={groupWaste >= 95 ? "running" : "warning"}
          icon={<Recycle className="size-4" />}
          hint="target ≥98%"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Plant ranking */}
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Carbon Intensity · last 30 days · by plant</CardTitle>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Avg {groupCarbon} tCO₂e/t · lower = better
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <PlantTrendChart
              data={carbonTrend}
              plants={rows.map((r) => ({ id: r.plant.id, name: r.plant.name, code: r.plant.name.replace(" Plant", "") }))}
              yDomain={["auto", "auto"]}
              yFormat={(v) => v.toFixed(2)}
              valueFormat={(v) => `${v.toFixed(3)} tCO₂e/t`}
              ucl={2.2}
              lcl={1.3}
              height={260}
            />
          </CardContent>
        </Card>

        {/* Disclosure status */}
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Disclosure & Targets</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <DisclosureRow icon={<FileCheck className="size-3.5" />} label="BRSR readiness" value="84%" sub="9 principles · 7 complete" status="amber" />
            <DisclosureRow icon={<FileCheck className="size-3.5" />} label="CDP score" value="B+" sub="↑ from B last year" status="green" />
            <DisclosureRow icon={<CalendarClock className="size-3.5" />} label="Next filing" value="42 days" sub="BRSR · 2026-06-25" status="amber" />
            <DisclosureRow icon={<FileCheck className="size-3.5" />} label="Scope 3 coverage" value="62%" sub="target ≥80% spend" status="amber" />
            <DisclosureRow icon={<FileCheck className="size-3.5" />} label="EPR plastic recovery" value="100%" sub="statutory · audited" status="green" />
          </CardContent>
        </Card>
      </div>

      {/* 12-month trend */}
      <Card className="bg-card">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">Emissions Trend · 12 months</CardTitle>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">vs SBTi pathway</span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gCarbon" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis tickFormatter={(v) => v.toFixed(2)} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} domain={[1.3, 2.4]} />
                <Tooltip
                  contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
                  formatter={(v: number) => `${v.toFixed(3)} tCO₂e/t`}
                />
                <Area type="monotone" dataKey="Actual" stroke="var(--primary)" strokeWidth={2} fill="url(#gCarbon)" />
                <Area type="monotone" dataKey="SBTi" stroke="var(--status-warning)" strokeWidth={1.5} strokeDasharray="4 4" fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Plants table + projects */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Plants · drill down</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground border-b border-border">
                  <th className="text-left font-medium py-2 pr-3">Plant</th>
                  <th className="text-right font-medium py-2 pr-3">Carbon</th>
                  <th className="text-right font-medium py-2 pr-3">Energy</th>
                  <th className="text-right font-medium py-2 pr-3">Water</th>
                  <th className="text-right font-medium py-2 pr-3">Waste %</th>
                  <th className="text-right font-medium py-2 pr-3">RE %</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.plant.id}
                    onClick={() => onPickPlant(r.plant.id)}
                    className="border-b border-border last:border-0 hover:bg-sidebar-accent/40 cursor-pointer transition"
                  >
                    <td className="py-3 pr-3 font-medium">{r.plant.name}</td>
                    <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.carbonStatus as keyof typeof STATUS_TOKEN] }}>
                      {r.carbon.toFixed(2)}
                    </td>
                    <td className="py-3 pr-3 text-right num text-muted-foreground">{r.energy.toFixed(2)}</td>
                    <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.waterStatus as keyof typeof STATUS_TOKEN] }}>
                      {r.water.toFixed(1)}
                    </td>
                    <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.wasteStatus as keyof typeof STATUS_TOKEN] }}>
                      {r.wasteDiv.toFixed(1)}
                    </td>
                    <td className="py-3 pr-3 text-right num" style={{ color: STATUS_TOKEN[r.renewStatus as keyof typeof STATUS_TOKEN] }}>
                      {r.renewable}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Capex Projects · in flight</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {GROUP_PROJECTS.map((p, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-border bg-card p-3">
                <div>
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">{p.plant} · {p.stage} · payback {p.payback}</div>
                </div>
                <div className="text-right">
                  <div className="num text-sm font-semibold text-status-running">{p.savings}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.unit}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-medium leading-tight mt-0.5 truncate">{value}</div>
    </div>
  );
}

function DisclosureRow({ icon, label, value, sub, status }: { icon: React.ReactNode; label: string; value: string; sub: string; status: "green" | "amber" | "red" }) {
  const cls = status === "red" ? "text-status-down" : status === "amber" ? "text-status-warning" : "text-status-running";
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className={cn("shrink-0", cls)}>{icon}</span>
        <div className="min-w-0">
          <div className="text-sm leading-tight">{label}</div>
          <div className="text-[10px] text-muted-foreground truncate">{sub}</div>
        </div>
      </div>
      <div className={cn("num text-sm font-semibold", cls)}>{value}</div>
    </div>
  );
}

const GROUP_PROJECTS = [
  { name: "Solar PV · Mumbai phase 2 · 2 MWp",     plant: "Mumbai",      stage: "Commissioning", payback: "3.8 yr", savings: "1,240",  unit: "MWh/yr" },
  { name: "Heat recovery · Indore tunnel oven",  plant: "Indore",    stage: "Approved",      payback: "2.4 yr", savings: "680",    unit: "MWh/yr" },
  { name: "ETP upgrade · Bangalore",             plant: "Bangalore", stage: "Construction",  payback: "4.1 yr", savings: "18 kL",  unit: "kL/day"  },
  { name: "VFD retrofit · Pune blender",       plant: "Pune",    stage: "Planned",       payback: "1.8 yr", savings: "220",    unit: "MWh/yr" },
  { name: "PPA · Nashik · 12 MW solar",          plant: "Nashik",    stage: "Proposed",      payback: "5.5 yr", savings: "16,800", unit: "MWh/yr" },
];

/* ───────────────────────── Single plant view ────────────────────────────── */

function SinglePlantView({ plantId }: { plantId: string }) {
  const k = SUSTAINABILITY_BY_PLANT[plantId];
  const lines = LINES.filter((l) => l.plantId === plantId);
  const s = Route.useSearch();
  const [lineId, setLineId] = useState<string | undefined>(
    s.line && lines.some((l) => l.id === s.line) ? s.line : undefined,
  );
  const navigate = useNavigate();
  const drillToLine = (lid: string) => navigate({ to: "/bpr", search: { plant: plantId, line: lid } });

  // Per-line variance — driven by the line's actual OEE relative to the plant
  // average. A line running at lower OEE wastes more energy per unit produced.
  // Same source PROD_LINES used by the Production / Quality / Cost dashboards.
  const plantName = plantById(plantId)?.name;
  const plantLines = PROD_LINES.filter((l) => l.plant === plantName);
  const plantAvgOEE = plantLines.length
    ? plantLines.reduce((s, l) => s + l.oee, 0) / plantLines.length
    : 0.7;
  const lineVariance = (lid: string) => {
    const pl = PROD_LINES.find((p) => p.id === lid);
    if (!pl || plantAvgOEE === 0) return 0;
    // OEE 10 pts below avg ⇒ +10% energy intensity (kWh/kg). Bounded ±20%.
    const delta = (plantAvgOEE - pl.oee) / Math.max(0.01, plantAvgOEE);
    return Math.max(-0.20, Math.min(0.20, delta));
  };
  const lineEnergy = (lid: string) => +(k.energy * (1 + lineVariance(lid))).toFixed(3);

  // KPIs respond to line filter (energy/water scaled, carbon/waste held at plant)
  const activeEnergy = lineId ? lineEnergy(lineId) : k.energy;
  const activeWater  = lineId ? +(k.water * (1 + lineVariance(lineId) * 0.7)).toFixed(2) : k.water;

  // 30-day daily trend (anchored on the active energy value)
  const trend = Array.from({ length: 30 }, (_, i) => ({
    day: `D-${29 - i}`,
    Energy: +(activeEnergy + Math.sin(i / 3) * 0.04 + (Math.cos(i / 5) * 0.02)).toFixed(3),
    Water:  +(activeWater  + Math.cos(i / 4) * 0.2).toFixed(2),
  }));

  // Line-level energy intensity (chart only — always shows every line for context)
  const lineChart = lines.map((l) => ({
    id: l.id,
    name: l.name.replace(" Line", ""),
    value: lineEnergy(l.id),
    highlighted: lineId === l.id,
  }));

  return (
    <>
      <LineCarousel
        plantId={plantId}
        value={lineId}
        onChange={setLineId}
        showOutput={false}
        kpiFor={(l) => {
          const energy = lineEnergy(l.id);
          return {
            label: "kWh / kg",
            value: energy.toFixed(2),
            tone: energy <= k.energy * 0.95 ? "green" : energy <= k.energy * 1.05 ? "primary" : "amber",
          };
        }}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard label="Carbon Intensity" value={k.carbon.toFixed(2)} unit="tCO₂e/t" accent="primary" icon={<Leaf className="size-4" />}
          hint={`target ≤1.8 · ${k.carbon <= 1.8 ? "on target" : `+${((k.carbon - 1.8) / 1.8 * 100).toFixed(1)}% gap`}`} />
        <KpiCard label={lineId ? "Line Energy" : "Energy Intensity"} value={activeEnergy.toFixed(2)} unit="kWh/kg"
          accent={activeEnergy <= 0.5 ? "running" : "warning"} icon={<Zap className="size-4" />}
          hint={`renewable ${k.renewable}%`} />
        <KpiCard label={lineId ? "Line Water" : "Water Intensity"} value={activeWater.toFixed(1)} unit="L/L"
          accent={activeWater <= 2.5 ? "running" : "warning"} icon={<Droplet className="size-4" />}
          hint="CIP + process" />
        <KpiCard label="Waste Diverted" value={`${k.wasteDiv}%`} accent={k.wasteDiv >= 95 ? "running" : "warning"} icon={<Recycle className="size-4" />}
          hint={`landfill ${(100 - k.wasteDiv).toFixed(1)}%`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card flex flex-col">
          <CardHeader className="pb-2"><CardTitle className="text-sm">30-day Trend · Energy & Water</CardTitle></CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 min-h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gE" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gW" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--status-warning)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--status-warning)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
                  <Legend iconType="circle" iconSize={10} verticalAlign="bottom" height={24} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                  <Area type="monotone" dataKey="Energy" name="Energy (kWh/kg)" stroke="var(--primary)" strokeWidth={2} fill="url(#gE)" />
                  <Area type="monotone" dataKey="Water"  name="Water (L/L)"      stroke="var(--status-warning)" strokeWidth={1.5} fill="url(#gW)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Sub-meter Status</CardTitle></CardHeader>
          <CardContent>
            {(() => {
              const meters = Array.from({ length: 24 }, (_, i) => {
                const seed = i * 31 + plantId.charCodeAt(1);
                const ok = (i * 7 + plantId.charCodeAt(1)) % 11 !== 0;
                const isWater = i % 4 === 3;
                const reading = isWater
                  ? +((seed % 90) / 10 + 1).toFixed(1)
                  : Math.round((seed % 320) + 80);
                const minsSinceSync = ok ? (seed % 14) + 1 : 90 + (seed % 200);
                return {
                  id: `SM-${String(i + 1).padStart(2, "0")}`,
                  num: i + 1,
                  type: isWater ? ("Water" as const) : ("Energy" as const),
                  ok,
                  reading,
                  unit: isWater ? "kL" : "kWh",
                  area: ["Utility · HVAC", "Compressed air", "Boiler / steam", "Production line", "Lighting · misc", "CIP loop"][i % 6],
                  minsSinceSync,
                };
              });
              const online = meters.filter((m) => m.ok).length;
              return (
                <>
                  <div className="grid grid-cols-6 gap-1">
                    {meters.map((m) => (
                      <Popover key={m.id}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="aspect-square rounded grid place-items-center text-[9px] font-medium cursor-pointer hover:ring-2 hover:ring-primary/40 transition"
                            style={{ background: m.ok ? "var(--status-running)" : "var(--status-down)", color: "white" }}
                            aria-label={`Meter ${m.id}`}
                          >
                            {m.num}
                          </button>
                        </PopoverTrigger>
                        <PopoverContent align="center" className="w-60 p-3 text-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-[10px] mono text-muted-foreground">{m.id}</div>
                              <div className="font-semibold leading-tight">{m.area}</div>
                            </div>
                            <span className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-1.5 py-0 text-[9px] uppercase tracking-wider",
                              m.ok
                                ? "bg-status-running/15 text-status-running border-status-running/40"
                                : "bg-status-down/15 text-status-down border-status-down/40",
                            )}>
                              <span className="size-1.5 rounded-full bg-current" />
                              {m.ok ? "Online" : "Fault"}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border">
                            <Meta label="Type" value={m.type} />
                            <Meta label="Reading" value={`${m.reading} ${m.unit}`} />
                            <Meta label="Last sync" value={m.ok ? `${m.minsSinceSync} min ago` : `${Math.floor(m.minsSinceSync / 60)} hr ago`} />
                            <Meta label="Channel" value={`CH-${(m.num * 3) % 12 + 1}`} />
                          </div>
                          {!m.ok && (
                            <div className="text-[10px] text-status-down border-l-2 border-status-down/60 pl-2 mt-1">
                              No reading received in the last hour — heartbeat check.
                            </div>
                          )}
                        </PopoverContent>
                      </Popover>
                    ))}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-3 flex items-center justify-between">
                    <span>{online} / {meters.length} online</span>
                    <span>{((online / meters.length) * 100).toFixed(1)}% data completeness</span>
                  </div>
                </>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Line-level Energy Intensity</CardTitle></CardHeader>
        <CardContent>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lineChart} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis tickFormatter={(v) => v.toFixed(2)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <Tooltip
                  contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
                  formatter={(v: number) => `${v.toFixed(2)} kWh/kg`}
                />
                <ReferenceLine y={k.energy} stroke="var(--muted-foreground)" strokeDasharray="3 3" label={{ value: "plant avg", position: "right", fontSize: 10, fill: "var(--muted-foreground)" }} />
                <Bar
                  dataKey="value"
                  radius={[3, 3, 0, 0]}
                  cursor="pointer"
                  onClick={(d: { id?: string }) => d?.id && drillToLine(d.id)}
                >
                  {lineChart.map((d, i) => {
                    const base = d.value <= k.energy ? "var(--chart-fill-green)" : "var(--chart-fill-amber)";
                    // Dim non-selected bars when a line filter is active
                    const dim = lineId && !d.highlighted;
                    return <Cell key={i} fill={base} fillOpacity={dim ? 0.3 : 1} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <RecommendationsTable
        title={`Top Sustainability Recommendations · ${plantById(plantId)?.name ?? "Plant"}`}
        rows={SUSTAINABILITY_RECS}
        columns={STANDARD_COLUMNS}
        plantId={plantId}
      />
    </>
  );
}

/* ─────────────────────────── Analysis tab ─────────────────────────────── */

function SustainabilityAnalysisTab({ plantId }: { plantId?: string }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";

  // Scope-aware annual water intensity (used to anchor the quarter chart so the
  // four quarters average to the same number the Live tab headline displays).
  const annualWater = plantId
    ? SUSTAINABILITY_BY_PLANT[plantId].water
    : (() => {
        // Production-weighted, same as Live tab.
        const w = PLANTS.map((p) =>
          PROD_LINES.filter((l) => l.plant === p.name).reduce((s, l) => s + l.outputNow, 0) || 1,
        );
        const tw = w.reduce((s, x) => s + x, 0);
        return PLANTS.reduce((s, p, i) => s + SUSTAINABILITY_BY_PLANT[p.id].water * w[i], 0) / tw;
      })();

  // 12-month carbon intensity trend. If a plant is selected, show just that
  // plant. Otherwise show every plant as a multi-line chart.
  const plantsInScope = plantId
    ? PLANTS.filter((p) => p.id === plantId)
    : PLANTS;
  const trend = Array.from({ length: 12 }, (_, i) => {
    const month = new Date(2025, 5 + i, 1).toLocaleString("default", { month: "short" });
    const row: Record<string, string | number> = { month };
    plantsInScope.forEach((p) => {
      const base = SUSTAINABILITY_BY_PLANT[p.id].carbon;
      row[p.name.replace(" Plant", "")] = +(base + Math.sin(i + p.id.charCodeAt(1)) * 0.05 - i * 0.02).toFixed(2);
    });
    return row;
  });
  const PLANT_LINE_COLOR: Record<string, string> = {
    P1: "#00AAFF", P2: "#3CC2C0", P3: "#A78BFA", P4: "#F1893F", P5: "#4ADE80",
  };
  const lineColors = plantsInScope.map((p) => PLANT_LINE_COLOR[p.id] ?? "var(--primary)");

  // Scope 1 / 2 / 3 split
  const scopeSplit = plantId
    ? [
        { name: "Scope 1 · Direct fuel", value: 22, color: "#F1893F" },
        { name: "Scope 2 · Grid power",  value: 38, color: "#00AAFF" },
        { name: "Scope 3 · Supply chain", value: 40, color: "#9F7BE0" },
      ]
    : [
        { name: "Scope 1 · Direct fuel", value: 19, color: "#F1893F" },
        { name: "Scope 2 · Grid power",  value: 32, color: "#00AAFF" },
        { name: "Scope 3 · Supply chain", value: 49, color: "#9F7BE0" },
      ];

  // Water intensity by quarter — seasonal factors sum to 4 so the quarterly
  // average reconciles with the annual water KPI shown on the Live tab.
  const water = [
    { q: "Q1 · winter",        factor: 0.90 },
    { q: "Q2 · summer",        factor: 1.15 },
    { q: "Q3 · monsoon",       factor: 0.95 },
    { q: "Q4 · post-monsoon",  factor: 1.00 },
  ].map((d) => ({ q: d.q, value: +(annualWater * d.factor).toFixed(2) }));

  // Waste streams (group or plant — same shape)
  const waste = [
    { stream: "Recycled paper",  pct: 38 },
    { stream: "Recycled plastic", pct: 22 },
    { stream: "Compost · organic", pct: 18 },
    { stream: "Energy recovery", pct: 12 },
    { stream: "Hazardous · treated", pct: 6 },
    { stream: "Landfill", pct: 4 },
  ];

  return (
    <>
      <Card className="bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Carbon Intensity · 12-month trend · {scope}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} domain={[1.0, 2.5]} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
                <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                <ReferenceLine y={1.5} stroke="var(--status-running)" strokeDasharray="3 3" label={{ value: "2030 target", fontSize: 10, fill: "var(--muted-foreground)" }} />
                {plantsInScope.map((p, i) => (
                  <Line
                    key={p.id}
                    type="monotone"
                    dataKey={p.name.replace(" Plant", "")}
                    stroke={lineColors[i]}
                    strokeWidth={plantsInScope.length === 1 ? 2.5 : 1.5}
                    dot={plantsInScope.length === 1 ? { r: 3, fill: lineColors[i] } : false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Scope 1 · 2 · 3 Split</CardTitle></CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={scopeSplit} dataKey="value" nameKey="name" innerRadius={38} outerRadius={66} paddingAngle={2}>
                    {scopeSplit.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => `${v}%`} />
                  <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Water Intensity by Quarter</CardTitle></CardHeader>
          <CardContent>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={water} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="q" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={(v) => `${v}`} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => `${v} L/L`} />
                  <Bar dataKey="value" fill="#00AAFF" radius={[3, 3, 0, 0]} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Waste Streams · % of total</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {waste.map((w) => (
              <div key={w.stream} className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-36 truncate">{w.stream}</span>
                <div className="flex-1 h-2 rounded bg-muted overflow-hidden">
                  <div
                    className="h-full"
                    style={{
                      width: `${w.pct}%`,
                      background: w.stream === "Landfill" ? "var(--chart-fill-red)" : w.stream.startsWith("Hazardous") ? "var(--chart-fill-amber)" : "var(--chart-fill-green)",
                    }}
                  />
                </div>
                <span className="text-xs num font-medium w-9 text-right">{w.pct}%</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

/* ─────────────────────────── Recommendations tab ──────────────────────── */

function SustainabilityRecommendationsTab({ plantId }: { plantId?: string }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";
  return (
    <>
      <RecommendationsTable
        title={`Top Sustainability Recommendations · ${scope}`}
        rows={SUSTAINABILITY_RECS}
        columns={STANDARD_COLUMNS}
        plantId={plantId}
      />
      {!plantId && (
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">CapEx Pipeline</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {GROUP_PROJECTS.map((p, i) => (
              <div key={i} className="flex items-center justify-between rounded-md border border-border bg-card p-3">
                <div>
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">{p.plant} · {p.stage} · payback {p.payback}</div>
                </div>
                <div className="text-right">
                  <div className="num text-sm font-semibold text-status-running">{p.savings}</div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.unit}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}
