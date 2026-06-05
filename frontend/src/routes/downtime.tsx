import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  DOWNTIME_EVENTS, MACHINES, LINES, PLANTS, REJECTION_EVENTS,
  lineById, machineById, plantById, type DowntimeEvent,
} from "@/lib/mock-data";
import { DowntimeReasonModal } from "@/components/DowntimeReasonModal";
import { RecommendationsTable } from "@/components/RecommendationsTable";
import { PRODUCTIVITY_RECS, PRODUCTIVITY_COLUMNS, machineKey, type ProductivityRec } from "@/data/recommendations";
import { AlertTriangle, Pencil, ChevronRight, Activity } from "lucide-react";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { z } from "zod";

const downtimeSearch = z.object({
  plant: z.string().optional(),
  line: z.string().optional(),
  machine: z.string().optional(),
});

export const Route = createFileRoute("/downtime")({
  head: () => ({ meta: [{ title: "Downtime Logger — FMCG MES" }] }),
  validateSearch: downtimeSearch,
  component: DowntimePage,
});

const fmtTime = (t: string) =>
  new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).replace(",", " ·");

/** Match Productivity rec.machine to a MACHINES.name. Strict canonical-key
 *  match so e.g. Spiral Mixer doesn't pull Wafer Batter Mixer rows. */
function prodRecMatchesMachine(rec: ProductivityRec, machineName: string, plantId: string): boolean {
  if (plantId !== "all" && rec.plantId !== plantId) return false;
  return machineKey(rec.machine) === machineKey(machineName);
}
const fmtDur = (min: number) => {
  const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min % 1) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

// Severity rules (mirrors reference UI)
type Severity = "major" | "minor" | "micro";
function severityOf(min: number): Severity {
  if (min >= 15) return "major";
  if (min >= 2) return "minor";
  return "micro";
}
const SEV_META: Record<Severity, { label: string; dot: string; text: string }> = {
  major: { label: "Major Stoppage", dot: "bg-status-down", text: "text-status-down" },
  minor: { label: "Minor Stoppage", dot: "bg-status-warning", text: "text-status-warning" },
  micro: { label: "Micro Stoppage", dot: "bg-primary", text: "text-primary" },
};

