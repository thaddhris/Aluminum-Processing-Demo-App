import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Button as SDKButton } from "@faclon-labs/design-sdk/Button";
import { DatePicker as SDKDatePicker } from "@faclon-labs/design-sdk/DatePicker";
import { Card as SDKCard } from "@faclon-labs/design-sdk/Card";
import { Badge as SDKBadge } from "@faclon-labs/design-sdk/Badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComp } from "@/components/ui/calendar";
import { StatusPill } from "@/components/StatusPill";
import { PLANTS, LINES, PLAN, BPRS, MACHINES, lineById, bprNoOf } from "@/lib/mock-data";
import type { PlanItem, BPR, BPRStep } from "@/lib/mock-data";
import { Calendar, Clock, Factory, Plus, ChevronRight, CircleCheck, CircleAlert, PlayCircle, XCircle, CheckCircle2, Hourglass, Hash, Boxes, Target, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageSkeleton, useInitialLoad } from "@/components/PageSkeleton";
import { AIRecommendations } from "@/components/AIRecommendations";
import { z } from "zod";

const planningSearch = z.object({ plant: z.string().optional(), line: z.string().optional() });

export const Route = createFileRoute("/planning")({
  head: () => ({ meta: [{ title: "Production Planning — FMCG MES" }] }),
  validateSearch: planningSearch,
  component: PlanningPage,
});

const PRODUCT_THEME: Record<string, { ring: string; bg: string; chip: string; text: string }> = {
  "Soap":          { ring: "ring-[oklch(0.72_0.14_200)]/40", bg: "bg-[oklch(0.72_0.14_200)]/5",  chip: "bg-[oklch(0.72_0.14_200)]/15 text-[oklch(0.78_0.14_200)] border-[oklch(0.72_0.14_200)]/30", text: "text-[oklch(0.78_0.14_200)]" },
  "Beverages":     { ring: "ring-[oklch(0.7_0.18_25)]/40",  bg: "bg-[oklch(0.7_0.18_25)]/5",   chip: "bg-[oklch(0.7_0.18_25)]/15 text-[oklch(0.78_0.18_25)] border-[oklch(0.7_0.18_25)]/30",  text: "text-[oklch(0.78_0.18_25)]" },
  "Cookies":       { ring: "ring-[oklch(0.72_0.14_70)]/40",  bg: "bg-[oklch(0.72_0.14_70)]/5",  chip: "bg-[oklch(0.72_0.14_70)]/15 text-[oklch(0.82_0.14_70)] border-[oklch(0.72_0.14_70)]/30",  text: "text-[oklch(0.82_0.14_70)]" },
  "Masala":        { ring: "ring-[oklch(0.65_0.2_30)]/40",   bg: "bg-[oklch(0.65_0.2_30)]/5",   chip: "bg-[oklch(0.65_0.2_30)]/15 text-[oklch(0.78_0.2_30)] border-[oklch(0.65_0.2_30)]/30",   text: "text-[oklch(0.78_0.2_30)]" },
  "Packet Juices": { ring: "ring-[oklch(0.75_0.18_140)]/40", bg: "bg-[oklch(0.75_0.18_140)]/5", chip: "bg-[oklch(0.75_0.18_140)]/15 text-[oklch(0.8_0.18_140)] border-[oklch(0.75_0.18_140)]/30", text: "text-[oklch(0.8_0.18_140)]" },
};
const themeFor = (p: string) => PRODUCT_THEME[p] ?? { ring: "ring-border", bg: "bg-card", chip: "bg-muted text-foreground border-border", text: "text-foreground" };

const COLUMNS: { key: PlanItem["status"] | "active+delayed"; label: string; icon: React.ReactNode; tone: string; match: (p: PlanItem) => boolean }[] = [
  { key: "active+delayed", label: "Active",    icon: <PlayCircle className="size-5" />,   tone: "text-status-running", match: (p) => p.status === "active" || p.status === "delayed" },
  { key: "scheduled",      label: "Upcoming",  icon: <Hourglass className="size-5" />,    tone: "text-status-warning", match: (p) => p.status === "scheduled" },
  { key: "aborted",        label: "Aborted",   icon: <XCircle className="size-5" />,      tone: "text-status-down",    match: (p) => p.status === "aborted" },
  { key: "completed",      label: "Completed", icon: <CheckCircle2 className="size-5" />, tone: "text-primary",         match: (p) => p.status === "completed" },
];

