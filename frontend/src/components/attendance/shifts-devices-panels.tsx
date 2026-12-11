import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Check,
  Clock3,
  Copy,
  Fingerprint,
  Moon,
  Plus,
  Router,
  ShieldAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { evaluateShiftWindow, formatINR } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { ShiftDefinition } from "@/types/hrms";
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

export function ShiftsTab() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } =
    useSession();
  const canApprove = hasPermission("attendance:approve");

  const shifts = snapshot?.shifts ?? [];
  const employees = snapshot?.employees ?? [];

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
        <div className="flex items-center justify-between border-b p-5">
          <div>
            <h2 className="font-display text-base font-bold">
              Shift Definitions &amp; Midnight-Crossing Rules
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Enforces &lt;24h circular validation; overnight shifts attribute post-midnight OUT punches to shift start date.
            </p>
          </div>
          {canApprove ? (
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
                    {s.isOvernight ? <Moon className="h-3.5 w-3.5 text-info" /> : <Clock3 className="h-3.5 w-3.5 text-primary" />}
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
          <h3 className="font-display text-base font-bold">Employee Shift Roster</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Changes take effect immediately for upcoming attendance matching.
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
                Check-in Buffer Before (min)
                <Input
                  type="number"
                  min={0}
                  value={form.checkinBufferBeforeMin}
                  onChange={(e) =>
                    setForm({ ...form, checkinBufferBeforeMin: e.target.value })
                  }
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Check-out Buffer After (min)
                <Input
                  type="number"
                  min={0}
                  value={form.checkoutBufferAfterMin}
                  onChange={(e) =>
                    setForm({ ...form, checkoutBufferAfterMin: e.target.value })
                  }
                />
              </label>
            </div>
            {!windowEval.isValid ? (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                {windowEval.error}
              </div>
            ) : (
              <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                Core: {(windowEval.coreMinutes / 60).toFixed(1)}h · Window:{" "}
                {(windowEval.totalWindowMinutes / 60).toFixed(1)}h{" "}
                {windowEval.isOvernight ? "· Detected Overnight Shift" : ""}
              </div>
            )}
            <label className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs">
              <span>Allow Overtime after standard hours</span>
              <Switch
                checked={form.allowOvertime}
                onCheckedChange={(allowOvertime) =>
                  setForm({ ...form, allowOvertime })
                }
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

export function BiometricDevicesTab() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } =
    useSession();
  const canManage = hasPermission("attendance:devices");

  const devices = snapshot?.biometricDevices ?? [];
  const locations = snapshot?.locations ?? [];
  const employees = snapshot?.employees ?? [];
  const quarantined = (snapshot?.rawPunches ?? []).filter((p) =>
    Boolean(p.quarantineReason),
  );

  const [devModalOpen, setDevModalOpen] = useState(false);
  const [devForm, setDevForm] = useState({
    serialNumber: "",
    name: "",
    model: "ZKTeco K40 ADMS",
    locationId: locations[0]?.id ?? "",
  });

  const [mappingChoice, setMappingChoice] = useState<Record<string, string>>({});

  async function handleRegisterDevice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await hrmsApi.registerBiometricDevice(activeTenantId, currentUser, {
        serialNumber: devForm.serialNumber.toUpperCase(),
        name: devForm.name,
        model: devForm.model,
        locationId: devForm.locationId || locations[0]!.id,
        status: "Connected",
      });
      await invalidateTenant();
      setDevModalOpen(false);
      setDevForm({ ...devForm, serialNumber: "", name: "" });
      toast.success("Biometric terminal whitelisted for ADMS /iclock push");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to register");
    }
  }

  async function resolveQuarantine(rawId: string) {
    if (!currentUser) return;
    const empId = mappingChoice[rawId] ?? employees[0]?.id;
    if (!empId) return;
    try {
      await hrmsApi.mapQuarantinedPunch(activeTenantId, currentUser, rawId, empId);
      await invalidateTenant();
      toast.success("Orphan punch mapped & synced to Attendance Register");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Mapping failed");
    }
  }

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b p-5">
          <div>
            <h2 className="font-display text-base font-bold">
              ZKTeco / eSSL ADMS Biometric Devices (`/iclock/cdata`)
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Only whitelisted Serial Numbers (`SN`) are accepted; offline device bursts deduplicate safely.
            </p>
          </div>
          {canManage ? (
            <Button size="sm" onClick={() => setDevModalOpen(true)}>
              <Plus />
              Register Device
            </Button>
          ) : null}
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Device &amp; Serial</TableHead>
              <TableHead>Branch Location</TableHead>
              <TableHead>Push Endpoint</TableHead>
              <TableHead>Heartbeat</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.length ? (
              devices.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <p className="font-semibold">{d.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      SN: {d.serialNumber} · {d.model}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs">
                    {locations.find((l) => l.id === d.locationId)?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(d.endpointUrl);
                        toast.success("ADMS endpoint path copied");
                      }}
                      className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 font-mono text-xs hover:bg-accent"
                    >
                      {d.endpointUrl}
                      <Copy className="h-3 w-3" />
                    </button>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {d.lastHeartbeatAt}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={d.status} />
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                  No biometric hardware registered for this tenant. Mobile GPS &amp; Web punch remain active.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b p-5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <div>
              <h3 className="font-display text-base font-bold">
                Quarantine &amp; Unmapped Punch Queue ({quarantined.length})
              </h3>
              <p className="text-xs text-muted-foreground">
                Holds biometric punches with unknown Enroll IDs or GPS geofence / clock-drift exceptions instead of dropping logs.
              </p>
            </div>
          </div>
          <Router className="h-4 w-4 text-muted-foreground" />
        </div>
        {quarantined.length ? (
          <div className="divide-y">
            {quarantined.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-warning-soft text-warning">
                    <Fingerprint className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">
                        Enroll #{p.biometricEnrollId}
                      </span>
                      <Badge variant="warning">{p.quarantineReason}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.deviceTimestampIst.slice(0, 16).replace("T", " ")} IST · Source: {p.source}
                      {p.distanceFromBranchMeters !== undefined
                        ? ` (${p.distanceFromBranchMeters}m away)`
                        : ""}
                    </p>
                  </div>
                </div>
                {canManage ? (
                  <div className="flex items-center gap-2">
                    <Select
                      value={mappingChoice[p.id] ?? employees[0]?.id ?? ""}
                      onValueChange={(val) =>
                        setMappingChoice((prev) => ({ ...prev, [p.id]: val }))
                      }
                    >
                      <SelectTrigger className="h-9 w-52">
                        <SelectValue placeholder="Assign Employee" />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((emp) => (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.name} ({emp.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button size="sm" onClick={() => void resolveQuarantine(p.id)}>
                      Map &amp; Reprocess
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground">
            Quarantine queue is empty.
          </div>
        )}
      </Card>

      <Dialog open={devModalOpen} onOpenChange={setDevModalOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Register Biometric Device (ADMS)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegisterDevice} className="space-y-3.5">
            <label className="grid gap-1 text-sm font-medium">
              Device Serial Number (SN)
              <Input
                required
                value={devForm.serialNumber}
                onChange={(e) =>
                  setDevForm({ ...devForm, serialNumber: e.target.value })
                }
                placeholder="e.g. ZK-SL-9921"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Friendly Name
              <Input
                required
                value={devForm.name}
                onChange={(e) => setDevForm({ ...devForm, name: e.target.value })}
                placeholder="e.g. Salt Lake Floor 2"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Branch Location
              <Select
                value={devForm.locationId || locations[0]?.id || ""}
                onValueChange={(locationId) =>
                  setDevForm({ ...devForm, locationId })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDevModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Whitelist Serial</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OvertimeTab() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } =
    useSession();
  const canApprove = hasPermission("attendance:approve");
  const overtime = snapshot?.overtime ?? [];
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
          Approved hours automatically feed Step 2 of Payroll Run; entries lock permanently after payroll lock.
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
                  <TableCell className="font-semibold">
                    {emp?.name ?? "Employee"}
                  </TableCell>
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
                    <StatusBadge
                      status={o.status === "LockedPaid" ? "Paid" : o.status}
                    />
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
