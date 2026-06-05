import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Activity, AlertTriangle, Calendar, GitBranch, ShieldCheck, ShieldAlert, Wrench, XOctagon,
  TrendingUp, Gauge, Factory, MapPin, ArrowRight,
} from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusPill } from "@/components/StatusPill";
import {
  PLANTS, LINES, MACHINES, PLAN, DOWNTIME_EVENTS, REJECTION_EVENTS, SAFETY_BY_PLANT,
  oeeBy, oeeByPlant, lineById, plantById, trendData, plantTrend,
} from "@/lib/mock-data";
import { PlantRanking } from "@/components/PlantRanking";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine,
} from "recharts";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { PlantSelector } from "@/components/PlantSelector";
import { useShift } from "@/lib/shift";
import { z } from "zod";

const searchSchema = z.object({
  plant: z.string().optional(),
});

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Plant — FMCG MES" }] }),
  validateSearch: searchSchema,
  component: PlantPage,
});

function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

function PlantPage() {
  const loading = useInitialLoad(400);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const plantId = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : undefined;

  const setPlant = (id: string | undefined) => {
    navigate({ search: id ? { plant: id } : {} });
  };

  if (loading) return <PageSkeleton kpis={4} rows={5} />;

  const plant = plantId ? plantById(plantId) : undefined;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-semibold tracking-tight">
            {plant ? plant.name : "Plant"}
          </h1>
          <span className="text-xs text-muted-foreground">
            {plant
              ? <><MapPin className="inline size-3 mr-0.5 -mt-0.5" />{plant.location}</>
              : <>{PLANTS.length} plants · {LINES.length} lines</>}
          </span>
          <PlantSelector value={plantId} onChange={setPlant} label="" />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <QuickLink to="/planning" icon={<Calendar className="size-3.5" />} label="Planning" />
          <QuickLink to="/bpr" icon={<GitBranch className="size-3.5" />} label="BPR" />
          <QuickLink to="/production" icon={<Activity className="size-3.5" />} label="Live TV" />
        </div>
      </div>
      {plantId ? <SinglePlantView plantId={plantId} /> : <AllPlantsView onPickPlant={setPlant} />}
    </div>
  );
}

/* ─────────────────────────── all-plants view ─────────────────────────── */

