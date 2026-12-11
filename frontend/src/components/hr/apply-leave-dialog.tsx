import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CalendarPlus } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import {
  calculateLeavePreview,
  getLeaveBalancesForEmployee,
  resolveHolidayCalendarForEmployee,
} from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function ApplyLeaveDialog() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    effectiveRole,
    applyLeaveOpen,
    setApplyLeaveOpen,
    invalidateTenant,
  } = useSession();

  const employees = snapshot?.employees ?? [];
  const leaveTypes = snapshot?.leaveTypes ?? [];
  const isSelfOnly = effectiveRole === "Employee";
  const selfEmpId = currentUser?.employeeId ?? employees[0]?.id ?? "";

  const [form, setForm] = useState({
    employeeId: selfEmpId,
    leaveTypeId: leaveTypes[0]?.id ?? "",
    fromDate: "2026-12-14",
    toDate: "2026-12-16",
    isHalfDay: false,
    halfDayDate: "2026-12-14",
    reason: "",
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!applyLeaveOpen) return;
    setForm((prev) => ({
      ...prev,
      employeeId: isSelfOnly ? selfEmpId : prev.employeeId || selfEmpId,
      leaveTypeId: prev.leaveTypeId || leaveTypes[0]?.id || "",
    }));
  }, [applyLeaveOpen, isSelfOnly, selfEmpId, leaveTypes]);

  const emp =
    employees.find((e) => e.id === (isSelfOnly ? selfEmpId : form.employeeId)) ??
    employees[0];
  const lt = leaveTypes.find((l) => l.id === form.leaveTypeId) ?? leaveTypes[0];

  const balances =
    emp && snapshot
      ? getLeaveBalancesForEmployee(
          emp.id,
          snapshot.leaveTypes,
          snapshot.leaveAllocations,
          snapshot.leaveLedger,
        )
      : [];
  const activeBal = balances.find((b) => b.leaveType.id === lt?.id);

  const calInfo =
    emp && snapshot
      ? resolveHolidayCalendarForEmployee(
          emp,
          snapshot.holidayCalendars,
          snapshot.holidayAssignments,
          form.fromDate,
        )
      : { calendar: null, sourceTier: "Default" };

  const preview =
    lt
      ? calculateLeavePreview({
          fromDate: form.fromDate,
          toDate: form.toDate,
          isHalfDay: form.isHalfDay,
          halfDayDate:
            form.fromDate === form.toDate ? form.fromDate : form.halfDayDate,
          leaveType: lt,
          calendar: calInfo.calendar,
          cfBalance: activeBal?.cfAvailable ?? 0,
          cfExpiryDate: activeBal?.cfExpiryDate ?? null,
        })
      : null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !emp || !lt) return;
    setSubmitting(true);
    try {
      const created = await hrmsApi.applyLeave(activeTenantId, currentUser, {
        employeeId: emp.id,
        leaveTypeId: lt.id,
        fromDate: form.fromDate,
        toDate: form.toDate,
        isHalfDay: form.isHalfDay,
        halfDayDate: form.isHalfDay
          ? form.fromDate === form.toDate
            ? form.fromDate
            : form.halfDayDate
          : null,
        reason: form.reason,
      });
      await invalidateTenant();
      toast.success(`Submitted ${lt.code} request (${created.netLeaveDays} days)`);
      setApplyLeaveOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Leave validation failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={applyLeaveOpen} onOpenChange={setApplyLeaveOpen}>
      <DialogContent className="max-w-xl rounded-2xl p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <CalendarPlus className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle>Apply for Leave</DialogTitle>
              <DialogDescription className="mt-1">
                Calculates holiday exclusion, sandwich rules, and Carry-Forward FIFO split live.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Employee
              <Select
                disabled={isSelfOnly}
                value={emp?.id ?? ""}
                onValueChange={(employeeId) => setForm({ ...form, employeeId })}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({item.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Leave Type
              <Select
                value={lt?.id ?? ""}
                onValueChange={(leaveTypeId) => setForm({ ...form, leaveTypeId })}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {leaveTypes.map((type) => {
                    const b = balances.find((x) => x.leaveType.id === type.id);
                    return (
                      <SelectItem key={type.id} value={type.id}>
                        {type.name} ({type.code}) —{" "}
                        {type.isLwp
                          ? "Unpaid (Salary Deducted)"
                          : `${b?.totalAvailable ?? 0} avail`}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              From Date
              <Input
                required
                type="date"
                value={form.fromDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setForm({
                    ...form,
                    fromDate: val,
                    toDate: val > form.toDate ? val : form.toDate,
                    halfDayDate: val,
                  });
                }}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              To Date
              <Input
                required
                type="date"
                min={form.fromDate}
                value={form.toDate}
                onChange={(e) => setForm({ ...form, toDate: e.target.value })}
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm sm:col-span-2">
              <span>Half-Day Leave (-0.5 day)</span>
              <Switch
                checked={form.isHalfDay}
                onCheckedChange={(isHalfDay) =>
                  setForm({
                    ...form,
                    isHalfDay,
                    halfDayDate:
                      form.fromDate === form.toDate
                        ? form.fromDate
                        : form.halfDayDate,
                  })
                }
              />
            </label>

            {form.isHalfDay && form.fromDate !== form.toDate ? (
              <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
                Which Date is Half-Day?
                <Input
                  required
                  type="date"
                  min={form.fromDate}
                  max={form.toDate}
                  value={form.halfDayDate}
                  onChange={(e) =>
                    setForm({ ...form, halfDayDate: e.target.value })
                  }
                />
              </label>
            ) : null}

            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Reason
              <Input
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Reason for approver"
              />
            </label>

            {preview ? (
              <div className="space-y-2 rounded-xl border bg-muted/40 p-4 text-xs sm:col-span-2">
                {preview.error ? (
                  <p className="flex items-center gap-1.5 font-medium text-destructive">
                    <AlertCircle className="h-4 w-4" />
                    {preview.error}
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Calendar: <strong>{preview.calendarDays}d</strong> · Excluded Holidays:{" "}
                        <strong>{preview.excludedHolidays}d</strong> ({calInfo.sourceTier})
                      </span>
                      <Badge variant={preview.sandwichApplied ? "warning" : "success"}>
                        {preview.sandwichApplied
                          ? "Sandwich Rule Active"
                          : "Holidays Excluded"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between border-t pt-2">
                      <span className="font-semibold text-foreground">
                        Net Deduction: {preview.netLeaveDays}{" "}
                        {preview.netLeaveDays === 1 ? "day" : "days"}
                      </span>
                      <span className="text-muted-foreground">
                        FIFO Split: {preview.cfSplitDays}d CF + {preview.newSplitDays}d New
                      </span>
                    </div>
                  </>
                )}
              </div>
            ) : null}
          </div>

          <DialogFooter className="border-t bg-muted/40 px-6 py-4 sm:space-x-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setApplyLeaveOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || Boolean(preview?.error)}
            >
              <CalendarPlus />
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
