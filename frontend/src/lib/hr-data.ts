export type EmployeeStatus = "Active" | "On leave" | "Inactive";
export type KycStatus = "Verified" | "Pending" | "Review";

export interface Employee {
  id: string;
  code: string;
  name: string;
  email: string;
  department: string;
  location: string;
  type: string;
  manager: string;
  kyc: KycStatus;
  status: EmployeeStatus;
}

export type LeaveStatus = "Pending" | "Approved" | "Rejected";

export interface LeaveRequest {
  id: string;
  employee: string;
  type: string;
  dates: string;
  days: number;
  reason: string;
  status: LeaveStatus;
}

export interface AttendanceRecord {
  id: string;
  employee: string;
  shift: string;
  firstIn: string;
  lastOut: string;
  worked: string;
  overtime: string;
  status: "Present" | "Late" | "On leave" | "Absent";
  source: "Biometric" | "Mobile" | "Web" | "Auto-sync" | "—";
}

export interface PayrollRecord {
  id: string;
  employee: string;
  paidDays: number;
  gross: number;
  epfEsic: number;
  pt: number;
  tds: number;
  netPay: number;
}

export interface ApprovalItem {
  id: string;
  employee: string;
  title: string;
  detail: string;
  kind: "Leave" | "Overtime" | "Profile";
  leaveId?: string;
}

export const initialEmployees: Employee[] = [
  {
    id: "1",
    code: "SD-001",
    name: "Aarav Sharma",
    email: "aarav@servicedial.in",
    department: "Engineering",
    location: "Bengaluru",
    type: "Full-time",
    manager: "Priya Menon",
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "2",
    code: "SD-002",
    name: "Priya Menon",
    email: "priya@servicedial.in",
    department: "People Ops",
    location: "Mumbai",
    type: "Full-time",
    manager: "Chanchal Bag",
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "3",
    code: "SD-003",
    name: "Rahul Verma",
    email: "rahul@servicedial.in",
    department: "Sales",
    location: "Delhi",
    type: "Full-time",
    manager: "Ananya Iyer",
    kyc: "Pending",
    status: "Active",
  },
  {
    id: "4",
    code: "SD-004",
    name: "Ananya Iyer",
    email: "ananya@servicedial.in",
    department: "Finance",
    location: "Bengaluru",
    type: "Full-time",
    manager: "Chanchal Bag",
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "5",
    code: "SD-005",
    name: "Kabir Nair",
    email: "kabir@servicedial.in",
    department: "Customer Success",
    location: "Remote",
    type: "Contract",
    manager: "Priya Menon",
    kyc: "Verified",
    status: "Active",
  },
  {
    id: "6",
    code: "SD-006",
    name: "Meera Joshi",
    email: "meera@servicedial.in",
    department: "Engineering",
    location: "Pune",
    type: "Full-time",
    manager: "Aarav Sharma",
    kyc: "Verified",
    status: "On leave",
  },
  {
    id: "7",
    code: "SD-007",
    name: "Rohan Das",
    email: "rohan@servicedial.in",
    department: "Operations",
    location: "Kolkata",
    type: "Part-time",
    manager: "Rahul Verma",
    kyc: "Review",
    status: "Active",
  },
  {
    id: "8",
    code: "SD-008",
    name: "Sana Khan",
    email: "sana@servicedial.in",
    department: "Design",
    location: "Remote",
    type: "Full-time",
    manager: "Aarav Sharma",
    kyc: "Verified",
    status: "Active",
  },
];

export const initialLeaveRequests: LeaveRequest[] = [
  {
    id: "LR-1048",
    employee: "Meera Joshi",
    type: "Earned Leave",
    dates: "14–16 Dec 2026",
    days: 3,
    reason: "Family function",
    status: "Pending",
  },
  {
    id: "LR-1047",
    employee: "Rahul Verma",
    type: "Casual Leave",
    dates: "18 Dec 2026",
    days: 1,
    reason: "Personal work",
    status: "Pending",
  },
  {
    id: "LR-1046",
    employee: "Kabir Nair",
    type: "Sick Leave",
    dates: "21–22 Dec 2026",
    days: 2,
    reason: "Medical recovery",
    status: "Pending",
  },
  {
    id: "LR-1045",
    employee: "Sana Khan",
    type: "Earned Leave",
    dates: "28–30 Dec 2026",
    days: 3,
    reason: "Year-end break",
    status: "Pending",
  },
];

export const initialApprovals: ApprovalItem[] = [
  {
    id: "AP-1048",
    leaveId: "LR-1048",
    employee: "Meera Joshi",
    title: "Earned Leave",
    detail: "14–16 Dec · 3 days",
    kind: "Leave",
  },
  {
    id: "AP-1047",
    leaveId: "LR-1047",
    employee: "Rahul Verma",
    title: "Casual Leave",
    detail: "18 Dec · 1 day",
    kind: "Leave",
  },
  {
    id: "AP-1046",
    employee: "Rohan Das",
    title: "Overtime approval",
    detail: "09 Dec · 1.5 hours",
    kind: "Overtime",
  },
  {
    id: "AP-1045",
    leaveId: "LR-1046",
    employee: "Kabir Nair",
    title: "Sick Leave",
    detail: "21–22 Dec · 2 days",
    kind: "Leave",
  },
];

