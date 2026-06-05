import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Shift = "A" | "B" | "C";

export interface ShiftConfig {
  label: string;
  hours: string;
  /** Multiplier applied to OEE-style metrics. A=baseline, B=light dip, C=night-shift dip. */
  factor: number;
}

export const SHIFTS: Record<Shift, ShiftConfig> = {
  A: { label: "Shift A", hours: "06:00–14:00", factor: 1.00 },
  B: { label: "Shift B", hours: "14:00–22:00", factor: 0.94 },
  C: { label: "Shift C", hours: "22:00–06:00", factor: 0.87 },
};

export const SHIFT_ORDER: Shift[] = ["A", "B", "C"];

type ShiftCtx = {
  shift: Shift;
  factor: number;
  lastUpdated: Date;
  setShift: (s: Shift) => void;
};
const Ctx = createContext<ShiftCtx | null>(null);

export function ShiftProvider({ children }: { children: ReactNode }) {
  const [shift, setShiftState] = useState<Shift>("A");
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date(0));

  // Initial timestamp after mount so SSR/CSR markup stays consistent.
  useEffect(() => { setLastUpdated(new Date()); }, []);

  const setShift = (s: Shift) => {
    setShiftState(s);
    setLastUpdated(new Date());
  };

  return (
    <Ctx.Provider value={{ shift, factor: SHIFTS[shift].factor, lastUpdated, setShift }}>
      {children}
    </Ctx.Provider>
  );
}

export function useShift() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useShift must be used within ShiftProvider");
  return v;
}