function AllPlantsView({ onPickPlant }: { onPickPlant: (id: string) => void }) {
  const { factor } = useShift();
  // Network-wide aggregates
  const networkRaw = oeeByPlant();
  const network = { oee: networkRaw.oee * factor, a: networkRaw.a * factor, p: networkRaw.p, q: networkRaw.q };
  const allOpenDowntime = DOWNTIME_EVENTS.filter((d) => !d.endTime);
  const totalDowntimeMin = Math.round(allOpenDowntime.reduce((s, d) => s + d.duration, 0) * (1 / factor));
  const totalRej = Math.round(REJECTION_EVENTS.reduce((s, r) => s + r.qty, 0) * (1 / factor));
  const rejEvents = REJECTION_EVENTS.length;
  const allTargetQty = PLAN.filter((p) => p.status === "active" || p.status === "completed").reduce((s, p) => s + p.targetQty, 0);
  const allActualQty = Math.round(
    PLAN.filter((p) => p.status === "active" || p.status === "completed").reduce((s, p) => s + p.actualQty, 0) * factor
  );
  const schedAttainment = allTargetQty > 0 ? allActualQty / allTargetQty : 0;
  const rejectRate = allActualQty > 0 ? totalRej / allActualQty : 0;
  // 8-hr shift × lines = available machine-minutes for current shift
  const shiftMin = LINES.length * 480;
  const availabilityLoss = shiftMin > 0 ? totalDowntimeMin / shiftMin : 0;
  const totalIncidents30d = PLANTS.reduce((s, p) => s + (SAFETY_BY_PLANT[p.id]?.incidents30d ?? 0), 0);
  const totalViolations30d = PLANTS.reduce((s, p) => s + (SAFETY_BY_PLANT[p.id]?.violations30d ?? 0), 0);

  // Per-plant rows
  const plantRows = PLANTS.map((p) => {
    const lineIds = new Set(LINES.filter((l) => l.plantId === p.id).map((l) => l.id));
    const oee = oeeByPlant(p.id);
    const plantPlans = PLAN.filter((pl) => lineIds.has(pl.lineId));
    const active = plantPlans.filter((pl) => pl.status === "active").length;
    const delayed = plantPlans.filter((pl) => pl.status === "delayed").length;
    const machineIds = new Set(MACHINES.filter((m) => lineIds.has(m.lineId)).map((m) => m.id));
    const downtimeOpen = DOWNTIME_EVENTS.filter((d) => !d.endTime && machineIds.has(d.machineId));
    const downtimeMin = Math.round(downtimeOpen.reduce((s, d) => s + d.duration, 0) * (1 / factor));
    const rejQty = Math.round(REJECTION_EVENTS.filter((r) => machineIds.has(r.machineId)).reduce((s, r) => s + r.qty, 0) * (1 / factor));
    const target = plantPlans.filter((pl) => pl.status === "active" || pl.status === "completed").reduce((s, pl) => s + pl.targetQty, 0);
    const actual = Math.round(plantPlans.filter((pl) => pl.status === "active" || pl.status === "completed").reduce((s, pl) => s + pl.actualQty, 0) * factor);
    const attain = target ? actual / target : 0;
    return {
      plant: p,
      oee: oee.oee * factor, a: oee.a * factor, p: oee.p, q: oee.q,
      lines: lineIds.size,
      activeBatches: active,
      delayedBatches: delayed,
      downtimeEvents: downtimeOpen.length,
      downtimeMin,
      rejQty,
      attain,
      product: LINES.find((l) => l.plantId === p.id)?.product ?? "—",
    };
  });

  const oeeChartData = plantRows.map((r) => ({ id: r.plant.id, plant: r.plant.name.replace(" Plant", ""), OEE: r.oee }));
  const networkAvgOEE = plantRows.reduce((s, r) => s + r.oee, 0) / plantRows.length;

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard
          label="OEE"
          value={pct(network.oee)}
          accent="primary"
          icon={<Gauge className="size-4" />}
          hint={`A ${pct(network.a)} · P ${pct(network.p)} · Q ${pct(network.q)}`}
          to="/production"
          drillHint="Open Production · all plants"
        />
        <KpiCard
          label="Production"
          value={`${allActualQty.toLocaleString()}`}
          unit={`/ ${allTargetQty.toLocaleString()} units`}
          accent={schedAttainment >= 0.85 ? "running" : "warning"}
          icon={<TrendingUp className="size-4" />}
          hint={`${pct(schedAttainment)} of plan`}
          to="/planning"
          drillHint="Open Planning · all plants"
        />
        <KpiCard
          label="Downtime"
          value={totalDowntimeMin}
          unit="min"
          accent="warning"
          icon={<AlertTriangle className="size-4" />}
          hint={`${allOpenDowntime.length} open · ${pct(availabilityLoss)} availability loss`}
          to="/downtime"
          drillHint="Open Downtime logger · all plants"
        />
        <KpiCard
          label="Rejection"
          value={totalRej}
          unit="units"
          accent="down"
          icon={<XOctagon className="size-4" />}
          hint={`${pct(rejectRate)} reject rate · ${rejEvents} events`}
          to="/rejection"
          drillHint="Open Rejection logger · all plants"
        />
        <KpiCard
          label="Incidents · 30d"
          value={totalIncidents30d}
          accent={totalIncidents30d >= 10 ? "down" : totalIncidents30d >= 5 ? "warning" : "running"}
          icon={<ShieldAlert className="size-4" />}
          hint={`${totalViolations30d} violations · 30d`}
          to="/safety"
          drillHint="Open Safety · all plants"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">OEE by Plant</CardTitle>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Avg {pct(networkAvgOEE)}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={oeeChartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="plant" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                  <YAxis
                    domain={[0, 1]}
                    tickFormatter={(v) => `${Math.round(v * 100)}%`}
                    tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  />
                  <Tooltip
                    contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
                    formatter={(v: number) => `${(v * 100).toFixed(1)}%`}
                  />
                  <ReferenceLine y={networkAvgOEE} stroke="var(--muted-foreground)" strokeDasharray="3 3" />
                  <Bar
                    dataKey="OEE"
                    radius={[4, 4, 0, 0]}
                    barSize={28}
                    cursor="pointer"
                    onClick={(d: { id?: string }) => d?.id && onPickPlant(d.id)}
                  >
                    {oeeChartData.map((d, i) => (
                      <Cell
                        key={i}
                        fill={
                          d.OEE >= networkAvgOEE + 0.02
                            ? "var(--chart-fill-green)"
                            : d.OEE <= networkAvgOEE - 0.02
                              ? "var(--chart-fill-amber)"
                              : "var(--primary)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <PlantRanking
          title="Plant Ranking · OEE"
          hint="best → worst"
          onPick={onPickPlant}
          rows={(() => {
            const baseline: Record<string, number> = {};
            plantRows.forEach((r) => { baseline[r.plant.id] = r.oee * 100; });
            const tr = plantTrend(baseline, { days: 30, variance: 0.07, seed: 11, decimals: 1 });
            return plantRows.map((r) => ({
              plantId: r.plant.id,
              name: r.plant.name,
              location: r.plant.location,
              value: r.oee,
              formatted: pct(r.oee),
              meta: r.product,
              trend: tr.map((p) => p[r.plant.id] as number),
            }));
          })()}
        />
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Plants</CardTitle>
        </CardHeader>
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
                <th className="text-right font-medium py-2 pr-3">Plan %</th>
                <th className="text-right font-medium py-2 pr-3">Batches</th>
                <th className="text-right font-medium py-2 pr-3">Downtime</th>
                <th className="text-right font-medium py-2 pr-3">Rejects</th>
                <th className="text-right font-medium py-2 pr-3"></th>
              </tr>
            </thead>
            <tbody>
              {plantRows.map((r) => (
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
                  <td className="py-3 pr-3 text-right num font-semibold">{pct(r.oee)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.a)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.p)}</td>
                  <td className="py-3 pr-3 text-right num text-muted-foreground">{pct(r.q)}</td>
                  <td className="py-3 pr-3 text-right num">
                    <span style={{ color: r.attain >= 0.85 ? "var(--status-running)" : r.attain >= 0.6 ? "var(--status-warning)" : "var(--status-down)" }}>
                      {pct(r.attain)}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-right num">{r.activeBatches}{r.delayedBatches > 0 && <span className="text-status-warning ml-1">·{r.delayedBatches}d</span>}</td>
                  <td className="py-3 pr-3 text-right num">
                    {r.downtimeEvents > 0
                      ? <span className="text-status-warning">{r.downtimeEvents} · {r.downtimeMin}m</span>
                      : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="py-3 pr-3 text-right num">{r.rejQty > 0 ? r.rejQty : <span className="text-muted-foreground">—</span>}</td>
                  <td className="py-3 pr-3 text-right">
                    <ArrowRight className="size-4 inline-block text-muted-foreground" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <RoleCard to="/production" icon={<Activity className="size-5" />} title="Production" desc="Live TV dashboards, OEE/APQ analysis, recommendations and up/downstream impact." />
        <RoleCard to="/quality" icon={<ShieldCheck className="size-5" />} title="Quality" desc="Live rejection by machine, scrap vs rework, Pareto and root-cause recommendations." />
        <RoleCard to="/maintenance" icon={<Wrench className="size-5" />} title="Maintenance" desc="EMS — specific energy consumption per machine and production module." />
      </div>
    </>
  );
}

/* ─────────────────────────── single-plant view ─────────────────────────── */

function SinglePlantView({ plantId }: { plantId: string }) {
  const { factor } = useShift();
  const lines = LINES.filter((l) => l.plantId === plantId);
  const lineIds = new Set(lines.map((l) => l.id));
  const machines = MACHINES.filter((m) => lineIds.has(m.lineId));
  const machineIds = new Set(machines.map((m) => m.id));

  const oeeRaw = oeeByPlant(plantId);
  const oee = { oee: oeeRaw.oee * factor, a: oeeRaw.a * factor, p: oeeRaw.p, q: oeeRaw.q };
  const plantPlans = PLAN.filter((p) => lineIds.has(p.lineId));
  const activeBatches = plantPlans.filter((p) => p.status === "active").length;
  const openDowntime = DOWNTIME_EVENTS.filter((d) => !d.endTime && machineIds.has(d.machineId));
  const downtimeMin = Math.round(openDowntime.reduce((s, d) => s + d.duration, 0) * (1 / factor));
  const totalRejQty = Math.round(REJECTION_EVENTS.filter((r) => machineIds.has(r.machineId)).reduce((s, r) => s + r.qty, 0) * (1 / factor));
  const rejCount = REJECTION_EVENTS.filter((r) => machineIds.has(r.machineId)).length;
  const trend = trendData(14);
  const criticalMachines = machines.filter((m) => m.critical).slice(0, 8);
  const safety = SAFETY_BY_PLANT[plantId];
  const incidents30d = safety?.incidents30d ?? 0;
  const violations30d = safety?.violations30d ?? 0;

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard label="Plant OEE" value={pct(oee.oee)} accent="primary" icon={<Gauge className="size-4" />}
          hint={`A ${pct(oee.a)} · P ${pct(oee.p)} · Q ${pct(oee.q)}`}
          to="/production" search={{ plant: plantId }} drillHint={`Open Production · ${plantById(plantId)?.name ?? ""}`} />
        <KpiCard label="Active Batches" value={activeBatches} accent="running" icon={<TrendingUp className="size-4" />}
          hint={`${lines.length} line${lines.length === 1 ? "" : "s"} online`}
          to="/planning" search={{ plant: plantId }} drillHint={`Open Planning · ${plantById(plantId)?.name ?? ""}`} />
        <KpiCard label="Open Downtime" value={openDowntime.length} accent="warning" icon={<AlertTriangle className="size-4" />}
          hint={`${downtimeMin} min total`}
          to="/downtime" search={{ plant: plantId }} drillHint={`Open Downtime logger · ${plantById(plantId)?.name ?? ""}`} />
        <KpiCard label="Rejection Today" value={totalRejQty} unit="units" accent="down" icon={<XOctagon className="size-4" />}
          hint={`${rejCount} events logged`}
          to="/rejection" search={{ plant: plantId }} drillHint={`Open Rejection logger · ${plantById(plantId)?.name ?? ""}`} />
        <KpiCard label="Incidents · 30d" value={incidents30d}
          accent={incidents30d >= 5 ? "down" : incidents30d >= 2 ? "warning" : "running"}
          icon={<ShieldAlert className="size-4" />}
          hint={`${violations30d} violations · 30d`}
          to="/safety" search={{ plant: plantId }} drillHint={`Open Safety · ${plantById(plantId)?.name ?? ""}`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">OEE Trend · 14 days</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend}>
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                  <YAxis domain={[0.5, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} formatter={(v: number) => `${(v * 100).toFixed(1)}%`} />
                  <Area type="monotone" dataKey="OEE" stroke="var(--primary)" strokeWidth={2} fill="url(#g1)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Lines</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {lines.map((line) => {
              const ms = MACHINES.filter((m) => m.lineId === line.id);
              const lineOee = oeeBy(line.id).oee;
              const issue = ms.some((m) => m.status === "down" || m.status === "warning");
              return (
                <Link
                  key={line.id}
                  to="/bpr"
                  search={{ plant: plantId, line: line.id }}
                  title={`Open BPR Timeline · ${line.name}`}
                  className="flex items-center justify-between rounded-md border border-border bg-card p-3 hover:border-primary/50 transition"
                >
                  <div>
                    <div className="text-sm font-medium">{line.name}</div>
                    <div className="text-xs text-muted-foreground">{line.product} · {ms.length} machines</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-base font-semibold">{pct(lineOee)}</div>
                    <div className="text-[10px] uppercase tracking-wider" style={{ color: issue ? "var(--status-warning)" : "var(--status-running)" }}>
                      {issue ? "Attention" : "Healthy"}
                    </div>
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Critical Machines · Live</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {criticalMachines.map((m) => (
              <div key={m.id} className="rounded-md border border-border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-muted-foreground">{lineById(m.lineId)?.name}</div>
                    <div className="text-sm font-medium leading-tight">{m.name}</div>
                  </div>
                  <StatusPill status={m.status} />
                </div>
                <div className="mt-2 num text-2xl font-semibold">{m.status === "running" ? pct(m.oee) : "—"}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">OEE</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <RoleCard to="/production" icon={<Activity className="size-5" />} title="Production" desc="Live TV dashboards, OEE/APQ analysis, recommendations and up/downstream impact." />
        <RoleCard to="/quality" icon={<ShieldCheck className="size-5" />} title="Quality" desc="Live rejection by machine, scrap vs rework, Pareto and root-cause recommendations." />
        <RoleCard to="/maintenance" icon={<Wrench className="size-5" />} title="Maintenance" desc="EMS — specific energy consumption per machine and production module." />
      </div>
    </>
  );
}

/* ─────────────────────────── shared ─────────────────────────── */

function QuickLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 hover:border-primary/50 transition">
      {icon} {label}
    </Link>
  );
}

function RoleCard({ to, icon, title, desc }: { to: string; icon: React.ReactNode; title: string; desc: string }) {
  return (
    <Link to={to} className="group block rounded-lg border border-border bg-card p-5 hover:border-primary/60 transition">
      <div className="flex items-center gap-3">
        <div className="size-9 rounded-md grid place-items-center bg-primary/15 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition">{icon}</div>
        <div className="font-semibold">{title}</div>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
    </Link>
  );
}
