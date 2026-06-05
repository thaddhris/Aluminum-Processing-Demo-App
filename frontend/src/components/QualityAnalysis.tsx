import { useEffect, useMemo, useState } from "react";
import Highcharts from "highcharts";
import HighchartsReact from "highcharts-react-official";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { applyChartTheme } from "@/lib/chartTheme";
import { cn } from "@/lib/utils";
import { DateRangePicker, DEFAULT_RANGE, rangeLabel, type DateRange } from "@/components/DateRangePicker";

type Drawer = { open: boolean; title: string; rows: { time: string; ref: string; qty: string; reason: string; by: string }[] };

import { LINES as MD_LINES, MACHINES as MD_MACHINES, plantById } from "@/lib/mock-data";

const SLUG_TO_PID: Record<string, string> = {
  pune: "P1", indore: "P2", nashik: "P3", mumbai: "P4", bangalore: "P5",
};

const PLANTS = Object.entries(SLUG_TO_PID).map(([slug, pid]) => {
  const plant = plantById(pid);
  const product = MD_LINES.find((l) => l.plantId === pid)?.product ?? "";
  return { v: slug, l: `${plant?.name ?? slug} · ${product}` };
});

const LINES_BY_PLANT: Record<string, string[]> = Object.fromEntries(
  Object.entries(SLUG_TO_PID).map(([slug, pid]) => [
    slug,
    MD_LINES.filter((l) => l.plantId === pid).map((l) => l.name),
  ]),
);

const MACHINES_BY_PLANT: Record<string, string[]> = Object.fromEntries(
  Object.entries(SLUG_TO_PID).map(([slug, pid]) => {
    const lineIds = new Set(MD_LINES.filter((l) => l.plantId === pid).map((l) => l.id));
    const names = [...new Set(MD_MACHINES.filter((m) => lineIds.has(m.lineId)).map((m) => m.name))];
    return [slug, names];
  }),
);
// Slug keys map to real plant→product per mock-data.
const DEFECTS_BY_PLANT: Record<string, { name: string; y: number; color: string }[]> = {
  // Mumbai → Beverages
  pune: [
    { name: "Cap torque low", y: 132, color: "#a78bfa" },
    { name: "Under-fill", y: 88, color: "#f472b6" },
    { name: "Foam over-fill", y: 56, color: "#fb923c" },
    { name: "Label misplaced", y: 42, color: "#14b8a6" },
    { name: "Vision reject", y: 30, color: "#22c55e" },
    { name: "Date code", y: 18, color: "#0ea5e9" },
    { name: "Cracked bottle", y: 10, color: "#94a3b8" },
  ],
  // Indore → Cookies
  indore: [
    { name: "Broken (vision)", y: 151, color: "#a78bfa" },
    { name: "Under-weight", y: 51, color: "#f472b6" },
    { name: "Seal failure", y: 34, color: "#14b8a6" },
    { name: "Color variation", y: 24, color: "#22c55e" },
    { name: "Shape defect", y: 23, color: "#0ea5e9" },
    { name: "Burnt L*", y: 22, color: "#fb923c" },
    { name: "Date code", y: 12, color: "#94a3b8" },
  ],
  // Nashik → Soap
  nashik: [
    { name: "Bar weight drift", y: 148, color: "#a78bfa" },
    { name: "Soft bar", y: 92, color: "#f472b6" },
    { name: "Crack", y: 64, color: "#fb923c" },
    { name: "Stamp blur", y: 38, color: "#14b8a6" },
    { name: "Air voids", y: 28, color: "#22c55e" },
    { name: "Wrap failure", y: 18, color: "#0ea5e9" },
    { name: "Date code", y: 12, color: "#94a3b8" },
  ],
  // Pune → Masala
  mumbai: [
    { name: "Under-weight", y: 142, color: "#a78bfa" },
    { name: "O₂ high", y: 98, color: "#f472b6" },
    { name: "Seal failure", y: 64, color: "#fb923c" },
    { name: "MD reject", y: 38, color: "#14b8a6" },
    { name: "Color drift", y: 26, color: "#22c55e" },
    { name: "Particle size off", y: 18, color: "#0ea5e9" },
    { name: "Date code", y: 10, color: "#94a3b8" },
  ],
  // Bangalore → Packet Juices
  bangalore: [
    { name: "Leaker", y: 168, color: "#a78bfa" },
    { name: "Seal fail", y: 104, color: "#f472b6" },
    { name: "H₂O₂ over", y: 72, color: "#fb923c" },
    { name: "Fill under", y: 48, color: "#14b8a6" },
    { name: "Spoilage", y: 28, color: "#22c55e" },
    { name: "Carton crush", y: 18, color: "#0ea5e9" },
    { name: "Date code", y: 12, color: "#94a3b8" },
  ],
};

