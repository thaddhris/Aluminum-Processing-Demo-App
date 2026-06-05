import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOWNTIME_REASONS, type DowntimeEvent, machineById } from "@/lib/mock-data";
import { toast } from "sonner";

export function DowntimeReasonModal({
  event, open, onClose,
}: { event: DowntimeEvent | null; open: boolean; onClose: () => void }) {
  const [code, setCode] = useState<string>("");
  const [note, setNote] = useState("");
  const m = event ? machineById(event.machineId) : null;

  const submit = () => {
    if (!code) { toast.error("Select a reason code"); return; }
    toast.success(`Downtime reason logged for ${m?.name}`);
    setCode(""); setNote("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Log Downtime Reason</DialogTitle>
          <DialogDescription>
            {m?.name} · started {event ? new Date(event.startTime).toLocaleTimeString() : ""} · {event?.duration} min and counting
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Reason code</Label>
            <Select value={code} onValueChange={setCode}>
              <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
              <SelectContent>
                {DOWNTIME_REASONS.map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    <span className="mono text-xs text-muted-foreground mr-2">{r.code}</span>{r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Notes (optional)</Label>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Root cause, action taken…" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>Log Reason</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
