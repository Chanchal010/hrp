import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  CalendarRange,
  Clock3,
  Eye,
  Laptop,
  ListChecks,
  MapPin,
  RotateCw,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";

import {
  MonthlyAttendanceSheet,
  OvertimeTab,
  ShiftsTab,
} from "@/components/attendance/shifts-devices-panels";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import type { AttendanceDailyRecord } from "@/types/hrms";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/attendance")({
  component: AttendancePage,
});

const sourceIcons = {
  MobileGPS: Smartphone,
  Web: Laptop,
  LeaveSync: CalendarDays,
  Manual: Laptop,
  AutoAbsent: RotateCw,
};

function AttendancePage() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    effectiveRole,
    visibleEmployeeIds,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();

  const [registerView, setRegisterView] = useState<"monthly" | "daily">("monthly");
  const [selectedDate, setSelectedDate] = useState("2026-12-11");
  const [shiftFilter, setShiftFilter] = useState("ALL");
  const [inspectRecord, setInspectRecord] = useState<AttendanceDailyRecord | null>(null);

  const companyEmployees = snapshot?.employees ?? [];
  const employees = companyEmployees.filter(
    (e) => visibleEmployeeIds.has(e.id) && e.status !== "Left",
  );
  const shifts = snapshot?.shifts ?? [];
  const locations = snapshot?.locations ?? [];
  const allAttendance = snapshot?.attendance ?? [];
  const rawPunches = snapshot?.rawPunches ?? [];

  const canMarkAttendance = !isPlatformOwner && hasPermission("attendance:approve");
  const canViewShiftsTab =
    isPlatformOwner ||
    hasPermission("attendance:approve") ||
    hasPermission("org:manage") ||
    (effectiveRole !== "Employee" && currentUser?.role !== "Employee");

  const isSelfOnly =
    !isPlatformOwner &&
    !canMarkAttendance &&
    !hasPermission("employees:view") &&
    effectiveRole === "Employee";

  const selfEmpId = currentUser?.employeeId ?? companyEmployees[0]?.id ?? null;
  const selfEmp = companyEmployees.find((e) => e.id === selfEmpId);
  const selfBranch = locations.find((l) => l.id === selfEmp?.locationId);

  const empMap = new Map(companyEmployees.map((e) => [e.id, e]));
  const shiftMap = new Map(shifts.map((s) => [s.id, s]));

  const visibleEmployeesForDaily = employees.filter(
    (e) => shiftFilter === "ALL" || e.shiftId === shiftFilter,
  );
  const attByEmpForDate = new Map(
    allAttendance.filter((a) => a.attendanceDate === selectedDate).map((a) => [a.employeeId, a]),
  );

  const pendingOtCount = (snapshot?.overtime ?? []).filter(
    (o) => o.status === "Pending" && visibleEmployeeIds.has(o.employeeId),
  ).length;

  async function doMobilePunch() {
    if (!currentUser || !selfEmp || !selfBranch) return;
    try {
      const { record, distanceMeters } = await hrmsApi.punchEmployeeAttendance(
        activeTenantId,
        currentUser,
        {
          employeeId: selfEmp.id,
          lat: selfBranch.lat,
          lon: selfBranch.lon,
          gpsAccuracy: 12,
        },
      );
      await invalidateTenant();
      toast.success(
        record.lastOut
          ? `Checked Out at ${record.lastOut} IST`
          : `Checked In at ${record.firstIn} IST`,
        {
          description: `GPS verified ${distanceMeters ?? 0}m from ${selfBranch.name}`,
        },
      );
    } catch (err) {
      await invalidateTenant();
      toast.error(err instanceof Error ? err.message : "Punch blocked");
    }
  }

  async function quickMarkDaily(employeeId: string, status: "Present" | "HalfDay" | "Absent") {
    if (!currentUser) return;
    try {
      await hrmsApi.markEmployeeAttendanceStatus(activeTenantId, currentUser, {
        employeeId,
        attendanceDate: selectedDate,
        status,
      });
      await invalidateTenant();
      toast.success(
        `${empMap.get(employeeId)?.name ?? "Staff"} marked ${status} (${selectedDate})`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark attendance");
    }
  }

  const todayRec = allAttendance.find(
    (a) => a.employeeId === selfEmpId && a.attendanceDate === "2026-12-11",
  );
  const currentlyIn = Boolean(todayRec?.firstIn && !todayRec?.lastOut);

  const inspectedEmp = inspectRecord ? empMap.get(inspectRecord.employeeId) : null;
  const inspectedPunches = inspectRecord
    ? rawPunches.filter((p) => p.employeeId === inspectRecord.employeeId)
    : [];

  const dailyPresentCount = visibleEmployeesForDaily.filter(
    (e) => attByEmpForDate.get(e.id)?.status === "Present",
  ).length;
  const dailyLateCount = visibleEmployeesForDaily.filter(
    (e) => attByEmpForDate.get(e.id)?.isLate,
  ).length;
  const dailyAbsentLeaveCount = visibleEmployeesForDaily.filter((e) => {
    const st = attByEmpForDate.get(e.id)?.status;
    return st === "Absent" || st === "OnLeave";
  }).length;

  return (
    <div>
      <PageHeader
        title={isSelfOnly ? "My attendance & overtime" : "Attendance, shifts & overtime"}
        description={
          isSelfOnly
            ? `Self-service attendance for ${selfEmp?.name ?? currentUser?.fullName} (${selfBranch?.name ?? "Branch"}).`
            : "Monthly 1–31 register, inline Daily Attendance marking, shift schedules, GPS geofencing, and overtime multipliers."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {selfEmp && !isPlatformOwner ? (
              <Button onClick={() => void doMobilePunch()}>
                <MapPin />
                {currentlyIn ? "Verified GPS Punch Out" : "Verified GPS Punch In"}
              </Button>
            ) : null}
          </div>
        }
      />

      <Tabs defaultValue="register" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="register">
            {isSelfOnly
              ? "My Monthly & Daily Sheet"
              : `Daily & Monthly Register (${employees.length})`}
          </TabsTrigger>
          {canViewShiftsTab ? (
            <TabsTrigger value="shifts">Shifts &amp; Roster ({shifts.length})</TabsTrigger>
          ) : null}
          <TabsTrigger value="overtime">
            {isSelfOnly ? "My Overtime" : "Overtime Ledger"}{" "}
            {pendingOtCount > 0 ? `(${pendingOtCount})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="register" className="space-y-5">
          {selfEmp && selfBranch && !isPlatformOwner ? (
            <Card className="flex flex-col gap-3 border-primary/20 bg-primary-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-primary">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">
                    Assigned Branch Geofence: {selfBranch.name} ({selfBranch.geofenceRadiusMeters}m
                    radius)
                  </p>
                  <p className="text-muted-foreground">
                    My Shift: {shiftMap.get(selfEmp.shiftId)?.name} (
                    {shiftMap.get(selfEmp.shiftId)?.startTime}–
                    {shiftMap.get(selfEmp.shiftId)?.endTime})
                  </p>
                </div>
              </div>
              <Badge variant={currentlyIn ? "success" : "secondary"}>
                {currentlyIn ? `Checked In at ${todayRec?.firstIn} IST` : "Ready to Punch"}
              </Badge>
            </Card>
          ) : null}

          {/* View Mode Toggle: Monthly 1-31 Matrix vs Daily Inline Sheet */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border bg-card p-1">
              <button
                type="button"
                onClick={() => setRegisterView("monthly")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  registerView === "monthly"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <CalendarRange className="h-3.5 w-3.5" />
                Monthly Register (1–31)
              </button>
              <button
                type="button"
                onClick={() => setRegisterView("daily")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  registerView === "daily"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <ListChecks className="h-3.5 w-3.5" />
                Daily Register ({selectedDate})
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              {canMarkAttendance
                ? "Mark Present, Half Day, or Absent directly in either view."
                : "Viewing attendance scoped strictly to your access level."}
            </p>
          </div>

          {registerView === "monthly" ? (
            <MonthlyAttendanceSheet
              readOnlySelf={isSelfOnly || !canMarkAttendance}
              onInspectRecord={(rec) => setInspectRecord(rec)}
            />
          ) : (
            <div className="space-y-4">
              <Card className="flex flex-wrap items-center gap-3 p-4">
                <label className="flex items-center gap-2 text-xs font-medium">
                  Date
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="h-9 w-40 text-xs"
                  />
                </label>
                {!isSelfOnly ? (
                  <Select value={shiftFilter} onValueChange={setShiftFilter}>
                    <SelectTrigger className="h-9 w-52">
                      <SelectValue placeholder="All shifts" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All shifts</SelectItem>
                      {shifts.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.startTime}–{s.endTime})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                <div className="ml-auto flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <span>
                    <strong className="text-success">{dailyPresentCount}</strong> present
                  </span>
                  <span>
                    <strong className="text-warning">{dailyLateCount}</strong> late
                  </span>
                  <span>
                    <strong className="text-foreground">{dailyAbsentLeaveCount}</strong> absent /
                    leave
                  </span>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b px-5 py-4">
                  <SectionTitle
                    title={`Daily attendance register · ${selectedDate}`}
                    description={
                      canMarkAttendance
                        ? "Every active staff member is listed below — click P, HD, or A to mark status in one click."
                        : "Daily attendance timings and shift records."
                    }
                  />
                </div>
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Employee</TableHead>
                      <TableHead>Shift</TableHead>
                      <TableHead>First In</TableHead>
                      <TableHead>Last Out</TableHead>
                      <TableHead>Worked</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead className="text-right">
                        {canMarkAttendance ? "Quick Mark / Logs" : "Logs"}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleEmployeesForDaily.map((emp) => {
                      const rec = attByEmpForDate.get(emp.id);
                      const sh = shiftMap.get(rec?.shiftId ?? emp.shiftId);
                      const Icon = rec ? (sourceIcons[rec.source] ?? Clock3) : Clock3;
                      return (
                        <TableRow key={emp.id}>
                          <TableCell>
                            <div className="flex min-w-40 items-center gap-3">
                              <EmployeeAvatar name={emp.name} />
                              <div>
                                <p className="font-semibold">{emp.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {emp.code} · {emp.designation}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {sh?.name} ({sh?.startTime}–{sh?.endTime})
                          </TableCell>
                          <TableCell className="tabular-nums text-sm">
                            <span className="font-medium">{rec?.firstIn ?? "—"}</span>
                            {rec?.isLate ? (
                              <Badge variant="warning" className="ml-1.5 text-[10px]">
                                Late +{rec.lateByMinutes}m
                              </Badge>
                            ) : null}
                          </TableCell>
                          <TableCell className="tabular-nums text-xs text-muted-foreground">
                            {rec?.lastOut ?? "—"}
                          </TableCell>
                          <TableCell className="tabular-nums text-xs">
                            {rec && rec.workedMinutes > 0
                              ? `${Math.floor(rec.workedMinutes / 60)}h ${rec.workedMinutes % 60}m`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {rec ? (
                              <StatusBadge
                                status={
                                  rec.isLate
                                    ? "Late"
                                    : rec.status === "OnLeave"
                                      ? "On leave"
                                      : rec.status
                                }
                              />
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[11px] text-muted-foreground"
                              >
                                Unmarked
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {rec ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Icon className="h-3.5 w-3.5" />
                                {rec.source}
                              </span>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1">
                              {canMarkAttendance ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant={rec?.status === "Present" ? "default" : "outline"}
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() => void quickMarkDaily(emp.id, "Present")}
                                  >
                                    P
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant={rec?.status === "HalfDay" ? "default" : "outline"}
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() => void quickMarkDaily(emp.id, "HalfDay")}
                                  >
                                    HD
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant={rec?.status === "Absent" ? "destructive" : "outline"}
                                    className="h-7 px-2 text-[11px]"
                                    onClick={() => void quickMarkDaily(emp.id, "Absent")}
                                  >
                                    A
                                  </Button>
                                </>
                              ) : null}
                              {rec ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setInspectRecord(rec)}
                                  title="Inspect check-in logs"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            </div>
          )}
        </TabsContent>

        {canViewShiftsTab ? (
          <TabsContent value="shifts">
            <ShiftsTab />
          </TabsContent>
        ) : null}

        <TabsContent value="overtime">
          <OvertimeTab />
        </TabsContent>
      </Tabs>

      {/* Check-in Log Inspector Drawer */}
      <Sheet
        open={Boolean(inspectRecord)}
        onOpenChange={(open) => {
          if (!open) setInspectRecord(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b pb-4">
            <SheetTitle>Check-In &amp; Shift Pairing Details</SheetTitle>
            <SheetDescription>
              {inspectedEmp?.name} ({inspectedEmp?.code}) · {inspectRecord?.attendanceDate}
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 py-4 text-xs">
            {inspectRecord?.note ? (
              <div className="rounded-lg border bg-muted/40 p-3 font-medium">
                Rule Note: {inspectRecord.note}
              </div>
            ) : null}
            <p className="font-bold uppercase tracking-wider text-muted-foreground">
              Mobile GPS / Web Check-In Events
            </p>
            {inspectedPunches.length ? (
              <div className="space-y-2.5">
                {inspectedPunches.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={p.logType === "IN" ? "success" : "info"}>{p.logType}</Badge>
                        <span className="font-mono font-semibold">
                          {p.deviceTimestampIst.slice(0, 16).replace("T", " ")} IST
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        Source: {p.source}
                        {p.distanceFromBranchMeters !== undefined
                          ? ` · Branch distance: ${p.distanceFromBranchMeters}m`
                          : ""}
                      </p>
                    </div>
                    <Badge variant="secondary">Logged</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                Marked manually or synced from approved Leave ({inspectRecord?.source}).
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
