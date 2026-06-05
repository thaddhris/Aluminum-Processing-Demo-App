import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef } from "react";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tabs as SDKTabs,
  TabItem as SDKTabItem,
  ColumnChart as SDKColumnChart,
  HorizontalGroupBarChart as SDKHorizBarChart,
} from "@faclon-labs/design-sdk";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronRight, AlertTriangle, Gauge, Activity, Calendar, Timer, Wrench } from "lucide-react";
import { PLANTS, LINES, MACHINES, lineById, plantById, plantTrend, DOWNTIME_EVENTS } from "@/lib/mock-data";
import { PlantTrendChart } from "@/components/PlantTrendChart";
import { PlantRanking } from "@/components/PlantRanking";
import { ParetoChart } from "@/components/ParetoChart";
import { DateRangePicker, DEFAULT_RANGE, type DateRange } from "@/components/DateRangePicker";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { MAINTENANCE_RECS, STANDARD_COLUMNS } from "@/data/recommendations";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { PlantSelector } from "@/components/PlantSelector";
import { LineCarousel } from "@/components/LineCarousel";
import HighchartsReact from "highcharts-react-official";
import Highcharts from "highcharts";
import { applyChartTheme } from "@/lib/chartTheme";
import { cn } from "@/lib/utils";

const maintenanceSearch = z.object({ plant: z.string().optional(), line: z.string().optional() });

export const Route = createFileRoute("/maintenance")({
  head: () => ({ meta: [{ title: "Maintenance — FMCG MES" }] }),
  validateSearch: maintenanceSearch,
  component: MaintenancePage,
});

// ---------- Deterministic mock generator (SSR safe) ----------
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 0xffffffff;
}
const r = (seed: string, lo: number, hi: number) => lo + hash(seed) * (hi - lo);

type Kpi = {
  availability: number;  // 0..1
  /** Whether this machine counts as "active" for line aggregation. Mirrors
   *  PROD_LINES: status !== "down" && status !== "idle". Changeover machines
   *  ARE active (their availability is 0, which correctly drags the average). */
  active: boolean;
  downtimeMin: number;   // total minutes (current month)
  events: number;        // total downtime events
  openEvents: number;    // currently open
  mttr: number;          // mean time to repair (min)
  mtbf: number;          // mean time between failures (hr)
};

const SHIFT_MIN_MONTH = 480 * 30; // 8hr × 30d baseline window

function machineKpi(machineId: string): Kpi {
  // Availability is the canonical MACHINES.availability set in mock-data — the
  // same source PROD_LINES averages for the Production dashboard. Reading it
  // here keeps Production and Maintenance in lockstep for every machine.
  const m = MACHINES.find((mm) => mm.id === machineId);
  const availability = m?.availability ?? 0;
  const active = !!m && m.status !== "down" && m.status !== "idle";
  const downtimeMin = Math.round((1 - availability) * SHIFT_MIN_MONTH);
  const events = Math.max(1, Math.round(r(machineId + "ev", 2, 18)));
  const openEvents = Math.round(r(machineId + "op", 0, 1.49)); // 0 or 1
  const mttr = events > 0 ? +(downtimeMin / events).toFixed(1) : 0;
  const upMin = SHIFT_MIN_MONTH - downtimeMin;
  const mtbf = events > 0 ? +(upMin / 60 / events).toFixed(1) : 0;
  return { availability, active, downtimeMin, events, openEvents, mttr, mtbf };
}