export const initialAttendance: AttendanceRecord[] = [
  {
    id: "AT-1",
    employee: "Aarav Sharma",
    shift: "General · 09:00–18:00",
    firstIn: "08:52",
    lastOut: "—",
    worked: "4h 18m",
    overtime: "—",
    status: "Present",
    source: "Biometric",
  },
  {
    id: "AT-2",
    employee: "Priya Menon",
    shift: "General · 09:00–18:00",
    firstIn: "08:47",
    lastOut: "—",
    worked: "4h 23m",
    overtime: "—",
    status: "Present",
    source: "Mobile",
  },
  {
    id: "AT-3",
    employee: "Rahul Verma",
    shift: "General · 09:00–18:00",
    firstIn: "09:21",
    lastOut: "—",
    worked: "3h 49m",
    overtime: "—",
    status: "Late",
    source: "Biometric",
  },
  {
    id: "AT-4",
    employee: "Ananya Iyer",
    shift: "General · 09:00–18:00",
    firstIn: "08:55",
    lastOut: "—",
    worked: "4h 15m",
    overtime: "—",
    status: "Present",
    source: "Web",
  },
  {
    id: "AT-5",
    employee: "Kabir Nair",
    shift: "Flexible · 10:00–19:00",
    firstIn: "09:58",
    lastOut: "—",
    worked: "3h 12m",
    overtime: "—",
    status: "Present",
    source: "Mobile",
  },
  {
    id: "AT-6",
    employee: "Meera Joshi",
    shift: "General · 09:00–18:00",
    firstIn: "—",
    lastOut: "—",
    worked: "—",
    overtime: "—",
    status: "On leave",
    source: "—",
  },
  {
    id: "AT-7",
    employee: "Rohan Das",
    shift: "Evening · 13:00–21:00",
    firstIn: "—",
    lastOut: "—",
    worked: "—",
    overtime: "1h 30m",
    status: "Absent",
    source: "Biometric",
  },
  {
    id: "AT-8",
    employee: "Sana Khan",
    shift: "Flexible · 10:00–19:00",
    firstIn: "09:49",
    lastOut: "—",
    worked: "3h 21m",
    overtime: "—",
    status: "Present",
    source: "Web",
  },
];

export const leaveLedger = [
  {
    date: "09 Dec 2026",
    employee: "Aarav Sharma",
    type: "Earned Leave",
    days: "+1.5",
    note: "Monthly accrual",
  },
  {
    date: "07 Dec 2026",
    employee: "Priya Menon",
    type: "Casual Leave",
    days: "−1",
    note: "Approved request",
  },
  {
    date: "05 Dec 2026",
    employee: "Sana Khan",
    type: "Sick Leave",
    days: "−2",
    note: "Approved request",
  },
  {
    date: "01 Dec 2026",
    employee: "Rahul Verma",
    type: "LWP",
    days: "+0.5",
    note: "Attendance adjustment",
  },
];

export const payrollRegister: PayrollRecord[] = [
  {
    id: "PR-1",
    employee: "Aarav Sharma",
    paidDays: 30,
    gross: 125000,
    epfEsic: 3600,
    pt: 200,
    tds: 11250,
    netPay: 109950,
  },
  {
    id: "PR-2",
    employee: "Priya Menon",
    paidDays: 30,
    gross: 110000,
    epfEsic: 3600,
    pt: 200,
    tds: 8750,
    netPay: 97450,
  },
  {
    id: "PR-3",
    employee: "Rahul Verma",
    paidDays: 29.5,
    gross: 92000,
    epfEsic: 3600,
    pt: 200,
    tds: 5250,
    netPay: 82950,
  },
  {
    id: "PR-4",
    employee: "Ananya Iyer",
    paidDays: 30,
    gross: 118000,
    epfEsic: 3600,
    pt: 200,
    tds: 10250,
    netPay: 103950,
  },
  {
    id: "PR-5",
    employee: "Kabir Nair",
    paidDays: 30,
    gross: 78000,
    epfEsic: 0,
    pt: 200,
    tds: 3900,
    netPay: 73900,
  },
  {
    id: "PR-6",
    employee: "Meera Joshi",
    paidDays: 27,
    gross: 89100,
    epfEsic: 3600,
    pt: 200,
    tds: 5900,
    netPay: 79400,
  },
  {
    id: "PR-7",
    employee: "Sana Khan",
    paidDays: 30,
    gross: 95000,
    epfEsic: 3600,
    pt: 200,
    tds: 6250,
    netPay: 84950,
  },
];

export const auditLogs = [
  {
    timestamp: "11 Dec 2026 · 13:42",
    actor: "Chanchal Bag",
    action: "Approved leave request",
    target: "Priya Menon · LR-1041",
  },
  {
    timestamp: "11 Dec 2026 · 12:18",
    actor: "Ananya Iyer",
    action: "Updated payroll variables",
    target: "December 2026 payroll",
  },
  {
    timestamp: "11 Dec 2026 · 10:06",
    actor: "Priya Menon",
    action: "Added employee",
    target: "Sana Khan · SD-008",
  },
  {
    timestamp: "10 Dec 2026 · 17:31",
    actor: "System",
    action: "Synced biometric punches",
    target: "Bengaluru HQ · Device 02",
  },
  {
    timestamp: "10 Dec 2026 · 15:12",
    actor: "Chanchal Bag",
    action: "Updated role permissions",
    target: "Manager role",
  },
];

export const departments = [
  { name: "Engineering", people: 64, costCenter: "CC-ENG-01" },
  { name: "Sales", people: 48, costCenter: "CC-SAL-02" },
  { name: "Customer Success", people: 39, costCenter: "CC-CS-03" },
  { name: "Operations", people: 32, costCenter: "CC-OPS-04" },
];

export function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function formatINR(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}
