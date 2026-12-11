import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import type {
  ApprovalItem,
  AttendanceRecord,
  Employee,
  LeaveRequest,
  LeaveStatus,
} from "@/lib/hr-data";

export type ViewMode = "Admin" | "Employee";
export type NewEmployee = Omit<Employee, "id" | "code" | "kyc" | "status">;
export type NewLeaveRequest = Omit<LeaveRequest, "id" | "status">;

interface HRContextValue {
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  attendance: AttendanceRecord[];
  approvals: ApprovalItem[];
  activeEmployeeCount: number;
  viewMode: ViewMode;
  punchedIn: boolean;
  payrollLocked: boolean;
  payrollStep: number;
  directorySearch: string;
  addEmployeeOpen: boolean;
  applyLeaveOpen: boolean;
  setViewMode: (mode: ViewMode) => void;
  setPayrollLocked: (locked: boolean) => void;
  setPayrollStep: (step: number) => void;
  setDirectorySearch: (query: string) => void;
  setAddEmployeeOpen: (open: boolean) => void;
  setApplyLeaveOpen: (open: boolean) => void;
  addEmployee: (employee: NewEmployee) => void;
  applyLeave: (request: NewLeaveRequest) => void;
  resolveLeave: (id: string, status: Exclude<LeaveStatus, "Pending">) => void;
  resolveApproval: (id: string, status: Exclude<LeaveStatus, "Pending">) => void;
  togglePunch: () => void;
  runAutoAttendance: () => void;
}

const HRContext = createContext<HRContextValue | null>(null);

