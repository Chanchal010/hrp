export type RoleKey = "TenantOwner" | "HRAdmin" | "PayrollAdmin" | "DeptManager" | "Employee";

export type PlatformRoleKey = "PlatformOwner";

export type UserAccessMode = "RoleDefault" | "OwnerDelegated";

export type DataScope = "ALL" | "DEPARTMENT_TREE" | "DIRECT_REPORTS" | "SELF";

export type PermissionKey =
  | "employees:view"
  | "employees:edit"
  | "employees:pii_reveal"
  | "org:manage"
  | "attendance:view"
  | "attendance:approve"
  | "attendance:devices"
  | "leaves:apply"
  | "leaves:approve"
  | "leaves:policy"
  | "payroll:view_own"
  | "payroll:run"
  | "payroll:lock"
  | "payroll:export"
  | "settings:manage"
  | "audit:view";

export interface RoleDefinition {
  tenantId: string;
  role: RoleKey;
  label: string;
  description: string;
  scope: DataScope;
  permissions: PermissionKey[];
  enabled: boolean;
}

export interface TenantCompany {
  id: string;
  legalName: string;
  tradeName: string;
  state: string;
  pan: string;
  tan: string;
  epfCode: string;
  esicCode: string;
  ptNumber: string;
  timezone: "Asia/Kolkata";
  fyStartMonth: 4;
  seatLimit: number;
  status: "Active" | "Suspended";
  planPePmRate: number;
  createdAt: string;
}

export interface LocationBranch {
  id: string;
  tenantId: string;
  name: string;
  city: string;
  state: string;
  lat: number;
  lon: number;
  geofenceRadiusMeters: number;
  isHeadquarters: boolean;
}

export interface DepartmentNode {
  id: string;
  tenantId: string;
  name: string;
  parentId: string | null;
  costCenter: string;
  headEmployeeId: string | null;
  approverUserIds: string[];
  leaveBlockDaysActive: boolean;
}

export interface HolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  isWeeklyOff: boolean;
  isHalfDay: boolean;
}

export interface HolidayCalendar {
  id: string;
  tenantId: string;
  name: string;
  year: number;
  state: string;
  entries: HolidayEntry[];
}

