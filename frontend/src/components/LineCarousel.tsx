import { Link } from "@tanstack/react-router";
import { LayoutGrid, ArrowRight } from "lucide-react";
import { PROD_LINES, type ProdLine } from "@/data/production";
import { PLANTS, plantById } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export type LineKpiTone = "green" | "amber" | "red" | "primary" | "muted";
export interface LineKpi {
  label: string;
  value: string;
  tone?: LineKpiTone;
}
/** Override what the Output bar at the bottom of each line card shows.
 *  Default uses outputNow / outputTarget for the line. The Quality dashboard,
 *  for instance, passes Passed / Produced via this hook so the bar reconciles
 *  with its FPY-driven headline. */
export interface LineOutput {
  now: number;
  target: number;
  /** Label rendered to the left of the now/target text. Defaults to "Output". */
  label?: string;
}

/**
 * Line carousel — mirrors the rich card style used on the Production live tab.
 * One "All Lines" card on the left, then one card per line of the selected plant.
 * Click to focus the dashboard on that line; click the BPR pill to drill straight
 * into the BPR Timeline for that line. `kpiFor` lets each dashboard show its own
 * domain KPI on the cards (defaults to OEE for Production).
 */
export function LineCarousel({
  plantId,
  value,
  onChange,
  kpiFor,
  outputFor,
  showOutput = true,
  showBpr = false,
}: {
  plantId: string;
  value: string | undefined;
  onChange: (lineId: string | undefined) => void;
  kpiFor?: (line: ProdLine) => LineKpi;
  /** Override the Output bar (e.g. Quality shows Passed / Produced). */
  outputFor?: (line: ProdLine) => LineOutput;
  /** Hide the output / target progress bar (e.g. Safety dashboard). */
  showOutput?: boolean;
  /** Show the BPR Timeline button. Off by default — only Production opts in. */
  showBpr?: boolean;
}) {
  const plant = plantById(plantId);
  const lines = PROD_LINES.filter((l) => l.plant === plant?.name);
  if (lines.length === 0) return null;

  const defaultKpi = (l: ProdLine): LineKpi => ({
    label: "OEE",
    value: pct(l.oee),
    tone: l.oee >= 0.75 ? "green" : l.oee >= 0.6 ? "amber" : "red",
  });
  const getKpi = kpiFor ?? defaultKpi;

  return (
    <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
      <AllLinesCard
        active={!value}
        count={lines.length}
        plantName={plant?.name ?? ""}
        onClick={() => onChange(undefined)}
      />
      {lines.map((l) => (
        <LineCard
          key={l.id}
          line={l}
          kpi={getKpi(l)}
          output={outputFor?.(l)}
          selected={value === l.id}
          onClick={() => onChange(l.id)}
          showOutput={showOutput}
          showBpr={showBpr}
        />
      ))}
    </div>
  );
}

const TONE_CLASS: Record<LineKpiTone, string> = {
  green: "text-status-running",
  amber: "text-status-warning",
  red:   "text-status-down",
  primary: "text-primary",
  muted: "text-foreground",
};

function pct(n: number) { return `${(n * 100).toFixed(1)}%`; }

function AllLinesCard({
  active, count, plantName, onClick,
}: { active: boolean; count: number; plantName: string; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      className={cn(
        "min-w-[180px] text-left rounded-lg border bg-card p-4 transition shrink-0 cursor-pointer",
        active ? "border-primary ring-2 ring-primary/30 glow-primary" : "border-border hover:border-primary/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{plantName}</div>
          <div className="font-semibold leading-tight">All Lines</div>
          <div className="text-xs text-muted-foreground mt-0.5">whole plant view</div>
        </div>
        <LayoutGrid className="size-4 text-muted-foreground shrink-0" />
      </div>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <div className="num text-3xl font-semibold text-foreground">{count}</div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Lines</div>
        </div>
      </div>
    </div>
  );
}

function LineCard({
  line, kpi, output, selected, onClick, showOutput = true, showBpr = false,
}: {
  line: ProdLine; kpi: LineKpi; output?: LineOutput; selected: boolean; onClick: () => void;
  showOutput?: boolean; showBpr?: boolean;
}) {
  const statusMap: Record<ProdLine["status"], { label: string; cls: string }> = {
    running:    { label: "Running",    cls: "text-status-running bg-status-running/10 border-status-running/30" },
    slow:       { label: "Slow",       cls: "text-status-warning bg-status-warning/10 border-status-warning/30" },
    ccp_alert:  { label: "CCP Alert",  cls: "text-status-down bg-status-down/15 border-status-down/40" },
    changeover: { label: "Changeover", cls: "text-status-changeover bg-status-changeover/10 border-status-changeover/30" },
    down:       { label: "Down",       cls: "text-status-down bg-status-down/15 border-status-down/40" },
  };
  const s = statusMap[line.status];
  const realPlantId = PLANTS.find((p) => p.name === line.plant)?.id;
  const outNow = output?.now ?? line.outputNow;
  const outTarget = output?.target ?? line.outputTarget;
  const outLabel = output?.label ?? "Output";
  const attain = outTarget > 0 ? Math.min(1, outNow / outTarget) : 0;
  const attainPct = Math.round(attain * 100);
  const barTone =
    attain >= 0.85 ? "bg-status-running"
    : attain >= 0.6 ? "bg-status-warning"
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
        <div className={cn("num text-3xl font-semibold leading-none", TONE_CLASS[kpi.tone ?? "primary"])}>{kpi.value}</div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">{kpi.label}</div>
      </div>
      {showOutput && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between text-[10px] text-muted-foreground">
            <span className="uppercase tracking-wider">{outLabel}</span>
            <span className="num tabular-nums">{outNow.toLocaleString()} / {outTarget.toLocaleString()}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-muted/40 overflow-hidden">
            <div className={cn("h-full rounded-full transition-all", barTone)} style={{ width: `${attainPct}%` }} />
          </div>
        </div>
      )}
      {showBpr && realPlantId && (
        <Link
          to="/bpr"
          search={{ plant: realPlantId, line: line.id }}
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
