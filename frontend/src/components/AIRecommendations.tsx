import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles } from "lucide-react";
import { lineById, machineById, plantById } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

export type RecKind = "rejection" | "downtime" | "planning";
export type RecPriority = "urgent" | "high" | "med" | "low";

interface Recommendation {
  priority: RecPriority;
  category: string;
  title: string;
  body: string;
  impact?: string;
  unit?: string;
}

/**
 * Context-aware AI recommendations for the data loggers.
 * Shows nothing when the user hasn't picked a line or machine yet.
 */
export function AIRecommendations({
  kind, plantId, lineId, machineId,
}: {
  kind: RecKind;
  plantId?: string;
  lineId?: string;
  machineId?: string;
}) {
  // Only surface recs once there's something specific to talk about
  if (!lineId && !machineId) return null;

  const recs = buildRecs(kind, plantId, lineId, machineId);
  if (recs.length === 0) return null;

  const scopeLabel = (() => {
    if (machineId) {
      const m = machineById(machineId);
      const l = m ? lineById(m.lineId) : undefined;
      return `${m?.name ?? "Machine"} · ${l?.name ?? ""}`;
    }
    if (lineId) {
      const l = lineById(lineId);
      return l?.name ?? "Line";
    }
    return "";
  })();

  return (
    <Card className="bg-card border-primary/30">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          AI Recommendations · {scopeLabel}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {recs.map((r, i) => (
          <div key={i} className="flex items-start gap-3 rounded-md border border-border bg-card p-3">
            <Badge variant="outline" className={cn(
              "shrink-0 text-[10px] uppercase tracking-wider",
              r.priority === "urgent" ? "bg-status-down/15 text-status-down border-status-down/40"
              : r.priority === "high" ? "bg-status-down/10 text-status-down border-status-down/30"
              : r.priority === "med"  ? "bg-status-warning/15 text-status-warning border-status-warning/40"
              :                          "bg-status-running/15 text-status-running border-status-running/40",
            )}>{r.priority}</Badge>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium leading-tight">{r.title}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">{r.body}</div>
            </div>
            <Badge variant="outline" className="shrink-0 text-[10px] tracking-wider uppercase">{r.category}</Badge>
            {r.impact && (
              <div className="text-right shrink-0 ml-1">
                <div className="num text-sm font-semibold text-status-running">{r.impact}</div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{r.unit ?? ""}</div>
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/* ─────────────────────── recommendation generators ─────────────────────── */

function buildRecs(kind: RecKind, plantId?: string, lineId?: string, machineId?: string): Recommendation[] {
  const m = machineId ? machineById(machineId) : undefined;
  const l = lineId ? lineById(lineId) : m ? lineById(m.lineId) : undefined;
  const p = plantId ? plantById(plantId) : l ? plantById(l.plantId) : undefined;

  const product = (l?.product ?? p?.name ?? "").toLowerCase();
  const isSoap     = product.includes("soap");
  const isCookies  = product.includes("cookie");
  const isBev      = product.includes("beverage");
  const isMasala   = product.includes("masala");
  const isJuice    = product.includes("juice");

  if (kind === "rejection") {
    // Quality-flavoured recommendations
    if (machineId && m) {
      const name = m.name.toLowerCase();
      if (name.includes("weigher")) return [
        { priority: "high", category: "Calibration", title: "Recalibrate load cell — drift detected",
          body: `${m.name} reject rate trended +0.4% over last 4 batches. Run zero + span check.`, impact: "−15", unit: "units/batch" },
        { priority: "med",  category: "Process",     title: "Tighten upstream fill nozzle pulse",
          body: "Underweight rate cluster suggests upstream filler speed drift, not weigher fault.", impact: "−8",  unit: "units/batch" },
        { priority: "low",  category: "Maintenance", title: "Schedule conveyor belt inspection",
          body: "Belt slip suspected from cycle time variance. Add to next weekly PM." },
      ];
      if (name.includes("oven") || name.includes("bake")) return [
        { priority: "urgent", category: "Process", title: "Drop Zone-1 setpoint by 4°C",
          body: `${m.name} over-bake rejections in last 2 batches. Belt speed unchanged.`, impact: "−24", unit: "units/batch" },
        { priority: "high",   category: "Maintenance", title: "Inspect burner #2 — fluctuation",
          body: "Outlet temp variance widened past control limits. Likely fouled atomiser." },
        { priority: "low",    category: "Recipe", title: "A/B test alt. flour batch (Atta Co Lot 482)",
          body: "Supplier lot ageing data suggests +3% browning. Trial run recommended." },
      ];
      if (name.includes("filler")) return [
        { priority: "high", category: "Process", title: "Adjust fill-level sensor offset",
          body: `${m.name} foam events high — try +0.5mm sensor offset to compensate.`, impact: "−12", unit: "units/batch" },
        { priority: "med",  category: "Calibration", title: "Re-zero flow meter on next CIP",
          body: "Underweight cluster on head 3 suggests meter drift." },
        { priority: "low",  category: "Maintenance", title: "Replace fill nozzle seals — 200h overdue",
          body: "Small leak likely contributing to fill variability." },
      ];
      if (name.includes("capper") || name.includes("cap")) return [
        { priority: "high", category: "Calibration", title: "Recalibrate torque head #4",
          body: `Cap-loose rejections clustered on one head. Cpk dropped to 1.18.`, impact: "−9", unit: "units/batch" },
        { priority: "med",  category: "Supplier",    title: "Flag closure lot to supplier",
          body: "Latest closure batch dim. out of tolerance — request COA." },
      ];
      if (name.includes("wrapper") || name.includes("sealer")) return [
        { priority: "high", category: "Process", title: "Tune jaw temperature + dwell",
          body: `${m.name} seal-leak rate elevated. Try 145°C / 0.4s.`, impact: "−10", unit: "units/batch" },
        { priority: "low",  category: "Maintenance", title: "Clean sealing jaw residue",
          body: "Film residue build-up reducing heat transfer." },
      ];
      if (name.includes("pulveriser") || name.includes("mill") || name.includes("grinder")) return [
        { priority: "urgent", category: "Maintenance", title: "Mill mesh > spec — replace screen",
          body: `${m.name} mesh < 95% pass 60. Coarse particle rejections high.`, impact: "−35", unit: "units/batch" },
        { priority: "high",   category: "Process",     title: "Reduce feed rate 8%",
          body: "Mill temp + 6°C above baseline indicating overfeed." },
      ];
      // Generic fallback
      return [
        { priority: "med", category: "Process", title: `Review last 24h of ${m.name} reject log`,
          body: "Pattern detection shows 2 spikes correlating with shift handover." },
        { priority: "low", category: "Operator", title: "Refresher SOP for this machine",
          body: "3 different operators in last 7 days — verify all are current." },
      ];
    }
    // Line-level rejection recs
    return [
      { priority: "high", category: "Process", title: "Review CIP cycle frequency",
        body: `${l?.name ?? "Line"} reject rate worsens after 3rd batch on same CIP. Consider tightening to every 2nd.` },
      { priority: "med",  category: "Operator", title: "Pre-batch checklist refresh",
        body: "Two newer operators on this line. Verify weigher zero + fill speed before each batch." },
      { priority: "low",  category: "Supplier", title: isCookies ? "Flag flour lot 482" : isBev ? "Flag CO₂ cylinder vendor" : isSoap ? "Flag NaOH supplier batch" : "Audit raw-material COAs",
        body: "Cluster of similar defects across multiple machines points to upstream input." },
    ];
  }

  if (kind === "downtime") {
    if (machineId && m) return [
      { priority: "urgent", category: "Predictive", title: `${m.name} — vibration trend elevated`,
        body: "RMS +18% over 7-day baseline. Schedule bearing inspection within 48h.", impact: "Avoids ~90", unit: "min/wk DT" },
      { priority: "high",   category: "Preventive", title: "PM overdue by 6 days",
        body: "Lube cycle missed during last weekend shutdown." },
      { priority: "med",    category: "Process",    title: "Reduce micro-stop reset time",
            body: `Last 30 days: avg ${m.name} micro-stop = 4.2 min. Operator coaching opportunity.` },
    ];
    return [
      { priority: "high", category: "Pattern", title: "Changeover dwell — 22% above target",
        body: `${l?.name ?? "Line"} changeover avg 38 min vs 30 min standard. Consider SMED workshop.`, impact: "8", unit: "min/changeover" },
      { priority: "med",  category: "Material", title: "Tighten material staging cadence",
        body: "Film starvation events clustered Tue/Thu. Adjust warehouse pull schedule." },
      { priority: "low",  category: "Operator", title: "Refresh fault-clearance SOP",
        body: "Same wrapper jam recurring — visual aid posted at station may help." },
    ];
  }

  // planning
  if (lineId && l) {
    return [
      { priority: "high", category: "Scheduling", title: "Bundle similar SKUs to cut changeovers",
        body: `${l.name} has 4 changeovers planned this week. Re-sequencing 2 batches saves ~24 min.`, impact: "24", unit: "min/wk" },
      { priority: "med",  category: "Capacity",   title: "Push lower-priority batch to Shift C",
        body: "Shift A is over-allocated by 1.2h. Shift C has slack." },
      { priority: "low",  category: "Supplier",   title: isJuice ? "Confirm pulp delivery for Wed" : isBev ? "Confirm CO₂ delivery for Thu" : "Confirm raw material arrival",
        body: "Forecast suggests stockout risk before next planned batch." },
    ];
  }
  return [];
}
