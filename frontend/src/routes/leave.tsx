import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock3,
  History,
  Lock,
  Palmtree,
  Plus,
  Stethoscope,
  WalletCards,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { formatINR, getLeaveBalancesForEmployee } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";

export const Route = createFileRoute("/leave")({
  component: LeavePage,
});

const iconsByCode: Record<string, typeof Palmtree> = {
  EL: Palmtree,
  CL: Clock3,
  SL: Stethoscope,
  LWP: WalletCards,
};

function LeavePage() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    visibleEmployeeIds,
    effectiveRole,
    isPlatformOwner,
    hasPermission,
    setApplyLeaveOpen,
    invalidateTenant,
  } = useSession();

  const canApprove = !isPlatformOwner && hasPermission("leaves:approve");
  const canManagePolicy = !isPlatformOwner && hasPermission("leaves:policy");

  const companyEmployees = snapshot?.employees ?? [];
  const employees = companyEmployees.filter((e) => visibleEmployeeIds.has(e.id));
  const leaveTypes = snapshot?.leaveTypes ?? [];
  const allApplications = snapshot?.leaveApplications ?? [];
  const allLedger = snapshot?.leaveLedger ?? [];
  const lockedMonths = new Set(
    (snapshot?.payrollRuns ?? []).filter((r) => r.status === "Locked").map((r) => r.monthKey),
  );

  const isSelfOnly =
    (effectiveRole === "Employee" && currentUser?.accessMode !== "OwnerDelegated") ||
    employees.length <= 1;
  const selfEmpId = currentUser?.employeeId ?? employees[0]?.id ?? "";
  const [balanceEmpId, setBalanceEmpId] = useState(selfEmpId);
  const viewBalEmpId = isSelfOnly ? selfEmpId : balanceEmpId || selfEmpId;

  const balances =
    snapshot && viewBalEmpId
      ? getLeaveBalancesForEmployee(viewBalEmpId, leaveTypes, snapshot.leaveAllocations, allLedger)
      : [];

  const empMap = new Map(companyEmployees.map((e) => [e.id, e]));
  const ltMap = new Map(leaveTypes.map((l) => [l.id, l]));

  const scopedApplications = allApplications.filter((a) => visibleEmployeeIds.has(a.employeeId));
  const scopedLedger = allLedger.filter((l) => visibleEmployeeIds.has(l.employeeId));

  // Reject reason dialog state
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  // Leave Encashment modal state
  const [encashOpen, setEncashOpen] = useState(false);
  const [encashForm, setEncashForm] = useState({
    employeeId: employees[0]?.id ?? "",
    days: "3",
    payrollMonth: "2026-12",
  });

  async function handleApprove(id: string) {
    if (!currentUser) return;
    try {
      await hrmsApi.resolveLeaveApplication(activeTenantId, currentUser, id, "Approved");
      await invalidateTenant();
      toast.success("Leave approved — immutable ledger & attendance synced");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    }
  }

  async function handleRejectSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !rejectId) return;
    try {
      await hrmsApi.resolveLeaveApplication(
        activeTenantId,
        currentUser,
        rejectId,
        "Rejected",
        rejectReason,
      );
      await invalidateTenant();
      setRejectId(null);
      setRejectReason("");
      toast.info("Leave rejected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reject");
    }
  }

  async function handleEncashSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const elType = leaveTypes.find((l) => l.isEncashable);
    if (!currentUser || !elType) return;
    try {
      const res = await hrmsApi.createLeaveEncashment(activeTenantId, currentUser, {
        employeeId: encashForm.employeeId || employees[0]!.id,
        leaveTypeId: elType.id,
        days: Number(encashForm.days),
        payrollMonth: encashForm.payrollMonth,
      });
      await invalidateTenant();
      setEncashOpen(false);
      toast.success(`Encashed ${res.encashmentDays}d = ${formatINR(res.totalAmount)}`, {
        description: `Queued into ${res.payrollMonth} Payroll Run & recorded in Leave Ledger.`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Encashment failed");
    }
  }

  const pendingCount = scopedApplications.filter((a) => a.status === "Pending").length;

  return (
    <div>
      <PageHeader
        title="Leave management"
        description="Immutable balance ledger, holiday/sandwich calculations, Carry-Forward expiry buckets, and payroll lock protection."
        actions={
          <div className="flex flex-wrap gap-2">
            {canManagePolicy ? (
              <Button variant="outline" onClick={() => setEncashOpen(true)}>
                <WalletCards />
                Encash Leave
              </Button>
            ) : null}
            <Button onClick={() => setApplyLeaveOpen(true)}>
              <Plus />
              Apply Leave
            </Button>
          </div>
        }
      />

      {/* Balance Header & Employee Switcher for HR */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Live Ledger Balances — {empMap.get(viewBalEmpId)?.name ?? "Employee"}
        </p>
        {!isSelfOnly ? (
          <Select value={viewBalEmpId} onValueChange={setBalanceEmpId}>
            <SelectTrigger className="h-9 w-56">
              <SelectValue placeholder="Inspect employee balances" />
            </SelectTrigger>
            <SelectContent>
              {employees.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.name} ({e.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.map((b) => {
          const Icon = iconsByCode[b.leaveType.code] ?? Palmtree;
          return (
            <Card key={b.leaveType.id} className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted-foreground">{b.leaveType.name}</p>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-[28px] font-bold leading-none tabular-nums">
                  {b.leaveType.isLwp ? Math.abs(b.newAvailable) : b.totalAvailable}
                </span>
                <span className="text-xs text-muted-foreground">
                  {b.leaveType.isLwp
                    ? "LWP days used"
                    : `of ${b.leaveType.annualQuota} + ${b.cfAvailable} CF`}
                </span>
              </div>
              {b.cfAvailable > 0 && b.cfExpiryDate ? (
                <Badge variant="warning" className="mt-3 text-[10px]">
                  {b.cfAvailable}d CF expires {b.cfExpiryDate}
                </Badge>
              ) : (
                <p className="mt-3 text-[11px] text-muted-foreground">
                  {b.leaveType.includeHolidaysSandwich
                    ? "Sandwich rule applies"
                    : "Holidays excluded"}
                </p>
              )}
            </Card>
          );
        })}
      </div>

      <Tabs defaultValue="requests" className="mt-5 space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="requests">
            {isSelfOnly ? "My Leave Requests" : "Leave Requests"}{" "}
            {pendingCount > 0 ? `(${pendingCount} Pending)` : ""}
          </TabsTrigger>
          <TabsTrigger value="ledger">
            {isSelfOnly ? "My Leave Ledger" : "Immutable Leave Ledger"} ({scopedLedger.length})
          </TabsTrigger>
          {canManagePolicy ? (
            <TabsTrigger value="policies">Policies &amp; Rules ({leaveTypes.length})</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="requests">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b p-5">
              <SectionTitle
                title="Leave applications & approvals"
                description="Approvals update the immutable ledger and sync Attendance automatically."
              />
              <Badge variant="secondary" className="rounded-full">
                {pendingCount} pending
              </Badge>
            </div>
            {scopedApplications.length ? (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Employee</TableHead>
                    <TableHead>Leave Type</TableHead>
                    <TableHead>Dates &amp; Rules</TableHead>
                    <TableHead>Net Days (FIFO)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scopedApplications.map((req) => {
                    const emp = empMap.get(req.employeeId);
                    const lt = ltMap.get(req.leaveTypeId);
                    const isLockedPayroll = lt?.isLwp && lockedMonths.has(req.fromDate.slice(0, 7));
                    return (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="flex min-w-36 items-center gap-3">
                            <EmployeeAvatar name={emp?.name ?? "Emp"} />
                            <div>
                              <p className="font-semibold">{emp?.name}</p>
                              <p className="text-xs text-muted-foreground">{req.id}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{lt?.name ?? "Leave"}</Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium">
                            {req.fromDate === req.toDate
                              ? req.fromDate
                              : `${req.fromDate} → ${req.toDate}`}
                            {req.isHalfDay ? " (Half Day)" : ""}
                          </p>
                          <p className="text-muted-foreground">{req.reason}</p>
                          {req.conflictWarning ? (
                            <p className="mt-1 inline-flex items-center gap-1 text-warning">
                              <AlertTriangle className="h-3 w-3" />
                              {req.conflictWarning}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-semibold tabular-nums">{req.netLeaveDays}d</p>
                          <p className="text-muted-foreground">
                            {req.cfSplitDays} CF + {req.newSplitDays} New
                          </p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={req.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          {canApprove && req.status === "Pending" ? (
                            isLockedPayroll ? (
                              <Badge variant="secondary" className="gap-1">
                                <Lock className="h-3 w-3" />
                                Payroll Locked
                              </Badge>
                            ) : (
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 border-success/25 text-success hover:bg-success-soft"
                                  onClick={() => void handleApprove(req.id)}
                                >
                                  <Check />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 text-destructive hover:bg-destructive/10"
                                  onClick={() => setRejectId(req.id)}
                                >
                                  <X />
                                  Reject
                                </Button>
                              </div>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {req.rejectionReason ?? "—"}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="flex flex-col items-center py-12 text-center">
                <CheckCircle2 className="h-8 w-8 text-success" />
                <p className="mt-3 text-sm font-semibold">No leave applications</p>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="ledger">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b p-5">
              <SectionTitle
                title="Immutable leave ledger (audit trail)"
                description="Append-only event log tracking accruals, Carry-Forward buckets, consumption, and encashment."
              />
              <History className="h-4 w-4 text-muted-foreground" />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Date</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead>Leave Type</TableHead>
                  <TableHead>Transaction</TableHead>
                  <TableHead>Bucket</TableHead>
                  <TableHead>Delta +/-</TableHead>
                  <TableHead>Reference &amp; Note</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scopedLedger.slice(0, 30).map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {entry.txDate}
                    </TableCell>
                    <TableCell className="font-medium">
                      {empMap.get(entry.employeeId)?.name ?? "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {ltMap.get(entry.leaveTypeId)?.name ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{entry.txType}</Badge>
                    </TableCell>
                    <TableCell className="text-xs">{entry.bucket}</TableCell>
                    <TableCell
                      className={`font-semibold tabular-nums ${entry.deltaDays >= 0 ? "text-success" : "text-foreground"}`}
                    >
                      {entry.deltaDays >= 0 ? `+${entry.deltaDays}` : entry.deltaDays}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {entry.referenceId} · {entry.note}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="policies">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="Tenant leave type policies"
                description="Controls holiday sandwiching, max continuous caps, Carry-Forward expiry, and encashment."
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Code &amp; Name</TableHead>
                  <TableHead>Quota / Yr</TableHead>
                  <TableHead>Sandwich Rule</TableHead>
                  <TableHead>Max Continuous</TableHead>
                  <TableHead>Carry-Forward</TableHead>
                  <TableHead>Encashable</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaveTypes.map((lt) => (
                  <TableRow key={lt.id}>
                    <TableCell className="font-semibold">
                      {lt.code} · {lt.name}
                    </TableCell>
                    <TableCell>
                      {lt.isLwp ? "Unlimited (Unpaid)" : `${lt.annualQuota} days`}
                    </TableCell>
                    <TableCell>
                      <Badge variant={lt.includeHolidaysSandwich ? "warning" : "secondary"}>
                        {lt.includeHolidaysSandwich ? "Includes Holidays" : "Excludes Holidays"}
                      </Badge>
                    </TableCell>
                    <TableCell>{lt.maxContinuousDays} days</TableCell>
                    <TableCell className="text-xs">
                      {lt.carryForwardEnabled
                        ? `Max ${lt.maxCarryForwardDays}d (expires ${lt.cfExpiryDays}d)`
                        : "Lapses at FY end"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {lt.isEncashable ? `Yes (Retain min ${lt.nonEncashableMinBalance}d)` : "No"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Reject Reason Modal */}
      <Dialog
        open={rejectId !== null}
        onOpenChange={(open) => {
          if (!open) setRejectId(null);
        }}
      >
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reject Leave Application</DialogTitle>
            <DialogDescription>
              Provide a mandatory reason recorded for employee transparency &amp; audit trail.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <Input
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Critical sprint/plant dispatch window"
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRejectId(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive">
                Confirm Rejection
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Leave Encashment Modal */}
      <Dialog open={encashOpen} onOpenChange={setEncashOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Queue Earned Leave Encashment to Payroll</DialogTitle>
            <DialogDescription>
              Deducts from New Earned Leave balance and injects payout directly into the selected
              Draft Payroll Run.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEncashSubmit} className="space-y-4">
            <label className="grid gap-1 text-sm font-medium">
              Employee
              <Select
                value={encashForm.employeeId || employees[0]?.id || ""}
                onValueChange={(employeeId) => setEncashForm({ ...encashForm, employeeId })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} ({e.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Days to Encash
              <Input
                required
                type="number"
                min={1}
                value={encashForm.days}
                onChange={(e) => setEncashForm({ ...encashForm, days: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Target Payroll Cycle
              <Select
                value={encashForm.payrollMonth}
                onValueChange={(payrollMonth) => setEncashForm({ ...encashForm, payrollMonth })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2026-12">December 2026</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEncashOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">
                <CalendarPlus />
                Queue Encashment Payout
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
