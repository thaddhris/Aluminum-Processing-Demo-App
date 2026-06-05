import { useEffect, useState } from "react";
import { useShift } from "@/lib/shift";

const fmt = (d: Date) =>
  d.getTime() === 0 ? "—" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function LastUpdated() {
  const { lastUpdated } = useShift();
  const [, tick] = useState(0);

  // Re-render every 60s so "Last updated" stays current even when idle.
  useEffect(() => {
    const id = setInterval(() => tick((t) => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="text-xs text-muted-foreground">
      Last updated <span className="text-foreground font-medium">{fmt(lastUpdated)}</span>
    </div>
  );
}
