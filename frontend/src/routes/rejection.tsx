import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { QUALITY_RECS, QUALITY_COLUMNS, machineKey, type QualityRec } from "@/data/recommendations";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ParetoChart } from "@/components/ParetoChart";
import HighchartsReact from "highcharts-react-official";
import Highcharts from "highcharts";
import { applyChartTheme } from "@/lib/chartTheme";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import {
  PLANTS, LINES, MACHINES, PLAN, REJECTION_REASONS, REJECTION_EVENTS,
  REJECTION_REASONS_BY_PRODUCT,
  lineById, machineById, plantById,
} from "@/lib/mock-data";
import { ChevronRight, Activity, AlertTriangle, Mail, Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

const rejectionSearch = z.object({
  plant: z.string().optional(),
  line: z.string().optional(),
  machine: z.string().optional(),
});

export const Route = createFileRoute("/rejection")({
  head: () => ({ meta: [{ title: "Rejection Logger — FMCG MES" }] }),
  validateSearch: rejectionSearch,
  component: RejectionPage,
});

const fmtTime = (t: string) =>
  new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).replace(",", " ·");

/** Aggressive normaliser used for comparing rec.qualityIssue against rejection
 *  pool reasons. Strips Unicode subscripts, punctuation and case so
 *  "H₂O₂ over-residual" matches "H₂O₂ Over-Residual" and "Over Bake" matches
 *  "Over-bake". */
function normReason(s: string): string {
  return s.toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}

/** Does this rec's qualityIssue line up with any reason in the machine's
 *  rejection pareto pool? Substring-match either way so "Vision Reject" in
 *  recs matches "Vision reject · bottle" in the pool, and "Burn / Over Bake"
 *  matches "Over-bake". */
function recInRejectionPool(rec: QualityRec, machinePool: string[]): boolean {
  const r = normReason(rec.qualityIssue);
  return machinePool.some((p) => {
    const n = normReason(p);
    return r === n || r.includes(n) || n.includes(r);
  });
}

/** Does a Quality recommendation row apply to the given machine?
 *  Same plant + same machine-key + the quality issue is one the pareto can
 *  actually display for that machine. Removes the disconnect where recs would
 *  include issues the rejection pareto couldn't surface. */
function recMatchesMachine(
  rec: QualityRec,
  machineName: string,
  plantId: string,
  machinePool: string[],
): boolean {
  if (plantId !== "all" && rec.plantId !== plantId) return false;
  if (machineKey(rec.machineArea) !== machineKey(machineName)) return false;
  return recInRejectionPool(rec, machinePool);
}

interface ProdEvent {
  id: string;
  machineId: string;
  startTime: string;
  endTime: string;
  sku: string;
  batchNo: string;
  produced: number;
  rejected: number;
  reason: string | null;
  /** Marks that the reason came from a seeded REJECTION_EVENT (rather than the
   *  product default). Used so later seeded events in the same window don't
   *  overwrite an already-real reason. */
  reasonFromEvent?: boolean;
}

/**
 * Deterministic synthetic production events per machine from PLAN data,
 * with actual REJECTION_EVENTS seeded into the matching event windows so the
 * totals shown here reconcile with the per-machine totals on the Quality dashboard.
 */
