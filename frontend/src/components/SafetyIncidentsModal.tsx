import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar, MapPin, AlertTriangle, X, FileImage, ClipboardCheck, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/* ─────────────────────────── Types ─────────────────────────── */

export type IncidentCategory =
  | "violations"
  | "incidents"
  | "nearMiss"
  | "ppe"
  | "capa"
  | "permits";

export interface IncidentEvidence {
  src: string;
  caption?: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  severity: "low" | "med" | "high" | "critical";
  status: "open" | "closed" | "overdue" | "in-progress";
  date: string;
  location: string;
  reporter: string;
  body: string;
  evidence: IncidentEvidence[];
}

/* ─────────────────────────── Styling helpers ────────────────────── */

const SEV_CLS: Record<IncidentRecord["severity"], string> = {
  low:      "bg-status-running/15 text-status-running border-status-running/40",
  med:      "bg-status-warning/15 text-status-warning border-status-warning/40",
  high:     "bg-status-down/15 text-status-down border-status-down/40",
  critical: "bg-status-down text-white border-status-down",
};
const STATUS_CLS: Record<IncidentRecord["status"], string> = {
  open:          "bg-status-warning/15 text-status-warning border-status-warning/40",
  "in-progress": "bg-primary/15 text-primary border-primary/40",
  overdue:       "bg-status-down/15 text-status-down border-status-down/40",
  closed:        "bg-muted text-muted-foreground border-border",
};

// Category-specific evidence. Each category has two images reused for every
// record in that category. Files are served from `public/safety/`.
const EVIDENCE_BY_CATEGORY: Record<IncidentCategory, { images: { src: string; caption: string }[]; fallback: string }> = {
  violations: {
    images: [
      { src: "/safety/violations-1.webp", caption: "CCTV grab · distance violation detected" },
      { src: "/safety/violations-2.jpg",  caption: "Site review · safety boundary breach" },
    ],
    fallback: "https://picsum.photos/seed/safety-violations/900/600",
  },
  incidents: {
    images: [
      { src: "/safety/incidents-1.webp", caption: "Incident scene · operator injured at machine" },
      { src: "/safety/incidents-2.jpg",  caption: "Post-incident review photo" },
    ],
    fallback: "https://picsum.photos/seed/safety-incidents/900/600",
  },
  nearMiss: {
    images: [
      { src: "/safety/near-miss-1.webp", caption: "Overhead camera · forklift + person proximity" },
      { src: "/safety/near-miss-2.webp", caption: "Near-miss area · post-event" },
    ],
    fallback: "https://picsum.photos/seed/safety-near-miss/900/600",
  },
  ppe: {
    images: [
      { src: "/safety/ppe-1.webp", caption: "PPE detection · helmet / vest / gloves audit" },
      { src: "/safety/ppe-2.jpg",  caption: "PPE non-compliance · field observation" },
    ],
    fallback: "https://picsum.photos/seed/safety-ppe/900/600",
  },
  capa: {
    // No images supplied for CAPA — fall back to violations imagery as proxy.
    images: [
      { src: "/safety/violations-1.webp", caption: "Equipment condition flagged for CAPA" },
    ],
    fallback: "https://picsum.photos/seed/safety-capa/900/600",
  },
  permits: {
    // No images supplied — fall back to violations imagery as proxy.
    images: [
      { src: "/safety/violations-2.jpg", caption: "Permit area · controlled access in effect" },
    ],
    fallback: "https://picsum.photos/seed/safety-permits/900/600",
  },
};

/* ─────────────────────────── Per-category templates ───────────────────────
   Each category has a small pool of title/location/severity templates. We
   stamp out exactly `count` records by cycling through the pool, varying
   the date deterministically and stamping a unique ID. This way the modal
   list length matches the KPI value, while only one image is reused as
   evidence on every record (per the simplification you allowed). */

interface Template {
  title: string;
  body: string;
  location: string;
  reporter: string;
  severity: IncidentRecord["severity"];
  status: IncidentRecord["status"];
}