function zoneColor(value: number, metric: "fpy" | "reject" | "ccp" | "cpk"): string {
  if (metric === "fpy") return value < 93 ? "#ef4444" : value < 97 ? "#f59e0b" : "#10b981";
  if (metric === "reject") return value > 4 ? "#ef4444" : value > 2 ? "#f59e0b" : "#10b981";
  if (metric === "ccp") return value < 95 ? "#ef4444" : value < 100 ? "#f59e0b" : "#10b981";
  return value < 1.0 ? "#ef4444" : value < 1.33 ? "#f59e0b" : "#10b981";
}

export function QualityAnalysisTab({
  range, onRangeChange: _onRangeChange,
}: {
  range?: DateRange;
  onRangeChange?: (r: DateRange) => void;
} = {}) {
  void _onRangeChange;
  const effectiveRange = range ?? DEFAULT_RANGE;
  const [plant, setPlant] = useState("pune");
  const [line, setLine] = useState("Cookie Line 1");
  const [machine, setMachine] = useState("all");
  const [shopfloor, setShopfloor] = useState("all");
  const [batch, setBatch] = useState("all");
  const [productType, setProductType] = useState("all");
  const [periodicity, setPeriodicity] = useState("daily");
  const [drawer, setDrawer] = useState<Drawer>({ open: false, title: "", rows: [] });

  useEffect(() => { applyChartTheme(); }, []);
  useEffect(() => {
    const lines = LINES_BY_PLANT[plant] ?? [];
    if (!lines.includes(line)) setLine(lines[0] ?? "all");
    setMachine("all");
  }, [plant]); // eslint-disable-line

  const plantLabel = PLANTS.find((p) => p.v === plant)?.l ?? "All";
  const machines = MACHINES_BY_PLANT[plant] ?? [];
  const dateLabel = rangeLabel(effectiveRange);
  const breadcrumb = `${plantLabel} › ${line} › ${machine === "all" ? "All Machines" : machine} · ${batch === "all" ? "All Batches" : batch} · ${dateLabel} · ${periodicity}`;

  const openRejectionDrawer = (reason: string) => setDrawer({
    open: true, title: `Rejection · ${reason}`,
    rows: Array.from({ length: 6 }, (_, i) => ({
      time: `13 May 0${8 + i}:${String((i * 13) % 60).padStart(2, "0")}`,
      ref: `BPR-CK-${1043 + i}`,
      qty: `${4 + i * 3} units`,
      reason,
      by: ["QC: M. Iyer", "QC: P. Rao", "QC: A. Joshi"][i % 3],
    })),
  });
  const openBatchDrawer = (status: string) => setDrawer({
    open: true, title: `Batches · ${status}`,
    rows: Array.from({ length: 4 }, (_, i) => ({
      time: `1${i} May 14:00`,
      ref: `BPR-CK-${1040 + i}`,
      qty: `${4800 + i * 30} units`,
      reason: status === "Rejected" ? "FPY < 93%" : status === "In QC Hold" ? "L* drift exceeds tolerance" : "Released to FG",
      by: "QA Mgr · S. Bose",
    })),
  });
  const openCapaDrawer = (status: string) => setDrawer({
    open: true, title: `CAPA · ${status}`,
    rows: Array.from({ length: 4 }, (_, i) => ({
      time: `0${i + 5} May`,
      ref: `CAPA-${2310 + i}`,
      qty: `Age ${5 + i * 4}d`,
      reason: ["Tunnel Oven Z3 element drift", "Plodder vacuum stability", "Cap torque calibration", "Sieve mesh PM"][i],
      by: "Owner: R. Kumar",
    })),
  });

  // Show drill-down detail for narrower windows (<= ~7 days).
  const rangeDays = Math.max(
    1,
    Math.round((new Date(effectiveRange.end).getTime() - new Date(effectiveRange.start).getTime()) / 86_400_000),
  );
  const showDrilldown = machine !== "all" && rangeDays <= 7;

  return (
    <div className="space-y-4">
      {/* ROW 1 — Filter bar */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur -mx-6 px-6 py-3 border-b border-border space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          <FilterSelect value={plant} onChange={setPlant} label="Plant" options={PLANTS.map((p) => ({ v: p.v, l: p.l }))} />
          <FilterSelect value={shopfloor} onChange={setShopfloor} label="Shopfloor" options={[{ v: "all", l: "All" }, { v: "bakery", l: "Bakery Section" }, { v: "beverage", l: "Beverage Section" }]} />
          <FilterSelect value={line} onChange={setLine} label="Line" options={(LINES_BY_PLANT[plant] ?? []).map((l) => ({ v: l, l }))} />
          <FilterSelect value={machine} onChange={setMachine} label="Machine" options={[{ v: "all", l: "All Machines" }, ...machines.map((m) => ({ v: m, l: m }))]} />
          <FilterSelect value={batch} onChange={setBatch} label="Batch" options={[{ v: "all", l: "All Batches" }, { v: "BPR-CK-1043", l: "BPR-CK-1043" }, { v: "BPR-CK-1044", l: "BPR-CK-1044" }, { v: "BPR-CK-1045", l: "BPR-CK-1045" }]} />
          <FilterSelect value={productType} onChange={setProductType} label="Product Type" options={[{ v: "all", l: "All" }, { v: "primary", l: "Primary" }, { v: "secondary", l: "Secondary" }]} />
        </div>
        <div className="flex flex-wrap gap-2 items-center justify-end">
          <FilterSelect value={periodicity} onChange={setPeriodicity} label="Periodicity" options={[
            { v: "hourly", l: "Hourly" }, { v: "daily", l: "Daily" }, { v: "weekly", l: "Weekly" }, { v: "monthly", l: "Monthly" },
          ]} compact />
        </div>
        <div className="text-[10px] font-mono text-muted-foreground tracking-wider">{breadcrumb}</div>
      </div>

      {/* ROW 2 — Donut KPI gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <DonutKpi label="FPY · First-pass Yield" value={96} display="96%" arcPct={96} arcColor={zoneColor(96, "fpy")} delta={-1.8} sub={["Produced 8,340", "Good 8,023"]} />
        <DonutKpi label="Reject Rate" value={3.8} display="3.8%" arcPct={Math.min(3.8 * 12, 100)} arcColor={zoneColor(3.8, "reject")} delta={1.4} invertDelta sub={["Rejected 317 units", "this week"]} />
        <DonutKpi label="CCP Pass Rate" value={88} display="88%" arcPct={88} arcColor={zoneColor(88, "ccp")} delta={-6.0} sub={["7 of 8 CCPs passing", "Z3 oven failing"]} />
        <DonutKpi label="Avg Cpk" value={1.42} display="1.42" arcPct={(1.42 / 2.0) * 100} arcColor={zoneColor(1.42, "cpk")} delta={-0.05} unit="" sub={["6 measurements", "monitored"]} />
      </div>

      {/* Secondary counter strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <CounterCard label="Batches in QA Hold" value="2" sub="L1 wt audit · L5 incubation" tone="amber" />
        <CounterCard label="Open CAPA" value="12" sub="3 overdue · 9 open" tone="red" />
        <CounterCard label="Customer Complaints (7d)" value="4" sub="1 critical" tone="amber" />
        <CounterCard label="Allergen Pass Rate" value="100%" sub="Last 14 changeovers" tone="green" />
      </div>

      {/* Pareto (moved up) — Rejection + Defect side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        <Card className="lg:col-span-3"><CardContent className="pt-4"><ChartBox options={rejectionParetoOptions(openRejectionDrawer)} /></CardContent></Card>
        <Card className="lg:col-span-2"><CardContent className="pt-4"><ChartBox options={defectParetoOptions(plant, openRejectionDrawer)} /></CardContent></Card>
      </div>

      {/* Cpk by Measurement */}
      <Card><CardContent className="pt-4">
        <ChartBox options={cpkByMeasurementOptions()} />
        <div className="text-[11px] text-muted-foreground mt-2">
          <span className="text-[#10b981]">●</span> Capable ≥1.33 ·
          <span className="text-[#f59e0b]"> ●</span> Marginal 1.0–1.33 ·
          <span className="text-[#ef4444]"> ●</span> Not Capable &lt;1.0
        </div>
      </CardContent></Card>

      {/* Quality Trend */}
      <Card><CardContent className="pt-4"><ChartBox options={qualityTrendOptions()} /></CardContent></Card>

      {/* Stage Bifurcation + Defect Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        <Card className="lg:col-span-3"><CardContent className="pt-4"><ChartBox options={rejectionStageBifurcationOptions(openRejectionDrawer)} /></CardContent></Card>
        <Card className="lg:col-span-2"><CardContent className="pt-4"><ChartBox options={defectDistributionOptions(plant)} /></CardContent></Card>
      </div>

      {/* CCP Pass Rate by Machine */}
      <Card><CardContent className="pt-4"><ChartBox options={ccpPassRateOptions()} /></CardContent></Card>

      {/* ROW 8 — Production vs Rejection */}
      <Card><CardContent className="pt-4"><ChartBox options={prodVsRejOptions(machines)} /></CardContent></Card>

      {/* ROW 9 — Batch Disposition */}
      <Card><CardContent className="pt-4"><ChartBox options={batchDispositionOptions(openBatchDrawer)} /></CardContent></Card>

      {/* ROW 10 — CAPA Status + Ageing */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card><CardContent className="pt-4"><ChartBox options={capaStatusOptions(openCapaDrawer)} /></CardContent></Card>
        <Card><CardContent className="pt-4"><ChartBox options={capaAgeingOptions()} /></CardContent></Card>
      </div>

      {/* ROW 11 — Comparison Grid */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Comparison Grid · {machine === "all" ? line : "Machine breakdown"}</CardTitle></CardHeader>
        <CardContent><QualityComparisonGrid machines={machines} onMachine={setMachine} /></CardContent>
      </Card>

      {/* ROW 12 — Drilldown */}
      {showDrilldown && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Rejection Event Drill-down · {machine}</CardTitle></CardHeader>
          <CardContent className="pt-2"><ChartBox options={rejectionDrilldownOptions(machine)} /></CardContent>
          <div className="px-6 pb-4 text-[11px] text-muted-foreground">
            <span className="text-[#ef4444]">●</span> Rejection events ·
            <span className="text-[#f59e0b]"> ●</span> CCP failures ·
            <span className="text-[#0ea5e9]"> ●</span> Downtime · spec band shaded
          </div>
        </Card>
      )}

      <Sheet open={drawer.open} onOpenChange={(o) => setDrawer((d) => ({ ...d, open: o }))}>
        <SheetContent className="w-[480px] sm:max-w-[520px] overflow-y-auto">
          <SheetHeader><SheetTitle>{drawer.title}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-2">
            {drawer.rows.map((r, i) => (
              <div key={i} className="rounded-md border border-border bg-card p-3 text-xs">
                <div className="flex items-center justify-between"><span className="font-mono text-muted-foreground">{r.time}</span><span className="font-mono text-foreground">{r.qty}</span></div>
                <div className="font-medium mt-1 font-mono text-primary">{r.ref}</div>
                <div className="text-muted-foreground mt-0.5">{r.reason}</div>
                <div className="text-[10px] text-muted-foreground mt-1">{r.by}</div>
              </div>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ─── Helpers ─── */

function FilterSelect({ value, onChange, label, options, compact }: { value: string; onChange: (v: string) => void; label: string; options: { v: string; l: string }[]; compact?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-0.5", compact && "min-w-[140px]")}>
      <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent>{options.map((o) => <SelectItem key={o.v} value={o.v} className="text-xs">{o.l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function ChartBox({ options }: { options: Highcharts.Options }) {
  return <HighchartsReact highcharts={Highcharts} options={options} />;
}

function DonutKpi({ label, display, arcPct, arcColor, delta, sub, invertDelta }: { label: string; value: number; display: string; arcPct: number; arcColor: string; delta: number; sub: string[]; invertDelta?: boolean; unit?: string }) {
  const opts: Highcharts.Options = useMemo(() => ({
    chart: { type: "pie", height: 200, backgroundColor: "transparent", margin: [0, 0, 0, 0] },
    title: { text: undefined },
    tooltip: { enabled: false },
    plotOptions: { pie: { innerSize: "82%", startAngle: 0, endAngle: 360, borderWidth: 0, dataLabels: { enabled: false }, enableMouseTracking: false } },
    series: [{
      type: "pie", name: label,
      data: [{ y: arcPct, color: arcColor }, { y: Math.max(0, 100 - arcPct), color: "rgba(148,163,184,0.15)" }],
    }],
  }), [arcPct, arcColor, label]);
  const positive = invertDelta ? delta < 0 : delta >= 0;
  return (
    <Card className="relative overflow-hidden">
      <CardContent className="pt-4 pb-4">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</div>
        <div className="relative">
          <ChartBox options={opts} />
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="text-3xl font-bold tabular-nums" style={{ color: arcColor }}>{display}</div>
          </div>
        </div>
        <div className={cn("text-xs font-medium mt-2 flex items-center gap-1", positive ? "text-emerald-600" : "text-red-500")}>
          <span>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(invertDelta || Math.abs(delta) >= 1 ? 1 : 2)}{label.includes("Cpk") ? "" : "%"}</span>
          <span className="text-muted-foreground font-normal">vs Previous Week</span>
        </div>
        <div className="mt-2 space-y-0.5">
          {sub.map((s, i) => <div key={i} className="text-[10px] font-mono text-muted-foreground">{s}</div>)}
        </div>
      </CardContent>
    </Card>
  );
}

function CounterCard({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: "green" | "amber" | "red" }) {
  const color = tone === "green" ? "text-emerald-600" : tone === "amber" ? "text-amber-600" : "text-red-500";
  return (
    <Card><CardContent className="pt-4 pb-4">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</div>
      <div className={cn("text-2xl font-bold tabular-nums mt-1", color)}>{value}</div>
      <div className="text-[10px] text-muted-foreground mt-1">{sub}</div>
    </CardContent></Card>
  );
}

function QualityComparisonGrid({ machines, onMachine }: { machines: string[]; onMachine: (m: string) => void }) {
  const rows = [
    { name: machines[0], fpy: 99.7, rej: 0.3, ccp: 100, cpk: null, capa: 0, cmp: 0 },
    { name: machines[1], fpy: 99.4, rej: 0.6, ccp: null, cpk: 1.45, capa: 1, cmp: 0 },
    { name: machines[2], fpy: 92.1, rej: 7.9, ccp: 88, cpk: 1.21, capa: 4, cmp: 1 },
    { name: machines[3], fpy: 99.0, rej: 1.0, ccp: 95, cpk: 1.58, capa: 0, cmp: 0 },
    { name: machines[4], fpy: 98.5, rej: 1.5, ccp: 98, cpk: 1.67, capa: 1, cmp: 1 },
    { name: machines[5], fpy: 97.8, rej: 2.2, ccp: 99, cpk: 1.42, capa: 0, cmp: 0 },
  ].filter((r) => r.name);

  const heatStyle = (color: string) => `bg-[${color}]/15 text-[${color}]`;
  const cellClass = (color: string) => {
    if (color === "#10b981") return "bg-emerald-500/15 text-emerald-600";
    if (color === "#f59e0b") return "bg-amber-500/15 text-amber-600";
    return "bg-red-500/15 text-red-600";
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
          {["Machine", "FPY", "Reject %", "CCP Pass %", "Cpk", "Open CAPA", "Complaints"].map((h) => <th key={h} className="py-2 px-3">{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-border hover:bg-muted/40 cursor-pointer" onClick={() => onMachine(r.name)}>
              <td className="py-2 px-3 font-medium">{r.name}</td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs font-medium", cellClass(zoneColor(r.fpy, "fpy")))}>{r.fpy}%</span></td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", cellClass(zoneColor(r.rej, "reject")))}>{r.rej}%</span></td>
              <td className="py-2 px-3">{r.ccp == null ? <span className="text-xs text-muted-foreground">–</span> : <span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", cellClass(zoneColor(r.ccp, "ccp")))}>{r.ccp}%</span>}</td>
              <td className="py-2 px-3">{r.cpk == null ? <span className="text-xs text-muted-foreground">–</span> : <span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", cellClass(zoneColor(r.cpk, "cpk")))}>{r.cpk.toFixed(2)}</span>}</td>
              <td className="py-2 px-3 font-mono text-xs">{r.capa}</td>
              <td className="py-2 px-3 font-mono text-xs">{r.cmp}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Chart options ─── */

function cpkByMeasurementOptions(): Highcharts.Options {
  return {
    chart: { type: "bar", height: 360 },
    title: { text: "Cpk by Measurement", align: "left" },
    xAxis: { categories: ["Z3 Oven Temp", "Pack Weight", "Exit L*", "Cookie Exit Temp", "O₂ Residual", "Exit Moisture"] },
    yAxis: {
      title: { text: "Cpk" }, min: 0, max: 2.2,
      plotLines: [
        { value: 1.33, color: "#10b981", dashStyle: "Dash", width: 1, label: { text: "Capable ≥1.33", align: "right", style: { color: "#10b981", fontSize: "10px" } } },
        { value: 1.0, color: "#ef4444", dashStyle: "Dash", width: 1, label: { text: "Not Capable <1.0", align: "right", style: { color: "#ef4444", fontSize: "10px" } } },
      ],
    },
    legend: { enabled: true },
    tooltip: { pointFormat: "<b>{point.y:.2f}</b>" },
    series: [{
      type: "bar", name: "Cpk",
      data: [
        { y: 1.21, color: "#f59e0b" },
        { y: 1.42, color: "#10b981" },
        { y: 1.45, color: "#10b981" },
        { y: 1.58, color: "#10b981" },
        { y: 1.67, color: "#10b981" },
        { y: 1.78, color: "#10b981" },
      ],
      dataLabels: { enabled: true, format: "{y:.2f}", style: { fontSize: "10px", fontWeight: "600" } },
    }],
  };
}

function qualityTrendOptions(): Highcharts.Options {
  return {
    chart: { type: "spline", height: 360 },
    title: { text: "Quality Trend · FPY · Reject Rate · CCP Pass · Cpk", align: "left" },
    xAxis: { categories: ["D-6", "D-5", "D-4", "D-3", "D-2", "D-1", "D-0"] },
    yAxis: [
      { title: { text: "%" }, min: 0, max: 100, plotLines: [{ value: 97, color: "#10b981", dashStyle: "Dash", width: 1, label: { text: "FPY target", style: { color: "#10b981", fontSize: "10px" } } }] },
      { opposite: true, title: { text: "Cpk" }, min: 0, max: 2.2, plotLines: [{ value: 1.33, color: "#0ea5e9", dashStyle: "Dash", width: 1 }] },
    ],
    tooltip: { shared: true },
    series: [
      { type: "spline", name: "FPY %", data: [98.2, 97.8, 97.5, 96.8, 96.5, 96.2, 96.0], color: "#10b981", yAxis: 0 },
      { type: "spline", name: "Reject Rate %", data: [1.8, 2.2, 2.5, 3.2, 3.5, 3.8, 4.0], color: "#ef4444", yAxis: 0 },
      { type: "spline", name: "CCP Pass Rate %", data: [98, 96, 94, 92, 90, 88, 88], color: "#f59e0b", yAxis: 0 },
      { type: "spline", name: "Cpk", data: [1.55, 1.52, 1.50, 1.48, 1.45, 1.42, 1.40], color: "#8b5cf6", yAxis: 1, lineWidth: 3 },
    ],
  };
}

function rejectionParetoOptions(onClick: (r: string) => void): Highcharts.Options {
  const cats = ["Broken (vision)", "Under-weight", "Burnt L*", "Seal failure", "Color variation", "Shape defect", "Date code", "Others"];
  const data = [151, 51, 22, 34, 24, 23, 12, 0];
  const total = data.reduce((s, v) => s + v, 0) || 1;
  let cum = 0;
  const cumPct = data.map((v) => { cum += v; return Math.round((cum / total) * 100); });
  return {
    chart: { height: 420 },
    title: { text: "Rejection Pareto", align: "left" },
    xAxis: { categories: cats, labels: { rotation: -25, style: { fontSize: "10px" } } },
    yAxis: [
      { title: { text: "Rejected units" } },
      {
        opposite: true, title: { text: "Cumulative %" }, min: 0, max: 100,
        labels: { format: "{value}%" },
        plotLines: [{ value: 80, color: "#0ea5e9", dashStyle: "Dash", width: 1, label: { text: "80%", align: "right", style: { color: "#0ea5e9", fontSize: "10px" } } }],
      },
    ],
    tooltip: { shared: true },
    series: [
      {
        type: "column", name: "Rejected", data, color: "#0d9488",
        dataLabels: { enabled: true, format: "{y}", style: { fontSize: "10px" } },
        events: { click: (e) => onClick(cats[e.point.index]) },
      },
      {
        type: "spline", name: "Cumulative %", yAxis: 1, data: cumPct, color: "#8b5cf6",
        marker: { enabled: true, fillColor: "#8b5cf6" },
        dataLabels: { enabled: true, format: "{y}%", style: { fontSize: "10px", color: "#8b5cf6" } },
      },
    ],
  };
}

function rejectionStageBifurcationOptions(onClick: (r: string) => void): Highcharts.Options {
  return {
    chart: { type: "pie", height: 420 },
    title: { text: "Rejection Stage Bifurcation", align: "left" },
    tooltip: { pointFormat: "<b>{point.y}</b> units ({point.percentage:.1f}%)" },
    plotOptions: { pie: { borderWidth: 1, borderColor: "transparent" } },
    series: [
      {
        type: "pie", name: "Reason", size: "100%", innerSize: "70%",
        data: [
          { name: "Broken (in-process)", y: 84, color: "#fb923c" },
          { name: "Under-weight", y: 33, color: "#fdba74" },
          { name: "Shape defect", y: 25, color: "#fed7aa" },
          { name: "Burnt L*", y: 22, color: "#dc2626" },
          { name: "Cooling temp fail", y: 16, color: "#ef4444" },
          { name: "Broken (FG)", y: 67, color: "#7f1d1d" },
          { name: "Seal failure", y: 34, color: "#991b1b" },
          { name: "Color variation", y: 24, color: "#b91c1c" },
          { name: "Date code", y: 12, color: "#dc2626" },
        ],
        dataLabels: { enabled: true, format: "{point.name}: {point.y}", style: { fontSize: "10px" }, distance: 12 },
        events: { click: (e) => onClick(e.point.name) },
      },
      {
        type: "pie", name: "Stage", size: "65%", innerSize: "40%",
        data: [
          { name: "In-process", y: 142, color: "#f97316" },
          { name: "CCP", y: 38, color: "#dc2626" },
          { name: "FG", y: 137, color: "#7f1d1d" },
        ],
        dataLabels: { enabled: true, distance: -28, format: "{point.name}", style: { color: "#fff", fontWeight: "bold", fontSize: "11px", textOutline: "none" } },
      },
    ],
  };
}

function ccpPassRateOptions(): Highcharts.Options {
  return {
    chart: { type: "column", height: 360 },
    title: { text: "CCP Pass Rate · By CCP Machine", align: "left" },
    xAxis: { categories: ["Tunnel Oven (Z3)", "Cooling Conveyor", "Flow Wrap (Seal)", "Flow Wrap (O₂)", "Check Weigher", "Mixer (Allergen)", "FG (PV)"], labels: { rotation: -25 } },
    yAxis: {
      title: { text: "Pass Rate %" }, min: 75, max: 100,
      plotLines: [
        { value: 100, color: "#10b981", dashStyle: "Dash", width: 1, label: { text: "Target 100%", style: { color: "#10b981", fontSize: "10px" } } },
        { value: 95, color: "#f59e0b", dashStyle: "Dash", width: 1, label: { text: "Warning 95%", style: { color: "#f59e0b", fontSize: "10px" } } },
      ],
    },
    legend: { enabled: true },
    tooltip: { pointFormat: "<b>{point.y}%</b>" },
    series: [{
      type: "column", name: "Pass Rate",
      data: [
        { y: 88, color: "#ef4444" },
        { y: 95, color: "#f59e0b" },
        { y: 98, color: "#10b981" },
        { y: 99, color: "#10b981" },
        { y: 99, color: "#10b981" },
        { y: 100, color: "#10b981" },
        { y: 100, color: "#10b981" },
      ],
      dataLabels: { enabled: true, format: "{y}%", style: { fontSize: "10px", fontWeight: "600" } },
    }],
  };
}

function defectParetoOptions(plant: string, onClick: (r: string) => void): Highcharts.Options {
  const defects = (DEFECTS_BY_PLANT[plant] ?? DEFECTS_BY_PLANT.pune).slice(0, 6);
  const cats = defects.map((d) => d.name);
  const data = defects.map((d) => d.y);
  const total = data.reduce((s, v) => s + v, 0) || 1;
  let cum = 0;
  const cumPct = data.map((v) => { cum += v; return Math.round((cum / total) * 100); });
  return {
    chart: { height: 420 },
    title: { text: "Defect Pareto", align: "left" },
    xAxis: { categories: cats, labels: { rotation: -25, style: { fontSize: "10px" } } },
    yAxis: [
      { title: { text: "Defect Count" } },
      { opposite: true, title: { text: "Cumulative %" }, min: 0, max: 100, labels: { format: "{value}%" }, plotLines: [{ value: 80, color: "#8b5cf6", dashStyle: "Dash", width: 1 }] },
    ],
    tooltip: { shared: true },
    series: [
      {
        type: "column", name: "Defects", data, color: "#0d9488",
        dataLabels: { enabled: true, format: "{y}", style: { fontSize: "10px" } },
        events: { click: (e) => onClick(cats[e.point.index]) },
      },
      {
        type: "spline", name: "Cumulative %", yAxis: 1, data: cumPct, color: "#8b5cf6",
        marker: { enabled: true, fillColor: "#8b5cf6" },
        dataLabels: { enabled: true, format: "{y}%", style: { fontSize: "10px", color: "#8b5cf6" } },
      },
    ],
  };
}

function defectDistributionOptions(plant: string): Highcharts.Options {
  const defects = DEFECTS_BY_PLANT[plant] ?? DEFECTS_BY_PLANT.pune;
  return {
    chart: { type: "pie", height: 420 },
    title: { text: "Defect Distribution", align: "left" },
    tooltip: { pointFormat: "<b>{point.y}</b> ({point.percentage:.1f}%)" },
    plotOptions: {
      pie: {
        innerSize: "60%", borderWidth: 1, borderColor: "transparent",
        dataLabels: { enabled: true, format: "<b>{point.name}</b>: {point.percentage:.1f}%", style: { fontSize: "10px" }, distance: 14 },
      },
    },
    series: [{ type: "pie", name: "Defects", data: defects }],
  };
}

function prodVsRejOptions(machines: string[]): Highcharts.Options {
  return {
    chart: { height: 420 },
    title: { text: "Production vs Rejection · Machine-wise", align: "left" },
    xAxis: { categories: machines, labels: { rotation: -25 } },
    yAxis: [
      { title: { text: "Production Count", style: { color: "#6366f1" } }, labels: { style: { color: "#6366f1" } } },
      { opposite: true, title: { text: "Rejection Count", style: { color: "#ef4444" } }, labels: { style: { color: "#ef4444" } } },
    ],
    tooltip: { shared: true },
    series: [
      {
        type: "column", name: "Production",
        data: [4920, 4880, 4280, 4810, 4870, 4890].slice(0, machines.length),
        color: "#6366f1", yAxis: 0,
        dataLabels: { enabled: true, format: "{y}", style: { fontSize: "10px", color: "#6366f1" } },
      },
      {
        type: "spline", name: "Rejection",
        data: [0, 6, 84, 16, 67, 51].slice(0, machines.length),
        color: "#ef4444", yAxis: 1,
        marker: { enabled: true, fillColor: "#ef4444", radius: 5 },
        dataLabels: { enabled: true, format: "{y}", y: -10, style: { fontSize: "10px", color: "#ef4444" } },
      },
    ],
  };
}

function batchDispositionOptions(onClick: (s: string) => void): Highcharts.Options {
  return {
    chart: { type: "bar", height: 320 },
    title: { text: "Batch Disposition · By Day", align: "left" },
    xAxis: { categories: ["10 May", "11 May", "12 May", "13 May", "14 May"] },
    yAxis: { min: 0, title: { text: "Batches" } },
    plotOptions: { series: { stacking: "normal", borderWidth: 0, cursor: "pointer", events: { click: (e) => onClick(e.point.series.name) } } },
    tooltip: { shared: true },
    legend: { reversed: true },
    series: [
      { type: "bar", name: "Released", data: [12, 14, 11, 9, 10], color: "#10b981" },
      { type: "bar", name: "In QC Hold", data: [1, 0, 2, 3, 2], color: "#f59e0b" },
      { type: "bar", name: "Rejected", data: [0, 0, 0, 1, 0], color: "#dc2626" },
      { type: "bar", name: "In Progress", data: [0, 0, 0, 1, 2], color: "#94a3b8" },
    ],
  };
}

function capaStatusOptions(onClick: (s: string) => void): Highcharts.Options {
  return {
    chart: { type: "column", height: 380 },
    title: { text: "CAPA Status · By Root Cause", align: "left" },
    xAxis: { categories: ["Process drift", "Equipment failure", "Material/supplier", "Operator error", "Calibration", "Cleaning", "Allergen", "Other"], labels: { rotation: -25, style: { fontSize: "10px" } } },
    yAxis: { min: 0, title: { text: "CAPA count" } },
    plotOptions: { series: { stacking: "normal", borderWidth: 0, cursor: "pointer", events: { click: (e) => onClick(e.point.series.name) } } },
    tooltip: { shared: true },
    series: [
      { type: "column", name: "Open", data: [4, 3, 2, 1, 2, 1, 0, 1], color: "#ef4444" },
      { type: "column", name: "In Progress", data: [2, 1, 1, 0, 1, 0, 0, 0], color: "#f59e0b" },
      { type: "column", name: "Closed", data: [3, 4, 2, 5, 3, 2, 1, 2], color: "#10b981" },
      { type: "column", name: "Overdue", data: [1, 2, 0, 0, 0, 0, 0, 0], color: "#7f1d1d" },
    ],
  };
}

function capaAgeingOptions(): Highcharts.Options {
  return {
    chart: { type: "pie", height: 380 },
    title: { text: "Open CAPA Ageing", align: "left" },
    tooltip: { pointFormat: "<b>{point.y}</b> ({point.percentage:.0f}%)" },
    plotOptions: {
      pie: {
        innerSize: "55%", borderWidth: 1, borderColor: "transparent",
        dataLabels: { enabled: true, format: "<b>{point.name}</b>: {point.y} ({point.percentage:.0f}%)", style: { fontSize: "10px" }, distance: 16 },
      },
    },
    series: [{
      type: "pie", name: "CAPAs",
      data: [
        { name: "0–7 days", y: 5, color: "#10b981" },
        { name: "8–14 days", y: 3, color: "#f59e0b" },
        { name: "15–30 days", y: 1, color: "#fb923c" },
        { name: ">30 days", y: 3, color: "#dc2626" },
      ],
    }],
  };
}

function rejectionDrilldownOptions(machine: string): Highcharts.Options {
  const data = Array.from({ length: 24 }, (_, i) => 180 + Math.sin(i / 3) * 8 + (Math.random() - 0.5) * 3);
  return {
    chart: { type: "spline", height: 340 },
    title: { text: `${machine} · Z3 Oven Temp (°C) with event pins`, align: "left" },
    xAxis: {
      categories: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`),
      plotLines: [
        { value: 9, color: "#ef4444", width: 2, label: { text: "Reject ×8", style: { color: "#ef4444", fontSize: "10px" } } },
        { value: 14, color: "#ef4444", width: 2, label: { text: "Reject ×12", style: { color: "#ef4444", fontSize: "10px" } } },
        { value: 11, color: "#f59e0b", width: 2, dashStyle: "Dash", label: { text: "CCP fail", style: { color: "#f59e0b", fontSize: "10px" } } },
        { value: 17, color: "#0ea5e9", width: 2, dashStyle: "Dash", label: { text: "Downtime 18m", style: { color: "#0ea5e9", fontSize: "10px" } } },
      ],
    },
    yAxis: {
      title: { text: "°C" },
      plotBands: [{ from: 178, to: 188, color: "rgba(16,185,129,0.08)", label: { text: "Spec band", style: { color: "#10b981", fontSize: "10px" } } }],
      plotLines: [
        { value: 192, color: "#ef4444", dashStyle: "Dash", width: 1, label: { text: "UCL 192", style: { color: "#ef4444", fontSize: "10px" } } },
        { value: 172, color: "#ef4444", dashStyle: "Dash", width: 1, label: { text: "LCL 172", style: { color: "#ef4444", fontSize: "10px" } } },
      ],
    },
    series: [{ type: "spline", name: "Temp", data, color: "#0d9488", marker: { enabled: false } }],
  };
}
