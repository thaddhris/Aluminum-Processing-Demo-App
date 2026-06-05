// Mock data for the FMCG MES application.
// Realistic structure derived from the FMCG Solutions reference doc.

export type MachineStatus = "running" | "idle" | "down" | "warning" | "changeover";

export interface Plant { id: string; name: string; location: string; }
export interface Line { id: string; plantId: string; name: string; product: string; }
export interface Machine {
  id: string; lineId: string; name: string; type: string; ccp: boolean;
  status: MachineStatus; oee: number; availability: number; performance: number; quality: number;
  critical: boolean; parameters: { name: string; value: string; unit: string; spec: string; ok: boolean }[];
}
export interface DowntimeEvent {
  id: string; machineId: string; startTime: string; endTime: string | null;
  duration: number; reason: string | null; category: "mechanical" | "electrical" | "process" | "changeover" | "no-material" | null;
  loggedBy: string | null;
}
export interface RejectionEvent {
  id: string; machineId: string; time: string; qty: number; reason: string;
  category: "scrap" | "rework"; stage: string; loggedBy: string;
}
export interface PlanItem {
  id: string; lineId: string; sku: string; skuName: string; batchNo: string;
  targetQty: number; actualQty: number; rejectedQty: number; startTime: string; endTime: string;
  scheduleStart: string; actualStart?: string; estCompletion?: string;
  machineName: string; mould?: string;
  status: "scheduled" | "active" | "completed" | "delayed" | "aborted";
  oee: number; availability: number; performance: number; quality: number;
  cycleTime: number; idealCycleTime: number;
  availableHours: number; productionHours: number; downtime: number;
  energyPerTon: number;
}
export interface BPRStep {
  step: number; process: string; cat: string; ccp: boolean;
  checked: string; spec: string; corrective: string;
  signedBy?: string; signedAt?: string; status: "ok" | "pending" | "alert";
}
export interface BPR {
  id: string; batchNo: string; lineId: string; product: string; sku: string;
  startTime: string; endTime: string | null; status: "active" | "released" | "hold";
  operator: string; supervisor: string; targetQty: number; actualQty: number;
  steps: BPRStep[]; machines: string[];
}

// One plant = one product family
export const PLANTS: Plant[] = [
  { id: "P1", name: "Mumbai Plant",      location: "Bhiwandi, MH"     }, // Beverages
  { id: "P2", name: "Indore Plant",    location: "Pithampur, MP"  }, // Cookies
  { id: "P3", name: "Nashik Plant",    location: "Sinnar, MH"     }, // Soap
  { id: "P4", name: "Pune Plant",    location: "Chakan, MH"   }, // Masala
  { id: "P5", name: "Bangalore Plant", location: "Hoskote, KA"    }, // Packet Juices
];

export const LINES: Line[] = [
  // Mumbai — Beverages (3 lines)
  { id: "L2",  plantId: "P1", name: "Beverage Line 1", product: "Beverages" },       // PET Cola
  { id: "L6",  plantId: "P1", name: "Beverage Line 2", product: "Beverages" },       // Can filling
  { id: "L7",  plantId: "P1", name: "Beverage Line 3", product: "Beverages" },       // Glass bottle

  // Indore — Cookies (3 lines)
  { id: "L3",  plantId: "P2", name: "Cookie Line 1",   product: "Cookies"   },       // Choco chip
  { id: "L8",  plantId: "P2", name: "Cookie Line 2",   product: "Cookies"   },       // Butter cookie
  { id: "L9",  plantId: "P2", name: "Wafer Line",      product: "Cookies"   },       // Wafers

  // Nashik — Soap (3 lines)
  { id: "L1",  plantId: "P3", name: "Soap Line 1",     product: "Soap"      },       // Bath soap
  { id: "L10", plantId: "P3", name: "Soap Line 2",     product: "Soap"      },       // Premium bath
  { id: "L11", plantId: "P3", name: "Liquid Soap Line",product: "Soap"      },       // Liquid hand wash

  // Pune — Masala (3 lines)
  { id: "L4",  plantId: "P4", name: "Masala Line 1",   product: "Masala"    },       // Sachet
  { id: "L12", plantId: "P4", name: "Masala Line 2",   product: "Masala"    },       // Premium blends
  { id: "L13", plantId: "P4", name: "Whole Spice Line",product: "Masala"    },       // Whole spices

  // Bangalore — Packet Juices (3 lines)
  { id: "L5",  plantId: "P5", name: "Juice Line 1",    product: "Packet Juices" },   // Mango tetra
  { id: "L14", plantId: "P5", name: "Juice Line 2",    product: "Packet Juices" },   // Mixed-fruit tetra
  { id: "L15", plantId: "P5", name: "Pouch Juice Line",product: "Packet Juices" },   // Pouch pack
];

const mkParam = (name: string, value: string, unit: string, spec: string, ok = true) => ({ name, value, unit, spec, ok });

