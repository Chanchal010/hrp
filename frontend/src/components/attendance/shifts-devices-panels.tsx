import { useState, type FormEvent } from "react";
import { Check, CheckCheck, Clock3, Moon, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import {
  evaluateShiftWindow,
  formatINR,
  resolveHolidayCalendarForEmployee,
} from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { AttendanceDailyRecord, ShiftDefinition } from "@/types/hrms";
import { EmployeeAvatar, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const MONTH_OPTIONS = [
  { key: "2026-12", label: "December 2026", days: 31 },
  { key: "2026-11", label: "November 2026", days: 30 },
];

export function MonthlyAttendanceSheet({
  readOnlySelf = false,
  onInspectRecord,
}: {
  readOnlySelf?: boolean;
  onInspectRecord?: (rec: AttendanceDailyRecord) => void;
}) {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    visibleEmployeeIds,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();

  const canMark = !readOnlySelf && !isPlatformOwner && hasPermission("attendance:approve");
  const [monthKey, setMonthKey] = useState("2026-12");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [openCellKey, setOpenCellKey] = useState<string | null>(null);

  const monthMeta = MONTH_OPTIONS.find((m) => m.key === monthKey) ?? MONTH_OPTIONS[0]!;
  const dayNumbers = Array.from({ length: monthMeta.days }, (_, idx) => idx + 1);

  const employees = (snapshot?.employees ?? []).filter(
    (e) =>
      visibleEmployeeIds.has(e.id) &&
      e.status !== "Left" &&
      (deptFilter === "ALL" || e.departmentId === deptFilter) &&
      `${e.name} ${e.code} ${e.designation}`.toLowerCase().includes(search.toLowerCase()),
  );
  const departments = snapshot?.departments ?? [];
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const attendance = snapshot?.attendance ?? [];
  const lockedRun = snapshot?.payrollRuns.find(
    (r) => r.monthKey === monthKey && r.status === "Locked",
  );

  const attLookup = new Map<string, AttendanceDailyRecord>();
  for (const a of attendance) {
    if (a.attendanceDate.startsWith(monthKey)) {
      attLookup.set(`${a.employeeId}|${a.attendanceDate}`, a);
    }
  }

  async function handleMarkCell(
    employeeId: string,
    dateStr: string,
    status: "Present" | "HalfDay" | "Absent" | "Clear",
  ) {
    if (!currentUser) return;
    try {
      await hrmsApi.markEmployeeAttendanceStatus(activeTenantId, currentUser, {
        employeeId,
        attendanceDate: dateStr,
        status,
      });
      await invalidateTenant();
      setOpenCellKey(null);
      toast.success(
        status === "Clear"
          ? `Cleared ${dateStr} attendance mark`
          : `Marked ${status} for ${dateStr}`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update attendance");
    }
  }

  async function handleBulkPresentToday() {
    if (!currentUser) return;
    try {
      const count = await hrmsApi.bulkMarkAttendance(activeTenantId, currentUser, {
        attendanceDate: `${monthKey}-11`,
        employeeIds: employees.map((e) => e.id),
        status: "Present",
      });
      await invalidateTenant();
      toast.success(
        count > 0
          ? `Marked ${count} unmarked employee(s) Present for ${monthKey}-11`
          : "All visible employees already have an entry for 11 Dec",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    }
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Select value={monthKey} onValueChange={setMonthKey}>
          <SelectTrigger className="h-9 w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTH_OPTIONS.map((m) => (
              <SelectItem key={m.key} value={m.key}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!readOnlySelf && visibleEmployeeIds.size > 1 ? (
          <>
            <Select value={deptFilter} onValueChange={setDeptFilter}>
              <SelectTrigger className="h-9 w-44">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All departments</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="relative min-w-44 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or code..."
                className="h-9 pl-8 text-xs"
              />
            </div>
          </>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 rounded bg-success-soft px-2 py-0.5 font-semibold text-success">
            P = Present
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-warning-soft px-2 py-0.5 font-semibold text-warning">
            HD = Half Day
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">
            A = Absent
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-info-soft px-2 py-0.5 font-semibold text-info">
            L = Leave
          </span>
          {canMark && !lockedRun && monthKey === "2026-12" ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => void handleBulkPresentToday()}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark Unmarked Today (P)
            </Button>
          ) : null}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-bold">
              Monthly Attendance Sheet — {monthMeta.label}
            </h2>
            <p className="text-xs text-muted-foreground">
              {canMark
                ? "Click any date cell (1–31) to mark Present, Half Day, or Absent immediately."
                : "Read-only monthly attendance record scoped to your visibility."}
            </p>
          </div>
          {lockedRun ? <Badge variant="warning">Payroll Locked (Read-Only)</Badge> : null}
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b bg-muted/50 text-muted-foreground">
                <th className="w-9 px-2.5 py-2.5 text-left font-semibold">Sl</th>
                <th className="hidden min-w-28 px-2.5 py-2.5 text-left font-semibold sm:table-cell">
                  Dept / Role
                </th>
                <th className="sticky left-0 z-20 min-w-44 border-r bg-muted/95 px-3 py-2.5 text-left font-semibold backdrop-blur">
                  Employee Name
                </th>
                {dayNumbers.map((d) => {
                  const isFocusDay = monthKey === "2026-12" && d === 11;
                  return (
                    <th
                      key={d}
                      className={cn(
                        "min-w-8 px-1 py-2.5 text-center font-semibold tabular-nums",
                        isFocusDay && "bg-primary/15 text-primary",
                      )}
                    >
                      {d}
                    </th>
                  );
                })}
                <th className="border-l bg-muted/40 px-2 py-2.5 text-center font-bold text-success">
                  P
                </th>
                <th className="bg-muted/40 px-2 py-2.5 text-center font-bold text-warning">HD</th>
                <th className="bg-muted/40 px-2 py-2.5 text-center font-bold text-destructive">
                  A
                </th>
                <th className="bg-muted/40 px-2 py-2.5 text-center font-bold text-info">L</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {employees.map((emp, idx) => {
                const calResult = snapshot
                  ? resolveHolidayCalendarForEmployee(
                      emp,
                      snapshot.holidayCalendars,
                      snapshot.holidayAssignments,
                      `${monthKey}-01`,
                    )
                  : undefined;
                const holidayByDate = new Map(
                  calResult?.calendar?.entries.map((h) => [h.date, h]) ?? [],
                );

                let countP = 0;
                let countHd = 0;
                let countA = 0;
                let countL = 0;

                return (
                  <tr key={emp.id} className="hover:bg-muted/20">
                    <td className="px-2.5 py-2 text-muted-foreground tabular-nums">{idx + 1}</td>
                    <td className="hidden px-2.5 py-2 text-muted-foreground sm:table-cell">
                      <p className="truncate font-medium text-foreground">
                        {deptMap.get(emp.departmentId) ?? "—"}
                      </p>
                      <p className="truncate text-[10px]">{emp.designation}</p>
                    </td>
                    <td className="sticky left-0 z-10 border-r bg-card px-3 py-2">
                      <p className="truncate font-semibold text-foreground">{emp.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">{emp.code}</p>
                    </td>
                    {dayNumbers.map((d) => {
                      const dateStr = `${monthKey}-${String(d).padStart(2, "0")}`;
                      const rec = attLookup.get(`${emp.id}|${dateStr}`);
                      const hol = holidayByDate.get(dateStr);
                      const isSunday = new Date(`${dateStr}T00:00:00`).getDay() === 0;
                      const cellKey = `${emp.id}|${dateStr}`;

                      if (rec?.status === "Present") countP += 1;
                      else if (rec?.status === "HalfDay") countHd += 1;
                      else if (rec?.status === "Absent") countA += 1;
                      else if (rec?.status === "OnLeave") countL += 1;

                      let symbol = "·";
                      let cellClass = "text-muted-foreground/60 hover:bg-muted";
                      if (rec) {
                        if (rec.status === "Present") {
                          symbol = "P";
                          cellClass = rec.isLate
                            ? "bg-success-soft text-success ring-1 ring-inset ring-warning/50 font-bold"
                            : "bg-success-soft text-success font-bold";
                        } else if (rec.status === "HalfDay") {
                          symbol = "HD";
                          cellClass = "bg-warning-soft text-warning font-bold";
                        } else if (rec.status === "Absent") {
                          symbol = "A";
                          cellClass = "bg-destructive/15 text-destructive font-bold";
                        } else if (rec.status === "OnLeave") {
                          symbol = "L";
                          cellClass = "bg-info-soft text-info font-bold";
                        } else {
                          symbol = "!";
                          cellClass = "bg-warning-soft text-warning font-bold";
                        }
                      } else if (hol?.isWeeklyOff || isSunday) {
                        symbol = "WO";
                        cellClass = "bg-muted/40 text-muted-foreground/70 text-[10px]";
                      } else if (hol) {
                        symbol = "H";
                        cellClass = "bg-muted/60 text-muted-foreground text-[10px] font-semibold";
                      }

                      if (!canMark || lockedRun) {
                        return (
                          <td key={d} className="p-0.5 text-center">
                            <button
                              type="button"
                              title={`${emp.name} · ${dateStr} (${rec?.status ?? hol?.name ?? "Unmarked"})`}
                              onClick={() => rec && onInspectRecord?.(rec)}
                              className={cn(
                                "inline-flex h-7 w-7 items-center justify-center rounded text-[11px] transition-colors",
                                cellClass,
                              )}
                            >
                              {symbol}
                            </button>
                          </td>
                        );
                      }

                      return (
                        <td key={d} className="p-0.5 text-center">
                          <Popover
                            open={openCellKey === cellKey}
                            onOpenChange={(isOpen) => setOpenCellKey(isOpen ? cellKey : null)}
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                title={`${emp.name} · ${dateStr} — click to mark`}
                                className={cn(
                                  "inline-flex h-7 w-7 items-center justify-center rounded text-[11px] transition-colors hover:ring-1 hover:ring-primary",
                                  cellClass,
                                )}
                              >
                                {symbol}
                              </button>
                            </PopoverTrigger>
                            <PopoverContent align="center" className="w-52 space-y-2 p-2.5 text-xs">
                              <div className="border-b pb-1.5">
                                <p className="font-semibold text-foreground">{emp.name}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {dateStr} {rec?.firstIn ? `· In ${rec.firstIn}` : ""}
                                </p>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                <Button
                                  size="sm"
                                  variant={rec?.status === "Present" ? "default" : "outline"}
                                  className="h-7 px-1.5 text-[11px]"
                                  onClick={() => void handleMarkCell(emp.id, dateStr, "Present")}
                                >
                                  Present
                                </Button>
                                <Button
                                  size="sm"
                                  variant={rec?.status === "HalfDay" ? "default" : "outline"}
                                  className="h-7 px-1.5 text-[11px]"
                                  onClick={() => void handleMarkCell(emp.id, dateStr, "HalfDay")}
                                >
                                  Half Day
                                </Button>
                                <Button
                                  size="sm"
                                  variant={rec?.status === "Absent" ? "destructive" : "outline"}
                                  className="h-7 px-1.5 text-[11px]"
                                  onClick={() => void handleMarkCell(emp.id, dateStr, "Absent")}
                                >
                                  Absent
                                </Button>
                              </div>
                              <div className="flex items-center justify-between pt-0.5">
                                {rec ? (
                                  <button
                                    type="button"
                                    className="text-[11px] text-primary hover:underline"
                                    onClick={() => {
                                      setOpenCellKey(null);
                                      onInspectRecord?.(rec);
                                    }}
                                  >
                                    Inspect times
                                  </button>
                                ) : (
                                  <span />
                                )}
                                {rec ? (
                                  <button
                                    type="button"
                                    className="text-[11px] text-muted-foreground hover:text-destructive"
                                    onClick={() => void handleMarkCell(emp.id, dateStr, "Clear")}
                                  >
                                    Clear
                                  </button>
                                ) : null}
                              </div>
                            </PopoverContent>
                          </Popover>
                        </td>
                      );
                    })}
                    <td className="border-l bg-muted/20 px-2 py-2 text-center font-bold text-success tabular-nums">
                      {countP}
                    </td>
                    <td className="bg-muted/20 px-2 py-2 text-center font-bold text-warning tabular-nums">
                      {countHd}
                    </td>
                    <td className="bg-muted/20 px-2 py-2 text-center font-bold text-destructive tabular-nums">
                      {countA}
                    </td>
                    <td className="bg-muted/20 px-2 py-2 text-center font-bold text-info tabular-nums">
                      {countL}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function ShiftsTab() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    visibleEmployeeIds,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();

  const canApprove = !isPlatformOwner && hasPermission("attendance:approve");
  const canEditTemplates =
    !isPlatformOwner && (hasPermission("org:manage") || currentUser?.role === "HRAdmin");

  const shifts = snapshot?.shifts ?? [];
  const employees = (snapshot?.employees ?? []).filter((e) => visibleEmployeeIds.has(e.id));

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    startTime: "10:00",
    endTime: "19:00",
    checkinBufferBeforeMin: "60",
    checkoutBufferAfterMin: "60",
    lateGraceMin: "15",
    earlyExitGraceMin: "15",
    absentThresholdHours: "4.0",
    halfDayThresholdHours: "7.0",
    allowOvertime: true,
    punchMode: "StrictLogType" as ShiftDefinition["punchMode"],
  });

  const windowEval = evaluateShiftWindow(
    form.startTime,
    form.endTime,
    Number(form.checkinBufferBeforeMin) || 0,
    Number(form.checkoutBufferAfterMin) || 0,
  );

  async function handleSaveShift(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await hrmsApi.saveShift(activeTenantId, currentUser, {
        name: form.name,
        startTime: form.startTime,
        endTime: form.endTime,
        checkinBufferBeforeMin: Number(form.checkinBufferBeforeMin),
        checkoutBufferAfterMin: Number(form.checkoutBufferAfterMin),
        lateGraceMin: Number(form.lateGraceMin),
        earlyExitGraceMin: Number(form.earlyExitGraceMin),
        absentThresholdHours: Number(form.absentThresholdHours),
        halfDayThresholdHours: Number(form.halfDayThresholdHours),
        allowOvertime: form.allowOvertime,
        minOvertimeMin: 30,
        maxDailyOvertimeHours: 4,
        punchMode: form.punchMode,
      });
      await invalidateTenant();
      setShiftModalOpen(false);
      setForm({ ...form, name: "" });
      toast.success("Shift template created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save shift");
    }
  }

  async function reassignEmployeeShift(empId: string, shiftId: string) {
    if (!currentUser) return;
    await hrmsApi.updateEmployeeDetails(activeTenantId, currentUser, empId, { shiftId });
    await invalidateTenant();
    toast.success("Employee shift roster updated");
  }

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
          <div>
            <h2 className="font-display text-base font-bold">
              Shift Definitions &amp; Midnight-Crossing Rules
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Enforces &lt;24h circular validation; overnight shifts attribute post-midnight OUT
              punches to shift start date.
            </p>
          </div>
          {canEditTemplates ? (
            <Button size="sm" onClick={() => setShiftModalOpen(true)}>
              <Plus />
              New Shift
            </Button>
          ) : null}
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Shift Name</TableHead>
              <TableHead>Core Window</TableHead>
              <TableHead>Buffers (In / Out)</TableHead>
              <TableHead>Grace (Late / Early)</TableHead>
              <TableHead>Half / Absent Hrs</TableHead>
              <TableHead>Mode &amp; OT</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shifts.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-semibold">
                  <span className="inline-flex items-center gap-2">
                    {s.isOvernight ? (
                      <Moon className="h-3.5 w-3.5 text-info" />
                    ) : (
                      <Clock3 className="h-3.5 w-3.5 text-primary" />
                    )}
                    {s.name}
                  </span>
                </TableCell>
                <TableCell className="tabular-nums text-xs">
                  {s.startTime} – {s.endTime}{" "}
                  {s.isOvernight ? (
                    <Badge variant="info" className="ml-1 text-[10px]">
                      Overnight
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  -{s.checkinBufferBeforeMin}m / +{s.checkoutBufferAfterMin}m
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {s.lateGraceMin}m / {s.earlyExitGraceMin}m
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  &lt;{s.halfDayThresholdHours}h / &lt;{s.absentThresholdHours}h
                </TableCell>
                <TableCell className="text-xs">
                  <Badge variant="secondary" className="mr-1.5">
                    {s.punchMode === "StrictLogType" ? "Strict IN/OUT" : "Alternating"}
                  </Badge>
                  {s.allowOvertime ? (
                    <Badge variant="success">OT Allowed</Badge>
                  ) : (
                    <Badge variant="secondary">No OT</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <h3 className="font-display text-base font-bold">
            Employee Shift Roster ({employees.length})
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Scoped to your managed staff. Changes take effect immediately for attendance marking.
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Employee</TableHead>
              <TableHead>Emp Code</TableHead>
              <TableHead>Assigned Shift</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((emp) => (
              <TableRow key={emp.id}>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <EmployeeAvatar name={emp.name} className="h-8 w-8" />
                    <span className="font-medium">{emp.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{emp.code}</TableCell>
                <TableCell className="w-64">
                  <Select
                    disabled={!canApprove}
                    value={emp.shiftId}
                    onValueChange={(v) => void reassignEmployeeShift(emp.id, v)}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {shifts.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.startTime}–{s.endTime})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={shiftModalOpen} onOpenChange={setShiftModalOpen}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>Create Shift Template</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveShift} className="space-y-3.5">
            <label className="grid gap-1 text-sm font-medium">
              Shift Name
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Store Morning Shift"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-xs font-medium">
                Start Time (IST)
                <Input
                  required
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                End Time (IST)
                <Input
                  required
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Check-In Buffer (min before)
                <Input
                  type="number"
                  min={0}
                  value={form.checkinBufferBeforeMin}
                  onChange={(e) => setForm({ ...form, checkinBufferBeforeMin: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Check-Out Buffer (min after)
                <Input
                  type="number"
                  min={0}
                  value={form.checkoutBufferAfterMin}
                  onChange={(e) => setForm({ ...form, checkoutBufferAfterMin: e.target.value })}
                />
              </label>
            </div>
            <div className="rounded-lg border bg-muted/40 p-3 text-xs">
              <p className="font-semibold">
                Window Length: {(windowEval.totalWindowMinutes / 60).toFixed(1)} hrs{" "}
                {windowEval.isOvernight ? "(Overnight — attributed to start date)" : ""}
              </p>
              {!windowEval.isValid ? (
                <p className="mt-1 font-medium text-destructive">{windowEval.error}</p>
              ) : null}
            </div>
            <label className="flex items-center justify-between text-xs font-medium">
              Allow Overtime Calculation
              <Switch
                checked={form.allowOvertime}
                onCheckedChange={(allowOvertime) => setForm({ ...form, allowOvertime })}
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShiftModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!windowEval.isValid}>
                Save Shift
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OvertimeTab() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    visibleEmployeeIds,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();
  const canApprove = !isPlatformOwner && hasPermission("attendance:approve");
  const overtime = (snapshot?.overtime ?? []).filter((o) => visibleEmployeeIds.has(o.employeeId));
  const employees = snapshot?.employees ?? [];
  const empById = new Map(employees.map((e) => [e.id, e]));

  async function handleResolve(id: string, status: "Approved" | "Rejected") {
    if (!currentUser) return;
    try {
      await hrmsApi.resolveOvertime(activeTenantId, currentUser, id, status);
      await invalidateTenant();
      toast.success(`Overtime ${status.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b p-5">
        <h2 className="font-display text-base font-bold">
          Overtime Ledger &amp; Statutory Multipliers
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Approved hours automatically feed Step 2 of Payroll Run; entries lock permanently after
          payroll lock.
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40">
            <TableHead>Employee</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>Worked / Std</TableHead>
            <TableHead>Eligible OT</TableHead>
            <TableHead>Multiplier</TableHead>
            <TableHead>Est. Pay</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {overtime.length ? (
            overtime.map((o) => {
              const emp = empById.get(o.employeeId);
              return (
                <TableRow key={o.id}>
                  <TableCell className="font-semibold">{emp?.name ?? "Employee"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {o.attendanceDate}
                  </TableCell>
                  <TableCell className="text-xs">
                    {o.workedHours}h / {o.shiftStandardHours}h
                  </TableCell>
                  <TableCell className="font-semibold text-warning">
                    +{o.eligibleOtHours}h
                  </TableCell>
                  <TableCell className="text-xs">
                    <Badge variant="secondary">
                      {o.dayType} ({o.multiplier}x)
                    </Badge>
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {formatINR(o.estimatedAmount)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={o.status === "LockedPaid" ? "Paid" : o.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    {canApprove && o.status === "Pending" ? (
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-success"
                          onClick={() => void handleResolve(o.id, "Approved")}
                        >
                          <Check />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-destructive"
                          onClick={() => void handleResolve(o.id, "Rejected")}
                        >
                          <X />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={8} className="py-8 text-center text-xs text-muted-foreground">
                No overtime entries logged in this cycle.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