export interface HolidayAssignment {
  id: string;
  tenantId: string;
  calendarId: string;
  targetType: "Company" | "Location" | "Department" | "Employee";
  targetId: string;
  targetLabel: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface UserAccount {
  id: string;
  tenantId: string;
  employeeId: string | null;
  email: string;
  empCode: string | null;
  fullName: string;
  passwordHashOrDemo: string;
  role: RoleKey;
  scope: DataScope;
  accessMode?: UserAccessMode;
  customPermissions?: PermissionKey[];
  delegatedByUserId?: string | null;
  delegationNote?: string | null;
  delegationExpiresAt?: string | null;
  mfaEnabled: boolean;
  isActive: boolean;
  tokenVersion: number;
  lastLoginAt: string | null;
}

export interface PlatformOwnerUser {
  id: string;
  email: string;
  fullName: string;
  passwordHashOrDemo: string;
  role: PlatformRoleKey;
  mfaEnabled: boolean;
  isActive: boolean;
  tokenVersion: number;
  createdByUserId: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface PlatformAuditLogEntry {
  id: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
}

export interface ActiveSessionRecord {
  id: string;
  tenantId: string;
  userId: string;
  device: string;
  ipAddress: string;
  location: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export type EmploymentType = "Permanent" | "FixedTerm" | "Contract";
export type EmployeeStatus = "Active" | "Notice" | "Inactive" | "Left";
export type KycStatus = "Verified" | "Pending" | "Review";
export type TaxRegime = "New" | "Old";

export interface KycDocument {
  id: string;
  type: "PAN" | "Aadhaar" | "BankCheque" | "OfferLetter";
  fileName: string;
  storageKey: string;
  uploadedAt: string;
  status: "Verified" | "Pending";
}

export interface EmployeeRecord {
  id: string;
  tenantId: string;
  userId: string | null;
  code: string;
  name: string;
  email: string;
  mobile: string;
  designation: string;
  departmentId: string;
  locationId: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  dateOfJoining: string;
  confirmationDate: string | null;
  relievingDate: string | null;
  reportsToId: string | null;
  // Statutory & Bank
  pan: string;
  bankAccount: string;
  bankIfsc: string;
  uan: string;
  esicNumber: string;
  capEpfAt15k: boolean;
  // Work & Comp assignment
  shiftId: string;
  holidayCalendarOverrideId: string | null;
  salaryStructureId: string;
  monthlyCtc: number;
  taxRegime: TaxRegime;
  prevEmployerTaxableIncome: number;
  prevEmployerTdsPaid: number;
  kycStatus: KycStatus;
  kycDocuments: KycDocument[];
  biometricEnrollId: string;
}

export interface ShiftDefinition {
  id: string;
  tenantId: string;
  name: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  isOvernight: boolean;
  checkinBufferBeforeMin: number;
  checkoutBufferAfterMin: number;
  lateGraceMin: number;
  earlyExitGraceMin: number;
  absentThresholdHours: number;
  halfDayThresholdHours: number;
  allowOvertime: boolean;
  minOvertimeMin: number;
  maxDailyOvertimeHours: number;
  punchMode: "StrictLogType" | "AlternatingPairs";
}

export interface BiometricDevice {
  id: string;
  tenantId: string;
  serialNumber: string;
  name: string;
  model: string;
  locationId: string;
  endpointUrl: string;
  status: "Connected" | "Offline" | "Blocked";
  lastHeartbeatAt: string;
  bufferedCount: number;
}

export interface RawPunchLog {
  id: string;
  tenantId: string;
  deviceId: string | null;
  biometricEnrollId: string;
  employeeId: string | null;
  logType: "IN" | "OUT";
  deviceTimestampIst: string;
  serverReceivedAt: string;
  clockDriftSeconds: number;
  source: "Biometric" | "MobileGPS" | "Web" | "Manual";
  lat?: number;
  lon?: number;
  gpsAccuracyMeters?: number;
  distanceFromBranchMeters?: number;
  quarantineReason?:
    "UnmappedEnrollId" | "ClockDriftExceeded" | "OutsideGeofence" | "MockGpsSuspected" | null;
  skippedDuplicate?: boolean;
}

export interface AttendanceDailyRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  attendanceDate: string; // YYYY-MM-DD (shift_start date for overnight)
  shiftId: string;
  firstIn: string | null; // HH:mm
  lastOut: string | null; // HH:mm
  workedMinutes: number;
  overtimeMinutes: number;
  isLate: boolean;
  lateByMinutes: number;
  isEarlyExit: boolean;
  status: "Present" | "HalfDay" | "Absent" | "OnLeave" | "MissingPunch";
  halfDaySecondHalfStatus?: "Present" | "Absent" | null;
  source: "Biometric" | "MobileGPS" | "Web" | "LeaveSync" | "Manual" | "AutoAbsent";
  note?: string;
}

export interface OvertimeRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  attendanceDate: string;
  shiftStandardHours: number;
  workedHours: number;
  eligibleOtHours: number;
  dayType: "Regular" | "WeeklyOff" | "PublicHoliday";
  multiplier: number; // 1.0 | 1.5 | 2.0
  hourlyBaseRate: number;
  estimatedAmount: number;
  status: "Pending" | "Approved" | "Rejected" | "LockedPaid";
  payrollRunId: string | null;
}

export interface LeaveTypeConfig {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  isLwp: boolean;
  isPpl: boolean;
  pplPayFraction: number;
  allowNegative: boolean;
  includeHolidaysSandwich: boolean;
  maxContinuousDays: number;
  annualQuota: number;
  carryForwardEnabled: boolean;
  maxCarryForwardDays: number;
  cfExpiryDays: number;
  isEncashable: boolean;
  nonEncashableMinBalance: number;
}

export interface LeaveAllocationRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  periodStart: string;
  periodEnd: string;
  newAllocated: number;
  carryForwarded: number;
  cfExpiryDate: string | null;
}

export interface LeaveLedgerEntry {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  txDate: string;
  txType:
    | "Allocation"
    | "MonthlyAccrual"
    | "Consumption"
    | "CarryForward"
    | "CFExpiry"
    | "Encashment"
    | "Adjustment"
    | "Reversal";
  bucket: "CF" | "New";
  deltaDays: number; // signed +/-
  referenceId: string;
  note: string;
}

export interface LeaveApplicationRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  halfDayDate: string | null;
  calendarDays: number;
  excludedHolidays: number;
  sandwichApplied: boolean;
  netLeaveDays: number;
  cfSplitDays: number;
  newSplitDays: number;
  reason: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  rejectionReason?: string;
  conflictWarning?: string | null;
  reviewedByUserId?: string | null;
  createdAt: string;
}

export interface LeaveEncashmentRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  encashmentDays: number;
  perDayRate: number;
  totalAmount: number;
  payrollMonth: string; // YYYY-MM
  status: "Queued" | "Paid";
}

export interface SalaryComponentDef {
  id: string;
  tenantId: string;
  code: string; // abbr used in formulas
  name: string;
  category: "Earning" | "Deduction" | "EmployerContribution";
  formula: string | null; // simpleeval expression e.g. "ctc * 0.50"
  fixedAmount: number | null;
  dependsOnPaymentDays: boolean;
  isTaxable: boolean;
  isEpfWage: boolean;
  isEsicWage: boolean;
  isArrearEligible: boolean;
  roundNearestRupee: boolean;
  isStatutoryTds?: boolean; // prevents payment_days proration!
}