export const MACHINES: Machine[] = [
  // ─── Nashik · Soap Line 1 (L1) ───────────────────────────────────────────
  { id: "M1", lineId: "L1", name: "Saponification Reactor", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.84, availability: 0.92, performance: 0.94, quality: 0.97,
    parameters: [mkParam("Temperature", "92", "°C", "85-95"), mkParam("pH", "9.8", "", "9-10"), mkParam("Reaction time", "42", "min", "40-45")] },
  { id: "M2", lineId: "L1", name: "Plodder / Extruder", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.78, availability: 0.88, performance: 0.91, quality: 0.97,
    parameters: [mkParam("Vacuum", "-720", "mmHg", "<-700"), mkParam("Bar temp", "48", "°C", "45-50")] },
  { id: "M3", lineId: "L1", name: "Stamping Press", type: "Prod", ccp: false, critical: false, status: "warning", oee: 0.62, availability: 0.71, performance: 0.85, quality: 0.95,
    parameters: [mkParam("Stroke rate", "82", "/min", "85-95", false), mkParam("Die temp", "32", "°C", "25-35")] },
  { id: "M4", lineId: "L1", name: "Wrapper", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.81, availability: 0.90, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M5", lineId: "L1", name: "Check Weigher", type: "QC", ccp: true, critical: true, status: "running", oee: 0.95, availability: 0.99, performance: 0.97, quality: 0.99,
    parameters: [mkParam("Net weight", "100.4", "g", "100±2"), mkParam("Reject rate", "0.4", "%", "<1")] },
  { id: "M6", lineId: "L1", name: "Cartoner", type: "Pack", ccp: false, critical: false, status: "down", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },

  // ─── Mumbai · Beverage Line 1 (L2) — PET Cola ──────────────────────────────
  { id: "M7", lineId: "L2", name: "Carbonator", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.86, availability: 0.93, performance: 0.93, quality: 0.99,
    parameters: [mkParam("CO2 vol", "3.8", "vol", "3.7-3.9"), mkParam("Product temp", "3.2", "°C", "<4")] },
  { id: "M8", lineId: "L2", name: "PET Filler", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.80, availability: 0.89, performance: 0.91, quality: 0.99, parameters: [] },
  { id: "M9", lineId: "L2", name: "Rotary Capper", type: "CCP", ccp: true, critical: true, status: "changeover", oee: 0.0, availability: 0, performance: 0, quality: 0,
    parameters: [mkParam("Torque", "15", "Ncm", "12-18")] },
  { id: "M10", lineId: "L2", name: "Labeller", type: "Pack", ccp: false, critical: false, status: "idle", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },
  { id: "M11", lineId: "L2", name: "Check Weigher", type: "QC", ccp: true, critical: true, status: "idle", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },

  // ─── Indore · Cookie Line 1 (L3) ─────────────────────────────────────────
  { id: "M12", lineId: "L3", name: "Spiral Mixer", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.77, availability: 0.86, performance: 0.91, quality: 0.98,
    parameters: [mkParam("Dough temp", "20", "°C", "18-22")] },
  { id: "M13", lineId: "L3", name: "Rotary Moulder", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.79, availability: 0.88, performance: 0.92, quality: 0.97, parameters: [] },
  { id: "M14", lineId: "L3", name: "Tunnel Oven", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.88, availability: 0.95, performance: 0.94, quality: 0.98,
    parameters: [mkParam("Zone 1", "180", "°C", "175-185"), mkParam("Belt speed", "1.2", "m/min", "1.0-1.4")] },
  { id: "M15", lineId: "L3", name: "Cooling Tunnel", type: "Prod", ccp: false, critical: false, status: "running", oee: 0.92, availability: 0.97, performance: 0.96, quality: 0.99, parameters: [] },
  { id: "M16", lineId: "L3", name: "Flow Wrapper", type: "Pack", ccp: false, critical: false, status: "warning", oee: 0.68, availability: 0.78, performance: 0.86, quality: 0.96, parameters: [] },

  // ─── Pune · Masala Line 1 (L4) ─────────────────────────────────────────
  { id: "M17", lineId: "L4", name: "Roaster", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.81, availability: 0.90, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M18", lineId: "L4", name: "Pulveriser", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.74, availability: 0.84, performance: 0.90, quality: 0.97,
    parameters: [mkParam("Mill temp", "58", "°C", "<60"), mkParam("Mesh", "62", "%", ">95% pass 60", false)] },
  { id: "M19", lineId: "L4", name: "Ribbon Blender", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.83, availability: 0.92, performance: 0.93, quality: 0.97, parameters: [] },
  { id: "M20", lineId: "L4", name: "Sachet Packer", type: "Pack", ccp: false, critical: false, status: "down", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },

  // ─── Bangalore · Juice Line 1 (L5) ───────────────────────────────────────
  { id: "M21", lineId: "L5", name: "Juice Press", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.79, availability: 0.88, performance: 0.92, quality: 0.97, parameters: [] },
  { id: "M22", lineId: "L5", name: "PHE Pasteuriser", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.85, availability: 0.93, performance: 0.93, quality: 0.99,
    parameters: [mkParam("Hold temp", "92", "°C", "90-95"), mkParam("Hold time", "16", "s", "15-20")] },
  { id: "M23", lineId: "L5", name: "Aseptic Filler", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.87, availability: 0.94, performance: 0.94, quality: 0.99, parameters: [] },
  { id: "M24", lineId: "L5", name: "Tetra Wrapper", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.83, availability: 0.92, performance: 0.93, quality: 0.97, parameters: [] },

  // ─── Mumbai · Beverage Line 2 (L6) — Can ───────────────────────────────────
  { id: "M25", lineId: "L6", name: "Carbonator-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.84, availability: 0.92, performance: 0.92, quality: 0.99,
    parameters: [mkParam("CO2 vol", "3.6", "vol", "3.4-3.8"), mkParam("Product temp", "3.5", "°C", "<4")] },
  { id: "M26", lineId: "L6", name: "Can Filler", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.82, availability: 0.91, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M27", lineId: "L6", name: "Can Seamer", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98,
    parameters: [mkParam("Seam thickness", "1.18", "mm", "1.10-1.25"), mkParam("Tightness", "82", "%", ">75")] },
  { id: "M28", lineId: "L6", name: "Date Coder", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.91, availability: 0.96, performance: 0.96, quality: 0.99, parameters: [] },

  // ─── Mumbai · Beverage Line 3 (L7) — Glass ─────────────────────────────────
  { id: "M29", lineId: "L7", name: "Bottle Washer", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.78, availability: 0.88, performance: 0.91, quality: 0.97, parameters: [] },
  { id: "M30", lineId: "L7", name: "Glass Filler", type: "Prod", ccp: false, critical: true, status: "warning", oee: 0.65, availability: 0.75, performance: 0.87, quality: 0.99, parameters: [
    mkParam("Fill level dev", "1.8", "mm", "<1.5", false)] },
  { id: "M31", lineId: "L7", name: "Crown Capper", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.81, availability: 0.91, performance: 0.91, quality: 0.98, parameters: [] },
  { id: "M32", lineId: "L7", name: "EBI Inspector", type: "QC", ccp: true, critical: true, status: "running", oee: 0.94, availability: 0.98, performance: 0.97, quality: 0.99, parameters: [] },

  // ─── Indore · Cookie Line 2 (L8) ─────────────────────────────────────────
  { id: "M33", lineId: "L8", name: "Spiral Mixer-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.81, availability: 0.91, performance: 0.92, quality: 0.97, parameters: [
    mkParam("Dough temp", "21", "°C", "18-22")] },
  { id: "M34", lineId: "L8", name: "Rotary Moulder-2", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.83, availability: 0.92, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M35", lineId: "L8", name: "Tunnel Oven-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.87, availability: 0.94, performance: 0.94, quality: 0.98, parameters: [
    mkParam("Zone 1", "182", "°C", "175-185"), mkParam("Belt speed", "1.3", "m/min", "1.0-1.4")] },
  { id: "M36", lineId: "L8", name: "Flow Wrapper-2", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.79, availability: 0.89, performance: 0.91, quality: 0.97, parameters: [] },

  // ─── Indore · Wafer Line (L9) ────────────────────────────────────────────
  { id: "M37", lineId: "L9", name: "Wafer Batter Mixer", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.72, availability: 0.84, performance: 0.89, quality: 0.96, parameters: [] },
  { id: "M38", lineId: "L9", name: "Wafer Oven", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.76, availability: 0.86, performance: 0.91, quality: 0.97, parameters: [
    mkParam("Plate temp", "165", "°C", "160-170")] },
  { id: "M39", lineId: "L9", name: "Cream Spreader", type: "Prod", ccp: false, critical: true, status: "warning", oee: 0.58, availability: 0.68, performance: 0.86, quality: 0.97, parameters: [
    mkParam("Spread weight", "12.4", "g", "12-14")] },
  { id: "M40", lineId: "L9", name: "Wafer Cutter", type: "Prod", ccp: false, critical: false, status: "running", oee: 0.84, availability: 0.93, performance: 0.93, quality: 0.97, parameters: [] },

  // ─── Nashik · Soap Line 2 (L10) ──────────────────────────────────────────
  { id: "M41", lineId: "L10", name: "Saponification Reactor-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.86, availability: 0.93, performance: 0.94, quality: 0.98,
    parameters: [mkParam("Temperature", "91", "°C", "85-95"), mkParam("pH", "9.6", "", "9-10")] },
  { id: "M42", lineId: "L10", name: "Plodder-2", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.82, availability: 0.91, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M43", lineId: "L10", name: "Stamping Press-2", type: "Prod", ccp: false, critical: false, status: "running", oee: 0.79, availability: 0.89, performance: 0.91, quality: 0.98, parameters: [] },
  { id: "M44", lineId: "L10", name: "Cartoner-2", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.83, availability: 0.92, performance: 0.93, quality: 0.97, parameters: [] },

  // ─── Nashik · Liquid Soap Line (L11) ─────────────────────────────────────
  { id: "M45", lineId: "L11", name: "Surfactant Mixer", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.84, availability: 0.93, performance: 0.92, quality: 0.98,
    parameters: [mkParam("Viscosity", "1850", "cP", "1700-2000")] },
  { id: "M46", lineId: "L11", name: "Bottle Filler", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.80, availability: 0.90, performance: 0.91, quality: 0.97, parameters: [] },
  { id: "M47", lineId: "L11", name: "Pump Capper", type: "CCP", ccp: true, critical: true, status: "changeover", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },
  { id: "M48", lineId: "L11", name: "Labeller-2", type: "Pack", ccp: false, critical: false, status: "idle", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },

  // ─── Pune · Masala Line 2 (L12) ────────────────────────────────────────
  { id: "M49", lineId: "L12", name: "Roaster-2", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.66, availability: 0.78, performance: 0.88, quality: 0.96, parameters: [
    mkParam("Bed temp", "118", "°C", "110-125")] },
  { id: "M50", lineId: "L12", name: "Pulveriser-2", type: "CCP", ccp: true, critical: true, status: "warning", oee: 0.54, availability: 0.66, performance: 0.85, quality: 0.96, parameters: [
    mkParam("Mill temp", "64", "°C", "<60", false)] },
  { id: "M51", lineId: "L12", name: "Ribbon Blender-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.73, availability: 0.84, performance: 0.89, quality: 0.97, parameters: [] },
  { id: "M52", lineId: "L12", name: "Pouch Packer", type: "Pack", ccp: false, critical: false, status: "down", oee: 0.0, availability: 0, performance: 0, quality: 0, parameters: [] },

  // ─── Pune · Whole Spice Line (L13) ─────────────────────────────────────
  { id: "M53", lineId: "L13", name: "Spice Cleaner", type: "Prod", ccp: false, critical: false, status: "running", oee: 0.74, availability: 0.85, performance: 0.90, quality: 0.97, parameters: [] },
  { id: "M54", lineId: "L13", name: "Hammer Mill", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.69, availability: 0.81, performance: 0.88, quality: 0.97, parameters: [] },
  { id: "M55", lineId: "L13", name: "Sifter", type: "QC", ccp: true, critical: true, status: "running", oee: 0.81, availability: 0.91, performance: 0.91, quality: 0.98, parameters: [
    mkParam("Mesh", "98.2", "%", ">95% pass 40")] },
  { id: "M56", lineId: "L13", name: "Pouch Sealer", type: "Pack", ccp: false, critical: false, status: "warning", oee: 0.61, availability: 0.72, performance: 0.85, quality: 0.99, parameters: [] },

  // ─── Bangalore · Juice Line 2 (L14) ──────────────────────────────────────
  { id: "M57", lineId: "L14", name: "Juice Press-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.84, availability: 0.92, performance: 0.93, quality: 0.98, parameters: [] },
  { id: "M58", lineId: "L14", name: "PHE Pasteuriser-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.87, availability: 0.94, performance: 0.94, quality: 0.99, parameters: [
    mkParam("Hold temp", "93", "°C", "90-95"), mkParam("Hold time", "17", "s", "15-20")] },
  { id: "M59", lineId: "L14", name: "Aseptic Filler-2", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.88, availability: 0.95, performance: 0.94, quality: 0.99, parameters: [] },
  { id: "M60", lineId: "L14", name: "Tetra Wrapper-2", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98, parameters: [] },

  // ─── Bangalore · Pouch Juice Line (L15) ──────────────────────────────────
  { id: "M61", lineId: "L15", name: "Blender", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.82, availability: 0.91, performance: 0.92, quality: 0.98,
    parameters: [mkParam("Brix", "12.4", "°Bx", "12-13")] },
  { id: "M62", lineId: "L15", name: "HTST Pasteuriser", type: "CCP", ccp: true, critical: true, status: "running", oee: 0.85, availability: 0.93, performance: 0.93, quality: 0.98, parameters: [] },
  { id: "M63", lineId: "L15", name: "Pouch Filler", type: "Prod", ccp: false, critical: true, status: "running", oee: 0.83, availability: 0.92, performance: 0.92, quality: 0.98, parameters: [] },
  { id: "M64", lineId: "L15", name: "Pouch Cartoner", type: "Pack", ccp: false, critical: false, status: "running", oee: 0.87, availability: 0.95, performance: 0.93, quality: 0.99, parameters: [] },
];

// Stable reference time so SSR and client hydration match.
const now = new Date("2026-05-14T10:30:00.000Z").getTime();
const ago = (m: number) => new Date(now - m * 60_000).toISOString();
const inMin = (m: number) => new Date(now + m * 60_000).toISOString();

// ─── Sustainability per plant (group rolls up from these) ──────────────────
export interface SustainabilityKPI {
  carbon: number;       // tCO2e / tonne
  energy: number;       // kWh / kg
  water: number;        // L / L of product
  wasteDiv: number;     // % waste diverted from landfill
  renewable: number;    // % renewable share
}
export const SUSTAINABILITY_BY_PLANT: Record<string, SustainabilityKPI> = {
  P1: { carbon: 1.6, energy: 0.42, water: 2.3, wasteDiv: 96.5, renewable: 42 },
  P2: { carbon: 1.7, energy: 0.55, water: 2.7, wasteDiv: 95.2, renewable: 38 },
  P3: { carbon: 1.8, energy: 0.48, water: 2.4, wasteDiv: 94.8, renewable: 35 },
  P4: { carbon: 2.3, energy: 0.68, water: 3.1, wasteDiv: 89.4, renewable: 22 },
  P5: { carbon: 1.5, energy: 0.38, water: 2.1, wasteDiv: 97.2, renewable: 48 },
};

// ─── Safety per plant ──────────────────────────────────────────────────────
export interface SafetyKPI {
  daysSinceLTI: number;
  ltifr: number;
  nearMiss: number;        // last 30 days
  ppe: number;             // % compliance
  openCAPA: number;
  overdueCAPA: number;
  activePermits: number;
  expiredPermits: number;
  trainingCurrent: number; // %
  drillCurrent: boolean;
  violations30d: number;   // PPE / permit / SOP violations logged in last 30 days
  incidents30d: number;    // first-aid + recordable safety incidents in last 30 days
}
export const SAFETY_BY_PLANT: Record<string, SafetyKPI> = {
  P1: { daysSinceLTI: 412, ltifr: 0.32, nearMiss: 38, ppe: 96, openCAPA: 3, overdueCAPA: 0, activePermits: 4, expiredPermits: 0, trainingCurrent: 98, drillCurrent: true,  violations30d: 4,  incidents30d: 1 },
  P2: { daysSinceLTI: 295, ltifr: 0.58, nearMiss: 28, ppe: 94, openCAPA: 4, overdueCAPA: 1, activePermits: 3, expiredPermits: 0, trainingCurrent: 96, drillCurrent: true,  violations30d: 6,  incidents30d: 2 },
  P3: { daysSinceLTI: 198, ltifr: 0.71, nearMiss: 32, ppe: 92, openCAPA: 5, overdueCAPA: 1, activePermits: 5, expiredPermits: 0, trainingCurrent: 94, drillCurrent: true,  violations30d: 9,  incidents30d: 3 },
  P4: { daysSinceLTI: 76,  ltifr: 1.42, nearMiss: 18, ppe: 84, openCAPA: 8, overdueCAPA: 3, activePermits: 6, expiredPermits: 1, trainingCurrent: 87, drillCurrent: false, violations30d: 22, incidents30d: 8 },
  P5: { daysSinceLTI: 247, ltifr: 0.45, nearMiss: 34, ppe: 95, openCAPA: 2, overdueCAPA: 0, activePermits: 3, expiredPermits: 0, trainingCurrent: 97, drillCurrent: true,  violations30d: 3,  incidents30d: 1 },
};

// ─── Quality per plant ─────────────────────────────────────────────────────
export interface QualityKPI {
  fpy: number;          // first-pass yield %
  rejectRate: number;   // %
  holds: number;        // batches on QA hold
  complaints: number;   // open customer complaints (last 30d)
  labPass: number;      // % lab samples passing first time
  topDefect: string;
}
export const QUALITY_BY_PLANT: Record<string, QualityKPI> = {
  P1: { fpy: 96.8, rejectRate: 1.4, holds: 2, complaints: 1, labPass: 97.6, topDefect: "Seal leak" },
  P2: { fpy: 96.5, rejectRate: 1.6, holds: 3, complaints: 2, labPass: 96.8, topDefect: "Under-fill" },
  P3: { fpy: 95.1, rejectRate: 2.1, holds: 4, complaints: 3, labPass: 95.4, topDefect: "Cap torque" },
  P4: { fpy: 93.4, rejectRate: 3.8, holds: 7, complaints: 6, labPass: 91.2, topDefect: "Under-weight" },
  P5: { fpy: 97.2, rejectRate: 1.2, holds: 1, complaints: 1, labPass: 98.1, topDefect: "Label skew" },
};

// ─── Cost per plant ────────────────────────────────────────────────────────
export interface CostKPI {
  budgetVar: number;    // % vs plan, +ve = over budget
  materialVar: number;  // %
  energyVar: number;    // %
  laborVar: number;     // %
  otHours: number;      // overtime hours MTD
}
export const COST_BY_PLANT: Record<string, CostKPI> = {
  P1: { budgetVar: -0.8, materialVar: -1.2, energyVar:  0.4, laborVar: -0.6, otHours:  84 },
  P2: { budgetVar:  1.6, materialVar:  1.8, energyVar:  1.2, laborVar:  0.9, otHours: 142 },
  P3: { budgetVar:  2.4, materialVar:  2.1, energyVar:  2.8, laborVar:  1.1, otHours: 168 },
  P4: { budgetVar:  6.2, materialVar:  5.4, energyVar:  6.8, laborVar:  3.6, otHours: 312 },
  P5: { budgetVar: -1.2, materialVar: -1.8, energyVar: -0.5, laborVar: -0.4, otHours:  64 },
};

/* ─── Reason catalogues (must be declared before the event generators) ───── */

export const DOWNTIME_REASONS = [
  { code: "MECH-01", label: "Mechanical breakdown",            category: "mechanical" as const },
  { code: "MECH-02", label: "Bearing / seal failure",          category: "mechanical" as const },
  { code: "MECH-03", label: "Belt / chain failure",            category: "mechanical" as const },
  { code: "MECH-04", label: "Pump failure",                    category: "mechanical" as const },
  { code: "ELEC-01", label: "Electrical fault / trip",         category: "electrical" as const },
  { code: "ELEC-02", label: "Sensor failure",                  category: "electrical" as const },
  { code: "ELEC-03", label: "VFD / drive trip",                category: "electrical" as const },
  { code: "ELEC-04", label: "Control loop reset",              category: "electrical" as const },
  { code: "PROC-01", label: "Process parameter drift",         category: "process" as const },
  { code: "PROC-02", label: "CIP / cleaning in progress",      category: "process" as const },
  { code: "PROC-03", label: "Temperature out of band",         category: "process" as const },
  { code: "PROC-04", label: "Pressure out of band",            category: "process" as const },
  { code: "CHG-01",  label: "SKU changeover",                  category: "changeover" as const },
  { code: "CHG-02",  label: "Format change",                   category: "changeover" as const },
  { code: "CHG-03",  label: "Mould / die change",              category: "changeover" as const },
  { code: "MAT-01",  label: "No material",                     category: "no-material" as const },
  { code: "MAT-02",  label: "Upstream starvation",             category: "no-material" as const },
  { code: "MAT-03",  label: "Film / pouch starvation",         category: "no-material" as const },
];

export const REJECTION_REASONS = [
  // generic / cross-product
  "Underweight", "Overweight", "Foreign body", "Mis-label", "Off colour",
  "Date code missing", "Date code blur", "Allergen carry-over", "Hold released early",
  // beverages
  "Cap loose", "Cap torque drift", "Cap tilt", "Fill level low", "Fill level high",
  "Carbonation low", "Carbonation high", "Bottle crack", "Bottle scuff", "Seam defect",
  "Brix off-spec", "Brix drift", "pH out of band", "Label skew", "Label bubble",
  "Pre-form burst", "Vision reject · bottle",
  // cookies / wafer
  "Over-bake", "Under-bake", "Edge crack", "Hairline crack", "Surface burn",
  "Moisture high", "Moisture low", "Cream weight off", "Cream squeeze-out",
  "Vision reject · cookie", "Broken biscuit", "Wafer delamination",
  // soap
  "Stamp mis-impression", "Stamp blur", "Wrapper jam", "Wrapper tear",
  "Soft bar", "Bar warp", "Air void", "Surface bloom",
  // masala / spice
  "Coarse particle", "Particle size off", "Allergen risk", "Moisture high · masala",
  "Color drift", "Aroma off", "Sieve breakthrough", "Pouch seal leak", "MD reject",
  // juices / aseptic
  "Carton seal misalign", "Leaker", "O₂ ingress", "H₂O₂ over-residual", "Seal leak",
  "Straw misplaced", "Carton crush", "Spoilage", "Tetra layer separation",
];

/* ─── Deterministic PRNG + event generators ──────────────────────────────
 * Generates many events per machine so Pareto charts, the rejection logger,
 * and the downtime logger all look realistic. SSR-stable: seeded purely off
 * machine IDs and indices, never Math.random.
 */

function makeRandom(seed: string) {
  let x = 2166136261;
  for (const c of seed) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); }
  return () => {
    x = (x * 9301 + 49297) | 0;
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  };
}

