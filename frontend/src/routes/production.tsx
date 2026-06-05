import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { z } from "zod";
import { PLANTS, plantById, LINES as MD_LINES, plantTrend } from "@/lib/mock-data";
import { PlantTrendChart } from "@/components/PlantTrendChart";
import { PlantRanking } from "@/components/PlantRanking";
import { PlantSelector } from "@/components/PlantSelector";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { AnalysisTab } from "@/components/ProductionAnalysis";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { PRODUCTIVITY_RECS, PRODUCTIVITY_COLUMNS } from "@/data/recommendations";
import { DateRangePicker, DEFAULT_RANGE, type DateRange } from "@/components/DateRangePicker";
import { KpiCard } from "@/components/KpiCard";
import { cn } from "@/lib/utils";
import {
  PROD_LINES,
  type ProdLine, type ProdMachine,
} from "@/data/production";
import {
  Activity, AlertTriangle, Clock,
  Factory, TrendingUp, ArrowRight, Gauge, LayoutGrid,
} from "lucide-react";

const productionSearch = z.object({ plant: z.string().optional() });

export const Route = createFileRoute("/production")({
  head: () => ({ meta: [{ title: "Production Console — FMCG MES" }] }),
  validateSearch: productionSearch,
  component: ProductionPage,
});

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

function ProductionPage() {
  const loading = useInitialLoad(400);
  const [tab, setTab] = useState<"live" | "analysis" | "recommend">("live");
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/production" });
  const plantId = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : undefined;
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);

  if (loading) return <PageSkeleton kpis={6} rows={5} />;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Production</h1>
        <PlantSelector value={plantId} onChange={setPlant} label="" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <TabsList>
            <TabsTrigger value="live">Live Dashboard</TabsTrigger>
            <TabsTrigger value="analysis">Analysis</TabsTrigger>
            <TabsTrigger value="recommend">Recommendations</TabsTrigger>
          </TabsList>
          <DateRangePicker value={range} onChange={setRange} />
        </div>

        <TabsContent value="live" className="mt-4 space-y-4"><LiveTab plantId={plantId} /></TabsContent>
        <TabsContent value="analysis" className="mt-4 space-y-4"><AnalysisTab range={range} onRangeChange={setRange} /></TabsContent>
        <TabsContent value="recommend" className="mt-4 space-y-4"><RecommendTab plantId={plantId} /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ═══════════════════ TAB 1 — LIVE DASHBOARD ═══════════════════ */

function LiveTab({ plantId }: { plantId?: string }) {
  if (!plantId) return <AllPlantsLiveView />;
  return <SinglePlantLiveView plantId={plantId} />;
}

/* ─── All Plants — plant-vs-plant comparison ─── */