function DowntimePage() {
  const loading = useInitialLoad(500);
  const [active, setActive] = useState<DowntimeEvent | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const search = Route.useSearch();
  const initialPlant = search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : "all";
  const initialLine = (() => {
    if (!search.line) return "all";
    const l = LINES.find((x) => x.id === search.line);
    if (!l) return "all";
    if (initialPlant !== "all" && l.plantId !== initialPlant) return "all";
    return search.line;
  })();
  const initialMachine = (() => {
    if (!search.machine) return "all";
    const m = MACHINES.find((mc) => mc.id === search.machine);
    if (!m) return "all";
    if (initialLine !== "all" && m.lineId !== initialLine) return "all";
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

  const events = useMemo(() => {
    const lineIds = linesForPlant.map((l) => l.id);
    return [...DOWNTIME_EVENTS]
      .filter((e) => {
        const m = machineById(e.machineId);
        if (!m) return false;
        if (!lineIds.includes(m.lineId)) return false;
        if (line !== "all" && m.lineId !== line) return false;
        if (machine !== "all" && m.id !== machine) return false;
        return true;
      })
      .sort((a, b) => +new Date(b.startTime) - +new Date(a.startTime));
  }, [linesForPlant, line, machine]);

  const tally = useMemo(() => {
    const t = { major: { stops: 0, fill: 0, pend: 0 }, minor: { stops: 0, fill: 0, pend: 0 }, micro: { stops: 0, fill: 0, pend: 0 } };
    events.forEach((e) => {
      const s = severityOf(e.duration);
      t[s].stops += 1;
      if (e.reason) t[s].fill += 1;
      else t[s].pend += 1;
    });
    return t;
  }, [events]);

  if (loading) return <PageSkeleton kpis={0} rows={6} />;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Data Logger</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Downtime Logger</h1>
        </div>
      </div>

      {/* Filters + Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4">
        <Card className="bg-card">
          <CardContent className="pt-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Field label="Plant">
                <Select value={plant} onValueChange={(v) => { setPlant(v); setLine("all"); setMachine("all"); }}>
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Plants</SelectItem>
                    {PLANTS.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Line">
                <Select value={line} onValueChange={(v) => { setLine(v); setMachine("all"); }}>
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Lines</SelectItem>
                    {linesForPlant.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Machine">
                <Select value={machine} onValueChange={setMachine}>
                  <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Machines</SelectItem>
                    {machinesForLine.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </CardContent>
        </Card>

        {/* Summary card */}
        <Card className="bg-card">
          <CardContent className="pt-5">
            <div className="overflow-hidden rounded-md border border-border">
              <table className="text-xs">
                <thead className="bg-muted/40">
                  <tr className="[&_th]:px-3 [&_th]:py-2 [&_th]:font-medium [&_th]:text-[10px] [&_th]:uppercase [&_th]:tracking-wider [&_th]:border-b [&_th]:border-border">
                    <th className="text-left"></th>
                    <th className="text-right border-l border-border"><span className="inline-flex items-center gap-1 text-status-down"><span className="size-2 rounded-full bg-status-down" />Major</span></th>
                    <th className="text-right border-l border-border"><span className="inline-flex items-center gap-1 text-status-warning"><span className="size-2 rounded-full bg-status-warning" />Minor</span></th>
                    <th className="text-right border-l border-border"><span className="inline-flex items-center gap-1 text-primary"><span className="size-2 rounded-full bg-primary" />Micro</span></th>
                  </tr>
                </thead>
                <tbody className="[&_td]:px-3 [&_td]:py-1.5 [&_td]:border-b [&_td]:border-border [&_tr:last-child_td]:border-b-0 [&_td]:tabular-nums">
                  <SumRow label="Total Stop"     vals={[tally.major.stops, tally.minor.stops, tally.micro.stops]} colors={["text-status-down","text-status-warning","text-primary"]} />
                  <SumRow label="Reason Fill"    vals={[tally.major.fill,  tally.minor.fill,  tally.micro.fill ]} colors={["text-status-running","text-status-running","text-status-running"]} />
                  <SumRow label="Reason Pending" vals={[tally.major.pend,  tally.minor.pend,  tally.micro.pend ]} colors={["text-status-down","text-status-down","text-status-down"]} bold />
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Machine-specific Productivity recommendations — only when a single
          machine is in scope. Filter chips suppressed so the operator sees
          just the OEE-loss recommendations for this machine. */}
      {machine !== "all" && (() => {
        const sel = machineById(machine);
        if (!sel) return null;
        const rows = PRODUCTIVITY_RECS.filter((r) => prodRecMatchesMachine(r, sel.name, plant));
        if (rows.length === 0) return null;
        return (
          <RecommendationsTable
            title={`Productivity Recommendations · ${sel.name}`}
            rows={rows}
            columns={PRODUCTIVITY_COLUMNS}
            hideFilters
          />
        );
      })()}

      {/* Events Timeline Table */}
      <Card className="bg-card">
        <CardHeader className="pb-3 flex-row items-center justify-between">
          <CardTitle className="text-sm">Timeline · Events</CardTitle>
          <div className="text-[11px] text-muted-foreground">Click a row to inspect prior production &amp; parameter variation</div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-sm border-collapse">
              <colgroup>
                <col className="w-10" />
                <col className="w-12" />
                <col />
                <col />
                <col className="w-36" />
                <col className="w-36" />
                <col className="w-24" />
                <col className="w-40" />
                <col className="w-32" />
                <col />
                <col className="w-32" />
              </colgroup>
              <thead className="text-[11px] uppercase tracking-wider text-muted-foreground bg-muted/40">
                <tr className="[&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium [&_th]:border-b [&_th]:border-border">
                  <th className="text-left"></th>
                  <th className="text-left">Sr</th>
                  <th className="text-left">Machine</th>
                  <th className="text-left">Line</th>
                  <th className="text-left">Event ST</th>
                  <th className="text-left">Event ET</th>
                  <th className="text-right">Duration</th>
                  <th className="text-left">Severity</th>
                  <th className="text-left">Category</th>
                  <th className="text-left">Reason</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {events.length === 0 && (
                  <tr><td colSpan={11} className="py-10 text-center text-muted-foreground text-sm">No events for the selected filters.</td></tr>
                )}
                {events.map((e, idx) => {
                  const m = machineById(e.machineId);
                  const l = lineById(m?.lineId ?? "");
                  const p = plantById(l?.plantId ?? "");
                  const sev = severityOf(e.duration);
                  const meta = SEV_META[sev];
                  const needsReason = !e.reason;
                  const isExp = expanded === e.id;
                  return (
                    <Fragment key={e.id}>
                      <tr
                        className={`border-b border-border/60 last:border-0 hover:bg-muted/30 cursor-pointer align-middle transition-colors ${isExp ? "bg-muted/40" : ""}`}
                        onClick={() => setExpanded(isExp ? null : e.id)}
                      >
                        <td className="px-3 py-3"><ChevronRight className={`size-4 text-muted-foreground transition-transform ${isExp ? "rotate-90" : ""}`} /></td>
                        <td className="px-3 py-3 mono text-xs text-muted-foreground">{idx + 1}</td>
                        <td className="px-3 py-3">
                          <div className="font-medium leading-tight">{m?.name}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">{p?.name}</div>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground text-xs">{l?.name}</td>
                        <td className="px-3 py-3 mono text-xs whitespace-nowrap">{fmtTime(e.startTime)}</td>
                        <td className="px-3 py-3 mono text-xs whitespace-nowrap">{e.endTime ? fmtTime(e.endTime) : <span className="text-status-down font-medium">Ongoing</span>}</td>
                        <td className="px-3 py-3 text-right mono text-xs tabular-nums">{fmtDur(e.duration)}</td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex items-center gap-1.5 ${meta.text} whitespace-nowrap`}>
                            <span className={`size-2 rounded-full ${meta.dot}`} />
                            <span className="text-xs font-medium">{meta.label}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground text-xs capitalize">{e.category ?? <span className="italic text-muted-foreground/70">Not selected</span>}</td>
                        <td className="px-3 py-3">
                          {needsReason
                            ? <Badge variant="outline" className="bg-status-warning/10 text-status-warning border-status-warning/30 uppercase text-[10px] tracking-wider">Not filled</Badge>
                            : <span className="text-sm">{e.reason}</span>}
                        </td>
                        <td className="px-3 py-3 text-right" onClick={(ev) => ev.stopPropagation()}>
                          <Button size="sm" variant={needsReason ? "default" : "ghost"} onClick={() => setActive(e)}>
                            <Pencil className="size-3 mr-1" /> {needsReason ? "Log reason" : "Edit"}
                          </Button>
                        </td>
                      </tr>
                      {isExp && (
                        <tr className="bg-background/40 border-b border-border">
                          <td colSpan={11} className="p-0">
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

      <DowntimeReasonModal event={active} open={!!active} onClose={() => setActive(null)} />
    </div>
  );
}

function SumRow({ label, vals, colors, bold }: { label: string; vals: number[]; colors: string[]; bold?: boolean }) {
  return (
    <tr>
      <td className="text-muted-foreground">{label}</td>
      {vals.map((v, i) => (
        <td key={i} className={`text-right border-l border-border ${colors[i]} ${bold ? "font-bold" : "font-semibold"}`}>{v}</td>
      ))}
    </tr>
  );
}

function ExpandedPane({ event }: { event: DowntimeEvent }) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 600);
    return () => clearTimeout(t);
  }, [event.id]);
  if (loading) return <ExpandSkeleton />;
  return <PriorContext event={event} />;
}

function ExpandSkeleton() {
  return (
    <div className="p-5 border-t border-border space-y-4 animate-in fade-in duration-200">
      <Skeleton className="h-3 w-64" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-md border border-border p-4 space-y-3">
          <Skeleton className="h-3 w-40" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="grid grid-cols-12 gap-3 items-center">
              <div className="col-span-3 space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-2 w-16" />
              </div>
              <div className="col-span-7 flex items-end gap-0.5 h-10">
                {Array.from({ length: 6 }).map((_, j) => (
                  <Skeleton key={j} className="flex-1" style={{ height: `${30 + ((j * 13) % 60)}%` }} />
                ))}
              </div>
              <div className="col-span-2 space-y-1 flex flex-col items-end">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-2 w-10" />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-md border border-border p-4 space-y-3">
          <Skeleton className="h-3 w-28" />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-2 w-32" />
              </div>
              <Skeleton className="h-3 w-6" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}



/** Drill-down: prior production run + machine parameters at the time of the stop */
function PriorContext({ event }: { event: DowntimeEvent }) {
  const m = machineById(event.machineId);
  if (!m) return null;
  const start = +new Date(event.startTime);

  // Synthesise a 6-tick parameter trend culminating in the stop
  const trend = (m.parameters.length ? m.parameters : [
    { name: "Speed", value: "82", unit: "/min", spec: "85-95", ok: false },
    { name: "Temp", value: "48", unit: "°C", spec: "45-50", ok: true },
  ]).map((p) => {
    const baseStr = String(p.value).replace(/[^\d.\-]/g, "");
    const base = parseFloat(baseStr) || 50;
    const drift = p.ok ? 0.04 : 0.18;
    const series = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      const v = base * (1 - drift * t) + (Math.sin(i + base) * base * 0.02);
      return { t, v: +v.toFixed(2) };
    });
    const min = Math.min(...series.map((s) => s.v));
    const max = Math.max(...series.map((s) => s.v));
    return { ...p, series, min, max };
  });

  // Recent rejections on this machine before the stop
  const priorRej = REJECTION_EVENTS
    .filter((r) => r.machineId === m.id && +new Date(r.time) <= start)
    .slice(0, 4);

  return (
    <div className="p-5 border-t border-border space-y-4">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">
        <Activity className="size-3.5" /> Pre-stop context · last 30 min on {m.name}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Parameter variation */}
        <Card className="lg:col-span-2 bg-background">
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">Parameter variation leading to stop</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {trend.length === 0 && <div className="text-xs text-muted-foreground">No parameter logging configured for this machine.</div>}
            {trend.map((p) => (
              <div key={p.name} className="grid grid-cols-12 gap-3 items-center">
                <div className="col-span-3">
                  <div className="text-sm font-medium">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground mono">spec {p.spec} {p.unit}</div>
                </div>
                <div className="col-span-7 h-10 flex items-end gap-0.5">
                  {p.series.map((s, i) => {
                    const range = Math.max(p.max - p.min, 0.0001);
                    const h = 10 + ((s.v - p.min) / range) * 90;
                    return (
                      <div
                        key={i}
                        className={`flex-1 rounded-sm ${p.ok ? "bg-status-running/60" : "bg-status-warning/70"}`}
                        style={{ height: `${h}%` }}
                        title={`${s.v}${p.unit}`}
                      />
                    );
                  })}
                  <div className="ml-1 size-2 rounded-full bg-status-down animate-pulse" title="Stop" />
                </div>
                <div className="col-span-2 text-right">
                  <div className={`mono text-sm font-semibold ${p.ok ? "" : "text-status-warning"}`}>{p.value}{p.unit}</div>
                  <div className="text-[10px] text-muted-foreground">{p.ok ? "in spec" : "drift"}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Prior rejections */}
        <Card className="bg-background">
          <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">Prior rejections</CardTitle></CardHeader>
          <CardContent>
            {priorRej.length === 0 && <div className="text-xs text-muted-foreground">None on this machine before stop.</div>}
            <div className="space-y-2">
              {priorRej.map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs border-b border-border/50 pb-1.5 last:border-0">
                  <div>
                    <div className="font-medium">{r.reason}</div>
                    <div className="text-[10px] text-muted-foreground">{r.stage} · {fmtTime(r.time)}</div>
                  </div>
                  <div className="num font-semibold text-status-down">{r.qty}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {trend.some((p) => !p.ok) && (
        <div className="flex items-start gap-2 rounded-md border border-status-warning/40 bg-status-warning/10 p-3">
          <AlertTriangle className="size-4 text-status-warning shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-medium text-status-warning">Likely root cause</div>
            <div className="text-muted-foreground mt-0.5">
              Parameter drift on <span className="text-foreground font-medium">{trend.filter((p) => !p.ok).map((p) => p.name).join(", ")}</span> in the
              minutes preceding the event suggests a process-induced stop. Confirm in reason code.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
