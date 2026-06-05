import { LINES } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

/**
 * Toggle-pill selector for picking a line within a plant. Mirrors PlantSelector.
 */
export function LineSelector({
  plantId,
  value,
  onChange,
  label = "Line",
}: {
  plantId: string;
  value: string | undefined;
  onChange: (lineId: string | undefined) => void;
  label?: string;
}) {
  const lines = LINES.filter((l) => l.plantId === plantId);
  if (lines.length === 0) return null;

  const items: { id: string | undefined; label: string }[] = [
    { id: undefined, label: "All Lines" },
    ...lines.map((l) => ({ id: l.id, label: l.name })),
  ];
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {label && (
        <span className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mr-1">{label}</span>
      )}
      <div className="inline-flex rounded-md border border-border bg-card p-1 flex-wrap">
        {items.map((it) => {
          const active = (it.id ?? "") === (value ?? "");
          return (
            <button
              key={it.label}
              onClick={() => onChange(it.id)}
              className={cn(
                "px-3 py-1.5 rounded text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-sidebar-accent",
              )}
            >
              {it.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
