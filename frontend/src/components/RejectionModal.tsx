import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { REJECTION_REASONS, type Machine } from "@/lib/mock-data";
import { toast } from "sonner";

export function RejectionModal({
  machine, open, onClose,
}: { machine: Machine | null; open: boolean; onClose: () => void }) {
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<"scrap" | "rework">("scrap");

  const submit = () => {
    const n = Number(qty);
    if (!n || n <= 0) { toast.error("Enter a valid quantity"); return; }
    if (!reason) { toast.error("Select a reason"); return; }
    toast.success(`${n} units logged as ${category} (${reason})`);
    setQty(""); setReason(""); setCategory("scrap");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Log Rejection</DialogTitle>
          <DialogDescription>{machine?.name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Quantity</Label>
            <Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 12" />
          </div>
          <div className="space-y-1.5">
            <Label>Reason</Label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger><SelectValue placeholder="Select reason" /></SelectTrigger>
              <SelectContent>
                {REJECTION_REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <RadioGroup value={category} onValueChange={(v) => setCategory(v as "scrap" | "rework")} className="flex gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <RadioGroupItem value="scrap" /> <span className="text-sm">Scrap</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <RadioGroupItem value="rework" /> <span className="text-sm">Rework</span>
              </label>
            </RadioGroup>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit}>Log Rejection</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
