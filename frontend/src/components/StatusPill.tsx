import { cn } from "@/lib/utils";
import type { MachineStatus } from "@/lib/mock-data";

const MAP: Record<MachineStatus, { label: string; cls: string }> = {
  running:    { label: "Running",    cls: "text-status-running bg-status-running/10 border-status-running/30" },
  idle:       { label: "Idle",       cls: "text-status-idle bg-status-idle/10 border-status-idle/30" },
  down:       { label: "Down",       cls: "text-status-down bg-status-down/15 border-status-down/40" },
  warning:    { label: "Warning",    cls: "text-status-warning bg-status-warning/10 border-status-warning/30" },
  changeover: { label: "Changeover", cls: "text-status-changeover bg-status-changeover/10 border-status-changeover/30" },
};

export function StatusPill({ status, className }: { status: MachineStatus; className?: string }) {
  const m = MAP[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider", m.cls, className)}>
      <span className="size-1.5 rounded-full bg-current" />
      {m.label}
    </span>
  );
}
