import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BadgeIndianRupee,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock3,
  MapPin,
  Palmtree,
  Play,
  ShieldAlert,
  UserPlus,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { EmployeeAvatar, MetricCard, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSession } from "@/context/session-context";
import { formatINR, getLeaveBalancesForEmployee } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";

export const Route = createFileRoute("/")({
  component: Overview,
});

function Overview() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    visibleEmployeeIds,
    isPlatformOwner,
    hasPermission,
    setAddEmployeeOpen,
    setApplyLeaveOpen,
    invalidateTenant,
  } = useSession();

  const allEmployees = snapshot?.employees ?? [];
  const employees = allEmployees.filter((e) => visibleEmployeeIds.has(e.id));
  const attendance = (snapshot?.attendance ?? []).filter((a) =>
    visibleEmployeeIds.has(a.employeeId),
  );
  const leaveApps = (snapshot?.leaveApplications ?? []).filter((l) =>
    visibleEmployeeIds.has(l.employeeId),
  );
  const overtime = (snapshot?.overtime ?? []).filter((o) => visibleEmployeeIds.has(o.employeeId));
  const payrollRuns = snapshot?.payrollRuns ?? [];

  const empMap = new Map(allEmployees.map((e) => [e.id, e]));
  const deptMap = new Map((snapshot?.departments ?? []).map((d) => [d.id, d.name]));
  const ltMap = new Map((snapshot?.leaveTypes ?? []).map((l) => [l.id, l]));

  const canRunPayroll = hasPermission("payroll:run");
  const canViewTeamDir = hasPermission("employees:view");
  const canApproveLeaves = hasPermission("leaves:approve");
  const canApproveOt = hasPermission("attendance:approve");

  const isEmployeeSelf =
    !isPlatformOwner && !canViewTeamDir && !canApproveLeaves && !canApproveOt && !canRunPayroll;
  const selfEmpId = currentUser?.employeeId ?? allEmployees[0]?.id ?? "";
  const selfEmp = empMap.get(selfEmpId);

  const activeEmployees = employees.filter(
    (e) => e.status === "Active" || e.status === "Notice",
  ).length;
  const todayAttendance = attendance.filter((a) => a.attendanceDate === "2026-12-11");
  const presentToday = todayAttendance.filter((a) => a.status === "Present").length;
  const attendanceRate =
    activeEmployees > 0 ? Math.round((presentToday / activeEmployees) * 100) : 0;

  const pendingLeaves = canApproveLeaves ? leaveApps.filter((l) => l.status === "Pending") : [];
  const pendingOt = canApproveOt ? overtime.filter((o) => o.status === "Pending") : [];

  const currentRun = payrollRuns[payrollRuns.length - 1];
  const currentPayrollNet = (currentRun?.payslips ?? [])
    .filter((p) => !p.withheld)
    .reduce((sum, p) => sum + p.netPay, 0);
  const belowFiftyCount = canRunPayroll
    ? (currentRun?.payslips ?? []).filter((p) => p.belowFiftyPercentRule).length
    : 0;
  const pendingKycCount = hasPermission("employees:edit")
    ? employees.filter((e) => e.kycStatus !== "Verified").length
    : 0;

  const cfExpiringEmployees = canApproveLeaves
    ? employees.filter((emp) => {
        if (!snapshot) return false;
        return getLeaveBalancesForEmployee(
          emp.id,
          snapshot.leaveTypes,
          snapshot.leaveAllocations,
          snapshot.leaveLedger,
        ).some((b) => b.cfAvailable > 0);
      }).length
    : 0;

  const checklistScore = Math.max(
    0,
    100 -
      (belowFiftyCount > 0 ? 10 : 0) -
      (pendingLeaves.length > 0 ? 5 : 0) -
      (pendingKycCount > 0 ? 5 : 0),
  );

  async function resolveLeave(id: string, decision: "Approved" | "Rejected") {
    if (!currentUser) return;
    try {
      await hrmsApi.resolveLeaveApplication(activeTenantId, currentUser, id, decision);
      await invalidateTenant();
      toast.success(`Leave ${decision.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  }

  async function resolveOt(id: string, decision: "Approved" | "Rejected") {
    if (!currentUser) return;
    try {
      await hrmsApi.resolveOvertime(activeTenantId, currentUser, id, decision);
      await invalidateTenant();
      toast.success(`Overtime ${decision.toLowerCase()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  }

  // Dedicated Employee Self-Service Overview!
  if (isEmployeeSelf && selfEmp && snapshot) {
    const myBalances = getLeaveBalancesForEmployee(
      selfEmp.id,
      snapshot.leaveTypes,
      snapshot.leaveAllocations,
      snapshot.leaveLedger,
    );
    const myToday = todayAttendance.find((a) => a.employeeId === selfEmp.id);
    const myLatestSlip = currentRun?.payslips.find((p) => p.employeeId === selfEmp.id);
    const myPendingLeaves = pendingLeaves.filter((l) => l.employeeId === selfEmp.id);

    return (
      <div>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge variant="success" className="mb-2 rounded-full px-2.5">
              Employee Self-Service · {selfEmp.code}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
              Welcome, {selfEmp.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {selfEmp.designation} · {snapshot.company.tradeName}
            </p>
          </div>
          <Button onClick={() => setApplyLeaveOpen(true)}>
            <CalendarPlus />
            Apply Leave
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Today's Attendance"
            value={myToday?.firstIn ? `In ${myToday.firstIn}` : (myToday?.status ?? "Not Punched")}
            detail={myToday?.status ?? "Use GPS Punch above"}
            icon={<MapPin className="h-5 w-5" />}
          />
          <MetricCard
            label="Earned Leave Balance"
            value={`${myBalances.find((b) => b.leaveType.code === "EL")?.totalAvailable ?? 0}d`}
            detail="Available across CF & New"
            icon={<Palmtree className="h-5 w-5" />}
          />
          <MetricCard
            label="Pending Requests"
            value={String(myPendingLeaves.length)}
            detail="Awaiting manager decision"
            icon={<Clock3 className="h-5 w-5" />}
          />
          <MetricCard
            label={`${currentRun?.label ?? "Latest"} Net Pay`}
            value={myLatestSlip ? formatINR(myLatestSlip.netPay) : "—"}
            detail={currentRun?.status ?? "Draft"}
            icon={<BadgeIndianRupee className="h-5 w-5" />}
          />
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Card className="p-5">
            <SectionTitle
              title="Quick Self-Service Links"
              description="Manage your own punches, leaves, and payslips."
            />
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <Button variant="outline" asChild className="justify-start">
                <Link to="/attendance">
                  <Clock3 /> My Attendance Logs
                </Link>
              </Button>
              <Button variant="outline" asChild className="justify-start">
                <Link to="/leave">
                  <Palmtree /> My Leave Ledger
                </Link>
              </Button>
              <Button variant="outline" asChild className="justify-start">
                <Link to="/payroll">
                  <WalletCards /> My Payslips &amp; Tax
                </Link>
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // Admin / HR / Payroll / Manager Relational Overview
  const liveAlerts = [
    ...(cfExpiringEmployees > 0
      ? [
          {
            icon: Clock3,
            title: `${cfExpiringEmployees} employees have Carry-Forward leaves`,
            description: "Earned Leave CF buckets expire 31 Mar 2027",
            to: "/leave" as const,
            tone: "bg-info-soft text-info",
          },
        ]
      : []),
    ...(belowFiftyCount > 0
      ? [
          {
            icon: ShieldAlert,
            title: `${belowFiftyCount} employee(s) below 50% Wage Rule`,
            description: "Code on Wages Section 2(y) add-back active in Payroll",
            to: "/payroll" as const,
            tone: "bg-destructive/10 text-destructive",
          },
        ]
      : []),
    ...(pendingKycCount > 0
      ? [
          {
            icon: UsersRound,
            title: `${pendingKycCount} pending employee KYC / statutory reviews`,
            description: "Verify PAN / bank docs inside 360° Profile",
            to: "/employees" as const,
            tone: "bg-primary-soft text-primary",
          },
        ]
      : []),
  ];

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant="success" className="rounded-full px-2.5 font-medium">
              <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-success" />
              Isolated Workspace · {snapshot?.company.tradeName}
            </Badge>
            <span className="text-xs text-muted-foreground">Live computed KPIs</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            {isPlatformOwner
              ? `Live Support Overview — ${snapshot?.company.tradeName}`
              : `Welcome, ${currentUser?.fullName ?? "Admin"}`}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {isPlatformOwner
              ? `Read-only PlatformOwner inspection (${snapshot?.company.state} · ₹${snapshot?.company.planPePmRate ?? 29} PEPM). Payroll execution and approvals stay protected.`
              : "Real-time operational status across Org, Attendance, Leaves, and Payroll."}
          </p>
        </div>
        <p className="text-xs font-medium text-muted-foreground">
          Active cycle ·{" "}
          <span className="text-foreground">
            {currentRun?.label} ({currentRun?.status})
          </span>
        </p>
      </div>

      {isPlatformOwner ? (
        <Card className="mb-5 flex flex-col gap-3 border-success/30 bg-success-soft/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs">
            <p className="font-bold text-foreground">PlatformOwner Read-Only Support Mode Active</p>
            <p className="mt-0.5 text-muted-foreground">
              You can verify staff headcount, PF/ESIC records, attendance, approvals backlog, and
              payroll snapshots without interfering in client payroll runs or approvals.
            </p>
          </div>
          <Button size="sm" variant="outline" asChild className="shrink-0">
            <Link to="/platform">Back to Platform Control</Link>
          </Button>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={
            canViewTeamDir && visibleEmployeeIds.size < allEmployees.length
              ? "Team Headcount"
              : "Active Employees"
          }
          value={String(activeEmployees)}
          detail={
            canViewTeamDir && visibleEmployeeIds.size < allEmployees.length
              ? "Scoped to your reporting team"
              : `of ${snapshot?.company.seatLimit ?? 500} workspace seats`
          }
          icon={<UsersRound className="h-5 w-5" />}
        />
        <MetricCard
          label="Present Today"
          value={String(presentToday)}
          detail={`${attendanceRate}% attendance rate (11 Dec)`}
          icon={<CalendarCheck2 className="h-5 w-5" />}
        />
        <MetricCard
          label="Pending Approvals"
          value={String(pendingLeaves.length + pendingOt.length)}
          detail={`${pendingLeaves.length} leaves · ${pendingOt.length} overtime`}
          icon={<Clock3 className="h-5 w-5" />}
        />
        {canRunPayroll ? (
          <MetricCard
            label={`${currentRun?.label ?? "Monthly"} Net Payroll`}
            value={formatINR(currentPayrollNet)}
            detail={`${currentRun?.payslips.length ?? 0} slips · ${currentRun?.status ?? "Draft"}`}
            icon={<BadgeIndianRupee className="h-5 w-5" />}
          />
        ) : (
          <MetricCard
            label="On Leave Today"
            value={String(todayAttendance.filter((a) => a.status === "OnLeave").length)}
            detail={`${employees.filter((e) => e.status === "Notice").length} serving notice`}
            icon={<Palmtree className="h-5 w-5" />}
          />
        )}
      </div>

      {!isPlatformOwner ? (
        <Card className="mt-5 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-sm font-bold">Quick relational actions</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Onboard employees with auto-login IDs, apply leave, or process monthly payroll.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {hasPermission("employees:edit") ? (
              <Button variant="outline" onClick={() => setAddEmployeeOpen(true)}>
                <UserPlus />
                Onboard Employee
              </Button>
            ) : null}
            {hasPermission("payroll:run") ? (
              <Button asChild>
                <Link to="/payroll">
                  <Play />
                  Run Payroll
                </Link>
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setApplyLeaveOpen(true)}>
              <CalendarPlus />
              Apply Leave
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle
              title="Pending approvals"
              description="Synced across Leave Management and Overtime Ledger."
              action={
                <Badge variant="secondary" className="rounded-full">
                  {pendingLeaves.length + pendingOt.length} open
                </Badge>
              }
            />
          </div>
          <div className="divide-y">
            {pendingLeaves.map((req) => {
              const emp = empMap.get(req.employeeId);
              const deptName = emp ? deptMap.get(emp.departmentId) : undefined;
              const lt = ltMap.get(req.leaveTypeId);
              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <EmployeeAvatar name={emp?.name ?? "Emp"} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {emp?.name} {emp?.code ? `(${emp.code})` : ""}
                        </p>
                        {deptName ? (
                          <span className="text-[11px] text-muted-foreground">· {deptName}</span>
                        ) : null}
                        <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-[10px]">
                          {lt?.name ?? "Leave"} ({lt?.code})
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {req.fromDate === req.toDate
                          ? req.fromDate
                          : `${req.fromDate} → ${req.toDate}`}{" "}
                        · {req.netLeaveDays}d ({req.cfSplitDays} CF + {req.newSplitDays} New)
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-foreground/80">
                        Reason: {req.reason}
                        {req.conflictWarning ? ` · ⚠ ${req.conflictWarning}` : ""}
                      </p>
                    </div>
                  </div>
                  {isPlatformOwner ? (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      Client Pending Action
                    </Badge>
                  ) : hasPermission("leaves:approve") ? (
                    <div className="flex shrink-0 gap-2 pl-12 sm:pl-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 border-success/25 text-success hover:bg-success-soft"
                        onClick={() => void resolveLeave(req.id, "Approved")}
                      >
                        <Check />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => void resolveLeave(req.id, "Rejected")}
                      >
                        <X />
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {pendingOt.map((ot) => {
              const emp = empMap.get(ot.employeeId);
              const deptName = emp ? deptMap.get(emp.departmentId) : undefined;
              return (
                <div
                  key={ot.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <EmployeeAvatar name={emp?.name ?? "Emp"} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {emp?.name} {emp?.code ? `(${emp.code})` : ""}
                        </p>
                        {deptName ? (
                          <span className="text-[11px] text-muted-foreground">· {deptName}</span>
                        ) : null}
                        <Badge variant="warning" className="rounded-full px-2 py-0.5 text-[10px]">
                          Overtime · {ot.dayType} ({ot.multiplier}x)
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {ot.attendanceDate} · Worked {ot.workedHours}h / {ot.shiftStandardHours}h
                        shift · +{ot.eligibleOtHours}h ({formatINR(ot.estimatedAmount)})
                      </p>
                    </div>
                  </div>
                  {isPlatformOwner ? (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      Client Pending Action
                    </Badge>
                  ) : hasPermission("attendance:approve") ? (
                    <div className="flex shrink-0 gap-2 pl-12 sm:pl-0">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 border-success/25 text-success hover:bg-success-soft"
                        onClick={() => void resolveOt(ot.id, "Approved")}
                      >
                        <Check />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => void resolveOt(ot.id, "Rejected")}
                      >
                        <X />
                        Reject
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}

            {pendingLeaves.length + pendingOt.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <p className="mt-4 text-sm font-semibold">All approvals are cleared</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  New leave and overtime requests appear here live.
                </p>
              </div>
            ) : null}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle
              title="Live alerts & exceptions"
              description="Real compliance and data-integrity checks across modules."
              action={<AlertTriangle className="h-4 w-4 text-warning" />}
            />
          </div>
          <div className="divide-y">
            {liveAlerts.length ? (
              liveAlerts.map((alert) => (
                <div key={alert.title} className="p-5">
                  <div className="flex gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${alert.tone}`}
                    >
                      <alert.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold leading-5">{alert.title}</p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {alert.description}
                      </p>
                      <Link
                        to={alert.to}
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        Review now
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-muted-foreground">
                Zero exceptions detected before payroll!
              </div>
            )}
          </div>
          <div className="border-t bg-muted/30 px-5 py-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Pre-payroll readiness</span>
              <StatusBadge status={checklistScore >= 90 ? "Complete" : "Attention"} />
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-success transition-all"
                style={{ width: `${checklistScore}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {checklistScore}% of pre-payroll checks complete for {snapshot?.company.tradeName}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
