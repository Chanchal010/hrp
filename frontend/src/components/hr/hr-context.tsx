import { createContext, useContext, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  initialApprovals,
  initialAttendance,
  initialEmployees,
  initialLeaveRequests,
  type ApprovalItem,
  type AttendanceRecord,
  type Employee,
  type LeaveRequest,
  type LeaveStatus,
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
  const [employees, setEmployees] = useState(initialEmployees);
  const [leaveRequests, setLeaveRequests] = useState(initialLeaveRequests);
  const [attendance, setAttendance] = useState(initialAttendance);
  const [approvals, setApprovals] = useState(initialApprovals);
  const [viewMode, setViewMode] = useState<ViewMode>("Admin");
  const [punchedIn, setPunchedIn] = useState(false);
  const [payrollLocked, setPayrollLocked] = useState(false);
  const [payrollStep, setPayrollStep] = useState(2);
  const [directorySearch, setDirectorySearch] = useState("");
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
  const [applyLeaveOpen, setApplyLeaveOpen] = useState(false);

  function addEmployee(employee: NewEmployee) {
    const nextNumber = employees.length + 1;
    const newEmployee: Employee = {
      ...employee,
      id: `EMP-${Date.now()}`,
      code: `SD-${String(nextNumber).padStart(3, "0")}`,
      kyc: "Pending",
      status: "Active",
    };
    setEmployees((current) => [newEmployee, ...current]);
    toast.success(`${employee.name} added to the directory`, { description: "Their statutory and KYC review is now pending." });
  }

  function applyLeave(request: NewLeaveRequest) {
    const id = `LR-${Date.now()}`;
    setLeaveRequests((current) => [{ ...request, id, status: "Pending" }, ...current]);
    setApprovals((current) => [{
      id: `AP-${Date.now()}`,
      leaveId: id,
      employee: request.employee,
      title: request.type,
      detail: `${request.dates} · ${request.days} ${request.days === 1 ? "day" : "days"}`,
      kind: "Leave",
    }, ...current]);
    toast.success("Leave request submitted", { description: "The reporting manager has been notified." });
  }

  function resolveLeave(id: string, status: Exclude<LeaveStatus, "Pending">) {
    const request = leaveRequests.find((item) => item.id === id);
    setLeaveRequests((current) => current.map((item) => item.id === id ? { ...item, status } : item));
    setApprovals((current) => current.filter((item) => item.leaveId !== id));
    if (status === "Approved") {
      toast.success("Leave request approved", { description: request ? `${request.employee}'s balance and ledger were updated.` : undefined });
    } else {
      toast.info("Leave request rejected", { description: request ? `${request.employee} has been notified.` : undefined });
    }
  }

  function resolveApproval(id: string, status: Exclude<LeaveStatus, "Pending">) {
    const approval = approvals.find((item) => item.id === id);
    if (!approval) return;
    if (approval.leaveId) {
      resolveLeave(approval.leaveId, status);
      return;
    }
    setApprovals((current) => current.filter((item) => item.id !== id));
    if (status === "Approved") toast.success(`${approval.title} approved for ${approval.employee}`);
    else toast.info(`${approval.title} rejected for ${approval.employee}`);
  }

  function togglePunch() {
    const next = !punchedIn;
    setPunchedIn(next);
    const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(new Date());
    toast.success(next ? `Punched in at ${time}` : `Punched out at ${time}`, {
      description: next ? "Your work timer has started." : "Your attendance entry has been saved.",
    });
  }

  function runAutoAttendance() {
    setAttendance((current) => current.map((record) => record.employee === "Rohan Das" ? {
      ...record,
      firstIn: "13:04",
      worked: "3h 06m",
      status: "Present",
      source: "Auto-sync",
    } : record));
    toast.success("Auto-attendance completed", { description: "1 quarantined punch matched; 2 exceptions still need review." });
  }

  const value: HRContextValue = {
    employees,
    leaveRequests,
    attendance,
    approvals,
    activeEmployeeCount: 240 + employees.length,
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
  const context = useContext(HRContext);
  if (!context) throw new Error("useHR must be used inside HRProvider");
  return context;
}
