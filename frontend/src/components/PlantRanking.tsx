import { ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { ResponsiveContainer, LineChart, Line } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Direction = "up" | "down" | "flat";

export interface PlantRankingRow {
  plantId: string;
  name: string;
  location?: string;
  /** Numeric value used to sort and display. */
  value: number;
  /** Pre-formatted display string (e.g. "84.8%", "0.18 tCO₂e/t"). */
  formatted: string;
  /** Optional second value (e.g. badge — "PACKET JUICES" or "3 OPEN ALERTS"). */
  meta?: string;
  /** 30-day trend slice for the sparkline. First → oldest, last → today. */
  trend: number[];
}

export interface PlantRankingProps {
  /** Card title — e.g. "Plant Ranking · OEE". */
  title: string;
  /** Short hint right of title — e.g. "best → worst". */
  hint?: string;
  rows: PlantRankingRow[];
  /** true = lower value is better (e.g. carbon intensity, SEC, incidents). */
  lowerIsBetter?: boolean;
  /** Click row → drill into that plant. */
  onPick?: (plantId: string) => void;
}

export function PlantRanking({ title, hint, rows, lowerIsBetter = false, onPick }: PlantRankingProps) {
  const sorted = [...rows].sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];

  return (
    <Card className="bg-card">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">{title}</CardTitle>
          {hint && (
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{hint}</span>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y divide-border">
          {sorted.map((r) => {
            const isBest = r.plantId === best.plantId;
            const isWorst = r.plantId === worst.plantId;
            const direction = trendDirection(r.trend);
            const accent: "good" | "bad" | "neutral" =
              isBest ? "good" : isWorst ? "bad" : "neutral";
            return (
              <li key={r.plantId}>
                <button
                  onClick={() => onPick?.(r.plantId)}
                  className="w-full text-left flex items-center gap-2.5 px-3 py-2 hover:bg-accent/30 transition"
                >
                  <Arrow accent={accent} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium leading-tight truncate">{r.name}</div>
                    {r.location && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground leading-tight mt-0.5">
                        {r.location}
                        {r.meta && <span className="ml-1.5 text-muted-foreground/80">· {r.meta}</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Sparkline values={r.trend} direction={direction} accent={accent} />
                    <div
                      className={cn(
                        "num text-sm font-semibold tabular-nums text-right min-w-[3.5rem]",
                        accent === "good" && "text-status-running",
                        accent === "bad" && "text-status-down",
                      )}
                    >
                      {r.formatted}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function Arrow({ accent }: { accent: "good" | "bad" | "neutral" }) {
  if (accent === "good") return <ArrowUpRight className="size-3.5 text-status-running shrink-0" />;
  if (accent === "bad") return <ArrowDownRight className="size-3.5 text-status-down shrink-0" />;
  return <Minus className="size-3.5 text-muted-foreground shrink-0" />;
}

function trendDirection(values: number[]): Direction {
  if (values.length < 2) return "flat";
  const head = values.slice(0, Math.max(1, Math.floor(values.length / 3)));
  const tail = values.slice(-Math.max(1, Math.floor(values.length / 3)));
  const avg = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;
  const delta = avg(tail) - avg(head);
  const pct = Math.abs(delta) / Math.max(1e-6, Math.abs(avg(head)));
  if (pct < 0.02) return "flat";
  return delta > 0 ? "up" : "down";
}

function Sparkline({
  values, direction, accent,
}: { values: number[]; direction: Direction; accent: "good" | "bad" | "neutral" }) {
  const color =
    accent === "good" ? "var(--status-running)"
    : accent === "bad" ? "var(--status-down)"
    : direction === "up" ? "var(--status-running)"
    : direction === "down" ? "var(--status-down)"
    : "var(--muted-foreground)";
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="w-16 h-6 opacity-90">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