const TEMPLATES: Record<IncidentCategory, { prefix: string; pool: Template[]; titleLabel: string }> = {
  violations: {
    prefix: "V",
    titleLabel: "Violations · 30 days",
    pool: [
      { title: "PPE not worn at oven loading",     body: "Operators observed without heat-resistant gloves at oven outlet.", location: "Masala Line 1 · Oven Z3",       reporter: "EHS · A. Joshi",       severity: "high",     status: "in-progress" },
      { title: "Permit-to-work expired",            body: "Hot-work permit continued past expiry without renewal.",           location: "Utility · Roof access",         reporter: "Supervisor · S. Patil", severity: "med",      status: "open" },
      { title: "SOP breach · interlock bypass",     body: "Guard interlock bypassed with tape during jam clear.",             location: "Masala Line 2 · Cartoner",      reporter: "Operator · R. Kumar",   severity: "critical", status: "overdue" },
      { title: "Hairnet missing · packing aisle",   body: "Two operators observed without hairnets during morning audit.",    location: "Beverage Line 2 · Manual packing", reporter: "Supervisor · S. Patil", severity: "low",      status: "closed" },
      { title: "Hearing protection missing",        body: "Compressor noise 91 dBA; two operators without earplugs.",         location: "Utility · Compressor room",     reporter: "EHS · A. Joshi",       severity: "med",      status: "open" },
      { title: "LOTO procedure skipped",            body: "Maintenance accessed motor enclosure without lockout. Stopped immediately.", location: "Cookie Line · Conveyor", reporter: "Supervisor · J. Mehta",  severity: "high",     status: "in-progress" },
      { title: "Ladder used without spotter",       body: "Single-person ladder use noted on inventory audit.",                location: "Warehouse · Rack 12",           reporter: "EHS · A. Joshi",       severity: "low",      status: "closed" },
      { title: "Chemical decanted without label",   body: "Unlabelled secondary container at QA bench.",                       location: "QA Lab · West bench",           reporter: "QA · M. Iyer",         severity: "med",      status: "closed" },
    ],
  },
  incidents: {
    prefix: "INC",
    titleLabel: "Incidents · 30 days",
    pool: [
      { title: "First-aid · cut while clearing jam", body: "Minor laceration on left index finger during sieve mesh change.", location: "Whole Spice Line · Sieve",       reporter: "EHS · A. Joshi",       severity: "med",      status: "closed" },
      { title: "Recordable · slip on wet floor",     body: "CIP overflow caused operator slip and ankle twist. 2 lost workdays.", location: "Masala Line 1 · Packing aisle", reporter: "EHS · A. Joshi",      severity: "high",     status: "in-progress" },
      { title: "Burn · steam line proximity",        body: "Contact with unlagged section caused superficial forearm burn.",   location: "Utility · Boiler bay",          reporter: "Operator · S. Patil",   severity: "high",     status: "closed" },
      { title: "Eye irritation · misting",           body: "CIP mist drift caused irritation; eye-wash used. Returned to duty.", location: "Beverage Line 1 · CIP zone",   reporter: "EHS · A. Joshi",       severity: "low",      status: "closed" },
      { title: "Sprain · lifting incident",          body: "Operator strain while lifting 35 kg bag without aid.",             location: "Warehouse · Raw bay",           reporter: "Supervisor · J. Mehta",  severity: "med",      status: "in-progress" },
      { title: "Trip · cable across walkway",        body: "Temporary cable left across walkway during PM; minor stumble.",     location: "Cookie Line · Conveyor",        reporter: "Operator · R. Kumar",   severity: "low",      status: "closed" },
    ],
  },
  nearMiss: {
    prefix: "NM",
    titleLabel: "Near-miss reports · 30 days",
    pool: [
      { title: "Forklift braked for pedestrian",     body: "Driver braked hard to avoid pedestrian crossing without yielding.", location: "Warehouse · Aisle B",          reporter: "Driver · J. Mehta",     severity: "med",      status: "closed" },
      { title: "Object dislodged from racking",      body: "Carton fell from upper shelf into empty aisle during retrieval.",   location: "Warehouse · Rack 14",          reporter: "Operator · R. Kumar",   severity: "low",      status: "closed" },
      { title: "Steam line vibration",               body: "Pipe vibration noticed by operator before failure; isolated.",       location: "Utility · Steam manifold",      reporter: "Maintenance · S. Patil", severity: "med",      status: "closed" },
      { title: "Power tool slipped during PM",       body: "Wrench slipped off fastener; no contact with hand.",                 location: "Soap Line · Plodder",           reporter: "Maintenance · S. Patil", severity: "low",      status: "closed" },
      { title: "Spill contained at source",          body: "Sugar syrup spill from inlet pipe contained inside bund.",          location: "Beverage Line 1 · Syrup room",   reporter: "Operator · R. Kumar",   severity: "low",      status: "closed" },
      { title: "Hot oil splash deflected",           body: "Splash guard caught oil droplets from frying line.",                 location: "Cookie Line · Fryer",           reporter: "Operator · M. Iyer",   severity: "med",      status: "closed" },
    ],
  },
  ppe: {
    prefix: "PPE",
    titleLabel: "PPE non-compliance",
    pool: [
      { title: "Hairnet missing · packing",            body: "Two packing operators without hairnets during morning audit.",     location: "Masala Line 2 · Manual packing", reporter: "Supervisor · S. Patil",   severity: "low",  status: "closed" },
      { title: "Hearing protection missing",            body: "Compressor noise survey 91 dBA; operators without earplugs.",      location: "Utility · Compressor room",      reporter: "EHS · A. Joshi",         severity: "med",  status: "open" },
      { title: "Safety glasses off · QA bench",         body: "QA analyst without safety glasses while pouring reagent.",         location: "QA Lab",                          reporter: "QA · M. Iyer",            severity: "med",  status: "closed" },
      { title: "Cut-resistant gloves missing",          body: "Blade-handling task performed with general-purpose gloves.",        location: "Whole Spice Line · Sieve",        reporter: "EHS · A. Joshi",         severity: "high", status: "in-progress" },
      { title: "Heat-resistant gloves missing · oven",  body: "Operator handled hot tray without heat gloves.",                    location: "Cookie Line · Oven Z3",           reporter: "Supervisor · J. Mehta",   severity: "high", status: "in-progress" },
      { title: "Hard hat off in active zone",           body: "Maintenance entered active rack area without hard hat.",            location: "Warehouse · Rack 5",              reporter: "EHS · A. Joshi",         severity: "med",  status: "closed" },
    ],
  },
  capa: {
    prefix: "CAPA",
    titleLabel: "Open CAPA",
    pool: [
      { title: "Tunnel Oven Z3 element drift",          body: "Element drift causing burnt L*. Replace + recalibrate thermal profile.", location: "Cookie Line · Oven Z3",      reporter: "Owner · R. Kumar",  severity: "high",     status: "overdue" },
      { title: "Plodder vacuum stability",              body: "Vacuum fluctuating ±0.2 bar; pump rebuild scheduled.",                   location: "Soap Line · Plodder",         reporter: "Owner · S. Patil",  severity: "med",      status: "in-progress" },
      { title: "Cap torque calibration drift",          body: "Torque heads drifting outside ±0.2 Nm; quarterly calibration overdue.",   location: "Beverage Line 1 · Capper",    reporter: "Owner · M. Iyer",   severity: "med",      status: "open" },
      { title: "Sieve mesh PM overdue",                 body: "Sieve mesh inspection past schedule by 8 days.",                          location: "Whole Spice Line · Sieve",    reporter: "Owner · A. Joshi",  severity: "low",      status: "open" },
      { title: "Boiler O₂ trim · combustion tuning",    body: "Flue O₂ averaging 6.2% vs 3–4% target; combustion tuning scheduled.",     location: "Utility · Boiler bay",        reporter: "Owner · S. Patil",  severity: "high",     status: "in-progress" },
      { title: "Compressed air leak audit",             body: "Baseline drift +9%/14d. Ultrasonic survey scheduled.",                    location: "Utility · Compressed air",     reporter: "Owner · R. Kumar",  severity: "med",      status: "open" },
    ],
  },
  permits: {
    prefix: "PERMIT",
    titleLabel: "Active Permits",
    pool: [
      { title: "Hot-work · boiler bay",          body: "Steam line repair. Fire watch posted, extinguisher staged.",          location: "Utility · Boiler bay",   reporter: "Permit Officer · A. Joshi", severity: "high",     status: "open" },
      { title: "Confined-space · syrup tank",    body: "Atmosphere tested, standby outside, breathing equipment staged.",     location: "Syrup tank · L4",         reporter: "Permit Officer · A. Joshi", severity: "critical", status: "in-progress" },
      { title: "Working at height · roof",       body: "AHU servicing on roof. Harness + anchor verified.",                    location: "Roof · AHU",              reporter: "Permit Officer · A. Joshi", severity: "med",      status: "open" },
      { title: "Electrical isolation · MCC",     body: "LOTO applied to motor feeder for blower rebuild.",                     location: "MCC room · L2",           reporter: "Permit Officer · A. Joshi", severity: "high",     status: "in-progress" },
      { title: "Excavation · drain pit",         body: "Permit for ground excavation near drainage tie-in.",                    location: "Yard · East drain",       reporter: "Permit Officer · A. Joshi", severity: "med",      status: "open" },
      { title: "Lifting operation · pump skid",  body: "Crane lift of 1.2T pump skid into utility bay.",                        location: "Utility · Pump bay",      reporter: "Permit Officer · A. Joshi", severity: "high",     status: "open" },
    ],
  },
};

