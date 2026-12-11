import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  Eye,
  Fingerprint,
  Laptop,
  MapPin,
  RotateCw,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";

import {
  BiometricDevicesTab,
  OvertimeTab,
  ShiftsTab,
} from "@/components/attendance/shifts-devices-panels";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import type { AttendanceDailyRecord } from "@/types/hrms";

export const Route = createFileRoute("/attendance")({
  component: AttendancePage,
});

const sourceIcons = {
  Biometric: Fingerprint,
  MobileGPS: Smartphone,
  Web: Laptop,
  LeaveSync: CalendarDays,
  Manual: Laptop,
  AutoAbsent: RotateCw,
};

function AttendancePage() {
  const { activeTenantId, snapshot, currentUser, effectiveRole, hasPermission, invalidateTenant } =
    useSession();

  const [dateFilter, setDateFilter] = useState("ALL");
  const [shiftFilter, setShiftFilter] = useState("ALL");
  const [inspectRecord, setInspectRecord] = useState<AttendanceDailyRecord | null>(null);

  const employees = snapshot?.employees ?? [];
  const shifts = snapshot?.shifts ?? [];
  const locations = snapshot?.locations ?? [];
  const allAttendance = snapshot?.attendance ?? [];
  const rawPunches = snapshot?.rawPunches ?? [];

  const isSelfOnly = effectiveRole === "Employee";
  const selfEmpId = currentUser?.employeeId ?? employees[0]?.id ?? null;
  const selfEmp = employees.find((e) => e.id === selfEmpId);
  const selfBranch = locations.find((l) => l.id === selfEmp?.locationId);

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const shiftMap = new Map(shifts.map((s) => [s.id, s]));

  const scopedAttendance = isSelfOnly
    ? allAttendance.filter((a) => a.employeeId === selfEmpId)
    : allAttendance;

  const filtered = scopedAttendance.filter((a) => {
    const matchDate = dateFilter === "ALL" || a.attendanceDate === dateFilter;
    const matchShift = shiftFilter === "ALL" || a.shiftId === shiftFilter;
    return matchDate && matchShift;
  });

  const quarantinedCount = rawPunches.filter((p) => Boolean(p.quarantineReason)).length;
  const pendingOtCount =
    snapshot?.overtime.filter((o) => o.status === "Pending").length ?? 0;

  async function doMobilePunch(simulateSpoof = false) {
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
          simulateMockGps: simulateSpoof,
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

  const todayRec = allAttendance.find(
    (a) => a.employeeId === selfEmpId && a.attendanceDate === "2026-12-11",
  );
  const currentlyIn = Boolean(todayRec?.firstIn && !todayRec?.lastOut);

  const inspectedEmp = inspectRecord ? empMap.get(inspectRecord.employeeId) : null;
  const inspectedPunches = inspectRecord
    ? rawPunches.filter((p) => p.employeeId === inspectRecord.employeeId)
    : [];

  return (
    <div>
      <PageHeader
        title="Attendance, shifts & overtime"
        description={
          isSelfOnly
            ? `Self-service attendance for ${selfEmp?.name ?? currentUser?.fullName} (${selfBranch?.name ?? "Branch"}).`
            : "Biometric ADMS sync, Haversine GPS geofencing, overnight shift attribution, and overtime multipliers."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {selfEmp ? (
              <>
                <Button onClick={() => void doMobilePunch(false)}>
                  <Fingerprint />
                  {currentlyIn ? "Verified GPS Punch Out" : "Verified GPS Punch In"}
                </Button>
                <Button variant="outline" onClick={() => void doMobilePunch(true)}>
                  <ShieldAlert />
                  Simulate Spoof / Quarantine
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <Tabs defaultValue="register" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="register">Daily Register ({filtered.length})</TabsTrigger>
          <TabsTrigger value="shifts">Shifts &amp; Roster ({shifts.length})</TabsTrigger>
          {hasPermission("attendance:devices") ? (
            <TabsTrigger value="devices">
              Biometric &amp; Quarantine{" "}
              {quarantinedCount > 0 ? `(${quarantinedCount})` : ""}
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="overtime">
            Overtime Ledger {pendingOtCount > 0 ? `(${pendingOtCount})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="register" className="space-y-5">
          {selfEmp && selfBranch ? (
            <Card className="flex flex-col gap-3 border-primary/20 bg-primary-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 text-xs">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-card text-primary">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-foreground">
                    Assigned Branch Geofence: {selfBranch.name} ({selfBranch.geofenceRadiusMeters}m radius)
                  </p>
                  <p className="text-muted-foreground">
                    Shift: {shiftMap.get(selfEmp.shiftId)?.name} (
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

          <Card className="flex flex-wrap items-center gap-3 p-4">
            <Select value={dateFilter} onValueChange={setDateFilter}>
              <SelectTrigger className="h-10 w-44">
                <SelectValue placeholder="All dates" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All active dates</SelectItem>
                <SelectItem value="2026-12-11">11 Dec 2026 (Today)</SelectItem>
                <SelectItem value="2026-12-10">10 Dec 2026 (Night Shift)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={shiftFilter} onValueChange={setShiftFilter}>
              <SelectTrigger className="h-10 w-56">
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
            <div className="ml-auto flex items-center gap-4 text-xs text-muted-foreground">
              <span>
                <strong className="text-success">
                  {filtered.filter((a) => a.status === "Present").length}
                </strong>{" "}
                present
              </span>
              <span>
                <strong className="text-warning">
                  {filtered.filter((a) => a.isLate).length}
                </strong>{" "}
                late
              </span>
              <span>
                <strong className="text-foreground">
                  {filtered.filter((a) => a.status === "OnLeave" || a.status === "Absent").length}
                </strong>{" "}
                absent / leave
              </span>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b px-5 py-4">
              <SectionTitle
                title="Attendance register"
                description="Click any row to inspect raw IN/OUT hardware punches, duplicate-tap filters, and IST/UTC timestamps."
              />
              {quarantinedCount > 0 ? (
                <Badge variant="warning" className="gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  {quarantinedCount} in Quarantine
                </Badge>
              ) : null}
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Employee</TableHead>
                  <TableHead>Date &amp; Shift</TableHead>
                  <TableHead>First In</TableHead>
                  <TableHead>Last Out</TableHead>
                  <TableHead>Worked</TableHead>
                  <TableHead>OT</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Logs</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((rec) => {
                  const emp = empMap.get(rec.employeeId);
                  const sh = shiftMap.get(rec.shiftId);
                  const Icon = sourceIcons[rec.source] ?? Clock3;
                  return (
                    <TableRow
                      key={rec.id}
                      className="cursor-pointer"
                      onClick={() => setInspectRecord(rec)}
                    >
                      <TableCell>
                        <div className="flex min-w-40 items-center gap-3">
                          <EmployeeAvatar name={emp?.name ?? "Employee"} />
                          <div>
                            <p className="font-semibold">{emp?.name ?? "—"}</p>
                            <p className="text-xs text-muted-foreground">{emp?.code}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <p className="font-medium">{rec.attendanceDate}</p>
                        <p className="text-muted-foreground">
                          {sh?.name} ({sh?.startTime}–{sh?.endTime})
                        </p>
                      </TableCell>
                      <TableCell className="tabular-nums text-sm">
                        <span className="font-medium">{rec.firstIn ?? "—"}</span>
                        {rec.isLate ? (
                          <Badge variant="warning" className="ml-1.5 text-[10px]">
                            Late +{rec.lateByMinutes}m
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {rec.lastOut ?? "—"}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {rec.workedMinutes > 0
                          ? `${Math.floor(rec.workedMinutes / 60)}h ${rec.workedMinutes % 60}m`
                          : "—"}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs font-semibold text-warning">
                        {rec.overtimeMinutes > 0
                          ? `+${(rec.overtimeMinutes / 60).toFixed(1)}h`
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={
                            rec.isLate
                              ? "Late"
                              : rec.status === "OnLeave"
                                ? "On leave"
                                : rec.status
                          }
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <Icon className="h-3.5 w-3.5" />
                          {rec.source}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost">
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="shifts">
          <ShiftsTab />
        </TabsContent>

        {hasPermission("attendance:devices") ? (
          <TabsContent value="devices">
            <BiometricDevicesTab />
          </TabsContent>
        ) : null}

        <TabsContent value="overtime">
          <OvertimeTab />
        </TabsContent>
      </Tabs>

      {/* Punch Timeline Inspector Drawer */}
      <Sheet
        open={Boolean(inspectRecord)}
        onOpenChange={(open) => {
          if (!open) setInspectRecord(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader className="border-b pb-4">
            <SheetTitle>Punch Timeline &amp; Shift Pairing</SheetTitle>
            <SheetDescription>
              {inspectedEmp?.name} ({inspectedEmp?.code}) ·{" "}
              {inspectRecord?.attendanceDate}
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-4 py-4 text-xs">
            {inspectRecord?.note ? (
              <div className="rounded-lg border bg-muted/40 p-3 font-medium">
                Rule Note: {inspectRecord.note}
              </div>
            ) : null}
            <p className="font-bold uppercase tracking-wider text-muted-foreground">
              Raw Hardware / Mobile Check-in Logs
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
                        <Badge variant={p.logType === "IN" ? "success" : "info"}>
                          {p.logType}
                        </Badge>
                        <span className="font-mono font-semibold">
                          {p.deviceTimestampIst.slice(0, 16).replace("T", " ")} IST
                        </span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        Source: {p.source} · Enroll #{p.biometricEnrollId} · Drift:{" "}
                        {p.clockDriftSeconds}s
                      </p>
                    </div>
                    {p.skippedDuplicate ? (
                      <Badge variant="warning">Skipped Duplicate (&lt;120s)</Badge>
                    ) : (
                      <Badge variant="secondary">Paired</Badge>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">
                No raw biometric/GPS punches for this attendance record (e.g., Leave Sync).
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