function productionEventsFor(machineId: string): ProdEvent[] {
  const m = machineById(machineId);
  if (!m) return [];
  const plans = PLAN.filter((p) => p.lineId === m.lineId && p.status !== "scheduled");
  const evts: ProdEvent[] = [];
  // Default reason pool keyed by the product running on this line — so every
  // event is pre-populated with a sensible reason; the user can override or
  // add more via the multiselect.
  const line = LINES.find((l) => l.id === m.lineId);
  const reasonPool = REJECTION_REASONS_BY_PRODUCT[line?.product ?? ""] ?? REJECTION_REASONS_BY_PRODUCT.Beverages;
  plans.forEach((p, pi) => {
    const start = +new Date(p.startTime);
    const end = +new Date(p.endTime);
    const span = Math.max(end - start, 60 * 60_000);
    const segs = 4;
    const segDur = span / segs;
    const perSeg = Math.round(p.actualQty / segs);
    for (let i = 0; i < segs; i++) {
      const seed = (pi * 7 + i * 3 + machineId.length) % 9;
      const defaultReason = reasonPool[(pi + i) % reasonPool.length];
      evts.push({
        id: `${p.id}-${machineId}-${i}`,
        machineId,
        startTime: new Date(start + i * segDur).toISOString(),
        endTime: new Date(start + (i + 1) * segDur).toISOString(),
        sku: p.sku,
        batchNo: p.batchNo,
        produced: perSeg + seed * 3,
        rejected: 0,
        reason: defaultReason,
      });
    }
  });

  // Seed real rejections from REJECTION_EVENTS onto the production event whose
  // window contains the rejection timestamp. Any rejection that doesn't fall
  // inside a synthesized window becomes a standalone row so totals reconcile.
  const machineRejections = REJECTION_EVENTS.filter((r) => r.machineId === machineId);
  for (const rej of machineRejections) {
    const rejTime = +new Date(rej.time);
    const target = evts.find((e) => {
      const s = +new Date(e.startTime);
      const en = +new Date(e.endTime);
      return rejTime >= s && rejTime < en;
    });
    if (target) {
      target.rejected += rej.qty;
      // If the default reason hasn't been overridden by a real rejection yet,
      // replace it with the seeded one. Subsequent real rejections in the same
      // window keep adding qty but the first seeded reason wins.
      if (!target.reasonFromEvent) {
        target.reason = rej.reason;
        target.reasonFromEvent = true;
      }
    } else {
      // Orphan rejection (outside any plan window) — surface it as its own row
      const fallbackPlan = plans[0];
      evts.push({
        id: `rej-${rej.id}`,
        machineId,
        startTime: rej.time,
        endTime: new Date(rejTime + 30 * 60_000).toISOString(),
        sku: fallbackPlan?.sku ?? "—",
        batchNo: fallbackPlan?.batchNo ?? "—",
        produced: 0,
        rejected: rej.qty,
        reason: rej.reason,
        reasonFromEvent: true,
      });
    }
  }

  return evts.sort((a, b) => +new Date(b.startTime) - +new Date(a.startTime));
}