/* ─────────────────────────── Record generation ──────────────────── */

function dateOffset(baseISO: string, daysAgo: number, hour: number, minute: number) {
  const d = new Date(baseISO);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

function generateRecords(category: IncidentCategory, count: number): IncidentRecord[] {
  const cfg = TEMPLATES[category];
  if (!cfg || count <= 0) return [];
  const ev = EVIDENCE_BY_CATEGORY[category];
  const base = "2026-05-14T00:00:00.000Z";
  const out: IncidentRecord[] = [];
  for (let i = 0; i < count; i++) {
    const t = cfg.pool[i % cfg.pool.length];
    const daysAgo = Math.floor((i * 1.7) % 30);
    const hour = 7 + (i * 3) % 12;
    const minute = (i * 17) % 60;
    out.push({
      id: `${cfg.prefix}-2026-${String(100 + i).padStart(3, "0")}`,
      title: t.title,
      severity: t.severity,
      status: t.status,
      date: dateOffset(base, daysAgo, hour, minute),
      location: t.location,
      reporter: t.reporter,
      body: t.body,
      evidence: ev.images,
    });
  }
  return out;
}

/* ─────────────────────────── Modal ─────────────────────────── */

export function SafetyIncidentsModal({
  category, count, open, onOpenChange,
}: {
  category: IncidentCategory | null;
  /** Number of records to render — must match the KPI value shown on the card. */
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const records = useMemo(
    () => (category ? generateRecords(category, count) : []),
    [category, count],
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<IncidentEvidence | null>(null);
  // record-id -> the CAPA-#### that was raised
  const [raisedCapas, setRaisedCapas] = useState<Record<string, string>>({});
  // record-id whose CAPA form is currently open
  const [capaFormFor, setCapaFormFor] = useState<string | null>(null);
  const [capaOwner, setCapaOwner] = useState("R. Kumar");
  const [capaDue, setCapaDue] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [capaAction, setCapaAction] = useState("");

  if (!category) return null;
  const cfg = TEMPLATES[category];
  // CAPA is only raisable from upstream trigger records, not the CAPA/Permit lists themselves.
  const canRaiseCapa = category === "violations" || category === "incidents" || category === "nearMiss" || category === "ppe";
  const fallbackSrc = EVIDENCE_BY_CATEGORY[category].fallback;
  const swapToFallback = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.dataset.fallback === "1") return; // already swapped
    img.dataset.fallback = "1";
    img.src = fallbackSrc;
  };
  const active = records.find((r) => r.id === activeId) ?? records[0];

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) { setActiveId(null); setLightbox(null); }
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-5xl w-[95vw] p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-4 pb-3 border-b border-border">
          <DialogTitle className="text-base">{cfg.titleLabel}</DialogTitle>
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{records.length} records</div>
        </DialogHeader>
        <div className="grid grid-cols-[280px_1fr] h-[70vh]">
          {/* List pane */}
          <div className="border-r border-border overflow-y-auto">
            {records.map((r) => {
              const isActive = active?.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => { setActiveId(r.id); setLightbox(null); setCapaFormFor(null); setCapaAction(""); }}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b border-border/60 hover:bg-accent/40 transition cursor-pointer",
                    isActive && "bg-accent/60",
                  )}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-[10px] mono text-muted-foreground">{r.id}</span>
                    <span className={cn("inline-flex items-center rounded-full border px-1.5 py-0 text-[9px] uppercase tracking-wider", SEV_CLS[r.severity])}>{r.severity}</span>
                  </div>
                  <div className="text-sm font-medium leading-tight line-clamp-2">{r.title}</div>
                  <div className="mt-1 text-[11px] text-muted-foreground line-clamp-1">{r.location}</div>
                  <div className="mt-1 text-[10px] text-muted-foreground mono">{fmtDate(r.date)}</div>
                </button>
              );
            })}
            {records.length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground">No records.</div>
            )}
          </div>

          {/* Detail pane */}
          {active ? (
            <div className="overflow-y-auto p-5">
              <div className="mb-3">
                <div className="text-[10px] mono text-muted-foreground">{active.id}</div>
                <div className="text-lg font-semibold leading-tight mt-0.5">{active.title}</div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs mb-4">
                <Meta icon={<Calendar className="size-3.5" />} label="Date" value={fmtDate(active.date)} />
                <Meta icon={<MapPin className="size-3.5" />} label="Location" value={active.location} />
              </div>

              <p className="text-sm leading-relaxed text-foreground/90 border-l-2 border-border pl-3 italic">{active.body}</p>

              {canRaiseCapa && (
                <div className="mt-4">
                  {raisedCapas[active.id] ? (
                    <div className="flex items-center gap-2 text-xs rounded-md border border-status-running/40 bg-status-running/10 text-status-running px-3 py-2">
                      <CheckCircle2 className="size-4" />
                      <span>
                        CAPA <span className="font-semibold mono">{raisedCapas[active.id]}</span> raised against this record
                      </span>
                    </div>
                  ) : capaFormFor === active.id ? (
                    <div className="rounded-md border border-border bg-card p-3 space-y-3">
                      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                        <ClipboardCheck className="size-3.5" /> Raise CAPA
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Owner</Label>
                          <Input value={capaOwner} onChange={(e) => setCapaOwner(e.target.value)} className="h-8" />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Due date</Label>
                          <Input type="date" value={capaDue} onChange={(e) => setCapaDue(e.target.value)} className="h-8" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Action plan</Label>
                        <textarea
                          value={capaAction}
                          onChange={(e) => setCapaAction(e.target.value)}
                          placeholder={`Corrective + preventive actions for: ${active.title}`}
                          rows={3}
                          className="selectable w-full text-sm rounded-md border border-border bg-background px-2 py-1.5 outline-none focus:border-primary"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => { setCapaFormFor(null); setCapaAction(""); }}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            if (!capaOwner.trim()) { toast.error("Owner required"); return; }
                            if (!capaAction.trim()) { toast.error("Action plan required"); return; }
                            const capaId = `CAPA-${2300 + Math.floor(Math.random() * 700)}`;
                            setRaisedCapas((prev) => ({ ...prev, [active.id]: capaId }));
                            setCapaFormFor(null);
                            setCapaAction("");
                            toast.success(`${capaId} raised · owner ${capaOwner} · due ${capaDue}`);
                          }}
                        >
                          Create CAPA
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCapaFormFor(active.id)}
                      className="gap-1.5"
                    >
                      <ClipboardCheck className="size-3.5" />
                      Raise CAPA against this {category === "violations" ? "violation" : category === "incidents" ? "incident" : category === "nearMiss" ? "near-miss" : "PPE issue"}
                    </Button>
                  )}
                </div>
              )}

              <div className="mt-5">
                <div className="flex items-center gap-2 mb-2">
                  <FileImage className="size-4 text-muted-foreground" />
                  <span className="text-xs uppercase tracking-wider text-muted-foreground">Evidence</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {active.evidence.map((ev, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setLightbox(ev)}
                      className="group rounded-md border border-border overflow-hidden hover:border-primary/60 transition text-left cursor-pointer bg-card"
                      title="Click to enlarge"
                    >
                      <div className="aspect-[4/3] bg-muted overflow-hidden">
                        <img
                          src={ev.src}
                          alt={ev.caption ?? `evidence ${i + 1}`}
                          loading="lazy"
                          onError={swapToFallback}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                      {ev.caption && (
                        <div className="px-2 py-1.5 text-[11px] text-muted-foreground leading-tight line-clamp-2">{ev.caption}</div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center text-muted-foreground">
              <AlertTriangle className="size-4 mr-2" /> No records in scope
            </div>
          )}
        </div>

        {/* Lightbox */}
        {lightbox && (
          <div
            className="fixed inset-0 z-[60] bg-background/90 backdrop-blur flex items-center justify-center p-6"
            onClick={() => setLightbox(null)}
          >
            <button
              type="button"
              className="absolute top-4 right-4 inline-flex items-center justify-center size-9 rounded-md border border-border bg-card hover:bg-accent cursor-pointer"
              onClick={(e) => { e.stopPropagation(); setLightbox(null); }}
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
            <div className="max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
              <div className="rounded-lg overflow-hidden border border-border bg-card">
                <img
                  src={lightbox.src}
                  alt={lightbox.caption ?? ""}
                  onError={swapToFallback}
                  className="w-full max-h-[80vh] object-contain bg-muted"
                />
                {lightbox.caption && (
                  <div className="px-4 py-2 text-xs text-muted-foreground border-t border-border">{lightbox.caption}</div>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Meta({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <div className="font-medium mt-0.5">{value}</div>
    </div>
  );
}

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
}
