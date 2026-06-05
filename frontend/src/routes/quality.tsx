import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  PLANTS, LINES, MACHINES, REJECTION_EVENTS, lineById, plantById, plantTrend,
} from "@/lib/mock-data";
import { PROD_LINES } from "@/data/production";
import {
  ResponsiveContainer, Tooltip,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { PlantTrendChart } from "@/components/PlantTrendChart";
import { PlantRanking } from "@/components/PlantRanking";
import { ShieldCheck, XOctagon, AlertTriangle, ArrowRight, Factory } from "lucide-react";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { PlantSelector } from "@/components/PlantSelector";
import { LineCarousel } from "@/components/LineCarousel";
import { KpiCard } from "@/components/KpiCard";
import { QualityAnalysisTab } from "@/components/QualityAnalysis";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { QUALITY_RECS, QUALITY_COLUMNS } from "@/data/recommendations";
import { DateRangePicker, DEFAULT_RANGE, type DateRange } from "@/components/DateRangePicker";

const qualitySearch = z.object({ plant: z.string().optional(), line: z.string().optional() });

export const Route = createFileRoute("/quality")({
  head: () => ({ meta: [{ title: "Quality Console — FMCG MES" }] }),
  validateSearch: qualitySearch,
  component: QualityPage,
});

function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

function QualityPage() {
  const loading = useInitialLoad(500);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/quality" });
  const plantId = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : undefined;
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);

  if (loading) return <PageSkeleton kpis={4} rows={5} />;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Quality</h1>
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
          {plantId
            ? <SinglePlantLive plantId={plantId} />
            : <AllPlantsLive onPickPlant={setPlant} />}
        </TabsContent>

        <TabsContent value="analysis" className="mt-4 space-y-4">
          <QualityAnalysisTab range={range} onRangeChange={setRange} />
        </TabsContent>

        <TabsContent value="recommend" className="mt-4">
          <RecommendationsTable
            title={`Top Quality Recommendations · ${plantId ? plantById(plantId)?.name : "All Plants"}`}
            rows={QUALITY_RECS}
            columns={QUALITY_COLUMNS}
            categoryLabel="Quality Issue"
            plantId={plantId}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Canonical produced quantity for a set of lines — sum of PROD_LINES.outputNow,
 * which is the same number the line-card "Output" bar displays. Using the same
 * source everywhere keeps the line cards, headline KPIs and pie chart in sync.
 */
function producedForLines(lineIds: Iterable<string>): number {
  const set = lineIds instanceof Set ? lineIds : new Set(lineIds);
  return PROD_LINES.filter((l) => set.has(l.id)).reduce((s, l) => s + l.outputNow, 0);
}

/**
 * Derive {produced, passed, rejected} for an in-scope line set so the math
 * always reconciles with the line cards and the FPY % shown.
 *
 *   produced = Σ PROD_LINES.outputNow (in scope)
 *   passed   = round(produced × FPY / 100)
 *   rejected = produced − passed
 */
function qualityBreakdown(lineIds: string[], fpyPct: number) {
  const fpyRatio = Math.max(0, Math.min(1, fpyPct / 100));
  const produced = producedForLines(lineIds);
  const passed = Math.round(produced * fpyRatio);
  const rejected = Math.max(0, produced - passed);
  return { produced, passed, rejected };
}

/* ─── All Plants — quality comparison ─── */

function AllPlantsLive({ onPickPlant }: { onPickPlant: (id: string) => void }) {
  const rows = useMemo(() => {
    return PLANTS.map((p) => {
      const lineIds = new Set(LINES.filter((l) => l.plantId === p.id).map((l) => l.id));
      const ms = MACHINES.filter((m) => lineIds.has(m.lineId));
      const ids = new Set(ms.map((m) => m.id));
      const evs = REJECTION_EVENTS.filter((e) => ids.has(e.machineId));
      const scrap = evs.filter((e) => e.category === "scrap").reduce((s, e) => s + e.qty, 0);
      const rework = evs.filter((e) => e.category === "rework").reduce((s, e) => s + e.qty, 0);
      const totalRej = scrap + rework;
      const running = ms.filter((m) => m.status !== "idle" && m.status !== "down");
      const q = running.length ? running.reduce((s, m) => s + m.quality, 0) / running.length : 0;
      const fpy = q * 100;

      // top reject reason
      const reasons: Record<string, number> = {};
      evs.forEach((e) => { reasons[e.reason] = (reasons[e.reason] ?? 0) + e.qty; });
      const topReason = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—";

      return {
        plant: p, fpy, rejects: totalRej, scrap, rework, events: evs.length, topReason,
        product: LINES.find((l) => l.plantId === p.id)?.product ?? "—",
        status: fpy < 95 ? "red" : fpy < 97 ? "amber" : "green" as const,
      };
    });
  }, []);

  const groupFPY = rows.reduce((s, r) => s + r.fpy, 0) / rows.length;
  const totalScrap = rows.reduce((s, r) => s + r.scrap, 0);
  const totalRework = rows.reduce((s, r) => s + r.rework, 0);
  // Canonical produced = sum of every line's outputNow (same source as the
  // line-card Output bars). Passed/rejected derive from this so everything ties.
  const { produced: totalProduced, passed: totalPassed, rejected: totalRejects } =
    qualityBreakdown(LINES.map((l) => l.id), groupFPY);

  const fpyTrend = useMemo(() => {
    const baseline: Record<string, number> = {};
    rows.forEach((r) => { baseline[r.plant.id] = r.fpy; });
    return plantTrend(baseline, { days: 30, variance: 0.04, seed: 23, decimals: 1 });
  }, [rows]);

  const pieData = [
    { name: "Passed", value: totalPassed, color: "var(--status-running)" },
    { name: "Scrap",  value: totalScrap,  color: "var(--status-down)" },
    { name: "Rework", value: totalRework, color: "var(--status-warning)" },
  ];

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <KpiCard
          label="First Pass Yield"
          value={`${groupFPY.toFixed(1)}%`}
          accent={groupFPY >= 97 ? "running" : groupFPY >= 95 ? "warning" : "down"}
          icon={<ShieldCheck className="size-4" />}
          hint="target ≥97%"
        />
        <KpiCard
          label="Passed"
          value={totalPassed.toLocaleString()}
          unit="units"
          accent="running"
          hint={`${((totalPassed / Math.max(1, totalProduced)) * 100).toFixed(1)}% of output`}
        />
        <KpiCard
          label="Rejected"
          value={totalRejects.toLocaleString()}
          unit="units"
          accent="down"
          icon={<XOctagon className="size-4" />}
          hint={`${totalScrap} scrap · ${totalRework} rework · ${rows.reduce((s, r) => s + r.events, 0)} events`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">First-Pass Yield · last 30 days · by plant</CardTitle>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Avg {groupFPY.toFixed(1)}% · target 97%
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <PlantTrendChart
              data={fpyTrend}
              plants={rows.map((r) => ({ id: r.plant.id, name: r.plant.name, code: r.plant.name.replace(" Plant", "") }))}
              yDomain={[90, 100]}
              yFormat={(v) => `${Math.round(v)}%`}
              valueFormat={(v) => `${v.toFixed(1)}%`}
              ucl={99}
              lcl={95}
              height={240}
            />
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Output mix · Group</CardTitle></CardHeader>
          <CardContent>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={36} outerRadius={62} paddingAngle={2}>
                    {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
                    formatter={(v: number) => v.toLocaleString()}
                  />
                  <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center mt-2">
              <div>
                <div className="num text-lg font-semibold text-status-running">{totalPassed.toLocaleString()}</div>
                <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Passed</div>
              </div>
              <div>
                <div className="num text-lg font-semibold text-status-down">{totalScrap}</div>
                <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Scrap</div>
              </div>
              <div>
                <div className="num text-lg font-semibold text-status-warning">{totalRework}</div>
                <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Rework</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <PlantRanking
        title="Plant Ranking · First-Pass Yield"
        hint="best → worst"
        onPick={onPickPlant}
        rows={rows.map((r) => ({
          plantId: r.plant.id,
          name: r.plant.name,
          location: r.plant.location,
          value: r.fpy,
          formatted: `${r.fpy.toFixed(1)}%`,
          meta: r.topReason && r.topReason !== "—" ? `top: ${r.topReason}` : r.product,
          trend: fpyTrend.map((p) => p[r.plant.id] as number),
        }))}
      />

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Plants · drill down</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground border-b border-border">
                <th className="text-left font-medium py-2 pr-3">Plant</th>
                <th className="text-left font-medium py-2 pr-3">Product</th>
                <th className="text-right font-medium py-2 pr-3">FPY</th>
                <th className="text-right font-medium py-2 pr-3">Rejection</th>
                <th className="text-right font-medium py-2 pr-3">Scrap</th>
                <th className="text-right font-medium py-2 pr-3">Rework</th>
                <th className="text-left font-medium py-2 pr-3">Top reason</th>
                <th className="text-right font-medium py-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.plant.id}
                  onClick={() => onPickPlant(r.plant.id)}
                  className="border-b border-border last:border-0 hover:bg-sidebar-accent/40 cursor-pointer transition"
                >
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <Factory className="size-4 text-primary" />
                      <div>
                        <div className="font-medium">{r.plant.name}</div>
                        <div className="text-[11px] text-muted-foreground">{r.plant.location}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-muted-foreground">{r.product}</td>
                  <td className="py-3 pr-3 text-right num font-semibold"
                    style={{ color: r.status === "red" ? "var(--status-down)" : r.status === "amber" ? "var(--status-warning)" : "var(--status-running)" }}>
                    {r.fpy.toFixed(1)}%
                  </td>
                  <td className="py-3 pr-3 text-right num">{r.rejects}</td>
                  <td className="py-3 pr-3 text-right num text-status-down">{r.scrap}</td>
                  <td className="py-3 pr-3 text-right num text-status-warning">{r.rework}</td>
                  <td className="py-3 pr-3 text-muted-foreground text-xs truncate max-w-[180px]">{r.topReason}</td>
                  <td className="py-3 pr-3 text-right">
                    <ArrowRight className="size-4 inline-block text-muted-foreground" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </>
  );
}

/* ─── Single plant — machine-rejection grid + scrap/rework donut ─── */

function SinglePlantLive({ plantId }: { plantId: string }) {
  const search = Route.useSearch();
  const [lineId, setLineId] = useState<string | undefined>(
    search.line && LINES.some((l) => l.id === search.line && l.plantId === plantId) ? search.line : undefined,
  );

  const { machines, rejEvents } = useMemo(() => {
    const plantLineIds = new Set(LINES.filter((l) => l.plantId === plantId).map((l) => l.id));
    const activeLineIds = lineId ? new Set([lineId]) : plantLineIds;
    const ms = MACHINES.filter((m) => activeLineIds.has(m.lineId));
    const ids = new Set(ms.map((m) => m.id));
    return {
      machines: ms,
      rejEvents: REJECTION_EVENTS.filter((r) => ids.has(r.machineId)),
    };
  }, [plantId, lineId]);

  // Canonical FPY (%) for the scope — declared first so the breakdown below uses it.
  const running = machines.filter((m) => m.status !== "idle" && m.status !== "down");
  const fpy = running.length ? (running.reduce((s, m) => s + m.quality, 0) / running.length) * 100 : 0;

  const eventTotals = rejEvents.reduce((acc, e) => { acc[e.category] += e.qty; return acc; }, { scrap: 0, rework: 0 });
  const activeLineIds = lineId
    ? [lineId]
    : LINES.filter((l) => l.plantId === plantId).map((l) => l.id);
  // Canonical produced = sum of line-card outputNow for the in-scope lines.
  // This makes the headline reconcile with the Output bars exactly.
  const { produced: totalProduced, passed: totalPassed, rejected: totalRej } =
    qualityBreakdown(activeLineIds, fpy);
  // Preserve scrap/rework proportion from the logged events when we have them;
  // otherwise default to a 50/50 split.
  const eventRej = eventTotals.scrap + eventTotals.rework;
  const scrapShare = eventRej > 0 ? eventTotals.scrap / eventRej : 0.5;
  const totals = {
    scrap: Math.round(totalRej * scrapShare),
    rework: totalRej - Math.round(totalRej * scrapShare),
  };

  const pieData = [
    { name: "Passed", value: totalPassed,  color: "var(--status-running)" },
    { name: "Scrap",  value: totals.scrap,  color: "var(--status-down)" },
    { name: "Rework", value: totals.rework, color: "var(--status-warning)" },
  ];
  const perMachine: Record<string, number> = {};
  rejEvents.forEach((e) => { perMachine[e.machineId] = (perMachine[e.machineId] ?? 0) + e.qty; });

  return (
    <>
      <LineCarousel
        plantId={plantId}
        value={lineId}
        onChange={setLineId}
        kpiFor={(l) => ({
          label: "FPY",
          value: `${(l.quality * 100).toFixed(1)}%`,
          tone: l.quality >= 0.97 ? "green" : l.quality >= 0.95 ? "amber" : "red",
        })}
        outputFor={(l) => {
          const produced = l.outputNow;
          const passed = Math.round(produced * l.quality);
          return { now: passed, target: produced, label: "Passed" };
        }}
      />

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <KpiCard label={lineId ? "Line FPY" : "Plant FPY"} value={`${fpy.toFixed(1)}%`}
          accent={fpy >= 97 ? "running" : fpy >= 95 ? "warning" : "down"}
          icon={<ShieldCheck className="size-4" />} hint="target ≥97%" />
        <KpiCard label="Passed" value={totalPassed.toLocaleString()} unit="units" accent="running"
          hint={`${((totalPassed / Math.max(1, totalProduced)) * 100).toFixed(1)}% of output`} />
        <KpiCard label="Rejected" value={totalRej.toString()} unit="units" accent="down"
          icon={<XOctagon className="size-4" />}
          hint={`${totals.scrap} scrap · ${totals.rework} rework · ${rejEvents.length} events`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="bg-card lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Machine-wise Rejection · Today</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
              {machines.map((m) => {
                const qty = perMachine[m.id] ?? 0;
                const tone = qty > 20 ? "border-status-down/50 bg-status-down/5" : qty > 0 ? "border-status-warning/40 bg-status-warning/5" : "border-border bg-card";
                return (
                  <Link
                    key={m.id}
                    to="/rejection"
                    search={{ plant: plantId, line: m.lineId, machine: m.id }}
                    title={`${lineById(m.lineId)?.name} · ${m.name}`}
                    className={`block rounded-md border px-2 py-2 hover:border-primary/60 transition cursor-pointer ${tone}`}
                  >
                    <div className="text-[9px] uppercase tracking-wider text-muted-foreground truncate">{lineById(m.lineId)?.name}</div>
                    <div className="text-xs font-medium leading-tight truncate">{m.name}</div>
                    <div className="num text-lg font-semibold mt-1 leading-none">{qty}</div>
                    <div className="text-[9px] uppercase tracking-wider text-muted-foreground">rejected</div>
                  </Link>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Output mix</CardTitle></CardHeader>
          <CardContent>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                    {pieData.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
                    formatter={(v: number) => v.toLocaleString()}
                  />
                  <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, fontWeight: 500, color: "#000" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="num text-xl font-semibold text-status-running">{totalPassed.toLocaleString()}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Passed</div>
              </div>
              <div>
                <div className="num text-xl font-semibold text-status-warning">{totals.rework}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Rework</div>
              </div>
              <div>
                <div className="num text-xl font-semibold text-status-down">{totals.scrap}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Scrapped</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