function RejectionPage() {
  const initialLoading = useInitialLoad(500);
  const search = Route.useSearch();

  // Hydrate filter state from URL search params if they identify valid entities.
  const initialPlant = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : "all";
  const initialLine = (() => {
    if (!search.line) return "all";
    const l = LINES.find((ln) => ln.id === search.line);
    if (!l) return "all";
    if (initialPlant !== "all" && l.plantId !== initialPlant) return "all";
    return search.line;
  })();
  const initialMachine = (() => {
    if (!search.machine) return "";
    const m = MACHINES.find((mc) => mc.id === search.machine);
    if (!m) return "";
    if (initialLine !== "all" && m.lineId !== initialLine) return "";
    return search.machine;
  })();

  const [plant, setPlant] = useState<string>(initialPlant);
  const [line, setLine] = useState<string>(initialLine);
  const [machine, setMachine] = useState<string>(initialMachine);

  const linesForPlant = useMemo(
    () => (plant === "all" ? LINES : LINES.filter((l) => l.plantId === plant)),
    [plant],
  );
  const machinesForLine = useMemo(() => {
    const lineIds = line !== "all" ? [line] : linesForPlant.map((l) => l.id);
    return MACHINES.filter((m) => lineIds.includes(m.lineId));
  }, [line, linesForPlant]);

  // Default machine: first available
  useEffect(() => {
    if (!machine || !machinesForLine.find((m) => m.id === machine)) {
      setMachine(machinesForLine[0]?.id ?? "");
    }
  }, [machinesForLine, machine]);

  const baseEvents = useMemo(() => (machine ? productionEventsFor(machine) : []), [machine]);
  const [edits, setEdits] = useState<Record<string, { rejected: number; reason: string }>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(false);

  useEffect(() => {
    if (!machine) return;
    setLoadingEvents(true);
    setExpanded(null);
    const t = setTimeout(() => setLoadingEvents(false), 700);
    return () => clearTimeout(t);
  }, [machine]);

  const events = useMemo(
    () => baseEvents.map((e) => {
      const ed = edits[e.id];
      return ed ? { ...e, rejected: ed.rejected, reason: ed.reason || null } : e;
    }),
    [baseEvents, edits],
  );

  const totals = useMemo(() => {
    const produced = events.reduce((s, e) => s + e.produced, 0);
    const rejected = events.reduce((s, e) => s + e.rejected, 0);
    const pending = events.filter((e) => e.rejected > 0 && !e.reason).length;
    const yieldPct = produced > 0 ? (1 - rejected / produced) * 100 : 0;
    return { produced, rejected, pending, yieldPct };
  }, [events]);

  const m = machineById(machine);
  const l = m ? lineById(m.lineId) : null;
  const p = l ? plantById(l.plantId) : null;

  const updateRow = (id: string, patch: Partial<{ rejected: number; reason: string }>) => {
    setEdits((prev) => {
      const cur = prev[id] ?? { rejected: baseEvents.find((e) => e.id === id)?.rejected ?? 0, reason: baseEvents.find((e) => e.id === id)?.reason ?? "" };
      return { ...prev, [id]: { ...cur, ...patch } };
    });
  };

  const [escalateFor, setEscalateFor] = useState<ProdEvent | null>(null);
  const openEscalate = (id: string) => {
    const ev = events.find((e) => e.id === id);
    if (!ev) return;
    setEscalateFor(ev);
  };

  if (initialLoading) return <PageSkeleton kpis={0} rows={6} />;

  return (
    <div className="p-6 space-y-6">
      <div>
        <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Data Logger</div>
        <h1 className="text-2xl font-semibold tracking-tight mt-1">Rejection Logger</h1>
      </div>

      {/* Compact filter toolbar + inline summary */}
      <Card className="bg-card">
        <CardContent className="py-3 px-4">
          <div className="flex flex-wrap items-center gap-2 lg:gap-3">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">Scope</span>
            <Select value={plant} onValueChange={(v) => { setPlant(v); setLine("all"); setMachine(""); }}>
              <SelectTrigger className="h-8 w-[160px]"><SelectValue placeholder="Plant" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Plants</SelectItem>
                {PLANTS.map((pp) => <SelectItem key={pp.id} value={pp.id}>{pp.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={line} onValueChange={(v) => { setLine(v); setMachine(""); }}>
              <SelectTrigger className="h-8 w-[160px]"><SelectValue placeholder="Line" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Lines</SelectItem>
                {linesForPlant.map((ll) => <SelectItem key={ll.id} value={ll.id}>{ll.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={machine} onValueChange={setMachine}>
              <SelectTrigger className="h-8 w-[180px]"><SelectValue placeholder="Select machine" /></SelectTrigger>
              <SelectContent>
                {machinesForLine.map((mm) => <SelectItem key={mm.id} value={mm.id}>{mm.name}</SelectItem>)}
              </SelectContent>
            </Select>

            {/* Inline summary chips on the right */}
            <div className="ml-auto flex items-center flex-wrap gap-x-5 gap-y-1 text-xs">
              <StatChip label="Produced" value={totals.produced.toLocaleString()} />
              <StatChip label="Rejected" value={totals.rejected.toLocaleString()} tone="down" />
              <StatChip label="Yield" value={`${totals.yieldPct.toFixed(1)}%`} tone="running" bold />
              <StatChip label="Pending" value={String(totals.pending)} tone="warning" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Machine context */}
      {m && (
        <div className="flex items-center gap-3 text-sm">
          <div className="text-muted-foreground">{p?.name}</div>
          <ChevronRight className="size-3 text-muted-foreground" />
          <div className="text-muted-foreground">{l?.name}</div>
          <ChevronRight className="size-3 text-muted-foreground" />
          <div className="font-medium">{m.name}</div>
          <Badge variant="outline" className="ml-2 text-[10px] uppercase tracking-wider">{m.type}</Badge>
        </div>
      )}

      {/* Machine-specific Quality recommendations — strictly aligned with the
          rejection pareto. We use the *actual* set of reasons present in the
          machine's REJECTION_EVENTS (the same source the pareto bars come from),
          so the rec count equals the pareto bar count for every machine even
          when random event generation happened to omit some pool reasons. */}
      {m && l && (() => {
        const eventReasons = Array.from(
          new Set(REJECTION_EVENTS.filter((e) => e.machineId === m.id).map((e) => e.reason)),
        );
        const rows = QUALITY_RECS.filter((r) => recMatchesMachine(r, m.name, plant, eventReasons));
        return (
          <RecommendationsTable
            title={`Quality Recommendations · ${m.name}`}
            rows={rows}
            columns={QUALITY_COLUMNS}
            hideFilters
          />
        );
      })()}

      {/* Analysis · Pareto of reasons + category split */}
      <RejectionAnalysis plant={plant} line={line} machine={machine} />

      {/* Events table */}
      <Card className="bg-card">
        <CardHeader className="pb-3 flex-row items-center justify-between">
          <CardTitle className="text-sm">Production Events · {m?.name ?? "—"}</CardTitle>
          <div className="text-[11px] text-muted-foreground">Click a row to inspect parameter timeseries during the event</div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm border-collapse">
              <colgroup>
                <col className="w-10" />
                <col className="w-12" />
                <col className="w-36" />
                <col className="w-36" />
                <col />
                <col className="w-24" />
                <col className="w-28" />
                <col />
                <col className="w-28" />
              </colgroup>
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-muted/40">
                <tr className="[&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium [&_th]:border-b [&_th]:border-border">
                  <th className="text-left"></th>
                  <th className="text-left">Sr</th>
                  <th className="text-left">Event ST</th>
                  <th className="text-left">Event ET</th>
                  <th className="text-left">SKU / Batch</th>
                  <th className="text-right">Produced</th>
                  <th className="text-right">Rejection Qty</th>
                  <th className="text-left">Reason</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingEvents && <TableRowsSkeleton rows={6} />}
                {!loadingEvents && events.length === 0 && (
                  <tr><td colSpan={9} className="py-10 text-center text-muted-foreground text-sm">Select a machine to view production events.</td></tr>
                )}
                {!loadingEvents && events.map((e, idx) => {
                  const isExp = expanded === e.id;
                  const filled = e.rejected > 0 && !!e.reason;
                  return (
                    <Fragment key={e.id}>
                      <tr
                        className={`border-b border-border/60 last:border-0 hover:bg-muted/30 cursor-pointer align-middle transition-colors ${isExp ? "bg-muted/40" : ""}`}
                        onClick={() => setExpanded(isExp ? null : e.id)}
                      >
                        <td className="px-3 py-3"><ChevronRight className={`size-4 text-muted-foreground transition-transform ${isExp ? "rotate-90" : ""}`} /></td>
                        <td className="px-3 py-3 mono text-xs text-muted-foreground">{idx + 1}</td>
                        <td className="px-3 py-3 mono text-xs whitespace-nowrap">{fmtTime(e.startTime)}</td>
                        <td className="px-3 py-3 mono text-xs whitespace-nowrap">{fmtTime(e.endTime)}</td>
                        <td className="px-3 py-3">
                          <div className="font-medium leading-tight">{e.sku}</div>
                          <div className="text-[10px] text-muted-foreground mono mt-0.5">{e.batchNo}</div>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-medium">{e.produced.toLocaleString()}</td>
                        <td className="px-3 py-3 text-right" onClick={(ev) => ev.stopPropagation()}>
                          <Input
                            type="number"
                            min={0}
                            value={e.rejected || ""}
                            onChange={(ev) => updateRow(e.id, { rejected: Number(ev.target.value) || 0 })}
                            placeholder="0"
                            className="h-8 text-right tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-3" onClick={(ev) => ev.stopPropagation()}>
                          <ReasonMultiSelect
                            value={e.reason ?? ""}
                            onChange={(v) => updateRow(e.id, { reason: v })}
                          />
                        </td>
                        <td className="px-3 py-3 text-right" onClick={(ev) => ev.stopPropagation()}>
                          <Button size="sm" variant={filled ? "default" : "outline"} onClick={() => openEscalate(e.id)}>
                            <Mail className="size-3 mr-1" /> Escalate
                          </Button>
                        </td>
                      </tr>
                      {isExp && (
                        <tr className="bg-background/40 border-b border-border">
                          <td colSpan={9} className="p-0">
                            <ExpandedPane event={e} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <EscalateDialog
        event={escalateFor}
        machineName={m?.name}
        lineName={l?.name}
        plantName={p?.name}
        onClose={() => setEscalateFor(null)}
      />
    </div>
  );
}

function EscalateDialog({
  event, machineName, lineName, plantName, onClose,
}: {
  event: ProdEvent | null;
  machineName?: string;
  lineName?: string;
  plantName?: string;
  onClose: () => void;
}) {
  const [to, setTo] = useState("plant.head@faclon.com");
  const [cc, setCc] = useState("quality.manager@faclon.com");
  const [body, setBody] = useState("");

  // Reset on each open
  useEffect(() => {
    if (!event) return;
    setTo("plant.head@faclon.com");
    setCc("quality.manager@faclon.com");
    setBody(
      `Hi,\n\nFlagging the rejection event below for review. Please advise on corrective action.\n\nThanks`,
    );
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!event) return null;

  const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const subject = `Rejection escalation · ${machineName ?? "Machine"} · ${event.batchNo}`;

  const send = () => {
    if (!to.trim()) { toast.error("Recipient required"); return; }
    toast.success(`Escalation sent to ${to}${cc ? ` · cc ${cc}` : ""}`);
    onClose();
  };

  return (
    <Dialog open={!!event} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base">Escalate rejection event</DialogTitle>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{subject}</div>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">To</Label>
            <Input value={to} onChange={(e) => setTo(e.target.value)} placeholder="recipient@example.com" className="h-9 mt-1" />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">CC</Label>
            <Input value={cc} onChange={(e) => setCc(e.target.value)} placeholder="cc@example.com (optional)" className="h-9 mt-1" />
          </div>
          <div>
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Body</Label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              className="selectable w-full mt-1 rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
            />
          </div>

          {/* Log already attached */}
          <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <AlertTriangle className="size-3" /> Log attached
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <Field2 label="Plant">{plantName ?? "—"}</Field2>
              <Field2 label="Line">{lineName ?? "—"}</Field2>
              <Field2 label="Machine">{machineName ?? "—"}</Field2>
              <Field2 label="SKU">{event.sku}</Field2>
              <Field2 label="Batch">{event.batchNo}</Field2>
              <Field2 label="Window">{fmt(event.startTime)} → {fmt(event.endTime)}</Field2>
              <Field2 label="Produced">{event.produced.toLocaleString()}</Field2>
              <Field2 label="Rejected">
                <span className="text-status-down font-semibold">{event.rejected.toLocaleString()}</span>
                {event.produced > 0 && (
                  <span className="text-muted-foreground ml-1">
                    · {((event.rejected / event.produced) * 100).toFixed(1)}%
                  </span>
                )}
              </Field2>
              <div className="col-span-2">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Reason</div>
                <div className="font-medium mt-0.5">{event.reason ?? "—"}</div>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={send} className="gap-1.5">
            <Send className="size-3.5" />
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field2({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-medium mt-0.5">{children}</div>
    </div>
  );
}

function RejectionAnalysis({
  plant, line, machine,
}: { plant: string; line: string; machine: string }) {
  const data = useMemo(() => {
    // Resolve the in-scope machine set.
    let machineIds: Set<string>;
    if (machine) machineIds = new Set([machine]);
    else if (line !== "all") machineIds = new Set(MACHINES.filter((m) => m.lineId === line).map((m) => m.id));
    else if (plant !== "all") {
      const lineSet = new Set(LINES.filter((l) => l.plantId === plant).map((l) => l.id));
      machineIds = new Set(MACHINES.filter((m) => lineSet.has(m.lineId)).map((m) => m.id));
    } else machineIds = new Set(MACHINES.map((m) => m.id));

    const inScope = REJECTION_EVENTS.filter((e) => machineIds.has(e.machineId));
    const totalQty = inScope.reduce((s, e) => s + e.qty, 0);

    // Pareto by reason (raw rows — ParetoChart handles sort, top-N, cumulative)
    const byReason: Record<string, number> = {};
    inScope.forEach((e) => { byReason[e.reason] = (byReason[e.reason] ?? 0) + e.qty; });
    const pareto = Object.entries(byReason).map(([label, value]) => ({ label, value }));

    // Category split (scrap vs rework)
    const scrap = inScope.filter((e) => e.category === "scrap").reduce((s, e) => s + e.qty, 0);
    const rework = inScope.filter((e) => e.category === "rework").reduce((s, e) => s + e.qty, 0);

    return { totalQty, totalEvents: inScope.length, pareto, scrap, rework };
  }, [plant, line, machine]);

  useEffect(() => { applyChartTheme(); }, []);
  const pieOptions: Highcharts.Options = useMemo(() => ({
    chart: { type: "pie", height: 220, backgroundColor: "transparent", spacing: [4, 4, 4, 4] },
    title: { text: undefined },
    credits: { enabled: false },
    legend: { enabled: true },
    tooltip: { pointFormat: "<b>{point.y}</b> units · {point.percentage:.1f}%" },
    plotOptions: {
      pie: {
        innerSize: "65%",
        borderWidth: 0,
        dataLabels: { enabled: false },
        states: { hover: { brightness: 0.12 } },
      },
    },
    series: [{
      type: "pie",
      name: "Rejected",
      data: [
        { name: "Scrap",  y: data.scrap,  color: "#ef4444" },
        { name: "Rework", y: data.rework, color: "#F1893F" },
      ],
    }],
  }), [data.scrap, data.rework]);

  if (data.totalEvents === 0) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="bg-card lg:col-span-2">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">Pareto · rejection reasons</CardTitle>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {data.totalQty.toLocaleString()} units · {data.totalEvents} events
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <ParetoChart
            data={data.pareto}
            valueAxisLabel="Rejected units"
            valueFormat={(v) => `${v} units`}
            barColor="#ef4444"
          />
        </CardContent>
      </Card>

      <Card className="bg-card">
        <CardHeader className="pb-2"><CardTitle className="text-sm">Category split</CardTitle></CardHeader>
        <CardContent className="pt-2 space-y-4">
          {/* Donut filling the space, with the total in the centre */}
          <div className="relative">
            <HighchartsReact highcharts={Highcharts} options={pieOptions} />
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div className="num text-2xl font-semibold leading-none">{data.totalQty.toLocaleString()}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">Rejected units</div>
            </div>
          </div>

          <div className="space-y-3">
            <SplitRow label="Scrap"  value={data.scrap}  total={data.totalQty} tone="down" />
            <SplitRow label="Rework" value={data.rework} total={data.totalQty} tone="warning" />
          </div>

          {(() => {
            const top = [...data.pareto].sort((a, b) => b.value - a.value)[0];
            if (!top) return null;
            const pct = data.totalQty > 0 ? (top.value / data.totalQty) * 100 : 0;
            return (
              <div className="pt-2 border-t border-border text-[11px] text-muted-foreground">
                Top reason:{" "}
                <span className="text-foreground font-medium">{top.label}</span>
                <span className="ml-1">({pct.toFixed(1)}%)</span>
              </div>
            );
          })()}
        </CardContent>
      </Card>
    </div>
  );
}

function SplitRow({
  label, value, total, tone,
}: { label: string; value: number; total: number; tone: "down" | "warning" }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  const barCls = tone === "down" ? "bg-status-down" : "bg-status-warning";
  const textCls = tone === "down" ? "text-status-down" : "text-status-warning";
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground uppercase tracking-wider text-[10px]">{label}</span>
        <span className={`num tabular-nums font-semibold ${textCls}`}>{value.toLocaleString()} <span className="text-muted-foreground font-normal">· {pct.toFixed(1)}%</span></span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-muted/40 overflow-hidden">
        <div className={`h-full ${barCls}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

function ReasonMultiSelect({
  value, onChange,
}: { value: string; onChange: (v: string) => void }) {
  const selected = value
    ? value.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const toggle = (reason: string) => {
    const has = selected.includes(reason);
    const next = has ? selected.filter((r) => r !== reason) : [...selected, reason];
    onChange(next.join(", "));
  };
  const display = selected.length === 0
    ? "Select reasons"
    : selected.length === 1
      ? selected[0]
      : `${selected[0]} · +${selected.length - 1}`;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="h-8 w-full px-2 text-left text-xs rounded-md border border-border bg-card hover:border-primary/50 transition cursor-pointer flex items-center justify-between gap-2"
          title={selected.join(", ") || "Select reasons"}
        >
          <span className={selected.length === 0 ? "text-muted-foreground" : "truncate"}>{display}</span>
          <ChevronRight className="size-3 text-muted-foreground rotate-90 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0" onClick={(e) => e.stopPropagation()}>
        <div className="max-h-72 overflow-y-auto py-1">
          {REJECTION_REASONS.map((r) => {
            const checked = selected.includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() => toggle(r)}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-accent cursor-pointer text-left"
              >
                <Checkbox checked={checked} className="pointer-events-none" />
                <span className="truncate">{r}</span>
              </button>
            );
          })}
        </div>
        {selected.length > 0 && (
          <div className="border-t border-border p-2 flex justify-between text-[11px]">
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Clear
            </button>
            <span className="text-muted-foreground">{selected.length} selected</span>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function StatChip({
  label, value, tone, bold,
}: { label: string; value: ReactNode; tone?: "down" | "running" | "warning"; bold?: boolean }) {
  const toneCls =
    tone === "down" ? "text-status-down"
    : tone === "running" ? "text-status-running"
    : tone === "warning" ? "text-status-warning"
    : "text-foreground";
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      <span className={`num tabular-nums ${toneCls} ${bold ? "font-bold" : "font-semibold"}`}>{value}</span>
    </span>
  );
}

function TableRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-b border-border/60 last:border-0 animate-in fade-in duration-200">
          <td className="px-3 py-3"><Skeleton className="h-4 w-4" /></td>
          <td className="px-3 py-3"><Skeleton className="h-3 w-4" /></td>
          <td className="px-3 py-3"><Skeleton className="h-3 w-24" /></td>
          <td className="px-3 py-3"><Skeleton className="h-3 w-24" /></td>
          <td className="px-3 py-3 space-y-1.5"><Skeleton className="h-3 w-32" /><Skeleton className="h-2.5 w-20" /></td>
          <td className="px-3 py-3"><Skeleton className="h-3 w-12 ml-auto" /></td>
          <td className="px-3 py-3"><Skeleton className="h-8 w-20 ml-auto" /></td>
          <td className="px-3 py-3"><Skeleton className="h-8 w-full" /></td>
          <td className="px-3 py-3"><Skeleton className="h-8 w-16 ml-auto" /></td>
        </tr>
      ))}
    </>
  );
}

function ExpandedPane({ event }: { event: ProdEvent }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, [event.id]);
  if (loading) return <ChartsSkeleton />;
  return <ParameterCharts event={event} />;
}

function ChartsSkeleton() {
  return (
    <div className="p-5 border-t border-border space-y-4 animate-in fade-in duration-200">
      <Skeleton className="h-3 w-72" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-md border border-border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="h-32 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Synthetic timeseries for each parameter during the event window */
function ParameterCharts({ event }: { event: ProdEvent }) {
  const m = machineById(event.machineId);
  if (!m) return null;
  const params = m.parameters.length ? m.parameters : [
    { name: "Speed", value: "85", unit: "/min", spec: "80-95", ok: true },
    { name: "Temperature", value: "62", unit: "°C", spec: "55-65", ok: true },
    { name: "Pressure", value: "4.2", unit: "bar", spec: "4-5", ok: true },
    { name: "Vibration", value: "2.1", unit: "mm/s", spec: "<3", ok: true },
  ];
  const startMs = +new Date(event.startTime);
  const endMs = +new Date(event.endTime);
  const N = 36;

  return (
    <div className="p-5 border-t border-border space-y-4 animate-in fade-in duration-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
          <Activity className="size-3.5" /> Process parameter timeseries · {m.name}
        </div>
        <div className="text-[11px] text-muted-foreground mono">
          {fmtTime(event.startTime)} → {fmtTime(event.endTime)}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {params.map((p, idx) => {
          const baseStr = String(p.value).replace(/[^\d.\-]/g, "");
          const base = parseFloat(baseStr) || 50;
          const wobble = base * 0.05;
          const drift = p.ok ? 0 : base * 0.12;
          const series = Array.from({ length: N }, (_, i) => {
            const t = i / (N - 1);
            const v = base + Math.sin(i * 0.6 + idx) * wobble + Math.cos(i * 0.3) * wobble * 0.6 - drift * t;
            return +v.toFixed(2);
          });
          const min = Math.min(...series);
          const max = Math.max(...series);
          const last = series[series.length - 1];
          return (
            <div key={p.name} className="rounded-md border border-border bg-background p-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground mono">spec {p.spec} {p.unit}</div>
                </div>
                <div className="text-right">
                  <div className={`mono text-lg font-semibold tabular-nums ${p.ok ? "text-status-running" : "text-status-warning"}`}>{last}{p.unit}</div>
                  <div className="text-[10px] text-muted-foreground">{p.ok ? "in spec" : "drift"}</div>
                </div>
              </div>
              <LineChart series={series} min={min} max={max} ok={p.ok} unit={p.unit} startMs={startMs} endMs={endMs} />
            </div>
          );
        })}
      </div>

      {params.some((p) => !p.ok) && (
        <div className="flex items-start gap-2 rounded-md border border-status-warning/40 bg-status-warning/10 p-3">
          <AlertTriangle className="size-4 text-status-warning shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-medium text-status-warning">Parameter drift detected</div>
            <div className="text-muted-foreground mt-0.5">
              Drift on <span className="text-foreground font-medium">{params.filter((p) => !p.ok).map((p) => p.name).join(", ")}</span> during this run — likely root cause for rejections.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LineChart({ series, min, max, ok, unit, startMs, endMs }: { series: number[]; min: number; max: number; ok: boolean; unit: string; startMs: number; endMs: number }) {
  const W = 600, H = 140, P = 24;
  const range = Math.max(max - min, 0.0001);
  const pad = range * 0.15;
  const yMin = min - pad, yMax = max + pad;
  const yRange = yMax - yMin;
  const x = (i: number) => P + (i / (series.length - 1)) * (W - P * 2);
  const y = (v: number) => P + (1 - (v - yMin) / yRange) * (H - P * 2);
  const line = series.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(series.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`;
  const stroke = ok ? "var(--status-running)" : "var(--status-warning)";
  const ticks = 4;
  const fmtAxisTime = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-32">
      {Array.from({ length: ticks + 1 }).map((_, i) => {
        const yy = P + (i / ticks) * (H - P * 2);
        const v = yMax - (i / ticks) * yRange;
        return (
          <g key={i}>
            <line x1={P} x2={W - P} y1={yy} y2={yy} stroke="currentColor" strokeOpacity="0.08" />
            <text x={P - 4} y={yy + 3} textAnchor="end" className="fill-muted-foreground" style={{ fontSize: 10 }}>
              {v.toFixed(v < 10 ? 1 : 0)}{unit}
            </text>
          </g>
        );
      })}
      {[0, 0.5, 1].map((t, i) => {
        const xx = P + t * (W - P * 2);
        return (
          <text key={i} x={xx} y={H - 6} textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 10 }}>
            {fmtAxisTime(startMs + t * (endMs - startMs))}
          </text>
        );
      })}
      <defs>
        <linearGradient id={`g-${ok ? "ok" : "warn"}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#g-${ok ? "ok" : "warn"})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(series.length - 1)} cy={y(series[series.length - 1])} r="3" fill={stroke} />
    </svg>
  );
}
