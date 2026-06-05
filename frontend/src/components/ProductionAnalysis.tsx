import { useEffect, useMemo, useState } from "react";
import Highcharts from "highcharts";
import HighchartsReact from "highcharts-react-official";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { applyChartTheme, fmtHHMM } from "@/lib/chartTheme";
import { DateRangePicker, DEFAULT_RANGE, rangeLabel, type DateRange } from "@/components/DateRangePicker";
import { cn } from "@/lib/utils";
import { LINES as MD_LINES, MACHINES as MD_MACHINES, plantById } from "@/lib/mock-data";

type Drawer = { open: boolean; title: string; rows: { time: string; machine: string; qty: string; reason: string; by: string }[] };

// Slug → plantId so we can keep the existing slug-keyed dropdown but source content from mock-data.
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
// Defects per product family — slug keys now reflect the real plant→product map from mock-data.
const DEFECTS_BY_PLANT: Record<string, { name: string; y: number; color: string }[]> = {
  // Mumbai → Beverages
  pune: [
    { name: "Under-fill", y: 210, color: "#a78bfa" },
    { name: "Cap torque low", y: 142, color: "#f472b6" },
    { name: "Label misplaced", y: 88, color: "#fb923c" },
    { name: "Foreign matter", y: 56, color: "#14b8a6" },
    { name: "Foam over-fill", y: 42, color: "#22c55e" },
    { name: "Date code", y: 30, color: "#0ea5e9" },
    { name: "Vision reject", y: 18, color: "#94a3b8" },
  ],
  // Indore → Cookies
  indore: [
    { name: "Broken (vision)", y: 234, color: "#a78bfa" },
    { name: "Under-weight", y: 156, color: "#f472b6" },
    { name: "Burnt L*", y: 98, color: "#fb923c" },
    { name: "Seal failure", y: 67, color: "#14b8a6" },
    { name: "Color variation", y: 45, color: "#22c55e" },
    { name: "Shape defect", y: 28, color: "#0ea5e9" },
    { name: "Others", y: 20, color: "#94a3b8" },
  ],
  // Nashik → Soap
  nashik: [
    { name: "Bar weight drift", y: 198, color: "#a78bfa" },
    { name: "Crack", y: 134, color: "#f472b6" },
    { name: "Soft bar", y: 92, color: "#fb923c" },
    { name: "Stamp blur", y: 58, color: "#14b8a6" },
    { name: "Air voids", y: 38, color: "#22c55e" },
    { name: "Wrap failure", y: 26, color: "#0ea5e9" },
    { name: "Date code", y: 14, color: "#94a3b8" },
  ],
  // Pune → Masala
  mumbai: [
    { name: "Under-weight", y: 188, color: "#a78bfa" },
    { name: "Seal failure", y: 124, color: "#f472b6" },
    { name: "O₂ high", y: 84, color: "#fb923c" },
    { name: "MD reject", y: 54, color: "#14b8a6" },
    { name: "Color drift", y: 36, color: "#22c55e" },
    { name: "Particle size off", y: 22, color: "#0ea5e9" },
    { name: "Foreign matter", y: 12, color: "#94a3b8" },
  ],
  // Bangalore → Packet Juices
  bangalore: [
    { name: "Leaker", y: 220, color: "#a78bfa" },
    { name: "Seal fail", y: 148, color: "#f472b6" },
    { name: "H₂O₂ over", y: 96, color: "#fb923c" },
    { name: "Fill under", y: 68, color: "#14b8a6" },
    { name: "Carton crush", y: 40, color: "#22c55e" },
    { name: "Spoilage", y: 24, color: "#0ea5e9" },
    { name: "Date code", y: 16, color: "#94a3b8" },
  ],
};

function zoneColor(value: number, metric: "oee" | "availability" | "performance" | "quality"): string {
  const t = { oee: [60, 75], availability: [75, 90], performance: [85, 95], quality: [95, 98] }[metric];
  if (value < t[0]) return "#ef4444";
  if (value < t[1]) return "#f59e0b";
  return "#10b981";
}

