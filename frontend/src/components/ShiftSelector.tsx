import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Clock, Check, ChevronDown } from "lucide-react";
import { useShift, SHIFTS, SHIFT_ORDER } from "@/lib/shift";
import { cn } from "@/lib/utils";

export function ShiftSelector() {
  const { shift, setShift } = useShift();
  const cfg = SHIFTS[shift];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-border bg-card hover:bg-accent hover:text-accent-foreground transition px-2.5 py-1.5 text-sm"
          title="Switch shift"
        >
          <Clock className="size-3.5 text-muted-foreground" />
          <span className="font-medium">{cfg.label}</span>
          <span className="text-muted-foreground text-xs">· {cfg.hours}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {SHIFT_ORDER.map((s) => {
          const c = SHIFTS[s];
          const active = s === shift;
          return (
            <DropdownMenuItem
              key={s}
              onClick={() => setShift(s)}
              className={cn("flex items-center gap-2 py-2 cursor-pointer", active && "bg-accent/40")}
            >
              <span className={cn(
                "size-6 rounded-full grid place-items-center shrink-0 text-[10px] font-semibold",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}>{s}</span>
              <div className="flex-1">
                <div className="text-sm font-medium">{c.label}</div>
                <div className="text-[11px] text-muted-foreground">{c.hours}</div>
              </div>
              {active && <Check className="size-4 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