export function HRProvider({ children }: { children: ReactNode }) {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    effectiveRole,
    setViewRoleOverride,
    directorySearch,
    setDirectorySearch,
    addEmployeeOpen,
    setAddEmployeeOpen,
    applyLeaveOpen,
    setApplyLeaveOpen,
    invalidateTenant,
  } = useSession();
  const [payrollStepLocal, setPayrollStepLocal] = useState(2);

  const viewMode: ViewMode = effectiveRole === "Employee" ? "Employee" : "Admin";

  const employees = useMemo<Employee[]>(() => {
    if (!snapshot) return [];
    const depts = new Map(snapshot.departments.map((d) => [d.id, d.name]));
    const locs = new Map(snapshot.locations.map((l) => [l.id, l.city]));
    const empById = new Map(snapshot.employees.map((e) => [e.id, e.name]));
    return snapshot.employees.map((e) => ({
      id: e.id,
      code: e.code,
      name: e.name,
      email: e.email,
      department: depts.get(e.departmentId) ?? "General",
      location: locs.get(e.locationId) ?? "Kolkata",
      type: e.employmentType === "FixedTerm" ? "Fixed-Term" : e.employmentType,
      manager: e.reportsToId ? (empById.get(e.reportsToId) ?? "—") : "Executive",
      kyc: e.kycStatus,
      status: e.status === "Notice" ? "Active" : e.status === "Left" ? "Inactive" : e.status,
    }));
  }, [snapshot]);

  const leaveRequests = useMemo<LeaveRequest[]>(() => {
    if (!snapshot) return [];
    const empMap = new Map(snapshot.employees.map((e) => [e.id, e.name]));
    const ltMap = new Map(snapshot.leaveTypes.map((l) => [l.id, l.name]));
    return snapshot.leaveApplications
      .filter((a) => a.status !== "Cancelled")
      .map((a) => ({
        id: a.id,
        employee: empMap.get(a.employeeId) ?? "Employee",
        type: ltMap.get(a.leaveTypeId) ?? "Leave",
        dates: a.fromDate === a.toDate ? a.fromDate : `${a.fromDate} – ${a.toDate}`,
        days: a.netLeaveDays,
        reason: a.reason,
        status: a.status as LeaveStatus,
      }));
  }, [snapshot]);

  const attendance = useMemo<AttendanceRecord[]>(() => {
    if (!snapshot) return [];
    const empMap = new Map(snapshot.employees.map((e) => [e.id, e.name]));
    const shMap = new Map(
      snapshot.shifts.map((s) => [s.id, `${s.name} · ${s.startTime}–${s.endTime}`]),
    );
    return snapshot.attendance.map((a) => ({
      id: a.id,
      employee: empMap.get(a.employeeId) ?? "Employee",
      shift: shMap.get(a.shiftId) ?? "General",
      firstIn: a.firstIn ?? "—",
      lastOut: a.lastOut ?? "—",
      worked:
        a.workedMinutes > 0 ? `${Math.floor(a.workedMinutes / 60)}h ${a.workedMinutes % 60}m` : "—",
      overtime: a.overtimeMinutes > 0 ? `${(a.overtimeMinutes / 60).toFixed(1)}h` : "—",
      status: a.isLate
        ? "Late"
        : a.status === "OnLeave"
          ? "On leave"
          : a.status === "HalfDay"
            ? "Present"
            : a.status === "MissingPunch"
              ? "Absent"
              : a.status,
      source:
        a.source === "MobileGPS"
          ? "Mobile"
          : a.source === "LeaveSync"
            ? "—"
            : a.source === "AutoAbsent"
              ? "Auto-sync"
              : a.source === "Manual"
                ? "Web"
                : a.source,
    }));
  }, [snapshot]);

  const approvals = useMemo<ApprovalItem[]>(() => {
    if (!snapshot) return [];
    const empMap = new Map(snapshot.employees.map((e) => [e.id, e.name]));
    const leaveApprovals: ApprovalItem[] = leaveRequests
      .filter((r) => r.status === "Pending")
      .map((r) => ({
        id: `AP-${r.id}`,
        leaveId: r.id,
        employee: r.employee,
        title: r.type,
        detail: `${r.dates} · ${r.days}d`,
        kind: "Leave",
      }));
    const otApprovals: ApprovalItem[] = snapshot.overtime
      .filter((o) => o.status === "Pending")
      .map((o) => ({
        id: o.id,
        employee: empMap.get(o.employeeId) ?? "Employee",
        title: "Overtime approval",
        detail: `${o.attendanceDate} · ${o.eligibleOtHours}h (${o.multiplier}x)`,
        kind: "Overtime",
      }));
    return [...leaveApprovals, ...otApprovals];
  }, [snapshot, leaveRequests]);

  const activeEmployeeId = currentUser?.employeeId ?? snapshot?.employees[0]?.id ?? null;

  const punchedIn = useMemo(() => {
    if (!snapshot || !activeEmployeeId) return false;
    const rec = snapshot.attendance.find(
      (a) => a.employeeId === activeEmployeeId && a.attendanceDate === "2026-12-11",
    );
    return Boolean(rec?.firstIn && !rec?.lastOut);
  }, [snapshot, activeEmployeeId]);

  const latestRun = snapshot?.payrollRuns[snapshot.payrollRuns.length - 1];
  const payrollLocked = latestRun?.status === "Locked";
  const payrollStep = latestRun?.step ?? payrollStepLocal;

  function setViewMode(mode: ViewMode) {
    setViewRoleOverride(mode === "Employee" ? "Employee" : null);
  }

  function addEmployee(employee: NewEmployee) {
    if (!snapshot || !currentUser) return;
    const dept =
      snapshot.departments.find((d) => d.name === employee.department) ?? snapshot.departments[0]!;
    const loc =
      snapshot.locations.find((l) => l.city === employee.location) ?? snapshot.locations[0]!;
    const mgr = snapshot.employees.find((e) => e.name === employee.manager);
    void hrmsApi
      .onboardEmployee(activeTenantId, currentUser, {
        name: employee.name,
        email: employee.email,
        mobile: "+919830000000",
        designation: "Associate",
        departmentId: dept.id,
        locationId: loc.id,
        employmentType: employee.type === "Contract" ? "Contract" : "Permanent",
        dateOfJoining: new Date().toISOString().slice(0, 10),
        reportsToId: mgr?.id ?? null,
        pan: "ABCDE9999Z",
        bankAccount: "123400009999",
        bankIfsc: "HDFC0000104",
        uan: "",
        esicNumber: "",
        capEpfAt15k: true,
        shiftId: snapshot.shifts[0]!.id,
        salaryStructureId: snapshot.salaryStructures[0]!.id,
        monthlyCtc: 45000,
        taxRegime: "New",
        prevEmployerTaxableIncome: 0,
        prevEmployerTdsPaid: 0,
        biometricEnrollId: "",
        createLoginAccount: true,
        loginRole: "Employee",
        loginScope: "SELF",
        tempPassword: "demo1234",
        requireMfa: false,
      })
      .then(async ({ employee: created, createdUser }) => {
        await invalidateTenant();
        toast.success(`${created.name} onboarded (${created.code})`, {
          description: createdUser ? `Login auto-created: ${createdUser.email}` : undefined,
        });
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"));
  }

  function applyLeave(request: NewLeaveRequest) {
    if (!snapshot || !currentUser) return;
    const emp =
      snapshot.employees.find((e) => e.name === request.employee) ?? snapshot.employees[0];
    const lt = snapshot.leaveTypes.find((l) => l.name === request.type) ?? snapshot.leaveTypes[0];
    if (!emp || !lt) return;
    void hrmsApi
      .applyLeave(activeTenantId, currentUser, {
        employeeId: emp.id,
        leaveTypeId: lt.id,
        fromDate: "2026-12-15",
        toDate: request.days > 1 ? "2026-12-16" : "2026-12-15",
        isHalfDay: request.days === 0.5,
        halfDayDate: request.days === 0.5 ? "2026-12-15" : null,
        reason: request.reason,
      })
      .then(async () => {
        await invalidateTenant();
        toast.success("Leave request submitted");
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"));
  }

  function resolveLeave(id: string, status: Exclude<LeaveStatus, "Pending">) {
    if (!currentUser) return;
    void hrmsApi
      .resolveLeaveApplication(activeTenantId, currentUser, id, status)
      .then(async () => {
        await invalidateTenant();
        toast.success(`Leave ${status.toLowerCase()}`);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"));
  }

  function resolveApproval(id: string, status: Exclude<LeaveStatus, "Pending">) {
    if (!currentUser) return;
    const item = approvals.find((a) => a.id === id);
    if (!item) return;
    if (item.leaveId) {
      resolveLeave(item.leaveId, status);
      return;
    }
    void hrmsApi
      .resolveOvertime(activeTenantId, currentUser, item.id, status)
      .then(async () => {
        await invalidateTenant();
        toast.success(`Overtime ${status.toLowerCase()}`);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed"));
  }

  function togglePunch() {
    if (!snapshot || !currentUser || !activeEmployeeId) return;
    const emp = snapshot.employees.find((e) => e.id === activeEmployeeId);
    const branch = snapshot.locations.find((l) => l.id === emp?.locationId);
    void hrmsApi
      .punchEmployeeAttendance(activeTenantId, currentUser, {
        employeeId: activeEmployeeId,
        lat: branch?.lat,
        lon: branch?.lon,
        gpsAccuracy: 12,
      })
      .then(async ({ record }) => {
        await invalidateTenant();
        toast.success(
          record.lastOut
            ? `Punched out at ${record.lastOut} IST`
            : `Punched in at ${record.firstIn} IST`,
          { description: record.note },
        );
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Punch rejected"));
  }

  function runAutoAttendance() {
    toast.success("Auto-attendance rules synced");
  }

  function setPayrollLocked(locked: boolean) {
    if (!latestRun || !currentUser || !locked) return;
    void hrmsApi
      .lockPayrollRun(activeTenantId, currentUser, latestRun.id)
      .then(async () => {
        await invalidateTenant();
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Cannot lock"));
  }

  function setPayrollStep(step: number) {
    setPayrollStepLocal(step);
  }

  const value: HRContextValue = {
    employees,
    leaveRequests,
    attendance,
    approvals,
    activeEmployeeCount: snapshot?.employees.filter((e) => e.status !== "Left").length ?? 0,
    viewMode,
    punchedIn,
    payrollLocked,
    payrollStep,
    directorySearch,
    addEmployeeOpen,
    applyLeaveOpen,
    setViewMode,
    setPayrollLocked,
    setPayrollStep,
    setDirectorySearch,
    setAddEmployeeOpen,
    setApplyLeaveOpen,
    addEmployee,
    applyLeave,
    resolveLeave,
    resolveApproval,
    togglePunch,
    runAutoAttendance,
  };

  return <HRContext.Provider value={value}>{children}</HRContext.Provider>;
}

export function useHR() {
  const ctx = useContext(HRContext);
  if (!ctx) throw new Error("useHR must be used inside HRProvider");
  return ctx;
}
