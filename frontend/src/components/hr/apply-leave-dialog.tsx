import { useState, type FormEvent } from "react";
import { CalendarPlus } from "lucide-react";

import { useHR } from "@/components/hr/hr-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const initialForm = { employee: "Aarav Sharma", type: "Earned Leave", from: "2026-12-15", to: "2026-12-16", reason: "" };

function leaveDays(from: string, to: string) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  const difference = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return Number.isFinite(difference) && difference > 0 ? difference : 1;
}

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

export function ApplyLeaveDialog() {
  const { applyLeaveOpen, setApplyLeaveOpen, applyLeave, employees } = useHR();
  const [form, setForm] = useState(initialForm);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = leaveDays(form.from, form.to);
    const dates = form.from === form.to ? displayDate(form.from) : `${displayDate(form.from)} – ${displayDate(form.to)}`;
    applyLeave({ employee: form.employee, type: form.type, dates, days, reason: form.reason || "Personal work" });
    setForm(initialForm);
    setApplyLeaveOpen(false);
  }

  return (
    <Dialog open={applyLeaveOpen} onOpenChange={setApplyLeaveOpen}>
      <DialogContent className="max-w-xl rounded-2xl p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary"><CalendarPlus className="h-5 w-5" /></span>
            <div>
              <DialogTitle>Apply for leave</DialogTitle>
              <DialogDescription className="mt-1">Submit a request for manager approval.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Employee
              <Select value={form.employee} onValueChange={(employee) => setForm({ ...form, employee })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{employees.map((employee) => <SelectItem key={employee.id} value={employee.name}>{employee.name}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Leave type
              <Select value={form.type} onValueChange={(type) => setForm({ ...form, type })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{["Earned Leave", "Casual Leave", "Sick Leave", "LWP"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">From
              <Input required type="date" value={form.from} onChange={(event) => setForm({ ...form, from: event.target.value })} className="h-10 bg-card" />
            </label>
            <label className="grid gap-2 text-sm font-medium">To
              <Input required type="date" min={form.from} value={form.to} onChange={(event) => setForm({ ...form, to: event.target.value })} className="h-10 bg-card" />
            </label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">Reason
              <Input value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} placeholder="Add a short note for the approver" className="h-10 bg-card" />
            </label>
            <div className="rounded-lg bg-muted px-4 py-3 text-sm text-muted-foreground sm:col-span-2">
              Request duration: <span className="font-semibold text-foreground">{leaveDays(form.from, form.to)} {leaveDays(form.from, form.to) === 1 ? "day" : "days"}</span>
            </div>
          </div>
          <DialogFooter className="border-t bg-muted/40 px-6 py-4 sm:space-x-3">
            <Button type="button" variant="outline" onClick={() => setApplyLeaveOpen(false)}>Cancel</Button>
            <Button type="submit"><CalendarPlus />Submit request</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
