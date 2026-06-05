import { useNavigate } from "@tanstack/react-router";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Briefcase, Building2, ClipboardList, Wrench, Check, ChevronDown } from "lucide-react";
import { usePersona, PERSONAS, PERSONA_ORDER, type Persona } from "@/lib/persona";
import { cn } from "@/lib/utils";

const PERSONA_ICON: Record<Persona, React.ComponentType<{ className?: string }>> = {
  cxo: Briefcase,
  "plant-head": Building2,
  supervisor: ClipboardList,
  operator: Wrench,
};

export function ProfileSwitcher() {
  const { persona, setPersona } = usePersona();
  const navigate = useNavigate();
  const current = PERSONAS[persona];
  const CurrentIcon = PERSONA_ICON[persona];

  const onPick = (p: Persona) => {
    setPersona(p);
    navigate({ to: PERSONAS[p].defaultRoute });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex items-center gap-2 rounded-md border border-border bg-card hover:bg-accent hover:text-accent-foreground transition px-2.5 py-1.5 text-sm"
          title="Switch profile"
        >
          <span className="size-6 rounded-full bg-primary/15 text-primary grid place-items-center shrink-0">
            <CurrentIcon className="size-3.5" />
          </span>
          <span className="font-medium">{current.label}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {PERSONA_ORDER.map((p) => {
          const cfg = PERSONAS[p];
          const Icon = PERSONA_ICON[p];
          const active = p === persona;
          return (
            <DropdownMenuItem
              key={p}
              onClick={() => onPick(p)}
              className={cn("flex items-center gap-2.5 py-2 cursor-pointer", active && "bg-accent/40")}
            >
              <span className={cn(
                "size-6 rounded-full grid place-items-center shrink-0",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}>
                <Icon className="size-3.5" />
              </span>
              <span className="flex-1 text-sm font-medium">{cfg.label}</span>
              {active && <Check className="size-4 text-primary shrink-0" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