function aggregateKpi(kpis: Kpi[]): Kpi {
  if (!kpis.length) return { availability: 0, active: false, downtimeMin: 0, events: 0, openEvents: 0, mttr: 0, mtbf: 0 };
  // Availability aggregation MUST mirror PROD_LINES exactly: average over
  // status-based active machines (excluding "down" and "idle"; changeover stays
  // in the denominator with its availability 0, which correctly drags the avg).
  const activeKpis = kpis.filter((k) => k.active);
  const availability = activeKpis.length
    ? +(activeKpis.reduce((s, k) => s + k.availability, 0) / activeKpis.length).toFixed(3)
    : 0;
  const downtimeMin = kpis.reduce((s, k) => s + k.downtimeMin, 0);
  const events = kpis.reduce((s, k) => s + k.events, 0);
  const openEvents = kpis.reduce((s, k) => s + k.openEvents, 0);
  const mttr = events > 0 ? +(downtimeMin / events).toFixed(1) : 0;
  const totalUp = kpis.length * SHIFT_MIN_MONTH - downtimeMin;
  const mtbf = events > 0 ? +(totalUp / 60 / events).toFixed(1) : 0;
  // An aggregated node (line/plant) is "active" if it has at least one active machine.
  const anyActive = kpis.some((k) => k.active);
  return { availability, active: anyActive, downtimeMin, events, openEvents, mttr, mtbf };
}

// Build hierarchy
type Row = {
  id: string;
  level: 0 | 1 | 2;
  name: string;
  subtitle?: string;
  kpi: Kpi;
  children: Row[];
};

function buildTree(): Row[] {
  return PLANTS.map((p) => {
    const lines = LINES.filter((l) => l.plantId === p.id).map((l) => {
      const machines = MACHINES.filter((m) => m.lineId === l.id).map((m) => ({
        id: m.id, level: 2 as const, name: m.name, subtitle: m.type, kpi: machineKpi(m.id), children: [],
      }));
      return {
        id: l.id, level: 1 as const, name: l.name, subtitle: l.product,
        kpi: aggregateKpi(machines.map((c) => c.kpi)), children: machines,
      };
    });
    return {
      id: p.id, level: 0 as const, name: p.name, subtitle: p.location,
      kpi: aggregateKpi(lines.map((c) => c.kpi)), children: lines,
    };
  });
}