export const REJECTION_REASONS_BY_PRODUCT: Record<string, string[]> = {
  Beverages: [
    // ordered roughly by frequency (Pareto pick favours earlier entries)
    "Cap torque drift", "Cap loose", "Fill level low", "Underweight",
    "Carbonation low", "Brix off-spec", "Label skew", "Date code blur",
    "Cap tilt", "Bottle scuff", "Fill level high", "Carbonation high",
    "Brix drift", "Vision reject · bottle", "Bottle crack", "Pre-form burst",
    "Label bubble", "Seam defect", "Date code missing", "pH out of band",
    "Foreign body", "Off colour",
  ],
  Cookies: [
    "Over-bake", "Edge crack", "Under-bake", "Hairline crack",
    "Underweight", "Cream weight off", "Moisture high", "Surface burn",
    "Vision reject · cookie", "Broken biscuit", "Moisture low",
    "Cream squeeze-out", "Wafer delamination", "Off colour",
    "Foreign body", "Date code missing",
  ],
  Masala: [
    "Coarse particle", "Particle size off", "Moisture high · masala",
    "Pouch seal leak", "Color drift", "MD reject", "Underweight",
    "Sieve breakthrough", "Aroma off", "Allergen risk", "Foreign body",
    "Mis-label", "Date code missing", "Off colour",
  ],
  Soap: [
    "Edge crack", "Stamp mis-impression", "Stamp blur", "Bar warp",
    "Wrapper jam", "Wrapper tear", "Underweight", "Overweight",
    "Air void", "Soft bar", "Surface bloom", "Off colour",
    "Foreign body", "Mis-label",
  ],
  "Packet Juices": [
    "Leaker", "Seal leak", "Carton seal misalign", "O₂ ingress",
    "H₂O₂ over-residual", "Straw misplaced", "Carton crush",
    "Fill level low", "Spoilage", "Tetra layer separation",
    "Date code missing", "Mis-label", "Foreign body",
  ],
};

