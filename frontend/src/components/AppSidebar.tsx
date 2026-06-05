import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Calendar, AlertTriangle, XOctagon, GitBranch,
  Activity, ShieldCheck, Wrench, Factory, Briefcase, Leaf, Shield, IndianRupee,
  ChevronDown, ChevronsLeft, Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePersona, PERSONAS } from "@/lib/persona";

type NavLeaf = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};
type NavGroup = { section: string; items: NavLeaf[]; addable?: boolean };

const NAV_SOURCE: NavGroup[] = [
  { section: "Executive", items: [
    { to: "/cxo", label: "CXO Dashboard", icon: Briefcase },
  ]},
  { section: "Operations", items: [
    { to: "/", label: "Plant", icon: LayoutDashboard },
  ]},
  { section: "Analysis", addable: true, items: [
    { to: "/production",     label: "Production",     icon: Activity },
    { to: "/quality",        label: "Quality",        icon: ShieldCheck },
    { to: "/maintenance",    label: "Maintenance",    icon: Wrench },
    { to: "/cost",           label: "Cost",           icon: IndianRupee },
    { to: "/sustainability", label: "Sustainability", icon: Leaf },
    { to: "/safety",         label: "Safety",         icon: Shield },
  ]},
  { section: "BPR", items: [
    { to: "/bpr", label: "BPR Timeline", icon: GitBranch },
  ]},
  { section: "Data Logger", addable: true, items: [
    { to: "/planning",  label: "Planning",  icon: Calendar },
    { to: "/downtime",  label: "Downtime",  icon: AlertTriangle },
    { to: "/rejection", label: "Rejection", icon: XOctagon },
  ]},
];

function filterGroups(source: NavGroup[], allowed: ReadonlySet<string>): NavGroup[] {
  return source
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed.has(i.to)) }))
    .filter((g) => g.items.length > 0);
}

export function AppSidebar({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { persona } = usePersona();
  const personaInfo = PERSONAS[persona];

  const groups = useMemo(
    () => filterGroups(NAV_SOURCE, personaInfo.allowed),
    [personaInfo.allowed],
  );

  if (collapsed) return null;

  return (
    <aside
      className="hidden md:flex shrink-0 flex-col w-60 relative"
      style={{
        background: "var(--background-surface-moderate, #f7f6f4)",
        borderRight: "1px solid var(--border-gray-muted, #e5e7eb)",
      }}
    >
      {/* Workspace block */}
      <div className="px-3 pt-3 pb-2">
        <button className="w-full group inline-flex items-center justify-between gap-2 rounded-md px-1.5 py-1.5 hover:bg-[var(--background-gray-default,#f6f6f6)] transition">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="size-6 rounded-md grid place-items-center shrink-0"
              style={{
                background: "var(--text-default-primary, #18181b)",
                color: "var(--background-surface-intense, #fff)",
              }}
            >
              <Factory className="size-3.5" strokeWidth={2.2} />
            </div>
            <div
              className="text-[13px] font-semibold tracking-tight truncate"
              style={{ color: "var(--text-default-primary, #18181b)" }}
            >
              FMCG MES
            </div>
            <ChevronDown className="size-3 shrink-0" style={{ color: "var(--text-gray-tertiary, #9ca3af)" }} />
          </div>
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 pt-1 pb-2 space-y-0.5">
        {groups.map((g) => (
          <NavGroupBlock key={g.section} group={g} pathname={pathname} />
        ))}
      </nav>

      {/* Footer collapse pill */}
      <div className="px-3 pb-3 pt-1">
        <button
          className="w-full inline-flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition group hover:bg-[var(--background-gray-default,#f6f6f6)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="size-6 rounded-full grid place-items-center text-[10px] font-semibold uppercase shrink-0"
              style={{
                background: "var(--background-gray-secondary, #e5e7eb)",
                color: "var(--text-default-primary, #18181b)",
              }}
            >
              {personaInfo.label.slice(0, 2)}
            </div>
            <div className="leading-tight text-left overflow-hidden">
              <div
                className="text-[12px] font-medium truncate"
                style={{ color: "var(--text-default-primary, #18181b)" }}
              >
                {personaInfo.label}
              </div>
              <div className="text-[10px] truncate" style={{ color: "var(--text-gray-secondary, #6b7280)" }}>
                Online
              </div>
            </div>
          </div>
          <ChevronsLeft
            className="size-3.5 shrink-0 transition"
            style={{ color: "var(--text-gray-tertiary, #9ca3af)" }}
          />
        </button>
      </div>
    </aside>
  );
}

function NavGroupBlock({
  group, pathname,
}: {
  group: NavGroup;
  pathname: string;
}) {
  const storageKey = `sidebar-group-${group.section}`;
  const [open, setOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const v = window.localStorage.getItem(storageKey);
    return v == null ? true : v === "1";
  });
  useEffect(() => {
    try { window.localStorage.setItem(storageKey, open ? "1" : "0"); } catch {}
  }, [open, storageKey]);

  return (
    <div className="pt-2 first:pt-1">
      <div className="group flex items-center justify-between pl-2 pr-1 mb-0.5">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 py-0.5 rounded transition"
        >
          <ChevronDown
            className={cn(
              "size-3 transition-transform duration-200",
              !open && "-rotate-90",
            )}
            style={{ color: "var(--text-gray-tertiary, #9ca3af)" }}
          />
          <span
            className="text-[11px] font-medium"
            style={{ color: "var(--text-gray-secondary, #6b7280)" }}
          >
            {group.section}
          </span>
        </button>
        {group.addable && (
          <button
            className="size-5 rounded grid place-items-center opacity-0 group-hover:opacity-100 transition hover:bg-[var(--background-gray-default,#f6f6f6)]"
            aria-label={`Add to ${group.section}`}
          >
            <Plus className="size-3" style={{ color: "var(--text-gray-secondary, #6b7280)" }} />
          </button>
        )}
      </div>
      <div
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-px">
            {group.items.map((item) => (
              <NavLink key={item.to} item={item} active={pathname === item.to} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function NavLink({ item, active }: { item: NavLeaf; active: boolean }) {
  return (
    <Link
      to={item.to}
      className={cn(
        "group relative flex items-center gap-2 rounded-md pl-2 pr-2 py-1.5 text-[13px] font-medium leading-none transition-all duration-100",
      )}
      style={
        active
          ? {
              background: "var(--background-surface-intense, #ffffff)",
              color: "var(--text-default-primary, #18181b)",
              boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06), 0 0 0 1px var(--border-gray-muted, #e5e7eb)",
            }
          : {
              color: "var(--text-gray-secondary, #6b7280)",
            }
      }
      onMouseEnter={(e) => {
        if (!active) e.currentTarget.style.background = "var(--background-gray-default, #f6f6f6)";
        if (!active) e.currentTarget.style.color = "var(--text-default-primary, #18181b)";
      }}
      onMouseLeave={(e) => {
        if (!active) e.currentTarget.style.background = "";
        if (!active) e.currentTarget.style.color = "var(--text-gray-secondary, #6b7280)";
      }}
    >
      <item.icon
        className="size-4 shrink-0"
        strokeWidth={active ? 2 : 1.6}
        style={{
          color: active ? "var(--text-default-primary, #18181b)" : "var(--text-gray-tertiary, #9ca3af)",
        }}
      />
      <span className="truncate flex-1 leading-tight">{item.label}</span>
    </Link>
  );
}
