import { useMemo, useState, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  SelectInput as SDKSelectInput,
  DropdownMenu as SDKDropdownMenu,
  ActionListItem as SDKActionListItem,
} from "@faclon-labs/design-sdk";
import { plantById } from "@/lib/mock-data";
import { cn } from "@/lib/utils";

/** Minimum fields every recommendation row must carry. The data driving the
 *  category filter is always `type`; everything else is dashboard-specific. */
export interface RecRowBase {
  id: string;
  plantId: string;
  type: string;
  priority?: "urgent" | "high" | "med" | "low";
}

export interface RecColumn<T extends RecRowBase> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Don't allow the cell to wrap (e.g. IDs, dates). */
  noWrap?: boolean;
  /** Minimum column width hint (Tailwind utility, e.g. "min-w-[220px]"). */
  minWidthClass?: string;
}

export const PRIORITY_CLASS: Record<NonNullable<RecRowBase["priority"]>, string> = {
  urgent: "bg-status-down/15 text-status-down border-status-down/40",
  high:   "bg-status-down/10 text-status-down border-status-down/30",
  med:    "bg-status-warning/15 text-status-warning border-status-warning/40",
  low:    "bg-status-running/15 text-status-running border-status-running/40",
};

const PRIORITY_ORDER: NonNullable<RecRowBase["priority"]>[] = ["urgent", "high", "med", "low"];

/** Standard ID cell shared across dashboards — mono ID + optional priority pill. */
export function IdCell({ row }: { row: RecRowBase }) {
  return (
    <div className="flex items-center gap-2">
      <span className="num font-mono text-xs text-foreground">{row.id}</span>
      {row.priority && (
        <Badge variant="outline" className={cn("text-[9px] uppercase tracking-wider", PRIORITY_CLASS[row.priority])}>
          {row.priority}
        </Badge>
      )}
    </div>
  );
}

/** Standard bullet-list cell — renders `• item` per array entry. */
export function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1 leading-snug">
      {items.map((it, i) => (
        <li key={i} className="flex gap-1.5">
          <span className="text-muted-foreground shrink-0">•</span>
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

export function RecommendationsTable<T extends RecRowBase>({
  title,
  rows,
  plantId,
  columns,
  categoryLabel = "Category",
  hideFilters = false,
}: {
  title: string;
  rows: T[];
  /** When provided, filters rows to this plant. Otherwise shows every plant's rows. */
  plantId?: string;
  columns: RecColumn<T>[];
  /** Label for the type-chip filter row (e.g. "Category", "OEE Area", "Quality Issue"). */
  categoryLabel?: string;
  /** Suppress the category + priority chip rows. Use when the caller already
   *  narrowed the scope tightly (e.g. logger views filtered to one machine). */
  hideFilters?: boolean;
}) {
  const scoped = useMemo(
    () => (plantId ? rows.filter((r) => r.plantId === plantId) : rows),
    [rows, plantId],
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    scoped.forEach((r) => set.add(r.type));
    return Array.from(set).sort();
  }, [scoped]);

  const prioritiesPresent = useMemo(() => {
    const set = new Set<NonNullable<RecRowBase["priority"]>>();
    scoped.forEach((r) => { if (r.priority) set.add(r.priority); });
    return PRIORITY_ORDER.filter((p) => set.has(p));
  }, [scoped]);

  const [category, setCategory] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");

  const filtered = useMemo(
    () => scoped.filter((r) =>
      (category === "all" || r.type === category) &&
      (priority === "all" || r.priority === priority),
    ),
    [scoped, category, priority],
  );

  const showPlantColumn = !plantId;
  const colspan = columns.length + (showPlantColumn ? 1 : 0);

  return (
    <Card className="bg-card">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-sm">{title}</CardTitle>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {filtered.length} of {scoped.length} items
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Filters — suppressed in scope-locked logger views */}
        {!hideFilters && (
          <div className="flex items-end gap-3 flex-wrap">
            <div className="w-[220px]">
              <CategoryPrioritySelect
                label={categoryLabel}
                value={category}
                options={[{ value: "all", label: "All" }, ...categories.map((c) => ({ value: c, label: c }))]}
                onChange={setCategory}
              />
            </div>
            {prioritiesPresent.length > 0 && (
              <div className="w-[220px]">
                <CategoryPrioritySelect
                  label="Priority"
                  value={priority}
                  options={[
                    { value: "all", label: "All" },
                    ...prioritiesPresent.map((p) => ({ value: p, label: p.toUpperCase() })),
                  ]}
                  onChange={setPriority}
                />
              </div>
            )}
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground border-b border-border">
                {columns.map((col) => (
                  <th key={col.key} className={cn("text-left font-medium py-2 pr-3", col.noWrap && "whitespace-nowrap")}>
                    {col.header}
                  </th>
                ))}
                {showPlantColumn && <th className="text-left font-medium py-2 pr-3 whitespace-nowrap">Plant</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0 align-top hover:bg-sidebar-accent/30 transition">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        "py-3 pr-3 text-sm leading-snug",
                        col.noWrap && "whitespace-nowrap",
                        col.minWidthClass,
                      )}
                    >
                      {col.cell(r)}
                    </td>
                  ))}
                  {showPlantColumn && (
                    <td className="py-3 pr-3 whitespace-nowrap text-xs">
                      {plantById(r.plantId)?.name.replace(" Plant", "") ?? r.plantId}
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={colspan} className="py-10 text-center text-sm text-muted-foreground">
                    No recommendations match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function FilterChip({
  active, onClick, label, className,
}: { active: boolean; onClick: () => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-7 px-2.5 rounded-full border text-[11px] uppercase tracking-wider transition-colors",
        active
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground",
        !active && className,
      )}
    >
      {label}
    </button>
  );
}

function CategoryPrioritySelect({
  label, value, options, onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabel = options.find((o) => o.value === value)?.label ?? "All";
  return (
    <SDKSelectInput
      label={label}
      value={selectedLabel}
      isOpen={open}
      onOpenChange={setOpen}
    >
      <SDKDropdownMenu>
        {options.map((o) => (
          <SDKActionListItem
            key={o.value}
            title={o.label}
            selectionType="Single"
            isSelected={o.value === value}
            onClick={() => {
              onChange(o.value);
              setOpen(false);
            }}
          />
        ))}
      </SDKDropdownMenu>
    </SDKSelectInput>
  );
}