function AllPlantsLiveView() {
  const navigate = useNavigate({ from: "/production" });
  const setPlant = (pid: string) => navigate({ search: { plant: pid } });

  const rows = useMemo(() => {
    return PLANTS.map((p) => {
      const lns = PROD_LINES.filter((l) => l.plant === p.name);
      if (!lns.length) return null;
      const n = lns.length;
      const oee = lns.reduce((s, l) => s + l.oee, 0) / n;
      const a = lns.reduce((s, l) => s + l.availability, 0) / n;
      const perf = lns.reduce((s, l) => s + l.performance, 0) / n;
      const qq = lns.reduce((s, l) => s + l.quality, 0) / n;
      const running = lns.filter((l) => l.status === "running" || l.status === "slow").length;
      const output = lns.reduce((s, l) => s + l.outputNow, 0);
      const target = lns.reduce((s, l) => s + l.outputTarget, 0);
      const alerts = lns.reduce((s, l) => s + l.alerts.length, 0);
      const product = lns[0].product;
      const status: "ok" | "warn" | "down" =
        lns.some((l) => l.status === "down") ? "down"
        : lns.some((l) => l.status === "slow" || l.status === "ccp_alert" || l.status === "changeover") ? "warn"
        : "ok";
      return { plant: p, n, oee, a, p: perf, q: qq, running, output, target, alerts, product, status };
    }).filter(Boolean) as Array<{
      plant: typeof PLANTS[number]; n: number; oee: number; a: number; p: number; q: number;
      running: number; output: number; target: number; alerts: number; product: string;
      status: "ok" | "warn" | "down";
    }>;
  }, []);

  // Group OEE — output-weighted across all lines (not unweighted plant average),
  // so bigger plants dominate the headline the same way they dominate output.
  const totalOutput = rows.reduce((s, r) => s + r.output, 0);
  const totalTarget = rows.reduce((s, r) => s + r.target, 0);
  const groupOEE = totalTarget > 0
    ? rows.reduce((s, r) => s + r.oee * r.target, 0) / totalTarget
    : 0;
  const totalLines = rows.reduce((s, r) => s + r.n, 0);
  const activeLines = rows.reduce((s, r) => s + r.running, 0);
  const totalAlerts = rows.reduce((s, r) => s + r.alerts, 0);
  const attain = totalTarget ? totalOutput / totalTarget : 0;

  const trendData = useMemo(() => {
    const baseline: Record<string, number> = {};
    rows.forEach((r) => { baseline[r.plant.id] = r.oee * 100; });
    return plantTrend(baseline, { days: 30, variance: 0.07, seed: 11, decimals: 1 });
  }, [rows]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          label="Group OEE"
          value={pct(groupOEE)}
          accent="primary"
          icon={<Gauge className="size-4" />}
          hint={`avg of ${rows.length} plants`}
        />
        <KpiCard
          label="Output Today"
          value={totalOutput.toLocaleString()}
          unit={`/ ${totalTarget.toLocaleString()} units`}
          accent={attain >= 0.85 ? "running" : "warning"}
          icon={<TrendingUp className="size-4" />}
          hint={`${pct(attain)} of plan`}
        />
        <KpiCard
          label="Active Lines"
          value={activeLines.toString()}
          unit={`/ ${totalLines} lines`}
          accent="running"
          icon={<Activity className="size-4" />}
        />
        <KpiCard
          label="Open Alerts"
          value={totalAlerts.toString()}
          accent={totalAlerts === 0 ? "running" : "warning"}
          icon={<AlertTriangle className="size-4" />}
          hint="across all plants · 30 min"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">OEE · last 30 days · by plant</CardTitle>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Group avg {pct(groupOEE)}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <PlantTrendChart
              data={trendData}
              plants={rows.map((r) => ({ id: r.plant.id, name: r.plant.name, code: r.plant.name.replace(" Plant", "") }))}
              yDomain={[40, 100]}
              yFormat={(v) => `${Math.round(v)}%`}
              valueFormat={(v) => `${v.toFixed(1)}%`}
              ucl={85}
              lcl={65}
              height={240}
            />
          </CardContent>
        </Card>

        <PlantRanking
          title="Plant Ranking · OEE"
          hint="best → worst"
          onPick={setPlant}
          rows={rows.map((r) => ({
            plantId: r.plant.id,
            name: r.plant.name,
            location: r.plant.location,
            value: r.oee,
            formatted: pct(r.oee),
            meta: r.product,
            trend: trendData.map((p) => p[r.plant.id] as number),
          }))}
        />
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Plants · drill down</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground border-b border-border">
                <th className="text-left font-medium py-2 pr-3">Plant</th>
                <th className="text-left font-medium py-2 pr-3">Product</th>
                <th className="text-right font-medium py-2 pr-3">OEE</th>
                <th className="text-right font-medium py-2 pr-3">A</th>
                <th className="text-right font-medium py-2 pr-3">P</th>
                <th className="text-right font-medium py-2 pr-3">Q</th>
                <th className="text-right font-medium py-2 pr-3">Lines</th>
                <th className="text-right font-medium py-2 pr-3">Output</th>
                <th className="text-right font-medium py-2 pr-3">Alerts</th>
                <th className="text-right font-medium py-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.plant.id}
                  onClick={() => setPlant(r.plant.id)}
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
                  <td className="py-3 pr-3 text-right num font-semibold">{pct(r.oee)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.a)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.p)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.q)}</td>
                  <td className="py-3 pr-3 text-right num">{r.running}/{r.n}</td>
                  <td className="py-3 pr-3 text-right num">{r.output.toLocaleString()}</td>
                  <td className="py-3 pr-3 text-right num">
                    {r.alerts > 0
                      ? <span className="text-status-warning">{r.alerts}</span>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="py-3 pr-3 text-right">
                    <ArrowRight className="size-4 inline-block text-muted-foreground" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

/* ─── Single plant — operational view (carousel + line flow + machines) ─── */

function SinglePlantLiveView({ plantId }: { plantId: string }) {
  const navigate = useNavigate({ from: "/production" });
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });
  const plantName = plantById(plantId)?.name;
  const lines = useMemo(
    () => (plantName ? PROD_LINES.filter((l) => l.plant === plantName) : PROD_LINES),
    [plantName],
  );
  const [selectedId, setSelectedId] = useState(lines[0]?.id ?? PROD_LINES[0].id);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!lines.find((l) => l.id === selectedId)) setSelectedId(lines[0]?.id ?? PROD_LINES[0].id);
  }, [lines, selectedId]);

  useEffect(() => {
    const t = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const line = lines.find((l) => l.id === selectedId) ?? lines[0] ?? PROD_LINES[0];
  if (!line) return null;

  return (
    <div className="space-y-4">
      {/* Row 1 — Line carousel */}
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
        <AllLinesCard plantName={plantName ?? ""} lineCount={lines.length} onClick={() => setPlant(undefined)} />
        {lines.map((l) => (
          <LineCard key={l.id} line={l} selected={l.id === line.id} onClick={() => setSelectedId(l.id)} tick={tick} />
        ))}
      </div>

      {/* Row 2 — KPI strip */}
      <KpiStrip line={line} tick={tick} />

      {/* Row 3 — Line flow */}
      <LineFlow line={line} />

      {/* Row 4 — Machine parameter cards */}
      <div className="grid lg:grid-cols-2 gap-3">
        {line.machines.map((m) => <MachineCard key={m.id} machine={m} tick={tick} />)}
      </div>

      {/* Row 5 — Bottom utility */}
      <UtilityStrip line={line} />
    </div>
  );
}

function AllLinesCard({
  plantName, lineCount, onClick,
}: { plantName: string; lineCount: number; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      className="min-w-[180px] text-left rounded-lg border border-border bg-card p-4 transition shrink-0 cursor-pointer hover:border-primary/50"
      title="Whole plant view"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">{plantName}</div>
          <div className="font-semibold leading-tight">All Lines</div>
          <div className="text-xs text-muted-foreground mt-0.5">whole plant view</div>
        </div>
        <LayoutGrid className="size-4 text-muted-foreground shrink-0" />
      </div>
      <div className="mt-3">
        <div className="num text-3xl font-semibold text-foreground leading-none">{lineCount}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">Lines</div>
      </div>
    </div>
  );
}

function LineCard({ line, selected, onClick }: { line: ProdLine; selected: boolean; onClick: () => void; tick: number }) {
  const oeeColor = line.oee >= 0.75 ? "text-status-running" : line.oee >= 0.6 ? "text-status-warning" : "text-status-down";
  const statusMap: Record<ProdLine["status"], { label: string; cls: string }> = {
    running:    { label: "Running",     cls: "text-status-running bg-status-running/10 border-status-running/30" },
    slow:       { label: "Slow",        cls: "text-status-warning bg-status-warning/10 border-status-warning/30" },
    ccp_alert:  { label: "CCP Alert",   cls: "text-status-down bg-status-down/15 border-status-down/40" },
    changeover: { label: "Changeover",  cls: "text-status-changeover bg-status-changeover/10 border-status-changeover/30" },
    down:       { label: "Down",        cls: "text-status-down bg-status-down/15 border-status-down/40" },
  };
  const s = statusMap[line.status];
  const plantId = MD_LINES.find((l) => l.id === line.id)?.plantId;
  // Output bar shows Passed / Produced (FPY-driven) — same shape as the Quality
  // dashboard so the two reconcile when the user navigates between them.
  const produced = line.outputNow;
  const passed = Math.round(produced * line.quality);
  const attain = produced > 0 ? Math.min(1, passed / produced) : 0;
  const attainPct = Math.round(attain * 100);
  const barTone =
    attain >= 0.97 ? "bg-status-running"
    : attain >= 0.95 ? "bg-status-warning"
    : "bg-status-down";

  return (
    <div
      onClick={onClick}
      className={cn(
        "min-w-[200px] text-left rounded-lg border bg-card p-4 transition shrink-0 cursor-pointer relative",
        selected ? "border-primary ring-2 ring-primary/30 glow-primary" : "border-border hover:border-primary/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">{line.plant}</div>
          <div className="font-semibold leading-tight truncate">{line.name}</div>
          <div className="text-xs text-muted-foreground mt-0.5 truncate">{line.product}</div>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider shrink-0", s.cls)}>
          <span className="size-1.5 rounded-full bg-current" />{s.label}
        </span>
      </div>
      <div className="mt-3">
        <div className={cn("num text-3xl font-semibold leading-none", oeeColor)}>{pct(line.oee)}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">OEE</div>
      </div>
      <div className="mt-3">
        <div className="flex items-baseline justify-between text-[10px] text-muted-foreground">
          <span className="uppercase tracking-wider">Passed</span>
          <span className="num tabular-nums">{passed.toLocaleString()} / {produced.toLocaleString()}</span>
        </div>
        <div className="mt-1 h-1.5 rounded-full bg-muted/40 overflow-hidden">
          <div className={cn("h-full rounded-full transition-all", barTone)} style={{ width: `${attainPct}%` }} />
        </div>
      </div>
      {plantId && (
        <Link
          to="/bpr"
          search={{ plant: plantId, line: line.id }}
          onClick={(e) => e.stopPropagation()}
          title={`Open BPR Timeline · ${line.name}`}
          className="mt-3 inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/50 transition"
        >
          BPR Timeline <ArrowRight className="size-3" />
        </Link>
      )}
    </div>
  );
}

function KpiStrip({ line, tick }: { line: ProdLine; tick: number }) {
  // Subtle jitter
  const j = (n: number, k = 0.01) => n * (1 + (Math.sin(tick + n) * k));
  const oee = j(line.oee);
  const plantId = MD_LINES.find((l) => l.id === line.id)?.plantId;

  type Drill =
    | { to: "/"; search: { plant?: string } }
    | { to: "/maintenance"; search: { plant?: string; line?: string } }
    | { to: "/quality"; search: { plant?: string; line?: string } }
    | { to: "/bpr"; search: { plant?: string; line?: string; tab?: "active" | "completed" } }
    | { to: "/planning"; search: { plant?: string } }
    | undefined;

  // All KPI tiles share a single primary accent so the left side-bar reads as a
  // consistent color across the strip (was previously a different chart colour
  // per tile, which made the row look visually noisy).
  const items: Array<{ label: string; value: string; sub: string; drill: Drill; drillHint: string }> = [
    {
      label: "OEE", value: pct(oee), sub: "A×P×Q · Target ≥75%",
      drill: plantId ? { to: "/", search: { plant: plantId } } : undefined,
      drillHint: "Open Plant overview",
    },
    {
      label: "Availability", value: pct(line.availability), sub: "Run / Planned",
      drill: plantId ? { to: "/maintenance", search: { plant: plantId, line: line.id } } : undefined,
      drillHint: "Open Maintenance — uptime & downtime",
    },
    {
      label: "Performance", value: pct(line.performance), sub: "Actual / Ideal rate",
      drill: plantId ? { to: "/bpr", search: { plant: plantId, line: line.id, tab: "completed" } } : undefined,
      drillHint: "Open BPR Timeline — completed batches with standard vs actual",
    },
    {
      label: "Quality", value: pct(line.quality), sub: "Good / Total",
      drill: plantId ? { to: "/quality", search: { plant: plantId, line: line.id } } : undefined,
      drillHint: "Open Quality — rejection breakdown",
    },
    {
      label: "Output Now",
      value: `${line.outputNow.toLocaleString()} / ${line.outputTarget.toLocaleString()}`,
      sub: `${Math.round(line.outputNow / line.outputTarget * 100)}% of target`,
      drill: plantId ? { to: "/planning", search: { plant: plantId } } : undefined,
      drillHint: "Open Planning — batches and schedule",
    },
    {
      label: "Rate",
      value: `${line.rateNow.toLocaleString()} / ${line.rateTarget.toLocaleString()} bph`,
      sub: `${Math.round((line.rateNow / line.rateTarget - 1) * 100)}% vs target`,
      drill: undefined,
      drillHint: "",
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {items.map((k) => {
        const inner = (
          <>
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />
            <div className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{k.label}</div>
            <div className="num text-xl font-semibold mt-1">{k.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{k.sub}</div>
            {k.drill && (
              <div className="absolute top-2 right-2 text-muted-foreground/70">
                <ArrowRight className="size-3" />
              </div>
            )}
          </>
        );
        const base = "rounded-lg border border-border bg-card p-4 relative overflow-hidden block";
        if (!k.drill) {
          return <div key={k.label} className={base}>{inner}</div>;
        }
        return (
          <Link
            key={k.label}
            to={k.drill.to}
            search={k.drill.search}
            title={k.drillHint}
            className={cn(base, "hover:border-primary/60 transition cursor-pointer")}
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

function LineFlow({ line }: { line: ProdLine }) {
  const dotColor = (s: ProdMachine["status"]) =>
    s === "green" ? "bg-status-running" : s === "amber" ? "bg-status-warning" :
    s === "red" ? "bg-status-down" : s === "purple" ? "bg-status-changeover" : "bg-status-idle";
  return (
    <Card className="bg-card">
      <CardHeader className="pb-2"><CardTitle className="text-sm">Line Flow · {line.name}</CardTitle></CardHeader>
      <CardContent>
        <div className="flex items-center gap-1 overflow-x-auto pb-2">
          {line.machines.map((m, i) => (
            <div key={m.id} className="flex items-center shrink-0">
              <a
                href={`#mc-${m.id}`}
                className="rounded-md border border-border bg-card px-3 py-2 min-w-[140px] hover:border-primary/60 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Step {m.step}</span>
                  <span className={cn("size-2 rounded-full", dotColor(m.status))} />
                </div>
                <div className="text-xs font-medium leading-tight mt-1">{m.name}</div>
                <div className="flex items-center justify-between mt-1">
                  <Badge variant="outline" className={cn("text-[9px] tracking-wider uppercase", m.ccp && "bg-accent/10 text-accent border-accent/30")}>
                    {m.type}
                  </Badge>
                  <span className="num text-[10px] text-muted-foreground">{pct(m.oee)}</span>
                </div>
              </a>
              {i < line.machines.length - 1 && (
                <svg className="w-6 h-6 text-primary/60 shrink-0" viewBox="0 0 24 24" fill="none">
                  <line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" strokeWidth="1.5" className="flow-line" />
                  <polyline points="16,6 22,12 16,18" stroke="currentColor" strokeWidth="1.5" fill="none" />
                </svg>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function MachineCard({ machine, tick }: { machine: ProdMachine; tick: number }) {
  const dotColor = machine.status === "green" ? "text-status-running" :
                   machine.status === "amber" ? "text-status-warning" :
                   machine.status === "red" ? "text-status-down" :
                   machine.status === "purple" ? "text-status-changeover" : "text-status-idle";
  const primary = machine.parameters[0];
  return (
    <Card id={`mc-${machine.id}`} className="bg-card">
      <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="text-sm">{machine.name}</CardTitle>
          <div className="flex items-center gap-1.5 mt-1">
            <Badge variant="outline" className="text-[9px] tracking-wider uppercase">{machine.type}</Badge>
            {machine.ccp && <Badge variant="outline" className="text-[9px] bg-accent/10 text-accent border-accent/30 tracking-wider uppercase">CCP</Badge>}
          </div>
        </div>
        <span className={cn("inline-flex items-center gap-1 text-[10px] uppercase tracking-wider", dotColor)}>
          <span className="size-2 rounded-full bg-current" /> {machine.status}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md border border-border bg-surface/40 p-2 space-y-1">
          {machine.parameters.map((p) => (
            <div key={p.name} className="flex items-center justify-between text-xs gap-2">
              <span className="text-muted-foreground truncate">{p.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <span className={cn("num font-medium", !p.ok ? "text-status-down" : p.warn ? "text-status-warning" : "text-foreground")}>
                  {p.value}{p.unit && <span className="text-muted-foreground ml-0.5">{p.unit}</span>}
                </span>
                {p.spec && <span className="text-[10px] text-muted-foreground">{p.spec}</span>}
                <span className={cn("size-1.5 rounded-full",
                  !p.ok ? "bg-status-down" : p.warn ? "bg-status-warning" : "bg-status-running")} />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {[["OEE", machine.oee], ["A", machine.availability], ["P", machine.performance], ["Q", machine.quality]].map(([k, v]) => (
            <div key={k as string}>
              <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{k}</div>
              <div className="num text-sm font-semibold">{pct(v as number)}</div>
            </div>
          ))}
        </div>
        {primary?.trend && <Sparkline data={primary.trend} className="w-full h-10" tick={tick} />}
      </CardContent>
    </Card>
  );
}

function UtilityStrip({ line }: { line: ProdLine }) {
  const ccp = line.machines.filter((m) => m.ccp);
  const g = ccp.filter((m) => m.status === "green").length;
  const a = ccp.filter((m) => m.status === "amber").length;
  const r = ccp.filter((m) => m.status === "red").length;
  // Shift remaining drives both the "h m" display and the EOS projection so
  // the two reconcile (used to be "2h 14m" but EOS used 2.2 hours).
  const hoursRemaining = 2.23;
  const remH = Math.floor(hoursRemaining);
  const remM = Math.round((hoursRemaining - remH) * 60);
  return (
    <div className="grid md:grid-cols-3 gap-3">
      <Card className="bg-card"><CardHeader className="pb-2"><CardTitle className="text-sm">CCP Status</CardTitle></CardHeader>
        <CardContent>
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-running" /><span className="num font-semibold">{g}</span><span className="text-muted-foreground text-xs">green</span></div>
            <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-warning" /><span className="num font-semibold">{a}</span><span className="text-muted-foreground text-xs">amber</span></div>
            <div className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-down" /><span className="num font-semibold">{r}</span><span className="text-muted-foreground text-xs">red</span></div>
          </div>
        </CardContent>
      </Card>
      <Card className="bg-card"><CardHeader className="pb-2"><CardTitle className="text-sm">Active Alerts (30 min)</CardTitle></CardHeader>
        <CardContent className="max-h-32 overflow-y-auto space-y-1.5">
          {line.alerts.map((al, i) => (
            <div key={i} className="flex items-start gap-2 text-xs">
              <span className={cn("size-1.5 rounded-full mt-1.5 shrink-0",
                al.severity === "high" ? "bg-status-down" : al.severity === "med" ? "bg-status-warning" : "bg-status-idle")} />
              <div className="flex-1"><div>{al.text}</div><div className="text-[10px] text-muted-foreground">{al.time}</div></div>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card className="bg-card"><CardHeader className="pb-2"><CardTitle className="text-sm">Shift Remaining</CardTitle></CardHeader>
        <CardContent>
          <div className="num text-2xl font-semibold text-primary">{remH}h {String(remM).padStart(2, "0")}m</div>
          <div className="text-xs text-muted-foreground mt-1">
            Projected EOS: <span className="num text-foreground">{Math.round(line.outputNow + line.rateNow * hoursRemaining).toLocaleString()}</span> units
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Sparkline({ data, className, tick = 0 }: { data: number[]; className?: string; tick?: number }) {
  const w = 120, h = 40;
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} preserveAspectRatio="none">
      <polyline fill="none" stroke="var(--primary)" strokeWidth="1.5" points={pts}
        style={{ strokeDasharray: 200, strokeDashoffset: 0, transition: "all 0.6s ease" }} key={tick} />
    </svg>
  );
}

/* ═══════════════════ TAB 2 — ANALYSIS (see ProductionAnalysis.tsx) ═══════════════════ */

/* ═══════════════════ TAB 3 — RECOMMENDATIONS ═══════════════════ */

function RecommendTab({ plantId }: { plantId?: string }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";
  return (
    <RecommendationsTable
      title={`Top Productivity Recommendations · ${scope}`}
      rows={PRODUCTIVITY_RECS}
      columns={PRODUCTIVITY_COLUMNS}
      categoryLabel="OEE Area"
      plantId={plantId}
    />
  );
}
