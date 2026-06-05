import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  ChevronDown, ChevronUp, AlertTriangle, ShieldCheck, Activity,
  ScrollText, BarChart3, Clock, IndianRupee, Check, X, Bell, Sparkles,
} from "lucide-react";

// ---------------- Types ----------------
type Category = "release_hold_reject" | "spec_drift" | "predictive_stability" | "compliance_capa" | "spc_action";
type Priority = "high" | "medium" | "low";
type Status = "open" | "accepted" | "dismissed" | "snoozed";

interface RejectionEvent { time: string; stage: string; reason: string; units: number; }
interface Traceback {
  events: RejectionEvent[];
  rootCause: string;
  contributing?: string[];
  confidence: "high" | "medium" | "low";
  hypothesis: string;
  totalUnits: number;
  totalLoss: number;
  totalTimeLost: number;
}
interface TriggerParam { name: string; value: string; spec: string; spark: number[]; ok: boolean; }
interface Rec {
  id: string;
  category: Category;
  priority: Priority;
  status: Status;
  variant: "A" | "B";
  plant: string; line: string; machine: string;
  ageMin: number;
  title: string;
  description: string;
  triggers: TriggerParam[];
  actions: string[];
  estImpact: string;
  traceback?: Traceback;
}

// ---------------- Category meta ----------------
const CATS: Record<Category, { label: string; dot: string; chip: string; ring: string }> = {
  release_hold_reject:  { label: "Release / Hold / Reject", dot: "bg-status-running",  chip: "bg-status-running/15 text-status-running border-status-running/30", ring: "border-l-status-running" },
  spec_drift:           { label: "Spec Drift",              dot: "bg-status-down",     chip: "bg-status-down/15 text-status-down border-status-down/30",          ring: "border-l-status-down" },
  predictive_stability: { label: "Predictive / Stability",  dot: "bg-status-warning",  chip: "bg-status-warning/15 text-status-warning border-status-warning/30", ring: "border-l-status-warning" },
  compliance_capa:      { label: "Compliance / CAPA",       dot: "bg-violet-500",      chip: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30", ring: "border-l-violet-500" },
  spc_action:           { label: "SPC Action",              dot: "bg-sky-500",         chip: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",   ring: "border-l-sky-500" },
};

const PRI: Record<Priority, string> = {
  high:   "bg-status-down text-white",
  medium: "bg-status-warning text-white",
  low:    "bg-muted text-foreground",
};

// ---------------- Seed data (20+ recs, ≥1 Variant B per plant) ----------------
const sp = (...n: number[]) => n;

const SEED: Rec[] = [
  // COOKIES — Mumbai Plant · Cookie Line 1
  { id: "Q-CK1", category: "spec_drift", priority: "high", status: "open", variant: "B",
    plant: "Indore Plant", line: "Cookie Line 1", machine: "Tunnel Oven", ageMin: 4,
    title: "Z3 oven drift caused 23 broken-cookie rejects",
    description: "Replace Z3 element at 14:15 changeover and revert film speed.",
    triggers: [
      { name: "Z3 temp", value: "197°C", spec: "200–210", spark: sp(208, 207, 205, 204, 202, 200, 198, 197), ok: false },
      { name: "Z3 element current", value: "8.2 A", spec: "+18% baseline", spark: sp(6.9, 7.0, 7.1, 7.4, 7.7, 8.0, 8.1, 8.2), ok: false },
      { name: "Cooling exit temp", value: "36°C", spec: "<35", spark: sp(33, 33, 34, 34, 35, 35, 36, 36), ok: false },
    ],
    actions: [
      "Slow band to 92% until repair (immediate)",
      "Replace Z3 element at 14:15 changeover",
      "Revert film speed 42 → 38 m/min",
      "Open CAPA: oven element replacement interval",
    ],
    estImpact: "280 units saved · ₹21,000",
    traceback: {
      events: [
        { time: "09:48", stage: "Flow Wrap", reason: "vision reject",  units: 12 },
        { time: "09:31", stage: "Flow Wrap", reason: "seal failure",   units: 3 },
        { time: "09:15", stage: "FG vision", reason: "L* dark",        units: 8 },
      ],
      rootCause: "Tunnel Oven · Z3 element drift (current +18%)",
      contributing: ["Operator film speed increase 38 → 42 m/min"],
      confidence: "high",
      hypothesis: "Z3 heating element degradation increasing current draw while temp drops; downstream colour/seal failures correlate with the Z3 deviation window starting 09:10.",
      totalUnits: 23, totalLoss: 1725, totalTimeLost: 14,
    },
  },
  { id: "Q-CK2", category: "release_hold_reject", priority: "high", status: "open", variant: "A",
    plant: "Indore Plant", line: "Cookie Line 1", machine: "Batch B240514-03", ageMin: 18,
    title: "B240514-03 ready for release — all CCPs signed, FPY 96.2%",
    description: "BPR complete, all 4 CCPs signed, FPY above target 95%. Ready for QA release.",
    triggers: [
      { name: "BPR completeness", value: "100%", spec: "100%", spark: sp(40, 60, 75, 88, 95, 100), ok: true },
      { name: "CCP pass rate", value: "100%", spec: "100%", spark: sp(100, 100, 100, 100, 100, 100), ok: true },
      { name: "FPY", value: "96.2%", spec: "≥95%", spark: sp(94, 95, 95, 96, 96, 96.2), ok: true },
    ],
    actions: ["QA sign-off in BPR module", "Move pallets to FG bay 4", "Update WMS inventory"],
    estImpact: "Release 8,640 units · ₹648,000 inventory move",
  },
  { id: "Q-CK3", category: "spc_action", priority: "medium", status: "open", variant: "A",
    plant: "Indore Plant", line: "Cookie Line 1", machine: "Check Weigher", ageMin: 32,
    title: "Cpk 1.42 → 1.6+ achievable with moulder die inspection",
    description: "Weight variance trending — die wear suspected on stations 3 & 7.",
    triggers: [
      { name: "Cpk 30-min", value: "1.42", spec: "≥1.33", spark: sp(1.61, 1.58, 1.55, 1.50, 1.47, 1.44, 1.42, 1.42), ok: true },
      { name: "Std dev", value: "0.42 g", spec: "<0.35", spark: sp(0.30, 0.32, 0.34, 0.37, 0.40, 0.42), ok: false },
    ],
    actions: ["Schedule moulder die inspection at next changeover", "Replace stations 3 & 7 inserts", "Verify Cpk after 30 min run"],
    estImpact: "Cpk +0.18 · reject rate −0.4%",
  },
  { id: "Q-CK4", category: "predictive_stability", priority: "medium", status: "open", variant: "A",
    plant: "Indore Plant", line: "Cookie Line 1", machine: "Flour Supplier · Atta Co", ageMin: 80,
    title: "Supplier moisture drifting +0.8% over 5 lots",
    description: "Incoming RM moisture trending up — affects dough hydration and bake colour.",
    triggers: [
      { name: "Lot moisture", value: "13.6%", spec: "≤12.8%", spark: sp(12.5, 12.7, 12.9, 13.2, 13.4, 13.6), ok: false },
    ],
    actions: ["Open supplier scorecard review", "Tighten incoming spec to 12.5%", "Adjust dough water −1.2 L/batch interim"],
    estImpact: "FPY +0.6% next 5 lots",
  },
  { id: "Q-CK5", category: "compliance_capa", priority: "low", status: "open", variant: "A",
    plant: "Indore Plant", line: "Cookie Line 1", machine: "Line", ageMin: 120,
    title: "Nut variant next: lateral flow swab + ultrasonic die clean mandatory",
    description: "Allergen flag triggered for upcoming SKU. Wash + verification required.",
    triggers: [{ name: "Allergen flag", value: "Tree nut", spec: "Wet wash + swab", spark: sp(0, 0, 0, 0, 1), ok: false }],
    actions: ["40-min allergen wet wash", "Lateral flow swab on 5 contact points", "Ultrasonic die clean", "QA sign-off pre-startup"],
    estImpact: "Compliance maintained · cross-contam risk 0",
  },

  // BEVERAGES — Nashik Plant · Beverage Line 1
  { id: "Q-BV1", category: "spec_drift", priority: "high", status: "open", variant: "B",
    plant: "Mumbai Plant", line: "Beverage Line 1", machine: "Carbonator", ageMin: 6,
    title: "CO₂ cylinder running low caused 18 under-fill rejects",
    description: "Switch to cylinder bank B and verify carbonation 3.7–3.9 vol post-change.",
    triggers: [
      { name: "CO₂ pressure", value: "42 bar", spec: ">50", spark: sp(58, 56, 53, 50, 48, 45, 43, 42), ok: false },
      { name: "Fill volume", value: "298 ml", spec: "300±2", spark: sp(300, 300, 299, 299, 298, 298), ok: false },
    ],
    actions: ["Switch to cylinder bank B", "Bleed line and reverify CO₂ vol", "Inhibit filler heads 1–4 until pressure stable"],
    estImpact: "180 units saved · ₹14,400",
    traceback: {
      events: [
        { time: "10:12", stage: "Filler",  reason: "under-fill", units: 11 },
        { time: "09:58", stage: "Inspect", reason: "flat / no fizz", units: 7 },
      ],
      rootCause: "Carbonator · CO₂ supply pressure drop",
      confidence: "high",
      hypothesis: "Cylinder bank A approaching empty — pressure decay correlated 1:1 with under-fill events on heads 1–4.",
      totalUnits: 18, totalLoss: 1440, totalTimeLost: 11,
    },
  },
  { id: "Q-BV2", category: "predictive_stability", priority: "high", status: "open", variant: "A",
    plant: "Mumbai Plant", line: "Beverage Line 1", machine: "Pasteuriser", ageMin: 2,
    title: "PHE divert event 2 min ago — verify temp control, run challenge test",
    description: "Outlet temp dipped to 88°C briefly. Confirm divert valve seated and run thermal challenge.",
    triggers: [
      { name: "Outlet temp", value: "88°C", spec: "≥90", spark: sp(92, 92, 91, 90, 89, 88, 90, 91), ok: false },
      { name: "Divert valve", value: "OPEN→CLOSED", spec: "CLOSED", spark: sp(0, 0, 1, 1, 0, 0), ok: true },
    ],
    actions: ["Run thermocouple challenge", "Inspect divert valve seat", "Hold last 3 min of product"],
    estImpact: "Avoid hold of 2,400 units · ₹192,000",
  },
  { id: "Q-BV3", category: "spc_action", priority: "medium", status: "open", variant: "A",
    plant: "Mumbai Plant", line: "Beverage Line 1", machine: "Rotary Capper", ageMin: 22,
    title: "Head 4 torque Cpk 1.18 — recalibrate head, check cap supplier batch",
    description: "Head 4 torque drift +1.5 Ncm above other heads — possible spring fatigue or off-spec caps.",
    triggers: [
      { name: "Head 4 torque", value: "16.8 Ncm", spec: "12–18", spark: sp(15.0, 15.3, 15.6, 16.0, 16.4, 16.8), ok: true },
      { name: "Cpk Head 4", value: "1.18", spec: "≥1.33", spark: sp(1.45, 1.40, 1.32, 1.26, 1.22, 1.18), ok: false },
    ],
    actions: ["Recalibrate Head 4 spring", "Check cap supplier batch certificate", "Re-verify Cpk after 60 min"],
    estImpact: "Cpk +0.20 · leak risk −60%",
  },
  { id: "Q-BV4", category: "release_hold_reject", priority: "medium", status: "open", variant: "A",
    plant: "Mumbai Plant", line: "Beverage Line 1", machine: "Batch B240514-02", ageMin: 45,
    title: "B240514-02 awaiting incubation — provisional release possible",
    description: "BPR complete, micro pending. Provisional release with hold-at-trade allowed.",
    triggers: [{ name: "BPR completeness", value: "100%", spec: "100%", spark: sp(60, 80, 95, 100), ok: true }],
    actions: ["Provisional release with QA gate", "Lock pallets in QC hold zone", "Release fully on micro pass"],
    estImpact: "Cycle time −18 hr",
  },
  { id: "Q-BV5", category: "compliance_capa", priority: "low", status: "open", variant: "A",
    plant: "Mumbai Plant", line: "Beverage Line 1", machine: "Capper", ageMin: 95,
    title: "Cola → Lemon: taste panel + full CIP (75 min) pre-release",
    description: "Flavour change requires full CIP and trained taste-panel sign-off.",
    triggers: [{ name: "Flavour change", value: "Cola→Lemon", spec: "Full CIP", spark: sp(0, 0, 1), ok: false }],
    actions: ["Full 75-min CIP", "Taste panel: 3 trained tasters", "QA sign-off on first 12 bottles"],
    estImpact: "Cross-flavour risk 0",
  },

  // SOAP — Pune Plant · Soap Line 1
  { id: "Q-SP1", category: "spec_drift", priority: "high", status: "open", variant: "B",
    plant: "Nashik Plant", line: "Soap Line 1", machine: "Plodder", ageMin: 8,
    title: "Vacuum loss caused 14 cracked-bar rejects",
    description: "Clean vacuum filter immediately and reverify −720 to −730 mmHg before resuming.",
    triggers: [
      { name: "Vacuum", value: "−640 mmHg", spec: "<−700", spark: sp(-720, -715, -705, -690, -670, -650, -640), ok: false },
      { name: "Bar weight σ", value: "0.9 g", spec: "<0.5", spark: sp(0.4, 0.5, 0.6, 0.7, 0.8, 0.9), ok: false },
    ],
    actions: ["Stop plodder, clean vacuum filter", "Verify −720 to −730 mmHg", "Resume at 80% throughput for 10 min"],
    estImpact: "120 units saved · ₹9,600",
    traceback: {
      events: [
        { time: "10:18", stage: "Stamping", reason: "cracked bar",  units: 9 },
        { time: "10:02", stage: "Wrapper",  reason: "weight drift", units: 5 },
      ],
      rootCause: "Plodder · vacuum filter saturation",
      confidence: "high",
      hypothesis: "Vacuum decay over 40 min causing entrained air → bar density loss → downstream cracking and weight variance.",
      totalUnits: 14, totalLoss: 1050, totalTimeLost: 9,
    },
  },
  { id: "Q-SP2", category: "release_hold_reject", priority: "high", status: "open", variant: "A",
    plant: "Nashik Plant", line: "Soap Line 1", machine: "Batch B240514-01", ageMin: 12,
    title: "B240514-01 ready for release — 4 CCPs signed, FPY 98.1%",
    description: "All 4 CCPs signed, FPY above target. Ready for QA release.",
    triggers: [
      { name: "FPY", value: "98.1%", spec: "≥97%", spark: sp(96, 97, 97.5, 97.8, 98, 98.1), ok: true },
      { name: "CCP pass rate", value: "100%", spec: "100%", spark: sp(100, 100, 100, 100), ok: true },
    ],
    actions: ["QA sign-off in BPR", "Release pallets to FG bay 2"],
    estImpact: "Release 12,000 bars · ₹360,000",
  },
  { id: "Q-SP3", category: "spc_action", priority: "medium", status: "open", variant: "A",
    plant: "Nashik Plant", line: "Soap Line 1", machine: "Saponification", ageMin: 28,
    title: "Reduce temp 92 → 87°C — free alkali trending up",
    description: "Free alkali approaching 0.10% spec — reduce reactor temperature to slow saponification.",
    triggers: [
      { name: "Free alkali", value: "0.085%", spec: "<0.10", spark: sp(0.06, 0.065, 0.07, 0.075, 0.08, 0.085), ok: true },
      { name: "Reactor temp", value: "92°C", spec: "85–95", spark: sp(88, 89, 90, 91, 92, 92), ok: true },
    ],
    actions: ["Reduce setpoint 92 → 87°C", "Re-test free alkali in 30 min"],
    estImpact: "Avoid 1 batch hold · ₹85,000",
  },
  { id: "Q-SP4", category: "predictive_stability", priority: "low", status: "open", variant: "A",
    plant: "Nashik Plant", line: "Soap Line 1", machine: "Oil Supplier · Vegro", ageMin: 240,
    title: "FFA in incoming oil drifting up — supplier review",
    description: "Free fatty acids trending up over last 8 lots. Long-term shelf-life risk.",
    triggers: [{ name: "FFA", value: "0.18%", spec: "<0.20%", spark: sp(0.10, 0.12, 0.13, 0.15, 0.16, 0.18), ok: true }],
    actions: ["Open supplier scorecard", "Request CoA breakdown last 8 lots"],
    estImpact: "Shelf-life risk mitigated",
  },

  // MASALA — Indore Plant · Masala Line 1
  { id: "Q-MS1", category: "spec_drift", priority: "high", status: "open", variant: "B",
    plant: "Pune Plant", line: "Masala Line 1", machine: "VFFS", ageMin: 5,
    title: "N₂ flow drop caused 47 O₂-high rejects",
    description: "Change N₂ cylinder bank and verify residual O₂ < 2% before resuming pack.",
    triggers: [
      { name: "N₂ flow", value: "12 L/min", spec: ">20", spark: sp(22, 21, 19, 17, 15, 13, 12), ok: false },
      { name: "Residual O₂", value: "4.8%", spec: "<2", spark: sp(1.5, 1.8, 2.4, 3.1, 3.8, 4.5, 4.8), ok: false },
    ],
    actions: ["Change N₂ cylinder bank", "Purge VFFS form tube 60 sec", "Verify O₂ < 2% on 3 consecutive sachets"],
    estImpact: "350 units saved · ₹8,750",
    traceback: {
      events: [
        { time: "10:22", stage: "Pack",     reason: "O₂ high",     units: 28 },
        { time: "10:09", stage: "Pack",     reason: "seal weak",   units: 12 },
        { time: "09:55", stage: "Inspect",  reason: "O₂ marginal", units: 7  },
      ],
      rootCause: "VFFS · N₂ cylinder depletion",
      confidence: "high",
      hypothesis: "N₂ flow decay correlated 1:1 with O₂ rise in headspace; seal weakness from form-tube purge inadequacy.",
      totalUnits: 47, totalLoss: 1175, totalTimeLost: 18,
    },
  },
  { id: "Q-MS2", category: "compliance_capa", priority: "high", status: "open", variant: "A",
    plant: "Pune Plant", line: "Masala Line 1", machine: "Line", ageMin: 30,
    title: "Sesame next: 40 min allergen wet wash + swab + QA sign-off",
    description: "Allergen changeover triggered. Mandatory wet wash and verification.",
    triggers: [{ name: "Allergen flag", value: "Sesame", spec: "Full wash", spark: sp(0, 0, 1), ok: false }],
    actions: ["40-min wet wash all contact surfaces", "ELISA swab on 6 points", "QA sign-off pre-startup"],
    estImpact: "Cross-allergen recall risk eliminated",
  },
  { id: "Q-MS3", category: "spc_action", priority: "medium", status: "open", variant: "A",
    plant: "Pune Plant", line: "Masala Line 1", machine: "Metal Detector", ageMin: 60,
    title: "MD challenge drifting — recalibrate sensitivity",
    description: "Last 3 challenges showed marginal Fe detection — recalibrate before next batch.",
    triggers: [
      { name: "Fe sensitivity", value: "1.8 mm", spec: "≤1.5", spark: sp(1.3, 1.4, 1.5, 1.6, 1.7, 1.8), ok: false },
      { name: "Last challenge", value: "PASS-marginal", spec: "PASS", spark: sp(1, 1, 1, 0.5), ok: false },
    ],
    actions: ["Recalibrate MD against Fe/Non-Fe/SS test pieces", "Document in CAPA log"],
    estImpact: "FSSAI compliance maintained",
  },
  { id: "Q-MS4", category: "predictive_stability", priority: "low", status: "open", variant: "A",
    plant: "Pune Plant", line: "Masala Line 1", machine: "Chilli Supplier · Spice Co", ageMin: 180,
    title: "ASTA in current lot 76 vs target 80 — adjust recipe +2%",
    description: "Lower colour value than target — interim recipe boost to maintain visual.",
    triggers: [{ name: "ASTA value", value: "76", spec: "≥80", spark: sp(82, 81, 80, 78, 77, 76), ok: false }],
    actions: ["Increase chilli dosage +2% in blender recipe", "Notify supplier QA"],
    estImpact: "Consumer complaint risk avoided",
  },

  // PACKET JUICES — Bengaluru Plant · Juice Line 1
  { id: "Q-JU1", category: "spec_drift", priority: "high", status: "open", variant: "B",
    plant: "Bangalore Plant", line: "Juice Line 1", machine: "Aseptic Filler", ageMin: 7,
    title: "H₂O₂ approaching 0.5 ppm — raise tunnel temp +4°C",
    description: "6 leaker rejects last hour. Raise sterilant tunnel temp to ensure full evaporation.",
    triggers: [
      { name: "Residual H₂O₂", value: "0.42 ppm", spec: "<0.5", spark: sp(0.20, 0.25, 0.30, 0.35, 0.40, 0.42), ok: true },
      { name: "Tunnel temp", value: "126°C", spec: "≥130", spark: sp(132, 131, 130, 128, 127, 126), ok: false },
    ],
    actions: ["Raise tunnel temp 126 → 130°C", "Hold last 6 min of product", "Run residual H₂O₂ test on 3 packs"],
    estImpact: "240 units saved · ₹19,200 · regulatory hold avoided",
    traceback: {
      events: [
        { time: "10:25", stage: "Aseptic", reason: "leaker",       units: 3 },
        { time: "10:08", stage: "Aseptic", reason: "seal failure", units: 2 },
        { time: "09:50", stage: "FG",      reason: "leaker",       units: 1 },
      ],
      rootCause: "Aseptic Filler · sterilant tunnel underheat",
      confidence: "high",
      hypothesis: "Tunnel temp drop reduced H₂O₂ evaporation rate; residual sterilant compromised seal integrity downstream.",
      totalUnits: 6, totalLoss: 480, totalTimeLost: 35,
    },
  },
  { id: "Q-JU2", category: "predictive_stability", priority: "high", status: "open", variant: "A",
    plant: "Bangalore Plant", line: "Juice Line 1", machine: "Cartridge Filter", ageMin: 14,
    title: "ΔP 0.62 bar > 0.5 spec — replace cartridge now",
    description: "Filter approaching saturation; replace before next batch to avoid bypass risk.",
    triggers: [
      { name: "ΔP", value: "0.62 bar", spec: "≤0.5", spark: sp(0.30, 0.38, 0.45, 0.52, 0.58, 0.62), ok: false },
      { name: "Outlet turbidity", value: "0.8 NTU", spec: "<1.0", spark: sp(0.4, 0.5, 0.6, 0.7, 0.8), ok: true },
    ],
    actions: ["Replace cartridge at next changeover", "Sanitise housing", "Reset ΔP baseline"],
    estImpact: "Bypass risk 0 · 1 batch loss avoided ₹85,000",
  },
  { id: "Q-JU3", category: "release_hold_reject", priority: "medium", status: "open", variant: "A",
    plant: "Bangalore Plant", line: "Juice Line 1", machine: "Batch B240514-05", ageMin: 50,
    title: "B240514-05 awaiting incubation (5d @ 30°C) — release at day-5 if pass",
    description: "UHT log complete. Standard incubation in progress.",
    triggers: [{ name: "UHT log", value: "Complete", spec: "Complete", spark: sp(0, 50, 100), ok: true }],
    actions: ["Hold pallets in micro-quarantine", "Day-5 micro test", "Release on PASS"],
    estImpact: "Standard release path",
  },
  { id: "Q-JU4", category: "spc_action", priority: "medium", status: "open", variant: "A",
    plant: "Bangalore Plant", line: "Juice Line 1", machine: "UHT", ageMin: 110,
    title: "Steam regulator inspection — 2 divert events this week",
    description: "Repeated divert events suggest regulator instability. Schedule inspection.",
    triggers: [
      { name: "Steam pressure σ", value: "0.18 bar", spec: "<0.10", spark: sp(0.08, 0.10, 0.13, 0.15, 0.17, 0.18), ok: false },
      { name: "Divert frequency", value: "2/wk",     spec: "0/wk",   spark: sp(0, 0, 1, 1, 2, 2),                 ok: false },
    ],
    actions: ["Schedule regulator service Friday", "Run divert valve cycle test"],
    estImpact: "Future divert events −80%",
  },
];

// ---------------- Counters ----------------
function Counters({ recs }: { recs: Rec[] }) {
  const open = recs.filter((r) => r.status === "open").length;
  const high = recs.filter((r) => r.status === "open" && r.priority === "high").length;
  const accepted = 9, dismissed = 3, savings = 9800;
  const acceptanceRate = 71;
  const items = [
    { label: "Open",              value: open.toString(),                   tone: "text-foreground" },
    { label: "High priority",     value: high.toString(),                   tone: "text-status-down" },
    { label: "Accepted today",    value: accepted.toString(),               tone: "text-status-running" },
    { label: "Acceptance rate",   value: `${acceptanceRate}%`,              tone: "text-primary" },
    { label: "Dismissed today",   value: dismissed.toString(),              tone: "text-muted-foreground" },
    { label: "Predicted savings", value: `₹${savings.toLocaleString()}`,    tone: "text-status-warning" },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {items.map((it) => (
        <Card key={it.label} className="bg-card">
          <CardContent className="pt-4 pb-4">
            <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{it.label}</div>
            <div className={`num text-2xl font-semibold mt-1 ${it.tone}`}>{it.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ---------------- Sparkline ----------------
function Sparkline({ data, ok }: { data: number[]; ok: boolean }) {
  const min = Math.min(...data), max = Math.max(...data);
  const w = 80, h = 22;
  const norm = (v: number) => max === min ? h / 2 : h - ((v - min) / (max - min)) * h;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${norm(v).toFixed(1)}`).join(" ");
  const stroke = ok ? "var(--status-running)" : "var(--status-down)";
  return (
    <svg width={w} height={h} className="inline-block">
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={w} cy={norm(data[data.length - 1])} r={2} fill={stroke} />
    </svg>
  );
}

// ---------------- Filter chips ----------------
const ALL_CATEGORIES: { id: "all" | Category; label: string }[] = [
  { id: "all", label: "All" },
  { id: "release_hold_reject", label: "Release / Hold / Reject" },
  { id: "spec_drift", label: "Spec Drift" },
  { id: "predictive_stability", label: "Predictive / Stability" },
  { id: "compliance_capa", label: "Compliance / CAPA" },
  { id: "spc_action", label: "SPC Action" },
];

// ---------------- Main ----------------
export function QualityRecommendationsTab() {
  const [cat, setCat] = useState<"all" | Category>("all");
  const [pri, setPri] = useState<"all" | Priority>("all");
  const [stat, setStat] = useState<"all" | Status>("all");
  const [actioned, setActioned] = useState<Record<string, Status>>({});
  const [drawerRec, setDrawerRec] = useState<Rec | null>(null);

  const recs = useMemo(() => SEED.map((r) => ({ ...r, status: actioned[r.id] ?? r.status })), [actioned]);
  const filtered = useMemo(() => recs.filter((r) =>
    (cat === "all" || r.category === cat) &&
    (pri === "all" || r.priority === pri) &&
    (stat === "all" || r.status === stat)
  ), [recs, cat, pri, stat]);

  const setStatus = (id: string, s: Status) => setActioned((p) => ({ ...p, [id]: s }));

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <Card className="bg-card">
        <CardContent className="pt-4 pb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground w-20">Category</span>
            {ALL_CATEGORIES.map((c) => {
              const active = cat === c.id;
              const meta = c.id !== "all" ? CATS[c.id] : null;
              return (
                <button
                  key={c.id}
                  onClick={() => setCat(c.id)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-colors inline-flex items-center gap-1.5
                    ${active ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted border-border"}`}
                >
                  {meta && <span className={`size-2 rounded-full ${meta.dot}`} />}
                  {c.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground w-20">Priority</span>
              {(["all", "high", "medium", "low"] as const).map((p) => (
                <button key={p} onClick={() => setPri(p)}
                  className={`text-xs px-3 py-1 rounded-md border capitalize ${pri === p ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted border-border"}`}>
                  {p === "all" ? "All" : p}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground w-16">Status</span>
              {(["all", "open", "accepted", "dismissed"] as const).map((s) => (
                <button key={s} onClick={() => setStat(s)}
                  className={`text-xs px-3 py-1 rounded-md border capitalize ${stat === s ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted border-border"}`}>
                  {s === "all" ? "All" : s}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Counters */}
      <Counters recs={recs} />

      {/* Feed */}
      <div className="space-y-3">
        {filtered.length === 0 && (
          <Card className="bg-card">
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No recommendations match the current filters.
            </CardContent>
          </Card>
        )}
        {filtered.map((r) => (
          <RecCard key={r.id} rec={r} onAction={setStatus} onOpenTraceback={() => setDrawerRec(r)} />
        ))}
      </div>

      {/* Reusable Rejection Traceback drawer */}
      <RejectionTracebackDrawer rec={drawerRec} onClose={() => setDrawerRec(null)} />
    </div>
  );
}

// ---------------- Card ----------------
function RecCard({ rec, onAction, onOpenTraceback }: { rec: Rec; onAction: (id: string, s: Status) => void; onOpenTraceback: () => void }) {
  const [openTrace, setOpenTrace] = useState(rec.variant === "B");
  const [openTrig, setOpenTrig] = useState(true);
  const [openAct, setOpenAct] = useState(true);
  const meta = CATS[rec.category];

  const accentForStatus =
    rec.status === "accepted" ? "opacity-70" :
    rec.status === "dismissed" ? "opacity-50" :
    rec.status === "snoozed"   ? "opacity-80" : "";

  return (
    <Card className={`bg-card border-l-4 ${meta.ring} ${accentForStatus} transition-opacity`}>
      <CardContent className="pt-4 pb-4 space-y-3">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2">
          <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${meta.chip}`}>
            <span className={`inline-block size-1.5 rounded-full ${meta.dot} mr-1.5 align-middle`} />
            {meta.label}
          </span>
          <Badge className={`${PRI[rec.priority]} text-[10px] uppercase tracking-wider`}>{rec.priority}</Badge>
          {rec.variant === "B" && (
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-status-down/10 text-status-down border border-status-down/30 inline-flex items-center gap-1">
              <AlertTriangle className="size-3" /> Rejection-driven
            </span>
          )}
          {rec.status !== "open" && (
            <Badge variant="outline" className="text-[10px] uppercase tracking-wider capitalize">{rec.status}</Badge>
          )}
          <div className="ml-auto text-[11px] text-muted-foreground inline-flex items-center gap-1">
            <Clock className="size-3" /> {rec.ageMin} min ago
          </div>
        </div>

        {/* Title + scope */}
        <div>
          <div className="text-[11px] text-muted-foreground font-mono">{rec.plant} · {rec.line} · {rec.machine}</div>
          <div className="text-base font-semibold leading-tight mt-0.5">{rec.title}</div>
          <p className="text-sm text-muted-foreground mt-1">{rec.description}</p>
        </div>

        {/* Variant B — embedded traceback */}
        {rec.variant === "B" && rec.traceback && (
          <Section icon={<ScrollText className="size-3.5" />} title="Rejection Traceback" open={openTrace} onToggle={() => setOpenTrace(!openTrace)}>
            <div className="space-y-3 text-sm">
              <div className="text-xs text-muted-foreground">{rec.traceback.events.length} rejection events linked to this root cause</div>
              <div className="rounded-md border border-border overflow-hidden">
                {rec.traceback.events.map((ev, i) => (
                  <div key={i} className={`flex items-center gap-3 px-3 py-2 text-xs ${i ? "border-t border-border" : ""}`}>
                    <span className="font-mono text-muted-foreground w-12">{ev.time}</span>
                    <span className="flex-1 truncate"><span className="text-foreground">{ev.stage}</span> · <span className="text-muted-foreground">{ev.reason}</span></span>
                    <span className="num font-semibold text-status-down">{ev.units} units</span>
                  </div>
                ))}
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <KV label="Root cause"  value={rec.traceback.rootCause} />
                <KV label="Confidence"  value={<span className="capitalize inline-flex items-center gap-1.5">
                  <span className={`size-1.5 rounded-full ${rec.traceback.confidence === "high" ? "bg-status-running" : rec.traceback.confidence === "medium" ? "bg-status-warning" : "bg-status-down"}`} />
                  {rec.traceback.confidence} · {(rec.traceback.events.length)} corroborating signals
                </span>} />
                <KV label="Total impact" value={
                  <span className="num">{rec.traceback.totalUnits} units · ₹{rec.traceback.totalLoss.toLocaleString()} · {rec.traceback.totalTimeLost} min</span>
                } />
              </div>
              <button onClick={onOpenTraceback} className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                View full traceback →
              </button>
            </div>
          </Section>
        )}

        {/* Triggered by */}
        <Section icon={<Activity className="size-3.5" />} title="Triggered by" open={openTrig} onToggle={() => setOpenTrig(!openTrig)}>
          <div className="space-y-1.5">
            {rec.triggers.map((t, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_auto] sm:grid-cols-[1.4fr_1fr_1fr_auto] items-center gap-3 text-xs py-1">
                <div className="font-medium truncate">{t.name}</div>
                <div className={`num ${t.ok ? "text-foreground" : "text-status-down"}`}>{t.value}</div>
                <div className="text-muted-foreground hidden sm:block">spec {t.spec}</div>
                <Sparkline data={t.spark} ok={t.ok} />
              </div>
            ))}
          </div>
        </Section>

        {/* Recommended actions */}
        <Section icon={<Sparkles className="size-3.5" />} title="Recommended Actions" open={openAct} onToggle={() => setOpenAct(!openAct)}>
          <ol className="space-y-1.5 text-sm list-none">
            {rec.actions.map((a, i) => (
              <li key={i} className="flex gap-3">
                <span className="num text-xs w-5 h-5 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center font-semibold shrink-0 mt-0.5">{i + 1}</span>
                <span>{a}</span>
              </li>
            ))}
          </ol>
        </Section>

        {/* Estimated impact */}
        <div className="rounded-md bg-status-running/10 text-status-running text-sm px-3 py-2 inline-flex items-center gap-2">
          <IndianRupee className="size-3.5" />
          <span>Estimated impact if accepted:</span>
          <span className="font-semibold">{rec.estImpact}</span>
        </div>

        {/* Buttons */}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" onClick={() => onAction(rec.id, "accepted")} disabled={rec.status === "accepted"}>
            <Check className="size-3.5 mr-1" /> Accept & Apply
          </Button>
          <Button size="sm" variant="outline" onClick={() => onAction(rec.id, "snoozed")}>
            <Bell className="size-3.5 mr-1" /> Snooze 15 min
          </Button>
          <Button size="sm" variant="outline" onClick={() => onAction(rec.id, "dismissed")}>
            <X className="size-3.5 mr-1" /> Dismiss with reason
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Section({ icon, title, open, onToggle, children }: {
  icon: React.ReactNode; title: string; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div className="rounded-md border border-border bg-card/50">
      <button onClick={onToggle} className="w-full flex items-center justify-between px-3 py-2 text-xs uppercase tracking-wider text-muted-foreground hover:bg-muted/40 transition-colors">
        <span className="inline-flex items-center gap-2 font-semibold">{icon}{title}</span>
        {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
      </button>
      {open && <div className="px-3 pb-3 pt-1">{children}</div>}
    </div>
  );
}

function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-md bg-muted/40 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="text-sm font-medium mt-0.5">{value}</div>
    </div>
  );
}

// ---------------- Reusable Rejection Traceback Drawer ----------------
export function RejectionTracebackDrawer({ rec, onClose }: { rec: Rec | null; onClose: () => void }) {
  const t = rec?.traceback;
  return (
    <Sheet open={!!rec} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2"><ScrollText className="size-4 text-primary" /> Rejection Traceback</SheetTitle>
        </SheetHeader>
        {rec && t && (
          <div className="mt-4 space-y-5 text-sm">
            <div>
              <div className="text-[11px] font-mono text-muted-foreground">{rec.plant} · {rec.line} · {rec.machine}</div>
              <div className="text-base font-semibold mt-1">{rec.title}</div>
            </div>

            <DrawerSection title="1. Event Summary">
              <div className="grid grid-cols-3 gap-2">
                <KV label="Total units"  value={<span className="num text-status-down">{t.totalUnits}</span>} />
                <KV label="Loss"         value={<span className="num">₹{t.totalLoss.toLocaleString()}</span>} />
                <KV label="Time lost"    value={<span className="num">{t.totalTimeLost} min</span>} />
              </div>
            </DrawerSection>

            <DrawerSection title="2. Linked rejection events">
              <div className="rounded-md border border-border">
                {t.events.map((ev, i) => (
                  <div key={i} className={`flex items-center gap-3 px-3 py-2 text-xs ${i ? "border-t border-border" : ""}`}>
                    <span className="font-mono text-muted-foreground w-12">{ev.time}</span>
                    <span className="flex-1">{ev.stage} · <span className="text-muted-foreground">{ev.reason}</span></span>
                    <span className="num text-status-down font-semibold">{ev.units} units</span>
                  </div>
                ))}
              </div>
            </DrawerSection>

            <DrawerSection title="3. Root cause hypothesis">
              <KV label="Primary" value={t.rootCause} />
              {t.contributing && t.contributing.length > 0 && (
                <div className="mt-2"><KV label="Contributing" value={t.contributing.join(" · ")} /></div>
              )}
              <div className="mt-2"><KV label="Confidence" value={<span className="capitalize">{t.confidence}</span>} /></div>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{t.hypothesis}</p>
            </DrawerSection>

            <DrawerSection title="4. Parameters at rejection">
              <div className="space-y-1.5">
                {rec.triggers.map((tr, i) => (
                  <div key={i} className="grid grid-cols-[1.4fr_1fr_1fr_auto] items-center gap-3 text-xs py-1">
                    <div className="font-medium">{tr.name}</div>
                    <div className={`num ${tr.ok ? "" : "text-status-down"}`}>{tr.value}</div>
                    <div className="text-muted-foreground">spec {tr.spec}</div>
                    <Sparkline data={tr.spark} ok={tr.ok} />
                  </div>
                ))}
              </div>
            </DrawerSection>

            <DrawerSection title="5. Recommended actions">
              <ol className="space-y-1.5">
                {rec.actions.map((a, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="num text-xs w-5 h-5 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center font-semibold shrink-0 mt-0.5">{i + 1}</span>
                    <span>{a}</span>
                  </li>
                ))}
              </ol>
            </DrawerSection>

            <DrawerSection title="6. Linked records">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <KV label="Batch"   value={<span className="font-mono">B240514-{rec.id.slice(-2)}</span>} />
                <KV label="BPR"     value={<span className="font-mono">BPR-{rec.id}</span>} />
                <KV label="CAPA"    value={<span className="font-mono">CAPA-{rec.id.slice(-3)}</span>} />
                <KV label="Operator" value="R. Kumar" />
              </div>
            </DrawerSection>

            <div className="flex gap-2 pt-2">
              <Button size="sm"><ShieldCheck className="size-3.5 mr-1" /> Accept & Apply</Button>
              <Button size="sm" variant="outline"><BarChart3 className="size-3.5 mr-1" /> Open in Analysis</Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground font-semibold mb-2">{title}</div>
      {children}
    </div>
  );
}
