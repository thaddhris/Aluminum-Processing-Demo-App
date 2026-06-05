import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ReactNode } from "react";
import { Link, type ToOptions } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  accent?: "primary" | "warning" | "down" | "running";
  icon?: ReactNode;
  /** Optional drill target. When set, the card becomes a Link with a hover effect. */
  to?: string;
  search?: Record<string, string | undefined>;
  drillHint?: string;
  /** Optional click handler. When set (and `to` is not), the card becomes a clickable button. */
  onClick?: () => void;
}

export function KpiCard({
  label, value, unit, hint, accent, icon, to, search, drillHint, onClick,
}: KpiCardProps) {
  const accentCls = {
    primary: "text-primary",
    warning: "text-status-warning",
    down: "text-status-down",
    running: "text-status-running",
  }[accent ?? "primary"];

  const interactive = !!to || !!onClick;
  const body = (
    <Card className={cn(
      "bg-card border-border relative",
      interactive && "hover:border-primary/60 hover:bg-surface/80 transition cursor-pointer",
    )}>
      <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
        <CardTitle className="text-xs uppercase tracking-[0.18em] text-muted-foreground font-medium">{label}</CardTitle>
        {icon && <span className={cn("opacity-70", accentCls)}>{icon}</span>}
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-1">
          <span className={cn("num text-3xl font-semibold tracking-tight", accentCls)}>{value}</span>
          {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
        </div>
        {hint && <div className="mt-1 text-sm text-muted-foreground">{hint}</div>}
      </CardContent>
      {interactive && (
        <span className="absolute top-2 right-2 text-muted-foreground/60">
          <ArrowUpRight className="size-3" />
        </span>
      )}
    </Card>
  );

  if (to) {
    return (
      <Link to={to as ToOptions["to"]} search={search} title={drillHint} className="block">
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={drillHint} className="block w-full text-left">
        {body}
      </button>
    );
  }
  return body;
}