function MaintenancePage() {
  const loading = useInitialLoad(400);
  const [range, setRange] = useState<DateRange>(DEFAULT_RANGE);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/maintenance" });
  const plantId = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : undefined;
  const setPlant = (id: string | undefined) => navigate({ search: id ? { plant: id } : {} });

  const [lineId, setLineId] = useState<string | undefined>(
    search.line && LINES.some((l) => l.id === search.line && l.plantId === plantId) ? search.line : undefined,
  );

  const fullTree = useMemo(buildTree, []);
  const tree = useMemo(() => {
    if (!plantId) return fullTree;
    const plantNode = fullTree.find((p) => p.id === plantId);
    if (!plantNode) return [];
    if (!lineId) return [plantNode];
    // Filter the plant to only the selected line + recompute the plant-level KPI.
    const filteredChildren = plantNode.children.filter((l) => l.id === lineId);
    return [{
      ...plantNode,
      children: filteredChildren,
      kpi: aggregateKpi(filteredChildren.map((c) => c.kpi)),
    }];
  }, [fullTree, plantId, lineId]);

  // Clear line selection only when the plant *actually* changes, not on initial mount —
  // otherwise URL-supplied ?line= gets wiped right after we hydrate state from it.
  const prevPlantId = useRef(plantId);
  useEffect(() => {
    if (prevPlantId.current !== plantId) {
      setLineId(undefined);
      prevPlantId.current = plantId;
    }
  }, [plantId]);

  const [open, setOpen] = useState<Set<string>>(new Set(["P1"]));
  const [chartFor, setChartFor] = useState<string | null>(null);
  const [tab, setTab] = useState("live");

  useEffect(() => { applyChartTheme(); }, []);

  useEffect(() => {
    if (plantId) setOpen((prev) => new Set(prev).add(plantId));
  }, [plantId]);

  const toggle = (id: string) =>
    setOpen((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const totals = useMemo(() => aggregateKpi(tree.map((p) => p.kpi)), [tree]);
  const totalDowntimeAll = totals.downtimeMin || 1;

  // Per-line availability map for the LineCarousel KPI badge
  const lineAvailMap = useMemo(() => {
    const map: Record<string, number> = {};
    fullTree.forEach((p) => p.children.forEach((l) => { map[l.id] = l.kpi.availability; }));
    return map;
  }, [fullTree]);

  // Downtime Pareto — group DOWNTIME_EVENTS by reason within the current scope.
  // Returns raw label/value rows; ParetoChart handles sort + cumulative line.
  const downtimePareto = useMemo(() => {
    const inScope = (mid: string) => {
      const m = MACHINES.find((mm) => mm.id === mid);
      if (!m) return false;
      if (lineId) return m.lineId === lineId;
      if (plantId) return LINES.find((l) => l.id === m.lineId)?.plantId === plantId;
      return true;
    };
    const buckets: Record<string, number> = {};
    DOWNTIME_EVENTS.filter((d) => inScope(d.machineId)).forEach((d) => {
      const k = d.reason ?? d.category ?? "Unassigned";
      buckets[k] = (buckets[k] ?? 0) + d.duration;
    });
    return Object.entries(buckets).map(([label, value]) => ({ label, value }));
  }, [plantId, lineId]);

  if (loading) return <PageSkeleton kpis={4} rows={6} />;

  return (
    <div className="p-6 space-y-4">
      {/* Row 1 — title + plant filter */}
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-xl font-semibold tracking-tight">Maintenance</h1>
        <PlantSelector value={plantId} onChange={setPlant} label="" />
      </div>

      <>
        {/* Row 2 — tabs left, duration inline right */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SDKTabs variant="Filled" size="Medium" value={tab} onChange={setTab}>
            <SDKTabItem value="live" label="Live" />
            <SDKTabItem value="analysis" label="Analysis" />
            <SDKTabItem value="recommend" label="Recommendations" />
          </SDKTabs>
          <DateRangePicker value={range} onChange={setRange} />
        </div>

        {tab === "live" && (
          <div className="mt-4 space-y-4">
          {/* Line carousel — only when a plant is selected */}
          {plantId && (
            <LineCarousel
              plantId={plantId}
              value={lineId}
              onChange={setLineId}
              kpiFor={(l) => {
                const av = lineAvailMap[l.id] ?? 0;
                return {
                  label: "Availability",
                  value: `${(av * 100).toFixed(1)}%`,
                  tone: av >= 0.9 ? "green" : av >= 0.8 ? "amber" : "red",
                };
              }}
            />
          )}

          {/* Top KPI cards — availability & downtime focus */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Stat label="Availability" value={`${(totals.availability * 100).toFixed(1)}%`} unit="Target ≥ 85%" delta={2.1} icon={<Gauge className="size-4" />} tone="success" dot={totals.availability >= 0.85 ? "ok" : totals.availability >= 0.75 ? "warn" : "down"} />
            <Stat label="Total Downtime" value={totals.downtimeMin.toLocaleString()} unit="min · last 30 days" delta={-8.4} icon={<Activity className="size-4" />} tone="warning" />
            <Stat label="Open Events" value={totals.openEvents.toString()} unit={`of ${totals.events} total`} delta={undefined} icon={<AlertTriangle className="size-4" />} tone="primary" />
            <Stat label="MTTR · MTBF" value={`${totals.mttr.toFixed(0)} / ${totals.mtbf.toFixed(0)}`} unit="min · hr" delta={-5.2} icon={<Timer className="size-4" />} tone="violet" />
          </div>

          {/* All-plants comparison (only when no plant filter) */}
          {!plantId && <PlantComparisonStrip tree={fullTree} onPick={setPlant} />}

          {/* Downtime Pareto */}
          {downtimePareto.length > 0 && (
            <Card className="bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Downtime Pareto · by reason</CardTitle>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {downtimePareto.reduce((s, r) => s + (Number(r.value) || 0), 0)} min total
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <ParetoChart
                  data={downtimePareto}
                  valueAxisLabel="Downtime (min)"
                  valueFormat={(v) => `${v} min`}
                />
              </CardContent>
            </Card>
          )}

          {/* Hierarchy table */}
          <Card className="bg-card">
            <CardContent className="pt-5">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-semibold">
                  {lineId ? "Machines" : plantId ? "Lines → Machines" : "Plants → Lines → Machines"}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">Availability</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-down" /> &lt; 80%</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-warning" /> 80 – 90%</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-status-running" /> &gt; 90%</span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[1000px]">
                  <thead className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="text-left py-2 font-medium pl-2 w-[30%]">Name</th>
                      <th className="text-center py-2 font-medium">Availability</th>
                      <th className="text-right py-2 font-medium">Downtime (min)</th>
                      <th className="text-right py-2 font-medium">Events</th>
                      <th className="text-right py-2 font-medium">Open</th>
                      <th className="text-right py-2 font-medium">MTTR (min)</th>
                      <th className="text-right py-2 font-medium">MTBF (hr)</th>
                      <th className="text-right py-2 font-medium pr-2">Contribution %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      // Skip the levels the user already filtered via the carousels.
                      // - Line picked: show machines directly (depth = 2 → render at depth 0)
                      // - Plant picked: show the plant's lines (depth = 1 → render at depth 0)
                      // - All Plants: full 3-level tree
                      const rowsToRender =
                        lineId && tree[0]?.children[0]
                          ? tree[0].children[0].children
                          : plantId && tree[0]
                            ? tree[0].children
                            : tree;
                      const levelOffset = lineId ? -2 : plantId ? -1 : 0;
                      const denomDt =
                        lineId && tree[0]?.children[0]
                          ? tree[0].children[0].kpi.downtimeMin || 1
                          : plantId && tree[0]
                            ? tree[0].kpi.downtimeMin || 1
                            : totalDowntimeAll;
                      return rowsToRender.map((row) => (
                        <RowGroup
                          key={row.id}
                          row={row}
                          levelOffset={levelOffset}
                          open={open}
                          toggle={toggle}
                          chartFor={chartFor}
                          setChartFor={setChartFor}
                          totalDowntimeAll={denomDt}
                        />
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
          </div>
        )}

        {tab === "analysis" && (
          <div className="mt-4 space-y-4">
            <MaintenanceAnalysisTab plantId={plantId} tree={plantId && tree[0] ? tree[0].children : tree} />
          </div>
        )}

        {tab === "recommend" && (
          <div className="mt-4 space-y-4">
            <MaintenanceRecommendationsTab plantId={plantId} />
          </div>
        )}
      </>
    </div>
  );
}

// ---------- All-plants comparison strip ----------
function PlantComparisonStrip({ tree, onPick }: { tree: Row[]; onPick: (id: string) => void }) {
  const rows = tree.map((p) => ({
    plant: p,
    availability: p.kpi.availability,
    downtimeMin: p.kpi.downtimeMin,
    events: p.kpi.events,
    mttr: p.kpi.mttr,
  }));
  const avgAvail = rows.reduce((s, r) => s + r.availability, 0) / rows.length;
  const availTrend = (() => {
    const baseline: Record<string, number> = {};
    rows.forEach((r) => { baseline[r.plant.id] = r.availability * 100; });
    return plantTrend(baseline, { days: 30, variance: 0.05, seed: 71, decimals: 1 });
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="bg-card lg:col-span-2">
        <CardContent className="pt-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium">Availability · last 30 days · by plant</div>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">% · higher = better · target ≥ 85%</span>
          </div>
          <PlantTrendChart
            data={availTrend}
            plants={rows.map((r) => ({ id: r.plant.id, name: r.plant.name, code: r.plant.name.replace(" Plant", "") }))}
            yDomain={[60, 100]}
            yFormat={(v) => `${Math.round(v)}%`}
            valueFormat={(v) => `${v.toFixed(1)}%`}
            ucl={95}
            lcl={75}
            height={240}
          />
        </CardContent>
      </Card>
      <PlantRanking
        title="Plant Ranking · Availability"
        hint={`group avg ${(avgAvail * 100).toFixed(1)}%`}
        onPick={onPick}
        rows={rows.map((r) => ({
          plantId: r.plant.id,
          name: r.plant.name,
          location: r.plant.subtitle,
          value: r.availability,
          formatted: `${(r.availability * 100).toFixed(1)}%`,
          meta: `${r.downtimeMin} min · ${r.events} events`,
          trend: availTrend.map((p) => p[r.plant.id] as number),
        }))}
      />
    </div>
  );
}

// ---------- Recursive row renderer ----------
function RowGroup({
  row, open, toggle, chartFor, setChartFor, totalDowntimeAll, levelOffset = 0,
}: {
  row: Row;
  open: Set<string>;
  toggle: (id: string) => void;
  chartFor: string | null;
  setChartFor: (id: string | null) => void;
  totalDowntimeAll: number;
  levelOffset?: number;
}) {
  const navigate = useNavigate();
  const isOpen = open.has(row.id);
  const showChart = chartFor === row.id;
  const effLevel = Math.max(0, row.level + levelOffset);
  const indent = effLevel === 0 ? 0 : effLevel === 1 ? 24 : 48;
  const bg = effLevel === 0 ? "bg-surface-elevated/40 font-semibold" : effLevel === 1 ? "bg-surface/40" : "";
  const hasChildren = row.children.length > 0;
  const isMachine = row.level === 2;

  // For machine rows, click anywhere on the row drills to the Rejection logger
  // with that plant + line + machine preselected.
  const machineDrill = (() => {
    if (!isMachine) return null;
    const m = MACHINES.find((mm) => mm.id === row.id);
    if (!m) return null;
    const l = LINES.find((ll) => ll.id === m.lineId);
    if (!l) return null;
    return { plant: l.plantId, line: l.id, machine: m.id };
  })();

  return (
    <>
      <tr
        onClick={machineDrill ? () => navigate({ to: "/rejection", search: machineDrill }) : undefined}
        title={machineDrill ? `Log rejection · ${row.name}` : undefined}
        className={cn(
          "border-b border-border/50 transition-colors",
          bg,
          machineDrill ? "hover:bg-primary/10 cursor-pointer" : "hover:bg-muted/30",
        )}
      >
        <td className="py-2.5 pl-2">
          <div className="flex items-center gap-2" style={{ paddingLeft: indent }}>
            {hasChildren ? (
              <button
                onClick={(e) => { e.stopPropagation(); toggle(row.id); }}
                className="rounded hover:bg-muted p-0.5 transition-colors"
                aria-label="Toggle"
              >
                <ChevronRight className={`size-4 transition-transform ${isOpen ? "rotate-90" : ""}`} />
              </button>
            ) : (
              <span className="w-5" />
            )}
            {row.level === 1 ? (
              <Link
                to="/bpr"
                search={{ plant: LINES.find((l) => l.id === row.id)?.plantId, line: row.id }}
                title={`Open BPR Timeline · ${row.name}`}
                onClick={(e) => e.stopPropagation()}
                className="text-left hover:text-primary transition-colors"
              >
                <div className="leading-tight">{row.name}</div>
                {row.subtitle && <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-normal">{row.subtitle}</div>}
              </Link>
            ) : isMachine ? (
              <div className="flex items-center gap-1.5 text-left hover:text-primary transition-colors">
                <div>
                  <div className="leading-tight">{row.name}</div>
                  {row.subtitle && <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-normal">{row.subtitle}</div>}
                </div>
                <ChevronRight className="size-3 text-muted-foreground/70" />
              </div>
            ) : (
              <button
                onClick={(e) => { e.stopPropagation(); setChartFor(showChart ? null : row.id); }}
                className={`text-left ${showChart ? "text-primary" : "hover:text-primary"} transition-colors`}
              >
                <div className="leading-tight">{row.name}</div>
                {row.subtitle && <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-normal">{row.subtitle}</div>}
              </button>
            )}
          </div>
        </td>
        <td className="py-2.5 text-center"><AvailPill v={row.kpi.availability} /></td>
        <td className="py-2.5 text-right num">{row.kpi.downtimeMin.toLocaleString()}</td>
        <td className="py-2.5 text-right num">{row.kpi.events}</td>
        <td className="py-2.5 text-right num">{row.kpi.openEvents > 0 ? <span className="text-status-down">{row.kpi.openEvents}</span> : <span className="text-muted-foreground">—</span>}</td>
        <td className="py-2.5 text-right num">{row.kpi.mttr.toFixed(0)}</td>
        <td className="py-2.5 text-right num">{row.kpi.mtbf.toFixed(0)}</td>
        <td className="py-2.5 text-right num pr-2">
          <ContribCell pct={(row.kpi.downtimeMin / totalDowntimeAll) * 100} />
        </td>
      </tr>

      {showChart && (
        <tr>
          <td colSpan={8} className="bg-muted/20 p-4 border-b border-border/50">
            <ExpansionChart row={row} />
          </td>
        </tr>
      )}

      {isOpen && row.children.map((child) => (
        <RowGroup
          key={child.id}
          row={child}
          levelOffset={levelOffset}
          open={open}
          toggle={toggle}
          chartFor={chartFor}
          setChartFor={setChartFor}
          totalDowntimeAll={totalDowntimeAll}
        />
      ))}
    </>
  );
}

// ---------- Cells ----------
function AvailPill({ v }: { v: number }) {
  const pct = v * 100;
  const tone = pct >= 90 ? "bg-status-running/15 text-status-running" : pct >= 80 ? "bg-status-warning/15 text-status-warning" : "bg-status-down/15 text-status-down";
  return <span className={`inline-flex items-center justify-center min-w-[56px] px-2 py-0.5 rounded-md text-xs font-semibold num ${tone}`}>{pct.toFixed(1)}%</span>;
}

function ContribCell({ pct }: { pct: number }) {
  return (
    <div className="inline-flex items-center gap-2 justify-end w-full">
      <div className="flex-1 max-w-[80px] h-1.5 bg-muted rounded-full overflow-hidden">
        <div className="h-full bg-primary" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="num text-xs w-12 text-right">{pct.toFixed(1)}%</span>
    </div>
  );
}


function Stat({
  label, value, unit, delta, icon, tone, dot,
}: {
  label: string; value: string; unit?: string; delta?: number;
  icon: React.ReactNode; tone: "primary" | "success" | "violet" | "warning";
  dot?: "ok" | "warn" | "down";
}) {
  const toneBg = { primary: "bg-primary text-primary-foreground", success: "bg-status-running text-white", violet: "bg-violet-500 text-white", warning: "bg-status-warning text-white" }[tone];
  const dotColor = dot === "ok" ? "bg-status-running" : dot === "warn" ? "bg-status-warning" : dot === "down" ? "bg-status-down" : "";
  return (
    <Card className="bg-card">
      <CardContent className="pt-5">
        <div className="flex items-start justify-between">
          <div className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
          <span className={`size-9 rounded-lg inline-flex items-center justify-center ${toneBg}`}>{icon}</span>
        </div>
        <div className="flex items-baseline gap-2 mt-2">
          <div className="num text-3xl font-semibold tracking-tight">{value}</div>
          {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
          {dot && <span className={`size-2 rounded-full ${dotColor} ml-1`} />}
        </div>
        {delta !== undefined && (
          <div className={`mt-2 text-xs num ${delta >= 0 ? "text-status-running" : "text-status-down"}`}>
            {delta >= 0 ? "↑" : "↓"} {Math.abs(delta).toFixed(1)}% <span className="text-muted-foreground">vs prev</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------- Expansion chart ----------
const MODULES = [
  { v: "energy", label: "Energy Consumption" },
  { v: "sec", label: "Specific Energy Consumption" },
  { v: "production", label: "Production QTY" },
  { v: "runhrs", label: "Run Hrs vs Energy Consumption" },
  { v: "timeseries", label: "Time Series Data" },
];

function ExpansionChart({ row }: { row: Row }) {
  const [moduleKey, setModuleKey] = useState("energy");
  const [periodicity, setPeriodicity] = useState("Daily");
  const chartRef = useRef<HighchartsReact.RefObject>(null);

  const days = 14;
  const labels = Array.from({ length: days }, (_, i) => `${String(i + 1).padStart(2, "0")} May`);

  const seedKey = row.id + moduleKey;
  const series = useMemo(() => {
    if (moduleKey === "runhrs") {
      const hrs = labels.map((_, i) => +r(seedKey + "h" + i, 4, 22).toFixed(1));
      const energy = labels.map((_, i) => +r(seedKey + "e" + i, 60, 200).toFixed(1));
      return [
        { type: "column" as const, name: "Run Hrs", yAxis: 0, data: hrs, color: "#0d9488" },
        { type: "spline" as const, name: "Energy (kWh)", yAxis: 1, data: energy, color: "#f59e0b" },
      ];
    }
    if (moduleKey === "timeseries") {
      const pts = Array.from({ length: 48 }, (_, i) => +r(seedKey + i, 60, 180).toFixed(1));
      return [{ type: "areaspline" as const, name: "Power (kW)", data: pts, color: "#0ea5e9", fillOpacity: 0.25 }];
    }
    const dataMap: Record<string, [string, string, number, number]> = {
      energy:     ["Energy", "kWh", 60, 160],
      sec:        ["SEC", "Wh/Unit", 8, 60],
      production: ["Production", "Units", 1500, 5500],
    };
    const [name, unit, lo, hi] = dataMap[moduleKey];
    const data = labels.map((_, i) => {
      // Deterministic dip on day 3 + 10 to mirror the screenshot
      let v = +r(seedKey + i, lo, hi).toFixed(1);
      if (i === 2) v = +(v * 0.08).toFixed(1);
      if (i === 9) v = +(v * 0.05).toFixed(1);
      return v;
    });
    return [{ type: "column" as const, name: `${name} (${unit})`, data, color: "#1d4ed8" }];
  }, [moduleKey, seedKey]);

  const isDual = moduleKey === "runhrs";
  const options: Highcharts.Options = {
    chart: { height: 320, zooming: { type: "x" } },
    title: {
      text: `${MODULES.find((m) => m.v === moduleKey)?.label} — ${row.level === 2 ? "Trend" : row.level === 1 ? "Line — Machine Wise" : "Plant — Line Wise"}`,
      style: { fontSize: "13px", fontWeight: "600" },
    },
    subtitle: { text: "Drag to zoom · Shift+drag to pan · Click Reset Zoom to restore", style: { fontSize: "10px" } },
    xAxis: { categories: labels, crosshair: true },
    yAxis: isDual
      ? [
          { title: { text: "Run Hrs" } },
          { title: { text: "kWh" }, opposite: true },
        ]
      : { title: { text: moduleKey === "sec" ? "Wh/Unit" : moduleKey === "production" ? "Units" : "kWh" } },
    legend: { enabled: isDual },
    plotOptions: {
      column: {
        borderRadius: 3,
        dataLabels: {
          enabled: true,
          style: { fontSize: "10px", fontWeight: "600", textOutline: "none", color: "#fff" },
          backgroundColor: "rgba(15,23,42,0.85)",
          padding: 3,
          borderRadius: 4,
          y: 14,
        },
      },
    },
    tooltip: { shared: true },
    credits: { enabled: false },
    series,
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Module">
          <Select value={moduleKey} onValueChange={setModuleKey}>
            <SelectTrigger className="h-9 w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {MODULES.map((m) => <SelectItem key={m.v} value={m.v}>{m.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Product">
          <Select defaultValue="all"><SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem></SelectContent>
          </Select>
        </Field>
        <Field label="Product Capacity">
          <Select defaultValue="all"><SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem></SelectContent>
          </Select>
        </Field>
        <div className="ml-auto flex items-end gap-3">
          <span className="text-sm text-muted-foreground pb-2">Duration:</span>
          <span className="text-xs font-mono pb-2 inline-flex items-center gap-2 text-muted-foreground"><Calendar className="size-3.5" /> 01 May — 15 May 2026</span>
          <Field label="Periodicity">
            <Select value={periodicity} onValueChange={setPeriodicity}>
              <SelectTrigger className="h-9 w-32"><SelectValue /></SelectTrigger>
              <SelectContent>{["Hourly", "Daily", "Weekly", "Monthly"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </div>
      </div>

      <Card className="bg-card">
        <CardContent className="pt-4">
          <HighchartsReact highcharts={Highcharts} options={options} ref={chartRef} />
          <div className="flex justify-end mt-2">
            <Button size="sm" variant="outline" onClick={() => chartRef.current?.chart?.zoomOut()}>Reset Zoom</Button>
          </div>
        </CardContent>
      </Card>

      {/* Children quick summary when drilling into Plant or Line */}
      {row.children.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
          {row.children.map((c) => (
            <div key={c.id} className="rounded-lg border border-border bg-card p-3">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">{c.name}</div>
              <div className="num text-lg font-semibold mt-1">{(c.kpi.availability * 100).toFixed(1)}<span className="text-[10px] text-muted-foreground">%</span></div>
              <div className="text-[11px] text-muted-foreground num mt-0.5">{c.kpi.downtimeMin} min · {c.kpi.events} ev</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground bg-primary/10 text-primary px-1.5 py-0.5 rounded w-fit font-medium">{label}</span>
      {children}
    </div>
  );
}

// satisfy unused import warning if any
void lineById; void AlertTriangle; void Wrench;

/* ─────────────────────────── Analysis tab ─────────────────────────────── */

function MaintenanceAnalysisTab({ plantId, tree }: { plantId?: string; tree: Row[] }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";

  // Top 10 downtime contributors — feed raw rows; ParetoChart handles topN + cumulative line.
  const offenders = (plantId
    ? tree.flatMap((line) => line.children.map((m) => ({ label: `${line.name} · ${m.name}`, value: m.kpi.downtimeMin })))
    : tree.flatMap((p) => p.children.map((l) => ({ label: `${p.name.replace(" Plant", "")} · ${l.name}`, value: l.kpi.downtimeMin })))
  );

  // 30-day events trend (total open + closed events per day, synthesized)
  const eventTrend = Array.from({ length: 30 }, (_, i) => ({
    day: `D-${29 - i}`,
    events: Math.max(0, Math.round(8 + Math.sin(i / 3) * 3 + Math.cos(i / 5) * 2 + (plantId ? (plantId.charCodeAt(1) % 5) : 0))),
  }));

  // Category split (mechanical / electrical / process / changeover / no-material)
  const categories = [
    { name: "Mechanical",  pct: plantId ? 32 : 30, color: "#F1893F" },
    { name: "Electrical",  pct: plantId ? 22 : 24, color: "#00AAFF" },
    { name: "Process",     pct: plantId ? 18 : 19, color: "#3CC2C0" },
    { name: "Changeover",  pct: plantId ? 16 : 18, color: "#9F7BE0" },
    { name: "No Material", pct: plantId ? 12 : 9,  color: "#40BEFF" },
  ];

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Top 10 Downtime Contributors · {scope}</CardTitle></CardHeader>
          <CardContent>
            <ParetoChart
              data={offenders}
              valueAxisLabel="Downtime (min)"
              valueFormat={(v) => `${v.toLocaleString()} min`}
            />
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Downtime Events · 30 days</CardTitle></CardHeader>
          <CardContent>
            <SDKColumnChart
              categories={eventTrend.map((e) => e.day)}
              series={[{ name: "Events", data: eventTrend.map((e) => e.events), color: "#F1893F" }]}
              showLegend
              yAxisTitle="Events"
            />
          </CardContent>
        </Card>
      </div>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Downtime by Category · {scope}</CardTitle></CardHeader>
        <CardContent>
          <SDKHorizBarChart
            categories={categories.map((c) => c.name)}
            series={[{ name: "Share", data: categories.map((c) => c.pct) }]}
            colors={categories.map((c) => c.color)}
            showLegend
            showDataLabels
            dataLabelFormat="{point.y}%"
            yAxisUnit="%"
          />
        </CardContent>
      </Card>
    </>
  );
}

/* ─────────────────────────── Recommendations tab ──────────────────────── */

function MaintenanceRecommendationsTab({ plantId }: { plantId?: string }) {
  const scope = plantId ? plantById(plantId)?.name : "All Plants";
  return (
    <RecommendationsTable
      title={`Top Maintenance & Energy Recommendations · ${scope}`}
      rows={MAINTENANCE_RECS}
      columns={STANDARD_COLUMNS}
      plantId={plantId}
    />
  );
}
