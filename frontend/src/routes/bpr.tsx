import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusPill } from "@/components/StatusPill";
import {
  BPRS, MACHINES, PLANTS, LINES, PLAN, machineById, lineById,
} from "@/lib/mock-data";
import { PROD_LINES } from "@/data/production";
import {
  ArrowLeft, CircleCheck, CircleAlert, Clock, Activity, ChevronRight,
  Factory, Package, User, Hash, Play, Flag, Gauge, AlertTriangle,
} from "lucide-react";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";

const bprSearch = z.object({
  plant: z.string().optional(),
  line: z.string().optional(),
  tab: z.enum(["active", "completed"]).optional(),
});

export const Route = createFileRoute("/bpr")({
  head: () => ({ meta: [{ title: "BPR Timeline — FMCG MES" }] }),
  validateSearch: bprSearch,
  component: BPRPage,
});

const fmtTime = (t: string) =>
  new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
const fmtDate = (t: string) =>
  new Date(t).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

/* ─────────────────────────  Page  ───────────────────────── */

function BPRPage() {
  const loading = useInitialLoad(500);
  const search = Route.useSearch();
  const [plantId, setPlantId] = useState<string>(
    search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : "all",
  );
  const [lineId, setLineId] = useState<string>(
    search.line && LINES.some((l) => l.id === search.line) ? search.line : "all",
  );
  const [tab, setTab] = useState<"active" | "completed">(search.tab ?? "active");
  const [activeBprId, setActiveBprId] = useState<string | null>(null);
  const [drillMachineId, setDrillMachineId] = useState<string | null>(null);

  const linesForPlant = useMemo(
    () => (plantId === "all" ? LINES : LINES.filter((l) => l.plantId === plantId)),
    [plantId],
  );

  // Build BPRs: active from BPRS, completed from PLAN where status === 'completed'
  const completedBprs = useMemo(() => PLAN.filter((p) => p.status === "completed").map((p) => ({
    id: `BPR-${p.batchNo}`, batchNo: p.batchNo, lineId: p.lineId, product: lineById(p.lineId)?.product ?? "",
    sku: p.sku, skuName: p.skuName, startTime: p.startTime, endTime: p.endTime,
    status: "completed" as const, operator: "R. Kumar", supervisor: "S. Patil",
    targetQty: p.targetQty, actualQty: p.actualQty, rejectedQty: p.rejectedQty,
    oee: p.oee, machines: MACHINES.filter((m) => m.lineId === p.lineId).map((m) => m.id),
  })), []);

  const activeBprs = useMemo(() => BPRS.map((b) => {
    const plan = PLAN.find((p) => p.batchNo === b.batchNo);
    return { ...b, skuName: plan?.skuName ?? b.sku, rejectedQty: plan?.rejectedQty ?? 0, oee: plan?.oee ?? 0.78, endTime: plan?.endTime ?? null };
  }), []);

  const filterByScope = <T extends { lineId: string }>(arr: T[]) => arr.filter((b) => {
    if (lineId !== "all") return b.lineId === lineId;
    if (plantId !== "all") return linesForPlant.some((l) => l.id === b.lineId);
    return true;
  });

  const list = tab === "active" ? filterByScope(activeBprs) : filterByScope(completedBprs);
  const activeBpr = useMemo(() => list.find((b) => b.id === activeBprId) ?? list[0], [list, activeBprId]);

  if (loading) return <PageSkeleton kpis={0} rows={6} />;

  if (drillMachineId && activeBpr) {
    return <MachineDrill machineId={drillMachineId} bpr={activeBpr} onBack={() => setDrillMachineId(null)} />;
  }

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Batch Production Record</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">BPR Timeline</h1>
        </div>
        <div className="flex items-center gap-2">
          <Select value={plantId} onValueChange={(v) => { setPlantId(v); setLineId("all"); setActiveBprId(null); }}>
            <SelectTrigger className="w-44"><SelectValue placeholder="All Plants" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Plants</SelectItem>
              {PLANTS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={lineId} onValueChange={(v) => { setLineId(v); setActiveBprId(null); }}>
            <SelectTrigger className="w-44"><SelectValue placeholder="All Lines" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Lines</SelectItem>
              {linesForPlant.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-12 gap-4">
        {/* Left: BPR list */}
        <div className="col-span-12 lg:col-span-4 space-y-3">
          <Tabs value={tab} onValueChange={(v) => { setTab(v as any); setActiveBprId(null); }}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="active">Active · {filterByScope(activeBprs).length}</TabsTrigger>
              <TabsTrigger value="completed">Completed · {filterByScope(completedBprs).length}</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="space-y-2">
            {list.length === 0 && (
              <Card className="bg-card"><CardContent className="py-8 text-center text-sm text-muted-foreground">No BPRs in this scope.</CardContent></Card>
            )}
            {list.map((b) => {
              const line = lineById(b.lineId);
              const isActive = b.id === activeBpr?.id;
              // Completed batches always render at 100% — closing a BPR means
              // the run is finished even if actualQty rounds short of target.
              const pct = b.status === "completed"
                ? 100
                : Math.min(100, Math.round((b.actualQty / b.targetQty) * 100));
              return (
                <button
                  key={b.id}
                  onClick={() => setActiveBprId(b.id)}
                  className={`w-full text-left rounded-md border p-3 transition-all duration-200 ${
                    isActive ? "border-primary bg-primary/5 shadow-[0_0_0_1px_var(--primary)]" : "border-border bg-card hover:border-primary/40 hover:translate-x-0.5"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground truncate">{line?.name} · {b.product}</div>
                      <div className="text-sm font-semibold mono mt-0.5 truncate">{b.batchNo}</div>
                      <div className="text-xs text-muted-foreground truncate mt-0.5">{(b as any).skuName ?? b.sku}</div>
                    </div>
                    <Badge variant="outline" className={
                      b.status === "active"
                        ? "bg-status-running/10 text-status-running border-status-running/30 uppercase tracking-wider text-[10px]"
                        : "bg-primary/10 text-primary border-primary/30 uppercase tracking-wider text-[10px]"
                    }>{b.status}</Badge>
                  </div>
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                      <span className="mono">{b.actualQty.toLocaleString()} / {b.targetQty.toLocaleString()}</span>
                      <span className="mono">{pct}%</span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full ${b.status === "active" ? "bg-status-running" : "bg-primary"} transition-all duration-500`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: BPR detail */}
        <div className="col-span-12 lg:col-span-8 space-y-4">
          {activeBpr ? (
            <BPRDetail bpr={activeBpr} onMachineClick={setDrillMachineId} />
          ) : (
            <Card className="bg-card"><CardContent className="py-16 text-center text-sm text-muted-foreground">Select a BPR to view its line flow.</CardContent></Card>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────  Right panel: BPR detail  ───────────────────────── */

interface BPRView {
  id: string; batchNo: string; lineId: string; product: string; sku: string;
  skuName?: string; startTime: string; endTime: string | null;
  status: "active" | "completed" | "released" | "hold";
  operator: string; supervisor: string;
  targetQty: number; actualQty: number; rejectedQty: number;
  oee: number; machines: string[];
}

// Per-product baseline production parameters. Standard times/speeds vary by
// what the line is making — beverages run fast bottle counts, masala runs by
// pouches/min, cookies by kg/min, etc.
const STANDARD_BY_PRODUCT: Record<string, { stdHours: number; stdSpeed: number; unit: string }> = {
  Beverages:       { stdHours: 10, stdSpeed: 100, unit: "bottles / min" },
  Cookies:         { stdHours: 8,  stdSpeed: 240, unit: "biscuits / min" },
  Masala:          { stdHours: 12, stdSpeed: 65,  unit: "pouches / min" },
  Soap:            { stdHours: 9,  stdSpeed: 90,  unit: "bars / min" },
  "Packet Juices": { stdHours: 11, stdSpeed: 75,  unit: "packs / min" },
};

function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 0xffffffff;
}

function batchPerformance(bpr: BPRView, product: string) {
  const def = STANDARD_BY_PRODUCT[product] ?? STANDARD_BY_PRODUCT.Beverages;

  // Performance pulled from PROD_LINES so the BPR Timeline reconciles with the
  // Production dashboard's Performance % for the same line. A line running at
  // 61.3% performance implies:
  //   actual time  = std / 0.613           (longer than standard)
  //   actual speed = std × 0.613           (slower than standard)
  //   loss %       = (1 − 0.613) × 100     (= 38.7%, shown on both cards)
  // Floored at 50% so the implied actual time stays sensible for severely
  // underperforming lines (otherwise actual could balloon to 30+ hours).
  const prodLine = PROD_LINES.find((p) => p.id === bpr.lineId);
  const perf = Math.max(0.50, Math.min(1, prodLine?.performance ?? 0.85));

  const actualHours = +(def.stdHours / perf).toFixed(1);
  const actualSpeed = Math.max(1, Math.round(def.stdSpeed * perf));
  // Single canonical "performance loss %" — Batch Time and Line Speed are two
  // views of the same KPI, so both cards display this exact number.
  const lossPct = +((1 - perf) * 100).toFixed(1);

  return {
    stdHours: def.stdHours,
    actualHours,
    stdSpeed: def.stdSpeed,
    actualSpeed,
    speedUnit: def.unit,
    devPct: lossPct,
  };
}

function BPRDetail({ bpr, onMachineClick }: { bpr: BPRView; onMachineClick: (id: string) => void }) {
  const line = lineById(bpr.lineId);
  const isCompleted = bpr.status === "completed";
  // Same rule as the list card — a completed BPR is always rendered at 100%.
  const pct = isCompleted
    ? 100
    : Math.min(100, Math.round((bpr.actualQty / bpr.targetQty) * 100));
  const machines = bpr.machines.map(machineById).filter(Boolean) as ReturnType<typeof machineById>[];
  const perf = isCompleted ? batchPerformance(bpr, bpr.product) : null;

  return (
    <>
      {/* Header card */}
      <Card className="bg-card overflow-hidden">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Factory className="size-3" /> {line?.name} · {bpr.product}
              </div>
              <div className="text-2xl font-semibold mono mt-1.5">{bpr.batchNo}</div>
              <div className="text-sm text-muted-foreground mt-0.5">{bpr.skuName ?? bpr.sku} <span className="mono text-xs ml-1">· {bpr.sku}</span></div>
            </div>
            <Badge variant="outline" className={
              isCompleted
                ? "bg-primary/10 text-primary border-primary/30 uppercase tracking-wider"
                : "bg-status-running/10 text-status-running border-status-running/30 uppercase tracking-wider"
            }>
              {isCompleted ? <Flag className="size-3 mr-1 inline" /> : <Play className="size-3 mr-1 inline" />}
              {bpr.status}
            </Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            <Field icon={<Hash className="size-3" />} label="Target Qty" value={bpr.targetQty.toLocaleString()} mono />
            <Field icon={<Package className="size-3" />} label="Actual Qty" value={bpr.actualQty.toLocaleString()} mono accent />
            <Field icon={<AlertTriangle className="size-3" />} label="Rejected" value={bpr.rejectedQty.toLocaleString()} mono warn />
            <Field icon={<Gauge className="size-3" />} label="OEE" value={`${(bpr.oee * 100).toFixed(1)}%`} mono />
            <Field icon={<Clock className="size-3" />} label="Started" value={`${fmtDate(bpr.startTime)} ${fmtTime(bpr.startTime)}`} mono />
            <Field icon={<Clock className="size-3" />} label={isCompleted ? "Completed" : "ETA"} value={bpr.endTime ? `${fmtDate(bpr.endTime)} ${fmtTime(bpr.endTime)}` : "—"} mono />
            <Field icon={<User className="size-3" />} label="Operator" value={bpr.operator} />
            <Field icon={<User className="size-3" />} label="Supervisor" value={bpr.supervisor} />
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-muted-foreground">Production progress</span>
              <span className="mono font-semibold">{pct}%</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div className={`h-full ${isCompleted ? "bg-primary" : "bg-gradient-to-r from-status-running to-primary"} transition-all duration-700`} style={{ width: `${pct}%` }} />
            </div>
          </div>

          {perf && (() => {
            // Both cards driven by the same canonical devPct so the displayed
            // percentages match exactly. Time is over-standard, speed is under.
            const timeOver = perf.devPct > 0;
            const speedUnder = perf.devPct > 0;
            const timeTone = timeOver ? "text-status-down" : "text-status-running";
            const speedTone = speedUnder ? "text-status-down" : "text-status-running";
            const timeDelta = perf.devPct;
            const speedDelta = -perf.devPct;
            return (
              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-md border border-border bg-card/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Clock className="size-3" /> Batch production time
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <div>
                      <div className="text-[10px] text-muted-foreground">Standard</div>
                      <div className="num font-semibold tabular-nums">{perf.stdHours} hrs</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-muted-foreground">Actual</div>
                      <div className={`num font-semibold tabular-nums ${timeTone}`}>{perf.actualHours} hrs</div>
                    </div>
                  </div>
                  <div className={`mt-2 text-[11px] ${timeTone}`}>
                    {timeOver ? "↑" : "↓"} {Math.abs(timeDelta).toFixed(1)}% vs standard
                  </div>
                </div>

                <div className="rounded-md border border-border bg-card/60 p-3">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Gauge className="size-3" /> Line speed
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-3 text-sm">
                    <div>
                      <div className="text-[10px] text-muted-foreground">Standard</div>
                      <div className="num font-semibold tabular-nums">{perf.stdSpeed} {perf.speedUnit}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-muted-foreground">Actual</div>
                      <div className={`num font-semibold tabular-nums ${speedTone}`}>{perf.actualSpeed} {perf.speedUnit}</div>
                    </div>
                  </div>
                  <div className={`mt-2 text-[11px] ${speedTone}`}>
                    {speedUnder ? "↓" : "↑"} {Math.abs(speedDelta).toFixed(1)}% vs standard
                  </div>
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Whimsical line flow */}
      <Card className="bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center justify-between">
            <span>Line Flow · {machines.length} machines</span>
            <span className="text-[10px] text-muted-foreground font-normal normal-case">Click any machine to drill into its timeline</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <LineFlow machines={machines as any} isCompleted={isCompleted} onMachineClick={onMachineClick} bpr={bpr} />
        </CardContent>
      </Card>
    </>
  );
}

/* ─────────────────────────  Whimsical animated line flow  ───────────────────────── */

function LineFlow({
  machines, isCompleted, onMachineClick, bpr,
}: {
  machines: NonNullable<ReturnType<typeof machineById>>[];
  isCompleted: boolean;
  onMachineClick: (id: string) => void;
  bpr: BPRView;
}) {
  return (
    <div className="relative overflow-x-auto pb-2">
      <div className="flex items-stretch gap-0 min-w-max">
        {machines.map((m, i) => {
          const status = isCompleted ? "completed" : m.status;
          const machineQty = isCompleted ? bpr.actualQty : Math.round(bpr.actualQty * (0.95 + (i % 3) * 0.02));
          return (
            <div key={m.id} className="flex items-center">
              <button
                onClick={() => onMachineClick(m.id)}
                className="group relative w-52 text-left rounded-lg border border-border bg-card p-3.5 hover:border-primary hover:shadow-[0_8px_24px_-12px_var(--primary)] hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="flex items-center justify-between">
                  <div className="text-[9px] uppercase tracking-wider text-muted-foreground mono">Step {i + 1}</div>
                  {m.ccp && <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[9px] px-1.5 py-0">CCP</Badge>}
                </div>
                <div className="text-sm font-semibold leading-tight mt-1.5 group-hover:text-primary transition-colors">{m.name}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{m.type}</div>

                <div className="mt-3 flex items-center justify-between">
                  {isCompleted ? (
                    <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-[10px] uppercase tracking-wider">Completed</Badge>
                  ) : (
                    <StatusPill status={m.status} />
                  )}
                  <ChevronRight className="size-3.5 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                </div>

                {/* Qty / params footer */}
                <div className="mt-3 pt-3 border-t border-border/60 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-muted-foreground">Qty produced</span>
                    <span className="mono font-semibold">{machineQty.toLocaleString()}</span>
                  </div>
                  {m.parameters.slice(0, 2).map((p) => (
                    <div key={p.name} className="flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground truncate">{p.name}</span>
                      <span className={`mono ${p.ok ? "text-foreground" : "text-status-warning"}`}>{p.value}{p.unit}</span>
                    </div>
                  ))}
                </div>

                {/* Pulse for running */}
                {!isCompleted && m.status === "running" && (
                  <span className="absolute top-2 right-2 flex size-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-status-running opacity-75 animate-ping" />
                    <span className="relative inline-flex size-2 rounded-full bg-status-running" />
                  </span>
                )}
              </button>

              {/* Animated connector */}
              {i < machines.length - 1 && <FlowConnector active={!isCompleted && status === "running"} completed={isCompleted} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FlowConnector({ active, completed }: { active: boolean; completed: boolean }) {
  const color = completed ? "var(--primary)" : active ? "var(--status-running)" : "var(--border)";
  return (
    <div className="relative w-10 h-0.5 mx-1 shrink-0" style={{ background: `linear-gradient(90deg, ${color}, ${color})`, opacity: 0.3 }}>
      {(active || completed) && (
        <div
          className="absolute top-1/2 -translate-y-1/2 size-1.5 rounded-full"
          style={{
            background: color,
            boxShadow: `0 0 8px ${color}`,
            animation: "flow-dot 1.6s linear infinite",
          }}
        />
      )}
      <style>{`@keyframes flow-dot { 0% { left: 0; opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { left: 100%; opacity: 0; } }`}</style>
    </div>
  );
}

function Field({ icon, label, value, mono, accent, warn }: { icon?: React.ReactNode; label: string; value: string; mono?: boolean; accent?: boolean; warn?: boolean }) {
  return (
    <div>
      <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon}{label}
      </div>
      <div className={`mt-0.5 font-medium ${mono ? "mono text-sm" : "text-sm"} ${accent ? "text-primary" : ""} ${warn ? "text-status-warning" : ""}`}>{value}</div>
    </div>
  );
}

/* ─────────────────────────  Machine drill-in: timeline + parameters  ───────────────────────── */

function MachineDrill({ machineId, bpr, onBack }: { machineId: string; bpr: BPRView; onBack: () => void }) {
  const m = machineById(machineId);
  const [loading, setLoading] = useState(true);
  useEffect(() => { const t = setTimeout(() => setLoading(false), 400); return () => clearTimeout(t); }, [machineId]);

  if (!m) return null;
  const line = lineById(m.lineId);

  return (
    <div className="p-6 space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2"><ArrowLeft className="size-4 mr-1" /> Back to BPR</Button>

      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Machine Timeline · {bpr.batchNo}</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">{m.name}</h1>
          <p className="text-sm text-muted-foreground mt-1">{line?.name} · {m.type} {m.ccp && <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[10px] ml-1">CCP</Badge>}</p>
        </div>
        <StatusPill status={m.status} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KPI label="OEE" value={`${(m.oee * 100).toFixed(1)}%`} />
        <KPI label="Availability" value={`${(m.availability * 100).toFixed(1)}%`} />
        <KPI label="Performance" value={`${(m.performance * 100).toFixed(1)}%`} />
        <KPI label="Quality" value={`${(m.quality * 100).toFixed(1)}%`} />
      </div>

      <Tabs defaultValue="timeline">
        <TabsList>
          <TabsTrigger value="timeline">Event Timeline</TabsTrigger>
          <TabsTrigger value="params">Process Parameters</TabsTrigger>
        </TabsList>
        <TabsContent value="timeline" className="mt-4">
          {loading ? <TimelineSkeleton /> : <EventTimeline machine={m} bpr={bpr} />}
        </TabsContent>
        <TabsContent value="params" className="mt-4">
          {loading ? <ParamsSkeleton /> : <ProcessParameters machine={m} bpr={bpr} />}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function KPI({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-card p-4">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="num text-2xl font-semibold mt-1 text-primary mono">{value}</div>
    </div>
  );
}

/* ─────  Event timeline (Gantt strip + event details table)  ───── */

type EvType = "production" | "downtime" | "disconnected";
interface MachineEvent {
  start: number; end: number; type: EvType;
  reason: string | null; category: string | null;
  produced: number; expected: number; capacity: number;
  shift: string; product: string;
  avgProcess: number; avgCycle: number; rejection: number;
}

function EventTimeline({ machine, bpr }: { machine: NonNullable<ReturnType<typeof machineById>>; bpr: BPRView }) {
  const startMs = +new Date(bpr.startTime);
  const endMs = bpr.endTime ? +new Date(bpr.endTime) : Date.now();
  const span = Math.max(endMs - startMs, 60 * 60_000);
  const seed = machine.id.charCodeAt(1) || 5;
  const product = (bpr.skuName ?? bpr.sku) || "—";
  const capacity = 800;

  const events = useMemo<MachineEvent[]>(() => {
    const list: MachineEvent[] = [];
    let cursor = 0;
    let i = 0;
    const downReasons = ["Operator Inefficiency", "Material Shortage", "Mechanical Stop", "Sensor Fault", "Changeover"];
    const downCats = ["Micro Stop", "Others", "Planned", "Breakdown", "Changeover"];
    while (cursor < span) {
      const isDown = (i + seed) % 3 === 0;
      const dur = (isDown ? 0.5 + ((i * 3) % 12) : 3 + ((i * 7) % 55)) * 60_000;
      const clamped = Math.min(dur, span - cursor);
      const t = (i + seed) % downReasons.length;
      const cap = capacity * (clamped / 3_600_000);
      if (isDown) {
        list.push({
          start: cursor, end: cursor + clamped, type: "downtime",
          reason: downReasons[t], category: downCats[t],
          produced: 0, expected: 0, capacity,
          shift: "A", product,
          avgProcess: 0, avgCycle: 0, rejection: 0,
        });
      } else {
        const eff = 0.55 + ((i * 11) % 35) / 100;
        list.push({
          start: cursor, end: cursor + clamped, type: "production",
          reason: null, category: "Running",
          produced: Math.round(cap * eff),
          expected: +(cap).toFixed(0),
          capacity, shift: "A", product,
          avgProcess: +(2 + ((i * 5) % 7) / 10).toFixed(2),
          avgCycle: +(1.8 + ((i * 3) % 6) / 10).toFixed(2),
          rejection: (i + seed) % 5 === 0 ? Math.round(cap * 0.01) : 0,
        });
      }
      cursor += clamped;
      i++;
    }
    return list;
  }, [machine.id, span, seed, product]);

  const [filter, setFilter] = useState<"all" | EvType>("all");
  const [query, setQuery] = useState("");
  const filtered = events
    .filter((e) => filter === "all" || e.type === filter)
    .filter((e) => {
      if (!query.trim()) return true;
      const q = query.toLowerCase();
      return (e.reason ?? "").toLowerCase().includes(q)
        || (e.category ?? "").toLowerCase().includes(q)
        || e.type.includes(q)
        || e.product.toLowerCase().includes(q);
    });

  // Time axis ticks every 10 minutes
  const tickEveryMs = 10 * 60_000;
  const firstTick = Math.ceil(startMs / tickEveryMs) * tickEveryMs;
  const ticks: number[] = [];
  for (let t = firstTick; t <= endMs; t += tickEveryMs) ticks.push(t);

  const fmtAxis = (ms: number) => {
    const d = new Date(ms);
    const day = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
    const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
    return `${day} ${time}`;
  };
  const fmtFull = (ms: number) =>
    new Date(ms).toLocaleString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC" }).replace(",", "");
  const fmtDur = (ms: number) => {
    const s = Math.round(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-4">
      {/* Filter row */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search all columns…" className="h-9 pl-8" />
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        </div>
        <div className="px-3 h-9 inline-flex items-center rounded-md border border-border bg-card text-sm font-medium">{machine.name}</div>
        <Select value={filter} onValueChange={(v) => setFilter(v as any)}>
          <SelectTrigger className="w-40 h-9"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Events</SelectItem>
            <SelectItem value="production">Production</SelectItem>
            <SelectItem value="downtime">Downtime</SelectItem>
            <SelectItem value="disconnected">Disconnected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Gantt strip */}
      <Card className="bg-card">
        <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">Machine Timeline (Events)</CardTitle>
          <span className="text-[11px] text-muted-foreground">{machine.name}</span>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div>
            <div className="min-w-0">
              {/* bars */}
              <div className="relative h-16 rounded-sm">
                {events.map((e, i) => {
                  const isProd = e.type === "production";
                  const isDown = e.type === "downtime";
                  return (
                    <div
                      key={i}
                      title={`${isProd ? "Production" : isDown ? "Downtime" : "Disconnected"} · ${fmtFull(startMs + e.start)} → ${fmtFull(startMs + e.end)}${e.reason ? ` · ${e.reason}` : ""}`}
                      className="absolute hover:brightness-110 transition cursor-pointer"
                      style={{
                        left: `${(e.start / span) * 100}%`,
                        width: `${Math.max(((e.end - e.start) / span) * 100, 0.15)}%`,
                        top: isProd ? 4 : 30,
                        height: isProd ? 22 : 26,
                        background: isProd ? "hsl(142 71% 45%)" : isDown ? "hsl(0 84% 60%)" : "hsl(220 9% 60%)",
                        borderRadius: 2,
                      }}
                    />
                  );
                })}
                {/* short downtime drop ticks (visual nicety like screenshot) */}
                {events.filter((e) => e.type === "downtime" && (e.end - e.start) < 3 * 60_000).map((e, i) => (
                  <div
                    key={`tk-${i}`}
                    className="absolute"
                    style={{
                      left: `${(e.start / span) * 100}%`,
                      top: 4, height: 22, width: 2,
                      background: "hsl(0 84% 60%)",
                    }}
                  />
                ))}
              </div>
              {/* axis */}
              <div className="relative h-6 mt-1 border-t border-border">
                {ticks.map((t) => {
                  const left = ((t - startMs) / span) * 100;
                  if (left < 0 || left > 100) return null;
                  return (
                    <div key={t} className="absolute top-0 -translate-x-1/2 flex flex-col items-center">
                      <div className="w-px h-1.5 bg-border" />
                      <div className="text-[9px] text-muted-foreground mono whitespace-nowrap mt-0.5">{fmtAxis(t)}</div>
                    </div>
                  );
                })}
              </div>
              {/* legend */}
              <div className="flex items-center justify-center gap-6 mt-3 text-xs font-medium text-foreground">
                <Legend color="hsl(142 71% 45%)" label="Production" />
                <Legend color="hsl(0 84% 60%)" label="Downtime" />
                <Legend color="hsl(220 9% 60%)" label="Disconnected" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Event Details table */}
      <Card className="bg-card">
        <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm">Event Details</CardTitle>
          <span className="text-[11px] text-muted-foreground">Showing {filtered.length} events</span>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div className="overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow className="bg-primary/5 hover:bg-primary/5">
                  {[
                    "Event End Time","Machine Status","Downtime Reason","Production","Duration",
                    "Expected Qty","Shift","Product","Capacity","Actual Production",
                    "Downtime Category","Avg Process","Avg Cycle","Remarks","Rejection Qty",
                  ].map((h) => (
                    <TableHead key={h} className="text-primary/80 text-[11px] uppercase tracking-wider whitespace-nowrap">{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={15} className="text-center text-sm text-muted-foreground py-8">No events match your filter.</TableCell></TableRow>
                )}
                {filtered.slice().reverse().map((e, i) => {
                  const isProd = e.type === "production";
                  const isDown = e.type === "downtime";
                  return (
                    <TableRow key={i} className="text-xs">
                      <TableCell className="mono whitespace-nowrap">{fmtFull(startMs + e.end)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          isProd ? "bg-status-running/15 text-status-running border-status-running/30 rounded-full px-2 py-0 text-[10px] uppercase tracking-wider"
                          : isDown ? "bg-status-down/15 text-status-down border-status-down/30 rounded-full px-2 py-0 text-[10px] uppercase tracking-wider"
                          : "bg-muted text-muted-foreground border-border rounded-full px-2 py-0 text-[10px] uppercase tracking-wider"
                        }>{isProd ? "Production" : isDown ? "Downtime" : "Disconnected"}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{e.reason ?? (isProd ? "Production" : "—")}</TableCell>
                      <TableCell className="mono">{e.produced}</TableCell>
                      <TableCell className="mono">{fmtDur(e.end - e.start)}</TableCell>
                      <TableCell className="mono">{e.expected.toFixed(2)}</TableCell>
                      <TableCell>{e.shift}</TableCell>
                      <TableCell className="whitespace-nowrap">{e.product}</TableCell>
                      <TableCell className="mono">{e.capacity.toFixed(2)}</TableCell>
                      <TableCell className="mono">{e.produced.toFixed(2)}</TableCell>
                      <TableCell className="text-muted-foreground">{e.category ?? "—"}</TableCell>
                      <TableCell className="mono">{e.avgProcess.toFixed(2)}</TableCell>
                      <TableCell className="mono">{e.avgCycle.toFixed(2)}</TableCell>
                      <TableCell className="text-muted-foreground">—</TableCell>
                      <TableCell className="mono">{e.rejection}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: color }} />{label}</span>;
}


function TimelineSkeleton() {
  return (
    <div className="space-y-4">
      <Card className="bg-card"><CardContent className="py-5 space-y-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-10 w-full" />
      </CardContent></Card>
      <Card className="bg-card"><CardContent className="py-5 space-y-3">
        {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
      </CardContent></Card>
    </div>
  );
}

/* ─────  Process parameters: setpoint vs actual + deviation  ───── */

function ProcessParameters({ machine, bpr }: { machine: NonNullable<ReturnType<typeof machineById>>; bpr: BPRView }) {
  const params = machine.parameters.length ? machine.parameters : [
    { name: "Speed", value: "85", unit: "/min", spec: "80-95", ok: true },
    { name: "Temperature", value: "62", unit: "°C", spec: "55-65", ok: true },
    { name: "Pressure", value: "4.2", unit: "bar", spec: "4-5", ok: true },
  ];
  const startMs = +new Date(bpr.startTime);
  const endMs = bpr.endTime ? +new Date(bpr.endTime) : Date.now();
  const N = 60;

  const computed = params.map((p, idx) => {
    const baseStr = String(p.value).replace(/[^\d.\-]/g, "");
    const actual = parseFloat(baseStr) || 50;
    // Parse spec for setpoint center
    const specNums = (p.spec.match(/-?\d+\.?\d*/g) || []).map(Number);
    let setMin = actual * 0.95, setMax = actual * 1.05;
    if (specNums.length >= 2) { setMin = specNums[0]; setMax = specNums[1]; }
    else if (specNums.length === 1) { setMin = specNums[0] * 0.95; setMax = specNums[0] * 1.05; }
    const setpoint = (setMin + setMax) / 2;
    const wobble = Math.max((setMax - setMin) * 0.4, actual * 0.04);
    const drift = p.ok ? 0 : actual * 0.1;
    const series = Array.from({ length: N }, (_, i) => {
      const t = i / (N - 1);
      return +(actual + Math.sin(i * 0.5 + idx) * wobble * 0.6 + Math.cos(i * 0.22) * wobble * 0.3 - drift * t).toFixed(2);
    });
    const avg = series.reduce((a, b) => a + b, 0) / series.length;
    const dev = ((avg - setpoint) / setpoint) * 100;
    const outOfSpecCount = series.filter((v) => v < setMin || v > setMax).length;
    return { p, idx, series, setpoint, setMin, setMax, avg, dev, outOfSpecCount };
  });

  const summary = {
    total: computed.length,
    drifting: computed.filter((c) => !c.p.ok).length,
    outOfSpec: computed.reduce((s, c) => s + c.outOfSpecCount, 0),
  };

  return (
    <div className="space-y-4">
      {/* Summary banner */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-md border border-border bg-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Parameters monitored</div>
          <div className="mono text-xl font-semibold mt-1">{summary.total}</div>
        </div>
        <div className="rounded-md border border-border bg-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Drifting</div>
          <div className={`mono text-xl font-semibold mt-1 ${summary.drifting ? "text-status-warning" : "text-status-running"}`}>{summary.drifting}</div>
        </div>
        <div className="rounded-md border border-border bg-card p-3">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Out-of-spec samples</div>
          <div className={`mono text-xl font-semibold mt-1 ${summary.outOfSpec ? "text-status-warning" : "text-status-running"}`}>{summary.outOfSpec}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {computed.map(({ p, series, setpoint, setMin, setMax, avg, dev, outOfSpecCount }) => (
          <Card key={p.name} className="bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-sm">{p.name}</CardTitle>
                  <div className="text-[10px] text-muted-foreground mono mt-0.5">setpoint {setpoint.toFixed(1)}{p.unit} · spec {p.spec} {p.unit}</div>
                </div>
                <div className="text-right">
                  <div className={`mono text-lg font-semibold tabular-nums ${p.ok ? "text-status-running" : "text-status-warning"}`}>{avg.toFixed(2)}{p.unit}</div>
                  <div className={`text-[10px] mono ${Math.abs(dev) < 3 ? "text-muted-foreground" : "text-status-warning"}`}>
                    {dev >= 0 ? "+" : ""}{dev.toFixed(2)}% dev
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ParamChart series={series} setpoint={setpoint} setMin={setMin} setMax={setMax} ok={p.ok} unit={p.unit} startMs={startMs} endMs={endMs} />
              <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
                <Mini label="Actual avg" value={`${avg.toFixed(2)}${p.unit}`} />
                <Mini label="Setpoint" value={`${setpoint.toFixed(2)}${p.unit}`} />
                <Mini label="Out of spec" value={`${outOfSpecCount}/${series.length}`} warn={outOfSpecCount > 0} />
              </div>
              {!p.ok && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-status-warning/40 bg-status-warning/10 p-2.5">
                  <AlertTriangle className="size-3.5 text-status-warning shrink-0 mt-0.5" />
                  <div className="text-[11px]">
                    <span className="font-medium text-status-warning">Drift detected.</span>
                    <span className="text-muted-foreground ml-1">Investigate sensor calibration and upstream feed conditions.</span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function Mini({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded border border-border bg-background px-2 py-1.5">
      <div className="text-muted-foreground uppercase tracking-wider text-[9px]">{label}</div>
      <div className={`mono mt-0.5 ${warn ? "text-status-warning" : ""}`}>{value}</div>
    </div>
  );
}

function ParamChart({ series, setpoint, setMin, setMax, ok, unit, startMs, endMs }: {
  series: number[]; setpoint: number; setMin: number; setMax: number; ok: boolean; unit: string; startMs: number; endMs: number;
}) {
  const W = 600, H = 160, P = 28;
  const all = [...series, setMin, setMax, setpoint];
  const min = Math.min(...all), max = Math.max(...all);
  const range = Math.max(max - min, 0.0001);
  const pad = range * 0.15;
  const yMin = min - pad, yMax = max + pad;
  const yRange = yMax - yMin;
  const x = (i: number) => P + (i / (series.length - 1)) * (W - P * 2);
  const y = (v: number) => P + (1 - (v - yMin) / yRange) * (H - P * 2);
  const linePath = series.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${x(series.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`;
  const stroke = ok ? "var(--status-running)" : "var(--status-warning)";
  const ticks = 4;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36">
      {/* grid */}
      {Array.from({ length: ticks + 1 }).map((_, i) => {
        const yy = P + (i / ticks) * (H - P * 2);
        const v = yMax - (i / ticks) * yRange;
        return (
          <g key={i}>
            <line x1={P} x2={W - P} y1={yy} y2={yy} stroke="currentColor" strokeOpacity="0.08" />
            <text x={P - 4} y={yy + 3} textAnchor="end" className="fill-muted-foreground" style={{ fontSize: 10 }}>
              {v.toFixed(v < 10 ? 1 : 0)}
            </text>
          </g>
        );
      })}

      {/* spec band */}
      <rect
        x={P} y={y(setMax)} width={W - P * 2} height={Math.max(y(setMin) - y(setMax), 0)}
        fill="var(--primary)" fillOpacity="0.08" stroke="var(--primary)" strokeOpacity="0.25" strokeDasharray="2 3"
      />
      {/* setpoint line */}
      <line x1={P} x2={W - P} y1={y(setpoint)} y2={y(setpoint)} stroke="var(--primary)" strokeOpacity="0.6" strokeDasharray="4 4" />
      <text x={W - P - 2} y={y(setpoint) - 3} textAnchor="end" className="fill-primary" style={{ fontSize: 10 }}>setpoint</text>

      {/* x labels */}
      {[0, 0.5, 1].map((t, i) => {
        const xx = P + t * (W - P * 2);
        return (
          <text key={i} x={xx} y={H - 6} textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 10 }}>
            {fmtTime(new Date(startMs + t * (endMs - startMs)).toISOString())}
          </text>
        );
      })}

      {/* actual */}
      <defs>
        <linearGradient id={`pg-${ok ? "ok" : "warn"}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#pg-${ok ? "ok" : "warn"})`} />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(series.length - 1)} cy={y(series[series.length - 1])} r="3" fill={stroke} />
    </svg>
  );
}

function ParamsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 rounded-md" />)}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-md border border-border bg-card p-4 space-y-3">
            <div className="flex justify-between"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-16" /></div>
            <Skeleton className="h-36 w-full" />
            <div className="grid grid-cols-3 gap-2"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