const REPORTERS_BY_PLANT: Record<string, string[]> = {
  P1: ["V. Mehta", "S. Patil", "A. Singh"],  // Mumbai · Beverages
  P2: ["S. Patil", "N. Iyer"],                // Indore · Cookies
  P3: ["R. Kumar", "A. Singh"],               // Nashik · Soap
  P4: ["P. Joshi"],                            // Pune · Masala
  P5: ["M. Rao"],                              // Bangalore · Juices
};

// Machine-specific rejection-reason pools. Matched in declaration order; first
// hit wins. Keeps the Pareto physically credible — a Roaster only logs colour
// / aroma drift, a Pulveriser only logs particle-size issues, etc. Each list
// is ordered roughly by frequency so the Pareto skew is realistic.
const REJECTION_REASONS_BY_MACHINE: { match: RegExp; reasons: string[] }[] = [
  // ── Masala ──
  { match: /pulveris/i,                     reasons: ["Coarse particle", "Particle size off", "MD reject", "Foreign body"] },
  { match: /hammer.?mill/i,                 reasons: ["Coarse particle", "Particle size off", "Foreign body"] },
  { match: /roaster/i,                      reasons: ["Color drift", "Aroma off", "Off colour"] },
  { match: /ribbon.?blender/i,              reasons: ["MD reject", "Allergen risk", "Foreign body", "Off colour"] },
  { match: /sifter|spice.?cleaner/i,        reasons: ["Sieve breakthrough", "Particle size off", "Foreign body"] },
  { match: /sachet.?packer|pouch.?packer/i, reasons: ["Underweight", "Pouch seal leak", "Date code missing", "Mis-label", "Moisture high · masala"] },
  { match: /pouch.?sealer/i,                reasons: ["Pouch seal leak", "Date code missing"] },

  // ── Beverages ──
  { match: /carbon/i,                       reasons: ["Carbonation low", "Carbonation high", "Brix drift", "Brix off-spec"] },
  { match: /pet.?filler/i,                  reasons: ["Fill level low", "Fill level high", "Underweight", "Pre-form burst"] },
  { match: /(bottle|glass|can).?filler/i,   reasons: ["Fill level low", "Fill level high", "Underweight"] },
  { match: /pasteur/i,                      reasons: ["pH out of band", "Brix off-spec"] },
  { match: /(rotary|crown|pump).?capper/i,  reasons: ["Cap torque drift", "Cap loose", "Cap tilt"] },
  { match: /labell?er/i,                    reasons: ["Label skew", "Label bubble"] },
  { match: /can.?seamer/i,                  reasons: ["Seam defect"] },
  { match: /bottle.?washer/i,               reasons: ["Bottle scuff", "Foreign body"] },
  { match: /date.?coder/i,                  reasons: ["Date code blur", "Date code missing"] },
  { match: /ebi.?inspector/i,               reasons: ["Vision reject · bottle", "Bottle crack", "Bottle scuff"] },

  // ── Cookies ──
  { match: /tunnel.?oven|wafer.?oven/i,     reasons: ["Over-bake", "Under-bake", "Surface burn", "Off colour"] },
  { match: /rotary.?moulder/i,              reasons: ["Underweight", "Hairline crack", "Broken biscuit", "Edge crack"] },
  { match: /cooling.?tunnel/i,              reasons: ["Moisture high", "Moisture low"] },
  { match: /wafer.?batter.?mixer/i,         reasons: ["Cream weight off", "Foreign body"] },
  { match: /wafer.?cutter/i,                reasons: ["Wafer delamination", "Hairline crack"] },
  { match: /cream.?spreader/i,              reasons: ["Cream weight off", "Cream squeeze-out"] },
  { match: /spiral.?mixer/i,                reasons: ["Foreign body", "Off colour"] },
  { match: /flow.?wrapper/i,                reasons: ["Vision reject · cookie", "Off colour"] },

  // ── Soap ──
  { match: /saponif/i,                      reasons: ["Soft bar", "Off colour", "Air void"] },
  { match: /plodder/i,                      reasons: ["Edge crack", "Bar warp", "Surface bloom", "Air void"] },
  { match: /stamping.?press/i,              reasons: ["Stamp mis-impression", "Stamp blur"] },
  { match: /surfactant.?mixer/i,            reasons: ["Off colour", "Foreign body"] },
  // "Wrapper" without a Flow prefix is the soap wrapper.
  { match: /^wrapper$/i,                    reasons: ["Wrapper jam", "Wrapper tear"] },

  // ── Packet juices ──
  { match: /uht/i,                          reasons: ["Spoilage", "Tetra layer separation"] },
  { match: /aseptic.?filler/i,              reasons: ["Leaker", "Seal leak", "H₂O₂ over-residual", "O₂ ingress"] },
  { match: /tetra.?wrapper/i,               reasons: ["Carton seal misalign", "Carton crush"] },
  { match: /juice.?press/i,                 reasons: ["Foreign body", "Off colour"] },
  { match: /^blender$/i,                    reasons: ["Foreign body", "Off colour"] },

  // ── Generic packing / QC (last — only match if nothing specific did) ──
  { match: /check.?weigh/i,                 reasons: ["Underweight"] },
  { match: /cartoner/i,                     reasons: ["Mis-label", "Date code missing"] },
];

/** Public — returns the canonical rejection-reason pool for a given machine
 *  name. Used by the rejection logger to intersect recommendation rows with
 *  what the pareto can actually display, so the two counts line up. */
export function reasonsForMachine(machineName: string, product: string): string[] {
  for (const { match, reasons } of REJECTION_REASONS_BY_MACHINE) {
    if (match.test(machineName)) return reasons;
  }
  return REJECTION_REASONS_BY_PRODUCT[product] ?? REJECTION_REASONS_BY_PRODUCT.Beverages;
}

function generateRejectionEvents(): RejectionEvent[] {
  const out: RejectionEvent[] = [];
  let counter = 0;
  for (const m of MACHINES) {
    const line = LINES.find((l) => l.id === m.lineId);
    if (!line) continue;
    // Reason pool narrowed by machine type so the Pareto is physically credible
    // (Roaster only logs colour/aroma drift, Pulveriser only logs particle issues, etc.).
    const reasons = reasonsForMachine(m.name, line.product);
    const reporters = REPORTERS_BY_PLANT[line.plantId] ?? ["R. Kumar"];
    const rnd = makeRandom("rej-" + m.id);
    const count = 3 + Math.floor(rnd() * 6); // 3–8 events per machine
    for (let i = 0; i < count; i++) {
      // Pareto-shaped reason pick — earlier indices much more likely
      const r1 = rnd();
      const reasonIdx = Math.floor(r1 * r1 * reasons.length);
      const reason = reasons[Math.min(reasons.length - 1, reasonIdx)];
      const qty = 2 + Math.floor(rnd() * 32);             // 2–33 units
      const minsAgo = 15 + Math.floor(rnd() * 880);       // 15 min – ~14 hr ago
      const cat: "scrap" | "rework" = rnd() < 0.55 ? "rework" : "scrap";
      const reporter = reporters[Math.floor(rnd() * reporters.length)];
      out.push({
        id: `RJ-${m.id}-${i}`,
        machineId: m.id,
        time: ago(minsAgo),
        qty,
        reason,
        category: cat,
        stage: m.name,
        loggedBy: reporter,
      });
      counter++;
    }
  }
  void counter;
  return out;
}

function generateDowntimeEvents(): DowntimeEvent[] {
  const out: DowntimeEvent[] = [];
  let openIdx = 0;
  for (const m of MACHINES) {
    const line = LINES.find((l) => l.id === m.lineId);
    if (!line) continue;
    const rnd = makeRandom("dt-" + m.id);
    const count = 1 + Math.floor(rnd() * 4); // 1–4 events per machine
    for (let i = 0; i < count; i++) {
      // Pareto-shape: earlier reasons hit more often
      const r1 = rnd();
      const reasonIdx = Math.floor(r1 * r1 * DOWNTIME_REASONS.length);
      const def = DOWNTIME_REASONS[Math.min(DOWNTIME_REASONS.length - 1, reasonIdx)];
      const duration = 5 + Math.floor(rnd() * 115); // 5–120 min
      const minsAgo = 10 + Math.floor(rnd() * 700); // 10 min – ~12 hr ago
      // Keep ~5 events open across the dataset so the "Open Events" KPI has signal.
      const isOpen = openIdx < 5 && rnd() < 0.18;
      if (isOpen) openIdx++;
      out.push({
        id: `DT-${m.id}-${i}`,
        machineId: m.id,
        startTime: ago(minsAgo),
        endTime: isOpen ? null : ago(minsAgo - duration > 0 ? minsAgo - duration : 5),
        duration,
        reason: def.label,
        category: def.category,
        loggedBy: REPORTERS_BY_PLANT[line.plantId]?.[0] ?? "R. Kumar",
      });
    }
  }
  return out;
}

