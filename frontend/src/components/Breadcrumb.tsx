import { Fragment, useState } from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { plantById, lineById, MACHINES } from "@/lib/mock-data";

/**
 * Page hierarchy. Lower number = higher in the hierarchy (more general).
 *  0 = top (CXO Operations — the home page for the executive)
 *  1 = dashboards (Plant, Production, Quality, Safety, Maintenance, Sustainability)
 *  2 = sub-pages / loggers / timelines (Planning, Downtime, Rejection, BPR)
 *
 * The breadcrumb chain only grows when the user drills *down* (e.g. CXO → Production
 * → BPR). Going up or sideways resets the trail to that level.
 */
const ROUTE_LEVEL: Record<string, number> = {
  "/cxo":            0,
  "/":               1,
  "/production":     1,
  "/quality":        1,
  "/safety":         1,
  "/maintenance":    1,
  "/cost":           1,
  "/sustainability": 1,
  "/planning":       2,
  "/downtime":       2,
  "/rejection":      2,
  "/bpr":            2,
};
const PAGE_TITLE: Record<string, string> = {
  "/":               "Plant",
  "/cxo":            "CXO Operations",
  "/production":     "Production",
  "/quality":        "Quality",
  "/safety":         "Safety",
  "/maintenance":    "Maintenance",
  "/cost":           "Cost",
  "/sustainability": "Sustainability",
  "/planning":       "Planning",
  "/downtime":       "Downtime",
  "/rejection":      "Rejection",
  "/bpr":            "BPR Timeline",
};
const levelOf = (pathname: string) => ROUTE_LEVEL[pathname] ?? 1;

const NAV_KEY = "nav-history-v3";
type NavEntry = { pathname: string; search: string };

let stackCache: NavEntry[] | null = null;

function loadStack(): NavEntry[] {
  if (stackCache) return stackCache;
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(NAV_KEY);
    stackCache = raw ? (JSON.parse(raw) as NavEntry[]) : [];
  } catch { stackCache = []; }
  return stackCache!;
}
function saveStack(s: NavEntry[]) {
  stackCache = s;
  if (typeof window === "undefined") return;
  try { sessionStorage.setItem(NAV_KEY, JSON.stringify(s)); } catch {}
}

function buildSearchString(searchObj: Record<string, unknown>): string {
  const p = new URLSearchParams();
  Object.entries(searchObj).forEach(([k, v]) => {
    if (v != null && v !== "") p.set(k, String(v));
  });
  return p.toString();
}

/**
 * Record a *page* visit. Same-path navigations only refresh the search params
 * on the top entry. For a different path, we keep all stack entries whose level
 * is *strictly less than* the new page's level — those are the legitimate
 * parents in a drill-down — then append the new entry. So:
 *
 *  - CXO(0) → Production(1) → BPR(2)      ⇒ [cxo, production, bpr]
 *  - BPR(2) → Production(1)               ⇒ [cxo, production]            (up, cxo kept)
 *  - Production(1) → Maintenance(1)       ⇒ [cxo, maintenance]           (lateral, prod dropped)
 *  - Maintenance(1) → CXO(0)              ⇒ [cxo]                        (up to top, all dropped)
 */
function trackVisit(pathname: string, search: string) {
  const stack = loadStack();
  const top = stack[stack.length - 1];
  if (top && top.pathname === pathname) {
    if (top.search === search) return;
    saveStack([...stack.slice(0, -1), { pathname, search }]);
    return;
  }
  const newLevel = levelOf(pathname);
  const parents = stack.filter((e) => levelOf(e.pathname) < newLevel);
  saveStack([...parents, { pathname, search }]);
}

