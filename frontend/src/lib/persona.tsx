import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Persona = "cxo" | "plant-head" | "supervisor" | "operator";

export interface PersonaConfig {
  label: string;
  description: string;
  defaultRoute: string;
  allowed: ReadonlySet<string>;
}

export const PERSONAS: Record<Persona, PersonaConfig> = {
  cxo: {
    label: "CXO",
    description: "Executive · all dashboards",
    defaultRoute: "/cxo",
    allowed: new Set([
      "/cxo", "/", "/planning", "/downtime", "/rejection", "/bpr",
      "/production", "/quality", "/maintenance", "/cost", "/sustainability", "/safety",
    ]),
  },
  "plant-head": {
    label: "Plant Head",
    description: "Plant operations · all except CXO",
    defaultRoute: "/",
    allowed: new Set([
      "/", "/planning", "/downtime", "/rejection", "/bpr",
      "/production", "/quality", "/maintenance", "/cost", "/sustainability", "/safety",
    ]),
  },
  supervisor: {
    label: "Supervisor",
    description: "Shift floor · BPR + data loggers",
    defaultRoute: "/bpr",
    allowed: new Set(["/bpr", "/planning", "/downtime", "/rejection"]),
  },
  operator: {
    label: "Operator",
    description: "Data logging only",
    defaultRoute: "/planning",
    allowed: new Set(["/planning", "/downtime", "/rejection"]),
  },
};

export const PERSONA_ORDER: Persona[] = ["cxo", "plant-head", "supervisor", "operator"];

type PersonaCtx = { persona: Persona; setPersona: (p: Persona) => void; hydrated: boolean };
const Ctx = createContext<PersonaCtx | null>(null);

export function PersonaProvider({ children }: { children: ReactNode }) {
  // Persona switcher is hidden from the UI for now; the system stays in place
  // but is locked to CXO. The localStorage hydration is intentionally skipped
  // so a stale saved value doesn't override the default.
  const [persona, setPersonaState] = useState<Persona>("cxo");
  const [hydrated] = useState(true);

  const setPersona = (p: Persona) => {
    setPersonaState(p);
    try { window.localStorage.setItem("persona", p); } catch { /* ignore */ }
  };

  return <Ctx.Provider value={{ persona, setPersona, hydrated }}>{children}</Ctx.Provider>;
}

export function usePersona() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePersona must be used within PersonaProvider");
  return v;
}