export const REJECTION_EVENTS: RejectionEvent[] = generateRejectionEvents();

export const DOWNTIME_EVENTS: DowntimeEvent[] = generateDowntimeEvents();

/* The hand-typed event arrays below are retained as comments for reference
 * but no longer used — generators above produce far more events with reasons
 * already filled in.
 */
const _LEGACY_DOWNTIME_EVENTS: DowntimeEvent[] = [
  // currently open
  { id: "D1",  machineId: "M6",  startTime: ago(48),  endTime: null,       duration: 48,  reason: null,                          category: null,           loggedBy: null },
  { id: "D3",  machineId: "M9",  startTime: ago(22),  endTime: null,       duration: 22,  reason: null,                          category: null,           loggedBy: null },
  { id: "D4",  machineId: "M20", startTime: ago(95),  endTime: null,       duration: 95,  reason: null,                          category: null,           loggedBy: null },
  { id: "D8",  machineId: "M52", startTime: ago(140), endTime: null,       duration: 140, reason: null,                          category: null,           loggedBy: null },
  { id: "D9",  machineId: "M47", startTime: ago(34),  endTime: null,       duration: 34,  reason: null,                          category: null,           loggedBy: null },

  // closed (history for pareto / trend)
  { id: "D2",  machineId: "M3",  startTime: ago(125), endTime: ago(118),   duration: 7,   reason: "Die temperature drift",       category: "process",      loggedBy: "R. Kumar" },
  { id: "D5",  machineId: "M2",  startTime: ago(310), endTime: ago(293),   duration: 17,  reason: "Vacuum pump seal change",     category: "mechanical",   loggedBy: "S. Patil" },
  { id: "D6",  machineId: "M16", startTime: ago(180), endTime: ago(168),   duration: 12,  reason: "Film splice",                 category: "no-material",  loggedBy: "A. Singh" },
  { id: "D7",  machineId: "M14", startTime: ago(420), endTime: ago(395),   duration: 25,  reason: "Burner trip — restart",       category: "electrical",   loggedBy: "S. Patil" },
  { id: "D10", machineId: "M30", startTime: ago(260), endTime: ago(232),   duration: 28,  reason: "Filler level sensor cal.",    category: "electrical",   loggedBy: "V. Mehta" },
  { id: "D11", machineId: "M39", startTime: ago(360), endTime: ago(322),   duration: 38,  reason: "Cream temperature drift",     category: "process",      loggedBy: "N. Iyer" },
  { id: "D12", machineId: "M50", startTime: ago(540), endTime: ago(488),   duration: 52,  reason: "Mill bearing replacement",    category: "mechanical",   loggedBy: "P. Joshi" },
  { id: "D13", machineId: "M27", startTime: ago(120), endTime: ago(112),   duration: 8,   reason: "Format changeover",           category: "changeover",   loggedBy: "V. Mehta" },
  { id: "D14", machineId: "M56", startTime: ago(80),  endTime: ago(62),    duration: 18,  reason: "Pouch film starvation",       category: "no-material",  loggedBy: "P. Joshi" },
  { id: "D15", machineId: "M42", startTime: ago(680), endTime: ago(665),   duration: 15,  reason: "SKU changeover",              category: "changeover",   loggedBy: "A. Singh" },
  { id: "D16", machineId: "M22", startTime: ago(240), endTime: ago(228),   duration: 12,  reason: "CIP cycle",                   category: "process",      loggedBy: "M. Rao" },
];

const _LEGACY_REJECTION_EVENTS: RejectionEvent[] = [
  // ─── Nashik · Soap (L1 + L10 + L11) ───
  { id: "R1",  machineId: "M5",  time: ago(15),  qty: 14, reason: "Underweight",          category: "rework", stage: "Check Weigher", loggedBy: "R. Kumar" },
  { id: "R2",  machineId: "M3",  time: ago(45),  qty: 32, reason: "Edge crack",           category: "scrap",  stage: "Stamping",      loggedBy: "R. Kumar" },
  { id: "R7",  machineId: "M5",  time: ago(240), qty: 22, reason: "Overweight",           category: "rework", stage: "Check Weigher", loggedBy: "R. Kumar" },
  { id: "R8",  machineId: "M43", time: ago(110), qty: 12, reason: "Stamp mis-impression", category: "rework", stage: "Stamping",      loggedBy: "A. Singh" },
  { id: "R9",  machineId: "M46", time: ago(70),  qty: 9,  reason: "Cap loose",            category: "scrap",  stage: "Capping",       loggedBy: "A. Singh" },
  { id: "R19", machineId: "M1",  time: ago(330), qty: 6,  reason: "Off colour",           category: "rework", stage: "Saponification",loggedBy: "R. Kumar" },
  { id: "R20", machineId: "M2",  time: ago(280), qty: 11, reason: "Underweight",         category: "rework", stage: "Plodder",       loggedBy: "R. Kumar" },
  { id: "R21", machineId: "M4",  time: ago(150), qty: 8,  reason: "Mis-label",            category: "rework", stage: "Wrapper",       loggedBy: "R. Kumar" },
  { id: "R22", machineId: "M41", time: ago(95),  qty: 5,  reason: "Off colour",           category: "rework", stage: "Saponification",loggedBy: "A. Singh" },
  { id: "R23", machineId: "M42", time: ago(200), qty: 13, reason: "Underweight",         category: "rework", stage: "Plodder",       loggedBy: "A. Singh" },
  { id: "R24", machineId: "M45", time: ago(130), qty: 7,  reason: "Foreign body",         category: "scrap",  stage: "Surfactant Mix",loggedBy: "A. Singh" },

  // ─── Indore · Cookies (L3 + L8 + L9) ───
  { id: "R3",  machineId: "M16", time: ago(90),  qty: 8,  reason: "Seal leak",            category: "scrap",  stage: "Flow Wrapper",  loggedBy: "A. Singh" },
  { id: "R5",  machineId: "M14", time: ago(210), qty: 18, reason: "Over-bake",            category: "scrap",  stage: "Oven",          loggedBy: "S. Patil" },
  { id: "R10", machineId: "M36", time: ago(55),  qty: 11, reason: "Off colour",           category: "rework", stage: "Wrapper",       loggedBy: "S. Patil" },
  { id: "R11", machineId: "M39", time: ago(140), qty: 28, reason: "Underweight",         category: "rework", stage: "Cream Spread",  loggedBy: "N. Iyer" },
  { id: "R25", machineId: "M12", time: ago(220), qty: 9,  reason: "Foreign body",         category: "scrap",  stage: "Spiral Mixer",  loggedBy: "S. Patil" },
  { id: "R26", machineId: "M13", time: ago(115), qty: 16, reason: "Edge crack",           category: "scrap",  stage: "Moulder",       loggedBy: "S. Patil" },
  { id: "R27", machineId: "M33", time: ago(305), qty: 7,  reason: "Under-bake",           category: "rework", stage: "Spiral Mixer 2",loggedBy: "S. Patil" },
  { id: "R28", machineId: "M35", time: ago(180), qty: 12, reason: "Over-bake",            category: "scrap",  stage: "Tunnel Oven 2", loggedBy: "S. Patil" },
  { id: "R29", machineId: "M38", time: ago(85),  qty: 14, reason: "Under-bake",           category: "rework", stage: "Wafer Oven",    loggedBy: "N. Iyer" },
  { id: "R30", machineId: "M40", time: ago(165), qty: 6,  reason: "Edge crack",           category: "scrap",  stage: "Wafer Cutter",  loggedBy: "N. Iyer" },

  // ─── Pune · Masala (L4 + L12 + L13) ───
  { id: "R4",  machineId: "M18", time: ago(140), qty: 6,  reason: "Coarse particle",      category: "rework", stage: "Pulveriser",    loggedBy: "P. Joshi" },
  { id: "R12", machineId: "M50", time: ago(95),  qty: 42, reason: "Coarse particle",      category: "rework", stage: "Pulveriser",    loggedBy: "P. Joshi" },
  { id: "R13", machineId: "M51", time: ago(180), qty: 15, reason: "Foreign body",         category: "scrap",  stage: "Blender",       loggedBy: "P. Joshi" },
  { id: "R14", machineId: "M56", time: ago(40),  qty: 19, reason: "Seal leak",            category: "scrap",  stage: "Pouch Sealer",  loggedBy: "P. Joshi" },
  { id: "R31", machineId: "M17", time: ago(245), qty: 8,  reason: "Off colour",           category: "rework", stage: "Roaster",       loggedBy: "P. Joshi" },
  { id: "R32", machineId: "M19", time: ago(125), qty: 11, reason: "Foreign body",         category: "scrap",  stage: "Ribbon Blender",loggedBy: "P. Joshi" },
  { id: "R33", machineId: "M49", time: ago(195), qty: 9,  reason: "Off colour",           category: "rework", stage: "Roaster 2",     loggedBy: "P. Joshi" },
  { id: "R34", machineId: "M53", time: ago(75),  qty: 5,  reason: "Foreign body",         category: "scrap",  stage: "Spice Cleaner", loggedBy: "P. Joshi" },
  { id: "R35", machineId: "M54", time: ago(155), qty: 13, reason: "Coarse particle",     category: "rework", stage: "Hammer Mill",   loggedBy: "P. Joshi" },
  { id: "R36", machineId: "M55", time: ago(60),  qty: 7,  reason: "Coarse particle",     category: "rework", stage: "Sifter",        loggedBy: "P. Joshi" },

  // ─── Bangalore · Juices (L5 + L14 + L15) ───
  { id: "R6",  machineId: "M23", time: ago(60),  qty: 3,  reason: "Carton seal misalign", category: "scrap",  stage: "Aseptic Fill",  loggedBy: "M. Rao" },
  { id: "R15", machineId: "M59", time: ago(120), qty: 5,  reason: "Mis-label",            category: "rework", stage: "Aseptic Fill 2",loggedBy: "M. Rao" },
  { id: "R37", machineId: "M21", time: ago(200), qty: 4,  reason: "Off colour",           category: "rework", stage: "Juice Press",   loggedBy: "M. Rao" },
  { id: "R38", machineId: "M22", time: ago(105), qty: 6,  reason: "Foreign body",         category: "scrap",  stage: "Pasteuriser",   loggedBy: "M. Rao" },
  { id: "R39", machineId: "M24", time: ago(85),  qty: 4,  reason: "Mis-label",            category: "rework", stage: "Tetra Wrapper", loggedBy: "M. Rao" },
  { id: "R40", machineId: "M57", time: ago(225), qty: 5,  reason: "Off colour",           category: "rework", stage: "Juice Press 2", loggedBy: "M. Rao" },
  { id: "R41", machineId: "M58", time: ago(170), qty: 3,  reason: "Foreign body",         category: "scrap",  stage: "Pasteuriser 2", loggedBy: "M. Rao" },
  { id: "R42", machineId: "M61", time: ago(135), qty: 8,  reason: "Off colour",           category: "rework", stage: "Pouch Blender", loggedBy: "M. Rao" },
  { id: "R43", machineId: "M62", time: ago(265), qty: 6,  reason: "Foreign body",         category: "scrap",  stage: "HTST",          loggedBy: "M. Rao" },
  { id: "R44", machineId: "M63", time: ago(45),  qty: 10, reason: "Seal leak",            category: "scrap",  stage: "Pouch Filler",  loggedBy: "M. Rao" },

  // ─── Mumbai · Beverages (L2 + L6 + L7) ───
  { id: "R16", machineId: "M8",  time: ago(190), qty: 7,  reason: "Underweight",          category: "rework", stage: "PET Filler",    loggedBy: "V. Mehta" },
  { id: "R17", machineId: "M30", time: ago(75),  qty: 21, reason: "Fill level low",       category: "rework", stage: "Glass Filler",  loggedBy: "V. Mehta" },
  { id: "R18", machineId: "M27", time: ago(310), qty: 4,  reason: "Seam defect",          category: "scrap",  stage: "Can Seamer",    loggedBy: "V. Mehta" },
  { id: "R45", machineId: "M7",  time: ago(255), qty: 9,  reason: "Foreign body",         category: "scrap",  stage: "Carbonator",    loggedBy: "V. Mehta" },
  { id: "R46", machineId: "M25", time: ago(160), qty: 6,  reason: "Off colour",           category: "rework", stage: "Carbonator 2",  loggedBy: "V. Mehta" },
  { id: "R47", machineId: "M26", time: ago(100), qty: 12, reason: "Underweight",          category: "rework", stage: "Can Filler",    loggedBy: "V. Mehta" },
  { id: "R48", machineId: "M28", time: ago(50),  qty: 5,  reason: "Mis-label",            category: "rework", stage: "Date Coder",    loggedBy: "V. Mehta" },
  { id: "R49", machineId: "M29", time: ago(220), qty: 8,  reason: "Foreign body",         category: "scrap",  stage: "Bottle Washer", loggedBy: "V. Mehta" },
  { id: "R50", machineId: "M31", time: ago(140), qty: 11, reason: "Cap loose",            category: "scrap",  stage: "Crown Capper",  loggedBy: "V. Mehta" },
  { id: "R51", machineId: "M32", time: ago(80),  qty: 4,  reason: "Mis-label",            category: "rework", stage: "EBI Inspector", loggedBy: "V. Mehta" },
];
void _LEGACY_DOWNTIME_EVENTS; void _LEGACY_REJECTION_EVENTS;