export function AnalysisTab({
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
  const [productType, setProductType] = useState("all");
  const [capacity, setCapacity] = useState("all");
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
  const breadcrumb = `${plantLabel} › ${line} › ${machine === "all" ? "All Machines" : machine} · ${dateLabel} · ${periodicity}`;

  const openDowntimeDrawer = (reason: string) => setDrawer({
    open: true, title: `Downtime · ${reason}`,
    rows: Array.from({ length: 6 }, (_, i) => ({
      time: `13 May 0${8 + i}:${(i * 13) % 60}`.padEnd(15, "0"),
      machine: machines[i % machines.length] ?? "—",
      qty: `${15 + i * 7} min`,
      reason: `${reason} — operator note ${i + 1}`,
      by: ["R. Kumar", "S. Patil", "A. Singh"][i % 3],
    })),
  });
  const openDefectDrawer = (defect: string) => setDrawer({
    open: true, title: `Rejection · ${defect}`,
    rows: Array.from({ length: 5 }, (_, i) => ({
      time: `1${i} May 10:${20 + i * 5}`,
      machine: i === 0 ? "Check Weigher" : machines[i % machines.length],
      qty: `${4 + i * 2} units`,
      reason: defect,
      by: ["R. Kumar", "S. Patil"][i % 2],
    })),
  });

  return (
    <div className="space-y-4">
      {/* ROW 1 — Filter bar */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur -mx-6 px-6 py-3 border-b border-border space-y-2">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
          <FilterSelect value={plant} onChange={setPlant} label="Plant" options={PLANTS.map((p) => ({ v: p.v, l: p.l }))} />
          <FilterSelect value={shopfloor} onChange={setShopfloor} label="Shopfloor" options={[{ v: "all", l: "All" }, { v: "bakery", l: "Bakery Section" }, { v: "beverage", l: "Beverage Section" }]} />
          <FilterSelect value={line} onChange={setLine} label="Line" options={(LINES_BY_PLANT[plant] ?? []).map((l) => ({ v: l, l }))} />
          <FilterSelect value={machine} onChange={setMachine} label="Machine" options={[{ v: "all", l: "All Machines" }, ...machines.map((m) => ({ v: m, l: m }))]} />
          <FilterSelect value={productType} onChange={setProductType} label="Product Type" options={[{ v: "all", l: "All" }, { v: "primary", l: "Primary" }, { v: "secondary", l: "Secondary" }]} />
          <FilterSelect value={capacity} onChange={setCapacity} label="Product Capacity" options={[{ v: "all", l: "All" }, { v: "100g", l: "100 g" }, { v: "200g", l: "200 g" }, { v: "500g", l: "500 g" }]} />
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
        <DonutKpi label="OEE (A × P × Q)" value={68} metric="oee" delta={-4.2} sub={["Available 480 min", "Run 326 min", "Good 4,920 units"]} />
        <DonutKpi label="Availability" value={85} metric="availability" delta={-2.1} sub={["Planned DT 35 min", "Unplanned DT 42 min"]} />
        <DonutKpi label="Performance" value={87} metric="performance" delta={1.4} sub={["Ideal 4.2 s/u", "Actual 4.8 s/u"]} />
        <DonutKpi label="Quality" value={92} metric="quality" delta={-3.8} sub={["Produced 5,120", "Rejected 242", "FPY 95.3%"]} />
      </div>

      {/* ROW 3 — OEE per machine */}
      <Card><CardContent className="pt-4">
        <ChartBox options={oeeByMachineOptions(machines, setMachine)} />
        <div className="text-[11px] text-muted-foreground mt-2">
          <span className="text-[#10b981]">●</span> ≥70% Good · <span className="text-[#f59e0b]">●</span> 40–70% Warning · <span className="text-[#ef4444]">●</span> &lt;40% Critical
        </div>
      </CardContent></Card>

      {/* ROW 4 — APQ trend */}
      <Card><CardContent className="pt-4"><ChartBox options={apqTrendOptions()} /></CardContent></Card>

      {/* ROW 5 — Downtime Pareto + Bifurcation */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        <Card className="lg:col-span-3"><CardContent className="pt-4"><ChartBox options={downtimeParetoOptions(openDowntimeDrawer)} /></CardContent></Card>
        <Card className="lg:col-span-2"><CardContent className="pt-4"><ChartBox options={downtimeBifurcationOptions(openDowntimeDrawer)} /></CardContent></Card>
      </div>

      {/* ROW 6 — Performance bifurcation */}
      <Card><CardContent className="pt-4"><ChartBox options={performanceBifurcationOptions(machines)} /></CardContent></Card>

      {/* ROW 7 — Defect Pareto + Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
        <Card className="lg:col-span-3"><CardContent className="pt-4"><ChartBox options={defectParetoOptions(plant, openDefectDrawer)} /></CardContent></Card>
        <Card className="lg:col-span-2"><CardContent className="pt-4"><ChartBox options={defectDistributionOptions(plant)} /></CardContent></Card>
      </div>

      {/* ROW 8 — Production vs Rejection dual-axis */}
      <Card><CardContent className="pt-4"><ChartBox options={prodVsRejOptions(machines)} /></CardContent></Card>

      {/* ROW 9 — Hours analysis */}
      <Card><CardContent className="pt-4"><ChartBox options={hoursAnalysisOptions()} /></CardContent></Card>

      {/* ROW 10 — Comparison heatmap */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">Comparison Grid · {machine === "all" ? line : "Machine breakdown"}</CardTitle></CardHeader>
        <CardContent><ComparisonGrid machines={machines} onMachine={setMachine} /></CardContent>
      </Card>

      {/* ROW 11 — Drilldown (only when machine selected) */}
      {machine !== "all" && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Parameter Drilldown · {machine}</CardTitle></CardHeader>
          <CardContent className="pt-2"><ChartBox options={paramDrilldownOptions(machine)} /></CardContent>
        </Card>
      )}

      {/* Drawer */}
      <Sheet open={drawer.open} onOpenChange={(o) => setDrawer((d) => ({ ...d, open: o }))}>
        <SheetContent className="w-[480px] sm:max-w-[520px] overflow-y-auto">
          <SheetHeader><SheetTitle>{drawer.title}</SheetTitle></SheetHeader>
          <div className="mt-4 space-y-2">
            {drawer.rows.map((r, i) => (
              <div key={i} className="rounded-md border border-border bg-card p-3 text-xs">
                <div className="flex items-center justify-between"><span className="font-mono text-muted-foreground">{r.time}</span><span className="font-mono text-foreground">{r.qty}</span></div>
                <div className="font-medium mt-1">{r.machine}</div>
                <div className="text-muted-foreground mt-0.5">{r.reason}</div>
                <div className="text-[10px] text-muted-foreground mt-1">Logged by {r.by}</div>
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

function DonutKpi({ label, value, metric, delta, sub }: { label: string; value: number; metric: "oee" | "availability" | "performance" | "quality"; delta: number; sub: string[] }) {
  const arc = zoneColor(value, metric);
  const opts: Highcharts.Options = useMemo(() => ({
    chart: { type: "pie", height: 200, backgroundColor: "transparent", margin: [0, 0, 0, 0] },
    title: { text: undefined },
    tooltip: { enabled: false },
    plotOptions: {
      pie: {
        innerSize: "82%", startAngle: 0, endAngle: 360, borderWidth: 0,
        dataLabels: { enabled: false }, enableMouseTracking: false,
      },
    },
    series: [{
      type: "pie", name: label,
      data: [{ y: value, color: arc }, { y: 100 - value, color: "rgba(148,163,184,0.15)" }],
    }],
  }), [value, arc, label]);

  const up = delta >= 0;
  return (
    <Card className="relative overflow-hidden">
      <CardContent className="pt-4 pb-4">
        <div className="flex items-center justify-between mb-1">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</div>
        </div>
        <div className="relative">
          <ChartBox options={opts} />
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="text-3xl font-bold tabular-nums" style={{ color: arc }}>{value}%</div>
          </div>
        </div>
        <div className={cn("text-xs font-medium mt-2 flex items-center gap-1", up ? "text-emerald-600" : "text-red-500")}>
          <span>{up ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%</span>
          <span className="text-muted-foreground font-normal">vs Previous Week</span>
        </div>
        <div className="mt-2 space-y-0.5">
          {sub.map((s, i) => <div key={i} className="text-[10px] font-mono text-muted-foreground">{s}</div>)}
        </div>
      </CardContent>
    </Card>
  );
}

function ComparisonGrid({ machines, onMachine }: { machines: string[]; onMachine: (m: string) => void }) {
  const rows = [
    { name: machines[0], oee: 91, a: 95, p: 96, q: 100, mtbf: "6.2h", mttr: "14m", out: 4920, rej: 0.4 },
    { name: machines[1], oee: 89, a: 94, p: 95, q: 99, mtbf: "5.8h", mttr: "18m", out: 4880, rej: 0.6 },
    { name: machines[2], oee: 62, a: 71, p: 88, q: 99, mtbf: "2.1h", mttr: "38m", out: 4280, rej: 1.2 },
    { name: machines[3], oee: 88, a: 93, p: 96, q: 98, mtbf: "5.4h", mttr: "16m", out: 4810, rej: 0.8 },
    { name: machines[4], oee: 90, a: 94, p: 96, q: 100, mtbf: "6.0h", mttr: "12m", out: 4870, rej: 1.0 },
    { name: machines[5], oee: 95, a: 98, p: 98, q: 99, mtbf: "8.2h", mttr: "8m", out: 4890, rej: 2.2 },
  ].filter((r) => r.name);

  const heat = (v: number, t: [number, number]) => {
    if (v < t[0]) return "bg-red-500/15 text-red-600";
    if (v < t[1]) return "bg-amber-500/15 text-amber-600";
    return "bg-emerald-500/15 text-emerald-600";
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
          {["Machine", "OEE", "A", "P", "Q", "MTBF", "MTTR", "Output", "Reject %"].map((h) => <th key={h} className="py-2 px-3">{h}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-border hover:bg-muted/40 cursor-pointer" onClick={() => onMachine(r.name)}>
              <td className="py-2 px-3 font-medium">{r.name}</td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs font-medium", heat(r.oee, [60, 75]))}>{r.oee}%</span></td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", heat(r.a, [75, 90]))}>{r.a}%</span></td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", heat(r.p, [85, 95]))}>{r.p}%</span></td>
              <td className="py-2 px-3"><span className={cn("inline-block px-2 py-0.5 rounded font-mono text-xs", heat(r.q, [95, 98]))}>{r.q}%</span></td>
              <td className="py-2 px-3 font-mono text-xs">{r.mtbf}</td>
              <td className="py-2 px-3 font-mono text-xs">{r.mttr}</td>
              <td className="py-2 px-3 font-mono text-xs">{r.out.toLocaleString()}</td>
              <td className="py-2 px-3 font-mono text-xs">{r.rej}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Chart option builders ─── */

function oeeByMachineOptions(machines: string[], onClick: (m: string) => void): Highcharts.Options {
  const data = [91, 89, 62, 88, 90, 95].slice(0, machines.length).map((y) => ({
    y, color: y >= 70 ? "#10b981" : y >= 40 ? "#f59e0b" : "#ef4444",
  }));
  return {
    chart: { type: "column", height: 340 },
    title: { text: "OEE (A × P × Q) · By Machine", align: "left" },
    xAxis: { categories: machines, labels: { rotation: -25 } },
    yAxis: {
      title: { text: "%" }, max: 100, min: 0,
      plotLines: [
        { value: 70, color: "#10b981", width: 1, dashStyle: "Dash", label: { text: "Good ≥70%", style: { color: "#10b981", fontSize: "10px" } } },
        { value: 40, color: "#f59e0b", width: 1, dashStyle: "Dash", label: { text: "Warning 40–70%", style: { color: "#f59e0b", fontSize: "10px" } } },
      ],
    },
    legend: { enabled: true },
    tooltip: { pointFormat: "<b>{point.y}%</b>" },
    series: [{
      type: "column", name: "OEE", data,
      dataLabels: { enabled: true, format: "{y}%", style: { fontSize: "10px", fontWeight: "600" } },
      events: { click: (e) => { const m = machines[e.point.index]; if (m) onClick(m); } },
    }],
  };
}

function apqTrendOptions(): Highcharts.Options {
  return {
    chart: { type: "spline", height: 340 },
    title: { text: "A · P · Q · OEE Trend", align: "left" },
    xAxis: { categories: ["D-6", "D-5", "D-4", "D-3", "D-2", "D-1", "D-0"] },
    yAxis: { min: 50, max: 100, title: { text: "%" } },
    tooltip: { shared: true, valueSuffix: "%" },
    series: [
      { type: "spline", name: "Availability", data: [88, 90, 89, 86, 84, 83, 85], color: "#10b981" },
      { type: "spline", name: "Performance", data: [94, 92, 90, 88, 86, 85, 87], color: "#f59e0b" },
      { type: "spline", name: "Quality", data: [98, 97, 96, 94, 93, 92, 92], color: "#84cc16" },
      { type: "spline", name: "OEE", data: [81, 80, 76, 71, 67, 65, 68], color: "#0ea5e9", lineWidth: 3 },
    ],
  };
}

function downtimeParetoOptions(onClick: (r: string) => void): Highcharts.Options {
  const cats = ["Reason Not Selected", "Operator Inefficiency", "Manpower Shortage", "Shift Changeover", "Minor Stoppages", "Product Changeover", "Preventive Maint."];
  const hours = [234.75, 45.38, 26.37, 19.55, 14.0, 3.92, 0.22];
  const total = hours.reduce((s, v) => s + v, 0);
  let cum = 0;
  const cumPct = hours.map((h) => { cum += h; return Math.round((cum / total) * 100); });

  return {
    chart: { height: 420 },
    title: { text: "Downtime Pareto", align: "left" },
    xAxis: { categories: cats, labels: { rotation: -25, style: { fontSize: "10px" } } },
    yAxis: [
      { title: { text: "Hours" }, labels: { formatter() { return fmtHHMM(Number(this.value)); } } },
      {
        opposite: true, title: { text: "Cumulative %" }, min: 0, max: 100,
        labels: { format: "{value}%" },
        plotLines: [{ value: 80, color: "#0ea5e9", dashStyle: "Dash", width: 1, label: { text: "80%", align: "right", style: { color: "#0ea5e9", fontSize: "10px" } } }],
      },
    ],
    tooltip: { shared: true },
    legend: { enabled: true },
    series: [
      {
        type: "column", name: "Downtime", data: hours, color: "#475569",
        dataLabels: { enabled: true, formatter() { return fmtHHMM(Number(this.y)); }, style: { fontSize: "10px" } },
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

function downtimeBifurcationOptions(onClick: (r: string) => void): Highcharts.Options {
  return {
    chart: { type: "pie", height: 420 },
    title: { text: "Downtime Bifurcation", align: "left" },
    tooltip: { pointFormat: "<b>{point.y:.1f}%</b>" },
    plotOptions: { pie: { borderWidth: 1, borderColor: "transparent" } },
    series: [
      {
        type: "pie", name: "Sub-reason", size: "100%", innerSize: "70%",
        data: [
          { name: "Reason Not Selected", y: 68.2, color: "#dc2626" },
          { name: "Operator Inefficiency", y: 13.2, color: "#ef4444" },
          { name: "Manpower Shortage", y: 7.7, color: "#f87171" },
          { name: "Minor Stoppages", y: 4.1, color: "#fca5a5" },
          { name: "Shift Changeover", y: 5.7, color: "#1d4ed8" },
          { name: "Product Changeover", y: 1.1, color: "#3b82f6" },
          { name: "Preventive Maint.", y: 0.1, color: "#93c5fd" },
        ],
        dataLabels: { enabled: true, format: "{point.name}: {point.y:.1f}%", style: { fontSize: "10px" }, distance: 12 },
        events: { click: (e) => onClick(e.point.name) },
      },
      {
        type: "pie", name: "Category", size: "65%", innerSize: "40%",
        data: [
          { name: "Unplanned", y: 93.2, color: "#dc2626" },
          { name: "Planned", y: 6.8, color: "#1d4ed8" },
        ],
        dataLabels: { enabled: true, distance: -28, format: "{point.name}", style: { color: "#fff", fontWeight: "bold", fontSize: "11px", textOutline: "none" } },
      },
    ],
  };
}

function performanceBifurcationOptions(machines: string[]): Highcharts.Options {
  return {
    chart: { height: 360 },
    title: { text: "Performance Bifurcation · Actual vs Expected", align: "left" },
    xAxis: { categories: machines, labels: { rotation: -25 } },
    yAxis: { title: { text: "Quantity (units)" } },
    tooltip: { shared: true },
    series: [
      {
        type: "column", name: "Actual Qty",
        data: [4920, 4880, 4280, 4810, 4870, 4890].slice(0, machines.length),
        color: "#10b981",
        dataLabels: { enabled: true, format: "{y}", style: { fontSize: "10px" } },
      },
      {
        type: "spline", name: "Expected Qty",
        data: machines.map(() => 5000),
        color: "#0ea5e9", marker: { enabled: true, fillColor: "#0ea5e9" },
        dataLabels: { enabled: true, format: "{y}", y: -10, style: { fontSize: "10px", color: "#0ea5e9" } },
      },
    ],
  };
}

function defectParetoOptions(plant: string, onClick: (r: string) => void): Highcharts.Options {
  const defects = DEFECTS_BY_PLANT[plant] ?? DEFECTS_BY_PLANT.pune;
  const top = defects.slice(0, 6);
  const cats = top.map((d) => d.name);
  const data = top.map((d) => d.y);
  const total = data.reduce((s, v) => s + v, 0);
  let cum = 0;
  const cumPct = data.map((v) => { cum += v; return Math.round((cum / total) * 100); });

  return {
    chart: { height: 420 },
    title: { text: "Defect Pareto", align: "left" },
    xAxis: { categories: cats, labels: { rotation: -25, style: { fontSize: "10px" } } },
    yAxis: [
      { title: { text: "Defect Count" } },
      {
        opposite: true, title: { text: "Cumulative %" }, min: 0, max: 100, labels: { format: "{value}%" },
        plotLines: [{ value: 80, color: "#8b5cf6", dashStyle: "Dash", width: 1 }],
      },
    ],
    tooltip: { shared: true },
    series: [
      {
        type: "column", name: "Rejects", data, color: "#0d9488",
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
        data: [10240, 1730, 4320, 4290, 6520, 1620].slice(0, machines.length),
        color: "#6366f1", yAxis: 0,
        dataLabels: { enabled: true, format: "{y}", style: { fontSize: "10px", color: "#6366f1" } },
      },
      {
        type: "spline", name: "Rejection",
        data: [84, 64, 0, 0, 13, 0].slice(0, machines.length),
        color: "#ef4444", yAxis: 1,
        marker: { enabled: true, fillColor: "#ef4444", radius: 5 },
        dataLabels: { enabled: true, format: "{y}", y: -10, style: { fontSize: "10px", color: "#ef4444" } },
      },
    ],
  };
}

function hoursAnalysisOptions(): Highcharts.Options {
  return {
    chart: { type: "bar", height: 360 },
    title: { text: "Hours Analysis · By Day", align: "left" },
    xAxis: { categories: ["10 May", "11 May", "12 May", "13 May", "14 May"] },
    yAxis: { min: 0, title: { text: "Minutes per day" } },
    plotOptions: { series: { stacking: "normal", borderWidth: 0 } },
    tooltip: { shared: true, valueSuffix: " min" },
    legend: { reversed: true },
    series: [
      { type: "bar", name: "Run time", data: [410, 425, 398, 326, 388], color: "#10b981" },
      { type: "bar", name: "Changeover", data: [25, 18, 30, 35, 28], color: "#8b5cf6" },
      { type: "bar", name: "Planned PM", data: [12, 0, 15, 0, 18], color: "#f59e0b" },
      { type: "bar", name: "Unplanned", data: [22, 28, 34, 95, 42], color: "#ef4444" },
      { type: "bar", name: "Idle", data: [8, 6, 0, 12, 0], color: "#94a3b8" },
      { type: "bar", name: "Cleaning", data: [3, 3, 3, 12, 4], color: "#7dd3fc" },
    ],
  };
}

function paramDrilldownOptions(machine: string): Highcharts.Options {
  const data = Array.from({ length: 24 }, (_, i) => 180 + Math.sin(i / 3) * 8 + (Math.random() - 0.5) * 4);
  return {
    chart: { type: "spline", height: 320 },
    title: { text: `${machine} · Tunnel Oven Z3 Temp (°C)`, align: "left" },
    xAxis: { categories: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, "0")}:00`) },
    yAxis: {
      title: { text: "°C" },
      plotLines: [
        { value: 192, color: "#ef4444", dashStyle: "Dash", width: 1, label: { text: "UCL 192", style: { color: "#ef4444", fontSize: "10px" } } },
        { value: 172, color: "#ef4444", dashStyle: "Dash", width: 1, label: { text: "LCL 172", style: { color: "#ef4444", fontSize: "10px" } } },
      ],
    },
    series: [{ type: "spline", name: "Temp", data, color: "#0d9488", marker: { enabled: false } }],
  };
}