export function Breadcrumb() {
  const router = useRouter();
  const { location } = useRouterState();
  const pathname = location.pathname;
  const searchObj = location.search as { plant?: string; line?: string; machine?: string };
  const searchStr = buildSearchString(searchObj as Record<string, unknown>);
  const label = PAGE_TITLE[pathname];

  const [, setTick] = useState(0);
  const forceUpdate = () => setTick((t) => t + 1);

  // Track synchronously during render so the chain always reflects the current URL.
  if (label) trackVisit(pathname, searchStr);

  if (!label) return null;
  if (pathname === "/cxo") return null;

  const stack = loadStack();
  const parents = stack.slice(0, -1);

  const plant = searchObj.plant ? plantById(searchObj.plant) : undefined;
  const line = searchObj.line ? lineById(searchObj.line) : undefined;
  const machine = searchObj.machine ? MACHINES.find((m) => m.id === searchObj.machine) : undefined;
  const hasScope = !!(plant || line || machine);
  // For level-2 sub-pages (BPR, Rejection, etc.) with scope, the URL & content
  // already convey the page identity — the label would just be noise.
  const hideCurrentLabel = levelOf(pathname) >= 2 && hasScope;

  const goBack = () => {
    const s = loadStack();
    if (s.length < 2) return;
    const prev = s[s.length - 2];
    saveStack(s.slice(0, -1));
    router.history.push(prev.search ? `${prev.pathname}?${prev.search}` : prev.pathname);
    forceUpdate();
  };

  const goToEntry = (entry: NavEntry) => {
    router.history.push(entry.search ? `${entry.pathname}?${entry.search}` : entry.pathname);
  };

  const goToCurrent = (s: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    Object.entries(s).forEach(([k, v]) => { if (v) params.set(k, v); });
    const qs = params.toString();
    router.history.push(qs ? `${pathname}?${qs}` : pathname);
  };

  // Build the ordered list of crumbs to render, then join with chevrons.
  type CrumbItem = { key: string; label: string; onClick?: () => void; active?: boolean };
  const crumbs: CrumbItem[] = [];

  parents.forEach((entry, i) => {
    crumbs.push({
      key: `p-${entry.pathname}-${i}`,
      label: PAGE_TITLE[entry.pathname] ?? entry.pathname,
      onClick: () => goToEntry(entry),
    });
  });

  if (!hideCurrentLabel) {
    crumbs.push({
      key: "current",
      label,
      onClick: hasScope ? () => goToCurrent({}) : undefined,
      active: !hasScope,
    });
  }

  if (plant) {
    crumbs.push({
      key: "plant",
      label: plant.name,
      onClick: () => goToCurrent({ plant: plant.id }),
      active: !line && !machine,
    });
  }
  // Skip line when machine is set — machine implies the line.
  if (line && !machine) {
    crumbs.push({
      key: "line",
      label: line.name,
      onClick: () => goToCurrent({ plant: line.plantId, line: line.id }),
      active: true,
    });
  }
  if (machine) {
    crumbs.push({
      key: "machine",
      label: machine.name,
      active: true,
    });
  }

  const canBack = parents.length > 0;

  return (
    <div className="flex items-center gap-2 px-6 py-2 border-b border-border/60 bg-background/50 text-xs select-none">
      <button
        onClick={goBack}
        disabled={!canBack}
        className="inline-flex items-center justify-center size-7 rounded-md hover:bg-accent hover:text-accent-foreground disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed transition cursor-pointer"
        title="Back"
        aria-label="Back"
      >
        <ArrowLeft className="size-3.5" />
      </button>
      <span className="text-border" aria-hidden>·</span>
      {crumbs.map((c, i) => (
        <Fragment key={c.key}>
          {i > 0 && <ChevronRight className="size-3 text-muted-foreground/60 shrink-0" />}
          <Crumb onClick={c.onClick} active={c.active}>{c.label}</Crumb>
        </Fragment>
      ))}
    </div>
  );
}

function Crumb({
  onClick, active, children,
}: {
  onClick?: () => void;
  active?: boolean;
  children: React.ReactNode;
}) {
  if (active || !onClick) {
    return <span className="font-medium text-foreground truncate">{children}</span>;
  }
  return (
    <button
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground transition truncate cursor-pointer"
    >
      {children}
    </button>
  );
}