const mkPlan = (
  o: Partial<PlanItem> & { id: string; lineId: string; sku: string; skuName: string; batchNo: string; targetQty: number; actualQty: number; startTime: string; endTime: string; status: PlanItem["status"]; machineName: string; }
): PlanItem => ({
  rejectedQty: Math.round(o.actualQty * 0.01),
  scheduleStart: o.startTime,
  actualStart: o.status === "scheduled" ? undefined : o.startTime,
  estCompletion: o.status === "active" || o.status === "delayed" ? o.endTime : undefined,
  mould: "Mould 1",
  oee: 0.72, availability: 0.88, performance: 0.85, quality: 0.96,
  cycleTime: 6.5, idealCycleTime: 5.8,
  availableHours: 8, productionHours: 6.4, downtime: 0.6,
  energyPerTon: 132.4,
  ...o,
});

export const PLAN: PlanItem[] = [
  // ─── Active batches (one per line where possible) ───
  mkPlan({ id: "PL1",  lineId: "L1",  sku: "SOAP-LAV-100",   skuName: "Lavender Bath Soap 100g",      batchNo: "B240514-01", targetQty: 12000, actualQty: 7820,  startTime: ago(360), endTime: inMin(90),  status: "active",  machineName: "Soap Line 1",       mould: "Mould 1", oee: 0.78, availability: 0.92, performance: 0.91, quality: 0.97 }),
  mkPlan({ id: "PL2",  lineId: "L2",  sku: "BEV-COLA-300",   skuName: "Cola 300ml PET",               batchNo: "B240514-02", targetQty: 18000, actualQty: 12400, startTime: ago(280), endTime: inMin(120), status: "active",  machineName: "Beverage Line 1",   mould: "Mould 2", oee: 0.83, availability: 0.91, performance: 0.93, quality: 0.98 }),
  mkPlan({ id: "PL3",  lineId: "L3",  sku: "CKE-CHOC-75",    skuName: "Choco Chip Cookies 75g",       batchNo: "B240514-03", targetQty: 9000,  actualQty: 6300,  startTime: ago(240), endTime: inMin(60),  status: "active",  machineName: "Cookie Line 1",     mould: "Mould 1", oee: 0.81, availability: 0.90, performance: 0.92, quality: 0.97 }),
  mkPlan({ id: "PL4",  lineId: "L4",  sku: "MAS-GAR-50",     skuName: "Garam Masala 50g",             batchNo: "B240514-04", targetQty: 15000, actualQty: 4200,  startTime: ago(180), endTime: inMin(220), status: "delayed", machineName: "Masala Line 1",     mould: "Mould 3", oee: 0.54, availability: 0.71, performance: 0.83, quality: 0.92 }),
  mkPlan({ id: "PL5",  lineId: "L5",  sku: "JUI-MNG-200",    skuName: "Mango Nectar 200ml Tetra",     batchNo: "B240514-05", targetQty: 20000, actualQty: 14200, startTime: ago(300), endTime: inMin(80),  status: "active",  machineName: "Juice Line 1",      mould: "Mould 2", oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98 }),
  mkPlan({ id: "PL12", lineId: "L6",  sku: "BEV-ENG-250",    skuName: "Energy Drink 250ml Can",       batchNo: "B240514-06", targetQty: 22000, actualQty: 15400, startTime: ago(260), endTime: inMin(110), status: "active",  machineName: "Beverage Line 2",   mould: "Can 1",   oee: 0.84, availability: 0.92, performance: 0.93, quality: 0.98 }),
  mkPlan({ id: "PL13", lineId: "L8",  sku: "CKE-BUT-100",    skuName: "Butter Cookies 100g",          batchNo: "B240514-07", targetQty: 10000, actualQty: 7100,  startTime: ago(220), endTime: inMin(70),  status: "active",  machineName: "Cookie Line 2",     mould: "Mould 4", oee: 0.82, availability: 0.91, performance: 0.92, quality: 0.97 }),
  mkPlan({ id: "PL14", lineId: "L10", sku: "SOAP-SAND-100",  skuName: "Sandalwood Premium Bath 100g", batchNo: "B240514-08", targetQty: 11000, actualQty: 8800,  startTime: ago(360), endTime: inMin(40),  status: "active",  machineName: "Soap Line 2",       mould: "Mould 2", oee: 0.84, availability: 0.92, performance: 0.93, quality: 0.98 }),
  mkPlan({ id: "PL15", lineId: "L14", sku: "JUI-MIX-200",    skuName: "Mixed Fruit 200ml Tetra",      batchNo: "B240514-09", targetQty: 24000, actualQty: 17200, startTime: ago(310), endTime: inMin(95),  status: "active",  machineName: "Juice Line 2",      mould: "Mould 3", oee: 0.88, availability: 0.95, performance: 0.94, quality: 0.99 }),
  mkPlan({ id: "PL16", lineId: "L15", sku: "JUI-APL-200",    skuName: "Apple Pouch 200ml",            batchNo: "B240514-10", targetQty: 18000, actualQty: 11400, startTime: ago(220), endTime: inMin(130), status: "active",  machineName: "Pouch Juice Line",  mould: "Pouch 1", oee: 0.85, availability: 0.93, performance: 0.93, quality: 0.98 }),
  mkPlan({ id: "PL17", lineId: "L13", sku: "MAS-TRM-200",    skuName: "Turmeric Whole 200g",          batchNo: "B240514-11", targetQty: 8000,  actualQty: 5200,  startTime: ago(280), endTime: inMin(150), status: "active",  machineName: "Whole Spice Line",  mould: "Mould 1", oee: 0.71, availability: 0.83, performance: 0.89, quality: 0.96 }),
  mkPlan({ id: "PL29", lineId: "L11", sku: "SOAP-TEA-250",   skuName: "Tea Tree Hand Wash 250ml",     batchNo: "B240514-22", targetQty: 16000, actualQty: 11200, startTime: ago(260), endTime: inMin(100), status: "active",  machineName: "Liquid Soap Line",  mould: "Mould 1", oee: 0.82, availability: 0.92, performance: 0.92, quality: 0.97 }),

  // ─── Delayed / aborted (problem batches) ───
  mkPlan({ id: "PL18", lineId: "L12", sku: "MAS-PRM-100",    skuName: "Premium Garam Masala 100g",    batchNo: "B240514-12", targetQty: 10000, actualQty: 2400,  startTime: ago(220), endTime: inMin(280), status: "delayed", machineName: "Masala Line 2",     mould: "Mould 5", oee: 0.42, availability: 0.58, performance: 0.81, quality: 0.90 }),
  mkPlan({ id: "PL19", lineId: "L9",  sku: "CKE-WAF-50",     skuName: "Choco Wafer 50g",              batchNo: "B240514-13", targetQty: 14000, actualQty: 3800,  startTime: ago(300), endTime: inMin(180), status: "delayed", machineName: "Wafer Line",        mould: "Plate 1", oee: 0.48, availability: 0.62, performance: 0.84, quality: 0.92 }),
  mkPlan({ id: "PL9",  lineId: "L4",  sku: "MAS-CHA-50",     skuName: "Chai Masala 50g",              batchNo: "B240514-14", targetQty: 12000, actualQty: 3200,  startTime: ago(420), endTime: ago(60),    status: "aborted", machineName: "Masala Line 1",     mould: "Mould 1", oee: 0.31, availability: 0.45, performance: 0.80, quality: 0.86 }),

  // ─── Changeover / paused (Mumbai L7 glass — capper in cleaning) ───
  // (no plan needed; line is mid-changeover; covered by machine status)

  // ─── Scheduled (upcoming) ───
  mkPlan({ id: "PL6",  lineId: "L1",  sku: "SOAP-ROSE-100",  skuName: "Rose Bath Soap 100g",          batchNo: "B240514-15", targetQty: 12000, actualQty: 0,     startTime: inMin(120), endTime: inMin(480), status: "scheduled", machineName: "Soap Line 1"     }),
  mkPlan({ id: "PL7",  lineId: "L3",  sku: "CKE-OAT-75",     skuName: "Oat Cookies 75g",              batchNo: "B240514-16", targetQty: 9000,  actualQty: 0,     startTime: inMin(90),  endTime: inMin(380), status: "scheduled", machineName: "Cookie Line 1",   mould: "Mould 2" }),
  mkPlan({ id: "PL8",  lineId: "L2",  sku: "BEV-LEM-300",    skuName: "Lemon Soda 300ml PET",         batchNo: "B240514-17", targetQty: 18000, actualQty: 0,     startTime: inMin(200), endTime: inMin(540), status: "scheduled", machineName: "Beverage Line 1" }),
  mkPlan({ id: "PL20", lineId: "L7",  sku: "BEV-SODA-300",   skuName: "Soda Water 300ml Glass",       batchNo: "B240514-18", targetQty: 14000, actualQty: 0,     startTime: inMin(40),  endTime: inMin(360), status: "scheduled", machineName: "Beverage Line 3" }),
  mkPlan({ id: "PL21", lineId: "L11", sku: "SOAP-HW-250",    skuName: "Lemon Hand Wash 250ml",        batchNo: "B240514-19", targetQty: 16000, actualQty: 0,     startTime: inMin(60),  endTime: inMin(420), status: "scheduled", machineName: "Liquid Soap Line"}),
  mkPlan({ id: "PL22", lineId: "L8",  sku: "CKE-CARDA-75",   skuName: "Cardamom Cookies 75g",         batchNo: "B240514-20", targetQty: 9000,  actualQty: 0,     startTime: inMin(180), endTime: inMin(520), status: "scheduled", machineName: "Cookie Line 2"   }),
  mkPlan({ id: "PL23", lineId: "L14", sku: "JUI-ORG-200",    skuName: "Orange Tetra 200ml",           batchNo: "B240514-21", targetQty: 22000, actualQty: 0,     startTime: inMin(150), endTime: inMin(560), status: "scheduled", machineName: "Juice Line 2"    }),

  // ─── Completed (today / yesterday) ───
  // Durations chosen so actual time > standard time for each product, matching
  // BPR Timeline's standard-vs-actual rule (std hrs by product:
  // Soap 9 · Cookies 8 · Beverages 10 · Packet Juices 11 · Masala 12).
  // actualQty equals targetQty so completed plans render at 100% progress.
  mkPlan({ id: "PL10", lineId: "L1",  sku: "SOAP-NEEM-100",  skuName: "Neem Bath Soap 100g",          batchNo: "B240513-31", targetQty: 12000, actualQty: 12000, startTime: ago(630),  endTime: ago(60),   status: "completed", machineName: "Soap Line 1",     oee: 0.88, availability: 0.95, performance: 0.94, quality: 0.99 }), // 9.5 hr vs std 9
  mkPlan({ id: "PL11", lineId: "L3",  sku: "CKE-BUTTER-75",  skuName: "Butter Cookies 75g",           batchNo: "B240513-32", targetQty: 9000,  actualQty: 9000,  startTime: ago(585),  endTime: ago(45),   status: "completed", machineName: "Cookie Line 1",   mould: "Mould 3", oee: 0.85, availability: 0.94, performance: 0.93, quality: 0.97 }), // 9 hr vs std 8
  mkPlan({ id: "PL24", lineId: "L6",  sku: "BEV-COLA-250",   skuName: "Cola 250ml Can",               batchNo: "B240513-33", targetQty: 20000, actualQty: 20000, startTime: ago(762),  endTime: ago(90),   status: "completed", machineName: "Beverage Line 2", oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98 }), // 11.2 hr vs std 10
  mkPlan({ id: "PL25", lineId: "L10", sku: "SOAP-COCO-100",  skuName: "Coconut Bath Soap 100g",       batchNo: "B240513-34", targetQty: 11000, actualQty: 11000, startTime: ago(675),  endTime: ago(75),   status: "completed", machineName: "Soap Line 2",     oee: 0.87, availability: 0.94, performance: 0.94, quality: 0.99 }), // 10 hr vs std 9
  mkPlan({ id: "PL26", lineId: "L14", sku: "JUI-GUA-200",    skuName: "Guava 200ml Tetra",            batchNo: "B240513-35", targetQty: 22000, actualQty: 22000, startTime: ago(810),  endTime: ago(60),   status: "completed", machineName: "Juice Line 2",    oee: 0.89, availability: 0.96, performance: 0.94, quality: 0.99 }), // 12.5 hr vs std 11
  mkPlan({ id: "PL27", lineId: "L15", sku: "JUI-LITCHI-200", skuName: "Litchi Pouch 200ml",           batchNo: "B240513-36", targetQty: 18000, actualQty: 18000, startTime: ago(810),  endTime: ago(90),   status: "completed", machineName: "Pouch Juice Line",oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98 }), // 12 hr vs std 11
  mkPlan({ id: "PL28", lineId: "L4",  sku: "MAS-CHAT-50",    skuName: "Chaat Masala 50g",             batchNo: "B240513-37", targetQty: 12000, actualQty: 12000, startTime: ago(885),  endTime: ago(45),   status: "completed", machineName: "Masala Line 1",   oee: 0.72, availability: 0.84, performance: 0.89, quality: 0.96 }), // 14 hr vs std 12
  // Mumbai — fill remaining beverage lines (L2, L7)
  mkPlan({ id: "PL30", lineId: "L2",  sku: "BEV-COLA-500",   skuName: "Cola 500ml PET",               batchNo: "B240513-38", targetQty: 18000, actualQty: 18000, startTime: ago(840),  endTime: ago(180),  status: "completed", machineName: "Beverage Line 1", mould: "Mould 2", oee: 0.85, availability: 0.93, performance: 0.93, quality: 0.98 }), // 11 hr vs std 10
  mkPlan({ id: "PL31", lineId: "L7",  sku: "BEV-SODA-300",   skuName: "Soda Water 300ml Glass",       batchNo: "B240513-39", targetQty: 14000, actualQty: 14000, startTime: ago(870),  endTime: ago(180),  status: "completed", machineName: "Beverage Line 3", mould: "Bottle 1", oee: 0.83, availability: 0.92, performance: 0.92, quality: 0.98 }), // 11.5 hr vs std 10
  // Indore — fill remaining cookie lines (L8, L9)
  mkPlan({ id: "PL32", lineId: "L8",  sku: "CKE-BUT-150",    skuName: "Butter Cookies 150g Premium",  batchNo: "B240513-40", targetQty: 10000, actualQty: 10000, startTime: ago(660),  endTime: ago(120),  status: "completed", machineName: "Cookie Line 2",   mould: "Mould 4", oee: 0.84, availability: 0.93, performance: 0.92, quality: 0.97 }), // 9 hr vs std 8
  mkPlan({ id: "PL33", lineId: "L9",  sku: "CKE-WAF-50",     skuName: "Choco Wafer 50g",              batchNo: "B240513-41", targetQty: 14000, actualQty: 14000, startTime: ago(690),  endTime: ago(120),  status: "completed", machineName: "Wafer Line",      mould: "Plate 1", oee: 0.78, availability: 0.89, performance: 0.91, quality: 0.96 }), // 9.5 hr vs std 8
  // Nashik — fill remaining soap line (L11)
  mkPlan({ id: "PL34", lineId: "L11", sku: "SOAP-LEM-250",   skuName: "Lemon Hand Wash 250ml",        batchNo: "B240513-42", targetQty: 16000, actualQty: 16000, startTime: ago(720),  endTime: ago(120),  status: "completed", machineName: "Liquid Soap Line",mould: "Mould 1", oee: 0.86, availability: 0.94, performance: 0.93, quality: 0.98 }), // 10 hr vs std 9
  // Pune — fill remaining masala lines (L12, L13)
  mkPlan({ id: "PL35", lineId: "L12", sku: "MAS-PRM-100",    skuName: "Premium Garam Masala 100g",    batchNo: "B240513-43", targetQty: 10000, actualQty: 10000, startTime: ago(900),  endTime: ago(60),   status: "completed", machineName: "Masala Line 2",   mould: "Mould 5", oee: 0.70, availability: 0.83, performance: 0.88, quality: 0.96 }), // 14 hr vs std 12
  mkPlan({ id: "PL36", lineId: "L13", sku: "MAS-CARD-100",   skuName: "Cardamom Whole 100g",          batchNo: "B240513-44", targetQty: 8000,  actualQty: 8000,  startTime: ago(900),  endTime: ago(120),  status: "completed", machineName: "Whole Spice Line",mould: "Mould 1", oee: 0.74, availability: 0.85, performance: 0.89, quality: 0.97 }), // 13 hr vs std 12
  // Bangalore — fill remaining juice line (L5)
  mkPlan({ id: "PL37", lineId: "L5",  sku: "JUI-MNG-200",    skuName: "Mango Nectar 200ml Tetra",     batchNo: "B240513-45", targetQty: 20000, actualQty: 20000, startTime: ago(840),  endTime: ago(120),  status: "completed", machineName: "Juice Line 1",    mould: "Mould 2", oee: 0.87, availability: 0.94, performance: 0.94, quality: 0.98 }), // 12 hr vs std 11
];