export interface SalaryStructureDef {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  componentIds: string[];
}

export interface PayrollVariableItem {
  id: string;
  employeeId: string;
  componentName: string;
  kind: "Bonus" | "Overtime" | "Encashment" | "Arrear" | "LwpCorrection" | "LoanEmi";
  amount: number; // signed (+ earning/reversal, - downward arrear or deduction)
  deductFullTaxThisMonth: boolean;
  note: string;
}

export interface PayslipSnapshot {
  id: string;
  tenantId: string;
  payrollRunId: string;
  employeeId: string;
  employeeName: string;
  empCode: string;
  departmentName: string;
  employmentType: EmploymentType;
  cycleDays: number;
  eligibleDays: number;
  lwpDays: number;
  absentDays: number;
  paidDays: number;
  monthlyCtc: number;
  basicEarned: number;
  hraEarned: number;
  specialEarned: number;
  overtimePay: number;
  variableEarnings: number;
  grossEarned: number;
  statutoryWageBase: number; // Code on Wages 50% adjusted
  belowFiftyPercentRule: boolean;
  epfEmployee: number;
  epfEmployerEpf: number;
  epfEmployerEps: number;
  epfEdliAdmin: number;
  esicEmployee: number;
  esicEmployer: number;
  professionalTax: number;
  lwfEmployee: number;
  lwfEmployer: number;
  monthlyTds: number;
  loanOrAdvanceRecovery: number;
  totalDeductions: number;
  netPay: number;
  annualTaxProjected: number;
  ytdTaxPaidBefore: number;
  remainingFyMonths: number;
  withheld: boolean;
  taxRegime: TaxRegime;
}

export interface PayrollPeriodRun {
  id: string;
  tenantId: string;
  monthKey: string; // e.g. "2026-12"
  label: string; // e.g. "December 2026"
  startDate: string;
  endDate: string;
  step: 1 | 2 | 3 | 4;
  status: "Draft" | "Computed" | "Locked";
  lockedAt: string | null;
  lockedByName: string | null;
  variables: PayrollVariableItem[];
  payslips: PayslipSnapshot[];
}

export interface TaxDeclarationRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  financialYear: string; // "2026-27"
  regime: TaxRegime;
  annualRentPaid: number;
  isMetroCity: boolean;
  landlordPan: string;
  section80C: number;
  section80D: number;
  proofStatus: "Declared" | "Submitted" | "Verified" | "Rejected";
}

export interface FnfSettlementRecord {
  id: string;
  tenantId: string;
  employeeId: string;
  relievingDate: string;
  serviceYearsExact: number;
  gratuityEligible: boolean;
  gratuityReason: string;
  gratuityAmount: number;
  unpaidSalaryAmount: number;
  leaveEncashmentAmount: number;
  noticePayAdjustment: number;
  loanRecovery: number;
  netSettlementPayable: number;
  status: "Draft" | "Finalized";
  finalizedAt: string | null;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  timestamp: string;
  actorUserId: string;
  actorName: string;
  actorRole: RoleKey | PlatformRoleKey | "System";
  module: "Auth" | "Org" | "Employees" | "Attendance" | "Leaves" | "Payroll" | "Settings";
  action: string;
  target: string;
  ipAddress: string;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
}

export interface TenantDatabaseSlice {
  company: TenantCompany;
  locations: LocationBranch[];
  departments: DepartmentNode[];
  holidayCalendars: HolidayCalendar[];
  holidayAssignments: HolidayAssignment[];
  roles: RoleDefinition[];
  users: UserAccount[];
  sessions: ActiveSessionRecord[];
  employees: EmployeeRecord[];
  shifts: ShiftDefinition[];
  biometricDevices: BiometricDevice[];
  rawPunches: RawPunchLog[];
  attendance: AttendanceDailyRecord[];
  overtime: OvertimeRecord[];
  leaveTypes: LeaveTypeConfig[];
  leaveAllocations: LeaveAllocationRecord[];
  leaveLedger: LeaveLedgerEntry[];
  leaveApplications: LeaveApplicationRecord[];
  leaveEncashments: LeaveEncashmentRecord[];
  salaryComponents: SalaryComponentDef[];
  salaryStructures: SalaryStructureDef[];
  payrollRuns: PayrollPeriodRun[];
  taxDeclarations: TaxDeclarationRecord[];
  fnfSettlements: FnfSettlementRecord[];
  auditLogs: AuditLogEntry[];
}

export interface RootMockDatabase {
  version: number;
  platformOwners: PlatformOwnerUser[];
  platformAuditLogs: PlatformAuditLogEntry[];
  tenants: Record<string, TenantDatabaseSlice>;
}