function fmt(t?: string) {
  if (!t) return "—";
  const d = new Date(t);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${String(d.getUTCDate()).padStart(2, "0")} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function endOfMonth(d: Date)   { return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999); }
function fmtMonth(d: Date)     { return d.toLocaleDateString(undefined, { month: "short", year: "numeric" }); }

function PlanningPage() {
  const loading = useInitialLoad(500);

  const search = Route.useSearch();
  const [plantId, setPlantId] = useState(
    search.plant && PLANTS.some((p) => p.id === search.plant) ? search.plant : PLANTS[0].id,
  );
  const [lineId, setLineId] = useState<string>(
    search.line && LINES.some((l) => l.id === search.line && l.plantId === plantId) ? search.line : "all",
  );
  const [month, setMonth] = useState<Date>(startOfMonth(new Date()));
  const [openId, setOpenId] = useState<string | null>(null);

  const plantLines = useMemo(() => LINES.filter((l) => l.plantId === plantId), [plantId]);

  const filtered = useMemo(() => {
    const from = startOfMonth(month).getTime();
    const to = endOfMonth(month).getTime();
    return PLAN.filter((p) => {
      const line = lineById(p.lineId);
      if (!line || line.plantId !== plantId) return false;
      if (lineId !== "all" && p.lineId !== lineId) return false;
      const t = new Date(p.scheduleStart).getTime();
      return t >= from && t <= to;
    });
  }, [plantId, lineId, month]);

  const openPlan = openId ? PLAN.find((p) => p.id === openId) ?? null : null;

  if (loading) return <PageSkeleton kpis={0} rows={6} />;


  return (
    <div className="p-6 space-y-5">
      {/* Header + filters */}
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Data Logger</div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Production Planning</h1>
        </div>
        <SDKButton
          variant="Primary"
          color="Primary"
          size="Medium"
          label="Add Order"
          leadingIcon={<Plus className="size-4" />}
        />
      </div>

      <Card className="bg-card border-border">
        <CardContent className="py-3 flex flex-wrap items-end gap-3">
          <Filter label="Plant">
            <Select value={plantId} onValueChange={(v) => { setPlantId(v); setLineId("all"); }}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PLANTS.map((p) => {
                  const prod = LINES.find((l) => l.plantId === p.id)?.product ?? "—";
                  return <SelectItem key={p.id} value={p.id}>{p.name} · {prod}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </Filter>
          <Filter label="Line">
            <Select value={lineId} onValueChange={setLineId}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Lines</SelectItem>
                {plantLines.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Filter>
          <Filter label="Month">
            <div className="w-44 plant-select-compact">
              <SDKDatePicker
                mode="single"
                label=""
                value={month}
                onChange={(d) => d && setMonth(startOfMonth(d))}
                placeholder={fmtMonth(month)}
              />
            </div>
          </Filter>
          <div className="flex-1" />
          <div className="text-xs text-muted-foreground flex items-center gap-2">
            <Factory className="size-3.5" /> {plantLines.length} line{plantLines.length !== 1 ? "s" : ""} · {filtered.length} plans
          </div>
        </CardContent>
      </Card>

      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {COLUMNS.map((c) => {
          const n = filtered.filter(c.match).length;
          return (
            <Card key={c.key} className="bg-card border-border">
              <CardContent className="py-4 flex items-center gap-3">
                <div className={`size-10 rounded-lg bg-muted/40 flex items-center justify-center ${c.tone}`}>{c.icon}</div>
                <div>
                  <div className="num text-2xl font-semibold leading-none">{n}</div>
                  <div className="text-xs text-muted-foreground mt-1">{c.label} Plans</div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* AI Recommendations — only when a specific line is picked */}
      <AIRecommendations
        kind="planning"
        plantId={plantId}
        lineId={lineId !== "all" ? lineId : undefined}
      />

      {/* Kanban — premium ClickUp-inspired board (SDK primitives + tokens only) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {COLUMNS.map((col) => {
          const items = filtered.filter(col.match);
          const badgeColor: "Positive" | "Notice" | "Negative" | "Information" =
            col.key === "active+delayed" ? "Information" :
            col.key === "scheduled"      ? "Notice"      :
            col.key === "aborted"        ? "Negative"    :
                                            "Positive";
          const accentToken =
            badgeColor === "Positive"    ? "var(--background-positive-default, #16a34a)" :
            badgeColor === "Notice"      ? "var(--background-notice-default,   #f59e0b)" :
            badgeColor === "Negative"    ? "var(--background-negative-default, #ef4444)" :
                                           "var(--background-information-default, #2563eb)";
          return (
            <div key={col.key} className="flex flex-col gap-3 min-h-[440px]">
              {/* Column header strip */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-gray-muted, #e5e7eb)" }}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="block h-5 w-1 rounded-full shrink-0" style={{ background: accentToken }} />
                  <SDKBadge
                    color={badgeColor}
                    emphasis="Subtle"
                    size="Medium"
                    leadingIcon={col.icon}
                    label={col.label.toUpperCase()}
                  />
                  <span className="num text-[12px] font-semibold text-muted-foreground tabular-nums">{items.length}</span>
                </div>
              </div>
              <div className="space-y-2.5 flex-1">
                {items.length === 0 && (
                  <div
                    className="text-[11px] text-muted-foreground/60 text-center py-12 rounded-lg border border-dashed bg-card"
                    style={{ borderColor: "var(--border-gray-muted, #e5e7eb)" }}
                  >
                    No plans
                  </div>
                )}
                {items.map((p) => (
                  <PlanCard
                    key={p.id}
                    plan={p}
                    accentColor={accentToken}
                    onClick={() => setOpenId(p.id)}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={!!openPlan} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-w-[min(1100px,95vw)] p-0 gap-0 overflow-hidden">
          {openPlan && <PlanDetail plan={openPlan} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function PlanCard({
  plan, onClick, accentColor,
}: {
  plan: PlanItem;
  onClick: () => void;
  accentColor: string;
}) {
  const line = lineById(plan.lineId);
  const product = line?.product ?? "";
  const pct = plan.targetQty ? Math.min(100, Math.round((plan.actualQty / plan.targetQty) * 100)) : 0;
  const rejPct = plan.actualQty ? Math.min(100 - pct, Math.round((plan.rejectedQty / plan.targetQty) * 100)) : 0;
  const isLive = plan.status === "active" || plan.status === "delayed";
  const showProgress = isLive || plan.status === "completed" || plan.status === "aborted";
  const lineInitial = line?.name ? line.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() : "—";

  return (
    <SDKCard
      elevation="LowRaised"
      isHoverable
      padding="spacing.0"
      onClick={onClick}
      role="button"
      tabIndex={0}
      className="cursor-pointer overflow-hidden"
    >
      {/* Status accent edge */}
      <div className="flex w-full">
        <span className="block w-1 shrink-0 self-stretch" style={{ background: accentColor }} />
        <div className="flex flex-col gap-2.5 p-3 flex-1 min-w-0">
          {/* Title — BPR No prominent */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground inline-flex items-center gap-1">
                <Hash className="size-3" /> BPR No.
              </div>
              <div className="font-semibold mono text-[15px] leading-tight mt-0.5 truncate text-foreground tabular-nums">
                {bprNoOf(plan)}
              </div>
            </div>
            {product && (
              <SDKBadge color="Neutral" emphasis="Subtle" size="Small" label={product.toUpperCase()} />
            )}
          </div>

          {/* SKU */}
          <div className="rounded-md px-2 py-1.5" style={{ background: "var(--background-gray-default, #f6f6f6)" }}>
            <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground inline-flex items-center gap-1">
              <Boxes className="size-3" /> SKU
            </div>
            <div className="text-[13px] font-medium leading-tight mt-0.5 line-clamp-1 text-foreground">{plan.skuName}</div>
            <div className="mono text-[11px] text-muted-foreground mt-0.5">
              {plan.sku}{plan.mould ? ` · ${plan.mould}` : ""}
            </div>
          </div>

          {/* Line avatar + line name */}
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center justify-center size-6 rounded-full text-[10px] font-bold shrink-0 tabular-nums"
              style={{ background: accentColor, color: "#fff" }}
            >
              {lineInitial}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground leading-none">Line</div>
              <div className="text-[12px] font-medium text-foreground truncate">{line?.name ?? "—"}</div>
            </div>
          </div>

          {/* Schedule + target metadata */}
          <div className="space-y-1 text-[11px]">
            <MetaRow icon={<Calendar className="size-3.5" />} label="Sched. Start" value={fmt(plan.scheduleStart)} mono />
            {isLive && plan.estCompletion && (
              <MetaRow icon={<Timer className="size-3.5" />} label="Est. End" value={fmt(plan.estCompletion)} mono />
            )}
            <MetaRow icon={<Target className="size-3.5" />} label="Target" value={`${plan.targetQty.toLocaleString()} units`} mono />
          </div>

          {/* Progress footer */}
          {showProgress && (
            <div className="pt-1.5 border-t" style={{ borderColor: "var(--border-gray-muted, #e5e7eb)" }}>
              <div className="flex items-baseline justify-between mb-1.5 mt-1.5">
                <div>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Progress</span>
                  <span className="ml-1.5 num text-[14px] font-bold text-foreground tabular-nums">{pct}%</span>
                </div>
                <span className="num text-[10px] text-muted-foreground tabular-nums">
                  {plan.actualQty.toLocaleString()}<span className="opacity-60"> / {plan.targetQty.toLocaleString()}</span>
                </span>
              </div>
              <div
                className="h-2 w-full rounded-full overflow-hidden flex"
                style={{ background: "var(--background-gray-default, #f6f6f6)" }}
              >
                <div style={{ width: `${Math.max(0, pct - rejPct)}%`, background: "var(--background-positive-default, #16a34a)" }} />
                <div style={{ width: `${rejPct}%`, background: "var(--background-negative-default, #ef4444)" }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </SDKCard>
  );
}

function MetaRow({ icon, label, value, mono }: { icon: React.ReactNode; label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-muted-foreground/80">{icon}</span>
      <span className="text-muted-foreground">{label}:</span>
      <span className={cn("text-foreground", mono && "mono")}>{value}</span>
    </div>
  );
}

function Row({ icon, k, v, mono }: { icon: React.ReactNode; k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex items-center gap-1.5 text-muted-foreground">
      <span className="opacity-70">{icon}</span>
      <span className="text-foreground/80">{k}:</span>
      <span className={`text-foreground ${mono ? "mono" : ""}`}>{v}</span>
    </div>
  );
}

function PlanDetail({ plan }: { plan: PlanItem }) {
  const line = lineById(plan.lineId);
  const t = themeFor(line?.product ?? "");
  const bpr = BPRS.find((b) => b.lineId === plan.lineId);
  const machines = MACHINES.filter((m) => m.lineId === plan.lineId);

  return (
    <div className="flex flex-col max-h-[88vh]">
      {/* Header */}
      <div className={`px-5 py-3.5 border-b border-border ${t.bg} flex items-center justify-between gap-3`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight">Plan Details</h2>
            <Badge variant="outline" className={`${t.chip} text-[10px] uppercase tracking-wider`}>{line?.product}</Badge>
            <Badge variant="outline" className="uppercase text-[10px] tracking-wider">{plan.status}</Badge>
          </div>
          <div className="mt-0.5 mono text-xs text-muted-foreground">
            {bprNoOf(plan)} · {line?.name} · {plan.skuName}
          </div>
        </div>
      </div>

      {/* Body: left performance · right tabs */}
      <div className="grid grid-cols-1 md:grid-cols-[340px_1fr] flex-1 min-h-0">
        {/* LEFT — Performance + plan data */}
        <aside className="border-r border-border bg-muted/10 overflow-y-auto p-5 space-y-5">
          <Section title="Plan Performance">
            <div className="grid grid-cols-2 gap-3">
              <Donut label="OEE"     value={plan.oee}          accent="text-primary" />
              <Donut label="Avail."  value={plan.availability} accent="text-status-running" />
              <Donut label="Perf."   value={plan.performance}  accent="text-status-warning" />
              <Donut label="Quality" value={plan.quality}      accent="text-accent" />
            </div>
          </Section>

          <Section title="Production">
            <Stat k="Target Qty"       v={plan.targetQty.toLocaleString()}   accent={t.text} />
            <Stat k="Actual Qty"       v={plan.actualQty.toLocaleString()} />
            <Stat k="Rejected Qty"     v={plan.rejectedQty.toLocaleString()} accent="text-status-down" />
            <Stat k="Cycle Time"       v={`${plan.cycleTime} sec`} />
            <Stat k="Ideal Cycle Time" v={`${plan.idealCycleTime} sec`} />
          </Section>

          <Section title="Time">
            <Stat k="Sched. Start"     v={fmt(plan.scheduleStart)} />
            <Stat k="Actual Start"     v={plan.actualStart ? fmt(plan.actualStart) : "—"} />
            <Stat k="Available Hours"  v={`${plan.availableHours.toFixed(1)} hrs`} accent={t.text} />
            <Stat k="Production Hours" v={`${plan.productionHours.toFixed(1)} hrs`} />
            <Stat k="Downtime"         v={`${plan.downtime.toFixed(1)} hrs`} accent="text-status-down" />
          </Section>

          <Section title="Energy">
            <Stat k="Energy / Ton" v={`${plan.energyPerTon} kWh`} accent={t.text} />
          </Section>
        </aside>

        {/* RIGHT — Tabs */}
        <div className="overflow-y-auto p-5">
          <Tabs defaultValue="flow" className="w-full">
            <TabsList className="grid grid-cols-3 w-full max-w-xl">
              <TabsTrigger value="flow"><Factory className="size-4 mr-1.5" /> Line & Machine Flow</TabsTrigger>
              <TabsTrigger value="timeline"><Timer className="size-4 mr-1.5" /> Timeline</TabsTrigger>
              <TabsTrigger value="bpr"><ChevronRight className="size-4 mr-1.5" /> BPR Steps</TabsTrigger>
            </TabsList>

            <TabsContent value="flow" className="space-y-4 pt-4">
              <Section title={`Line Flow · ${line?.name ?? ""}`}>
                <div className="rounded-md border border-border bg-gradient-to-b from-card to-muted/20 p-4 overflow-x-auto">
                  <div className="flex items-stretch gap-0 min-w-max">
                    {machines.map((m, i) => (
                      <div key={m.id} className="flex items-stretch shrink-0">
                        <div
                          className="w-40 rounded-md border border-border bg-card p-2.5 shadow-sm hover:border-primary/50 transition animate-fade-in"
                          style={{ animationDelay: `${i * 80}ms` }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Step {i + 1}</div>
                            {m.ccp && <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[9px] px-1 h-4">CCP</Badge>}
                          </div>
                          <div className="text-xs font-semibold leading-tight mt-1 line-clamp-2">{m.name}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">{m.type}</div>
                          <div className="mt-2 flex items-center justify-between">
                            <StatusPill status={m.status} />
                            <span className="mono text-[10px] text-muted-foreground">{Math.round(m.oee * 100)}%</span>
                          </div>
                        </div>
                        {i < machines.length - 1 && <FlowConnector />}
                      </div>
                    ))}
                  </div>
                </div>
              </Section>

              <Section title="Machine Snapshot">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {machines.map((m) => (
                    <div key={m.id} className="rounded-md border border-border bg-card p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium truncate">{m.name}</div>
                        <StatusPill status={m.status} />
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                        <div>
                          <div className="mono text-sm">{Math.round(m.oee * 100)}%</div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">OEE</div>
                        </div>
                        <div>
                          <div className="mono text-sm">{Math.round(m.availability * 100)}%</div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Avail.</div>
                        </div>
                        <div>
                          <div className="mono text-sm">{Math.round(m.quality * 100)}%</div>
                          <div className="text-[9px] uppercase tracking-wider text-muted-foreground">Quality</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            </TabsContent>

            <TabsContent value="timeline" className="space-y-4 pt-4">
              <PlanTimeline plan={plan} />
            </TabsContent>

            <TabsContent value="bpr" className="space-y-4 pt-4">
              {bpr ? (
                <BPRStepsForm bpr={bpr} />
              ) : (
                <div className="text-sm text-muted-foreground italic">No active BPR for this line.</div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground mb-2 pb-1 border-b border-border">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Stat({ k, v, accent }: { k: string; v: string; accent?: string }) {
  return (
    <div className="flex items-center justify-between text-sm py-1.5">
      <span className="text-muted-foreground">{k}</span>
      <span className={`mono font-semibold ${accent ?? "text-foreground"}`}>{v}</span>
    </div>
  );
}

function FormField({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">{label}</div>
      <div className={`h-9 px-2.5 rounded border border-border bg-background flex items-center text-sm font-medium ${accent ?? "text-foreground"}`}>
        {value}
      </div>
    </div>
  );
}

function Donut({ label, value, accent }: { label: string; value: number; accent: string }) {
  const pct = Math.round(value * 100);
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <div className="rounded-md border border-border bg-card p-3 flex flex-col items-center gap-1.5">
      <div className="relative size-20">
        <svg viewBox="0 0 80 80" className="-rotate-90 size-20">
          <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="text-muted/30" />
          <circle
            cx="40" cy="40" r={r}
            fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round"
            strokeDasharray={`${dash} ${c - dash}`}
            className={`donut-ring ${accent}`}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className={`mono text-base font-bold leading-none ${accent}`}>{pct}%</div>
        </div>
      </div>
      <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</span>
    </div>
  );
}

function FlowConnector() {
  return (
    <div className="flex items-center shrink-0 self-center" aria-hidden>
      <svg width="36" height="14" viewBox="0 0 36 14" className="text-primary">
        <line x1="0" y1="7" x2="30" y2="7" stroke="currentColor" strokeWidth="2" className="flow-line" />
        <polygon points="30,2 36,7 30,12" fill="currentColor" />
      </svg>
    </div>
  );
}

type StepState = BPRStep & { manualSigned?: boolean };

function BPRStepsForm({ bpr }: { bpr: BPR }) {
  const [steps, setSteps] = useState<StepState[]>(() =>
    bpr.steps.map((s) => ({ ...s, manualSigned: s.status === "ok" && !!s.signedBy })),
  );
  const [operator, setOperator] = useState(bpr.operator);
  const [supervisor, setSupervisor] = useState(bpr.supervisor);

  const toggleTick = (i: number) => {
    setSteps((prev) =>
      prev.map((s, idx) => {
        if (idx !== i) return s;
        if (s.status === "alert") return s; // alert stays alert
        const nowOk = s.status !== "ok";
        return {
          ...s,
          status: nowOk ? "ok" : "pending",
          signedBy: nowOk ? (s.signedBy ?? operator) : undefined,
          signedAt: nowOk ? (s.signedAt ?? new Date().toISOString()) : undefined,
          manualSigned: nowOk,
        };
      }),
    );
  };

  const sign = (i: number) => {
    setSteps((prev) =>
      prev.map((s, idx) =>
        idx === i
          ? {
              ...s,
              signedBy: operator || "Operator",
              signedAt: new Date().toISOString(),
              status: s.status === "alert" ? "alert" : "ok",
              manualSigned: true,
            }
          : s,
      ),
    );
  };

  const signedCount = steps.filter((s) => !!s.signedBy).length;
  const allSigned = signedCount === steps.length;

  return (
    <Section title={`BPR Step Register · CCP Sign-off  (${signedCount}/${steps.length})`}>
      <div className="rounded-t-md border border-border bg-muted/30 px-3 py-2 grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
        <div className="col-span-1">Tick</div>
        <div className="col-span-4">Process / Spec</div>
        <div className="col-span-2">Checked</div>
        <div className="col-span-3">Signed By</div>
        <div className="col-span-2 text-right">Action</div>
      </div>
      <div className="border-x border-b border-border rounded-b-md divide-y divide-border bg-card">
        {steps.map((s, i) => {
          const checked = s.status === "ok";
          const alert = s.status === "alert";
          return (
            <div key={s.step} className="grid grid-cols-12 gap-2 px-3 py-2.5 items-center hover:bg-muted/20 transition">
              <div className="col-span-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleTick(i)}
                  aria-label={`Tick step ${s.step}`}
                  className={cn(
                    "size-5 rounded border flex items-center justify-center shrink-0 transition cursor-pointer",
                    checked ? "bg-status-running border-status-running text-background"
                    : alert  ? "bg-status-down border-status-down text-background"
                    : "border-border bg-background hover:border-primary",
                  )}
                >
                  {checked && <CircleCheck className="size-3.5" />}
                  {alert && <CircleAlert className="size-3.5" />}
                </button>
                <span className="mono text-xs text-muted-foreground">{s.step}</span>
              </div>
              <div className="col-span-4 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium truncate">{s.process}</span>
                  {s.ccp && <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[9px] px-1 h-4">CCP</Badge>}
                </div>
                <div className="text-[11px] text-muted-foreground truncate">Spec: {s.spec}</div>
              </div>
              <div className="col-span-2 min-w-0">
                <div className="rounded border border-border bg-background px-2 py-1 text-xs text-foreground/90 truncate">
                  {s.checked}
                </div>
              </div>
              <div className="col-span-3 min-w-0">
                {s.signedBy ? (
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-status-running shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{s.signedBy}</div>
                      <div className="text-[10px] text-muted-foreground mono truncate">{s.signedAt ? fmt(s.signedAt) : ""}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-muted-foreground italic">Awaiting signature</div>
                )}
              </div>
              <div className="col-span-2 flex items-center justify-end gap-1.5">
                {s.signedBy ? (
                  <Badge variant="outline" className={alert
                    ? "bg-status-down/10 text-status-down border-status-down/30 text-[10px] uppercase"
                    : "bg-status-running/10 text-status-running border-status-running/30 text-[10px] uppercase"
                  }>
                    {alert ? "Alert" : "Signed"}
                  </Badge>
                ) : (
                  <Button size="sm" variant="outline" className="h-7 text-[11px] px-2" onClick={() => sign(i)}>
                    Sign
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 rounded-md border border-border bg-card p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Operator</div>
          <input
            value={operator}
            onChange={(e) => setOperator(e.target.value)}
            className="h-9 w-full px-2.5 rounded border border-border bg-background text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Supervisor</div>
          <input
            value={supervisor}
            onChange={(e) => setSupervisor(e.target.value)}
            className="h-9 w-full px-2.5 rounded border border-border bg-background text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <FormField label="BPR Status" value={allSigned ? "READY FOR RELEASE" : "IN PROGRESS"} accent={allSigned ? "text-status-running" : "text-status-warning"} />
      </div>
      <div className="flex items-center justify-end gap-2 mt-3">
        <Button variant="outline" size="sm">Save Draft</Button>
        <Button size="sm" disabled={!allSigned}>Submit for Release</Button>
      </div>
    </Section>
  );
}

function PlanTimeline({ plan }: { plan: PlanItem }) {
  // Build a stable hourly timeline from scheduleStart spanning planned duration.
  const start = new Date(plan.scheduleStart).getTime();
  const end = new Date(plan.endTime).getTime();
  const totalH = Math.max(1, Math.round((end - start) / 3_600_000));
  const hours = Math.min(totalH, 12);
  const idealPerHour = plan.targetQty / totalH;

  // Deterministic pseudo-random based on plan id
  const seed = plan.id.split("").reduce((s, c) => s + c.charCodeAt(0), 0);
  const rnd = (i: number) => {
    const x = Math.sin(seed + i * 9.13) * 10000;
    return x - Math.floor(x);
  };

  const series = Array.from({ length: hours }, (_, i) => {
    const r = rnd(i);
    const downMin = i === Math.floor(hours / 2) ? 18 : Math.round(r * 14);
    const runMin = 60 - downMin;
    const produced = Math.round((runMin / 60) * idealPerHour * (0.85 + r * 0.2));
    const rejected = Math.round(produced * (0.005 + r * 0.02));
    return { hour: i, runMin, downMin, produced, rejected };
  });

  const maxProd = Math.max(...series.map((s) => s.produced), 1);
  const totalDown = series.reduce((s, x) => s + x.downMin, 0);
  const totalProduced = series.reduce((s, x) => s + x.produced, 0);

  return (
    <div className="space-y-4">
      <Section title="Production Timeline · Units / Hour">
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex items-end justify-between text-[10px] text-muted-foreground mb-2">
            <span>Total produced: <span className="text-foreground mono font-semibold">{totalProduced.toLocaleString()}</span></span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-status-running inline-block" /> Good</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-status-down inline-block" /> Rejected</span>
            </div>
          </div>
          <ChartScale max={maxProd} unit="u" height={160}>
            {series.map((s) => {
              const goodH = ((s.produced - s.rejected) / maxProd) * 100;
              const rejH = (s.rejected / maxProd) * 100;
              return (
                <div key={s.hour} className="flex-1 flex flex-col items-center justify-end gap-1 group h-full min-w-0">
                  <span className="text-[9px] mono text-foreground font-semibold">{s.produced}</span>
                  <div className="w-full flex flex-col justify-end h-full" title={`H${s.hour + 1}: ${s.produced} units (${s.rejected} rej)`}>
                    <div className="bg-status-down rounded-t-sm transition-all group-hover:opacity-80" style={{ height: `${rejH}%` }} />
                    <div className="bg-status-running transition-all group-hover:opacity-80" style={{ height: `${goodH}%` }} />
                  </div>
                  <span className="text-[9px] mono text-muted-foreground">H{s.hour + 1}</span>
                </div>
              );
            })}
          </ChartScale>
        </div>
      </Section>

      <Section title="Downtime Timeline · Minutes / Hour">
        <div className="rounded-md border border-border bg-card p-4">
          <div className="flex items-end justify-between text-[10px] text-muted-foreground mb-2">
            <span>Total downtime: <span className="text-status-down mono font-semibold">{totalDown} min</span></span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-status-running inline-block" /> Run</span>
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-status-down inline-block" /> Down</span>
            </div>
          </div>
          <ChartScale max={60} unit="m" height={128}>
            {series.map((s) => {
              const runH = (s.runMin / 60) * 100;
              const downH = (s.downMin / 60) * 100;
              return (
                <div key={s.hour} className="flex-1 flex flex-col items-center justify-end gap-1 group h-full min-w-0">
                  <span className="text-[9px] mono text-status-down font-semibold">{s.downMin}m</span>
                  <div className="w-full flex flex-col justify-end h-full" title={`H${s.hour + 1}: ${s.downMin} min down`}>
                    <div className="bg-status-down rounded-t-sm" style={{ height: `${downH}%` }} />
                    <div className="bg-status-running" style={{ height: `${runH}%` }} />
                  </div>
                  <span className="text-[9px] mono text-muted-foreground">H{s.hour + 1}</span>
                </div>
              );
            })}
          </ChartScale>
        </div>
      </Section>
    </div>
  );
}

function ChartScale({ max, unit, height, children }: { max: number; unit: string; height: number; children: React.ReactNode }) {
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const fmtVal = (v: number) =>
    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  return (
    <div className="flex gap-2" style={{ height }}>
      {/* Y axis */}
      <div className="relative w-10 shrink-0 text-[9px] mono text-muted-foreground">
        {ticks.map((t) => (
          <div key={t} className="absolute right-0 -translate-y-1/2 pr-1" style={{ top: `${(1 - t) * 100}%` }}>
            {fmtVal(max * t)}{unit}
          </div>
        ))}
      </div>
      {/* Plot area with gridlines */}
      <div className="relative flex-1 min-w-0">
        <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
          {ticks.map((t) => (
            <div key={t} className="border-t border-border/40" />
          ))}
        </div>
        <div className="relative flex items-stretch gap-1.5 h-full">{children}</div>
      </div>
    </div>
  );
}