// BPRs are derived from every in-progress plan (active + delayed), one BPR per
// plan — not one per line. Keeps BPR Timeline aligned with Planning's "Active"
// column which lumps both statuses. Lines with multiple in-progress batches
// (rare but real) each get their own BPR row.
export const BPRS: BPR[] = PLAN.filter((p) => p.status === "active" || p.status === "delayed").map((plan, i) => {
  const line = LINES.find((l) => l.id === plan.lineId);
  if (!line) return null;
  const machines = MACHINES.filter((m) => m.lineId === plan.lineId).map((m) => m.id);
  const steps: BPRStep[] = [
    { step: 1, process: "RM Receiving", cat: "QC", ccp: false, checked: "COA, lot, weight", spec: "Per spec", corrective: "Quarantine", status: "ok", signedBy: "QA-1", signedAt: ago(360) },
    { step: 2, process: "Process Start", cat: "Prod", ccp: true, checked: "Setpoints, recipe", spec: "Recipe locked", corrective: "Re-verify", status: "ok", signedBy: plan.batchNo, signedAt: ago(340) },
    { step: 3, process: "In-Process CCP", cat: "Prod", ccp: true, checked: "Temp / pH / time", spec: "Within range", corrective: "Stop, escalate", status: i % 4 === 3 ? "alert" : "ok", signedAt: ago(180) },
    { step: 4, process: "Check Weigher", cat: "QC", ccp: true, checked: "Net fill, reject %", spec: "±2g", corrective: "Auto-reject", status: "ok", signedAt: ago(60) },
    { step: 5, process: "Secondary Pack", cat: "Pack", ccp: false, checked: "Count, label, code", spec: "Exact", corrective: "Recount", status: "pending" },
    { step: 6, process: "Batch Release", cat: "QC", ccp: false, checked: "All CCPs signed, allergen swab", spec: "<1mg/kg", corrective: "Hold", status: "pending" },
  ];
  return {
    id: `BPR-${plan.batchNo}`, batchNo: plan.batchNo, lineId: plan.lineId, product: line.product, sku: plan.sku,
    startTime: plan.startTime, endTime: null, status: "active",
    operator: "R. Kumar", supervisor: "S. Patil", targetQty: plan.targetQty, actualQty: plan.actualQty,
    steps, machines,
  } as BPR;
}).filter(Boolean) as BPR[];

// Aggregated helpers
export const oeeBy = (lineId?: string) => {
  const list = MACHINES.filter((m) => (!lineId || m.lineId === lineId) && m.status !== "idle" && m.status !== "down");
  if (!list.length) return { oee: 0, a: 0, p: 0, q: 0 };
  const a = list.reduce((s, m) => s + m.availability, 0) / list.length;
  const p = list.reduce((s, m) => s + m.performance, 0) / list.length;
  const q = list.reduce((s, m) => s + m.quality, 0) / list.length;
  return { oee: a * p * q, a, p, q };
};

export const linesByPlant = (plantId?: string) => LINES.filter((l) => !plantId || l.plantId === plantId);

export const machinesByPlant = (plantId?: string) => {
  const lineIds = new Set(linesByPlant(plantId).map((l) => l.id));
  return MACHINES.filter((m) => lineIds.has(m.lineId));
};

export const oeeByPlant = (plantId?: string) => {
  const machines = machinesByPlant(plantId).filter((m) => m.status !== "idle" && m.status !== "down");
  if (!machines.length) return { oee: 0, a: 0, p: 0, q: 0 };
  const a = machines.reduce((s, m) => s + m.availability, 0) / machines.length;
  const p = machines.reduce((s, m) => s + m.performance, 0) / machines.length;
  const q = machines.reduce((s, m) => s + m.quality, 0) / machines.length;
  return { oee: a * p * q, a, p, q };
};

export const trendData = (days = 7) =>
  Array.from({ length: days }, (_, i) => ({
    label: `D-${days - 1 - i}`,
    A: 0.85 + Math.sin(i) * 0.06,
    P: 0.88 + Math.cos(i / 2) * 0.05,
    Q: 0.96 + Math.sin(i / 3) * 0.02,
    OEE: (0.85 + Math.sin(i) * 0.06) * (0.88 + Math.cos(i / 2) * 0.05) * (0.96 + Math.sin(i / 3) * 0.02),
  }));

// ─── Per-plant brand colors (consistent across every dashboard) ─────────────
export const PLANT_COLOR: Record<string, string> = {
  P1: "#00AAFF", // Mumbai — azure
  P2: "#3CC2C0", // Indore — teal
  P3: "#A78BFA", // Nashik — violet
  P4: "#F1893F", // Pune — brand orange
  P5: "#4ADE80", // Bangalore — green
};

// ─── 30-day per-plant trend generator (deterministic) ──────────────────────
// baseline per plant + small noise around it. Used for multi-line trend charts.
export interface PlantTrendPoint { date: string; label: string; group: number; [pid: string]: number | string; }
export function plantTrend(
  baseline: Record<string, number>,
  opts: { days?: number; variance?: number; seed?: number; aggregate?: "avg" | "sum"; decimals?: number } = {},
): PlantTrendPoint[] {
  const { days = 30, variance = 0.06, seed = 1, aggregate = "avg", decimals = 2 } = opts;
  // Stable pseudo-random — seed-based, no Math.random for SSR.
  const rand = (n: number) => {
    const x = Math.sin(n * 9301 + seed * 49297) * 233280;
    return x - Math.floor(x);
  };
  const round = (v: number) => +v.toFixed(decimals);
  const pids = Object.keys(baseline);
  const out: PlantTrendPoint[] = [];
  for (let i = 0; i < days; i++) {
    const dayIdx = days - 1 - i;
    const ts = now - dayIdx * 86_400_000;
    const d = new Date(ts);
    const label = `${d.getDate().toString().padStart(2, "0")}/${(d.getMonth() + 1).toString().padStart(2, "0")}`;
    const point: PlantTrendPoint = { date: d.toISOString().slice(0, 10), label, group: 0 };
    let total = 0;
    pids.forEach((pid, idx) => {
      const base = baseline[pid];
      const wave = Math.sin((i + idx * 1.7) / 3.2) * variance * 0.5;
      const noise = (rand(idx * 31 + i * 7) - 0.5) * variance;
      const v = round(base + base * (wave + noise));
      point[pid] = v;
      total += v;
    });
    point.group = aggregate === "sum" ? round(total) : round(total / pids.length);
    out.push(point);
  }
  return out;
}

export const downtimePareto = () => {
  const buckets: Record<string, number> = {};
  DOWNTIME_EVENTS.forEach((d) => {
    const k = d.reason ?? "Unassigned";
    buckets[k] = (buckets[k] ?? 0) + d.duration;
  });
  return Object.entries(buckets).map(([reason, minutes]) => ({ reason, minutes })).sort((a, b) => b.minutes - a.minutes);
};

export const rejectionPareto = () => {
  const buckets: Record<string, number> = {};
  REJECTION_EVENTS.forEach((r) => {
    buckets[r.reason] = (buckets[r.reason] ?? 0) + r.qty;
  });
  return Object.entries(buckets).map(([reason, qty]) => ({ reason, qty })).sort((a, b) => b.qty - a.qty);
};

export const machineById = (id: string) => MACHINES.find((m) => m.id === id);
export const lineById = (id: string) => LINES.find((l) => l.id === id);
export const plantById = (id: string) => PLANTS.find((p) => p.id === id);
export const bprNoOf = (p: PlanItem) => `BPR-${p.batchNo}`;
