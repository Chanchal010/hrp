import {
  calculateLeavePreview,
  computeEmployeePayslip,
  computeGratuityEstimate,
  evaluateShiftWindow,
  getLeaveBalancesForEmployee,
  hasDepartmentCycle,
  hasReportingCycle,
  haversineMeters,
  nowIstTimestamp,
  resolveHolidayCalendarForEmployee,
} from "@/lib/domain-engine";
import {
  buildNewCompanySlice,
  createInitialSeedDatabase,
  loadDatabase,
  saveDatabase,
  STORAGE_KEY,
} from "@/services/mock-db";
import type {
  AttendanceDailyRecord,
  AuditLogEntry,
  DataScope,
  DepartmentNode,
  EmployeeRecord,
  EmployeeStatus,
  FnfSettlementRecord,
  HolidayAssignment,
  HolidayCalendar,
  HolidayEntry,
  LeaveApplicationRecord,
  LeaveEncashmentRecord,
  LeaveTypeConfig,
  LocationBranch,
  OvertimeRecord,
  PayrollPeriodRun,
  PayrollVariableItem,
  PermissionKey,
  PlatformAuditLogEntry,
  PlatformOwnerUser,
  PlatformRoleKey,
  RoleKey,
  SalaryStructureDef,
  ShiftDefinition,
  TaxDeclarationRecord,
  TenantCompany,
  TenantDatabaseSlice,
  UserAccount,
} from "@/types/hrms";

export type ApiActor = {
  id: string;
  fullName: string;
  role: RoleKey | PlatformRoleKey;
};

export const qk = {
  companies: ["companies"] as const,
  platformOverview: ["platform", "overview"] as const,
  tenantSnapshot: (tenantId: string) => ["tenant", tenantId, "snapshot"] as const,
};

function requireTenant(tenantId: string): {
  db: ReturnType<typeof loadDatabase>;
  slice: TenantDatabaseSlice;
} {
  const db = loadDatabase();
  const slice = db.tenants[tenantId];
  if (!slice) {
    throw new Error(`Tenant workspace '${tenantId}' not found.`);
  }
  return { db, slice };
}

function appendAudit(
  slice: TenantDatabaseSlice,
  actor: ApiActor | { id: string; fullName: string; role: "System" },
  module: AuditLogEntry["module"],
  action: string,
  target: string,
  beforeJson?: Record<string, unknown> | null,
  afterJson?: Record<string, unknown> | null,
): void {
  slice.auditLogs.unshift({
    id: `${slice.company.id}-aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId: slice.company.id,
    timestamp: nowIstTimestamp(),
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    module,
    action,
    target,
    ipAddress: "49.37.184.22",
    beforeJson: beforeJson ?? null,
    afterJson: afterJson ?? null,
  });
}

function isDateLockedByPayroll(slice: TenantDatabaseSlice, dateStr: string): string | null {
  const monthKey = dateStr.slice(0, 7);
  const lockedRun = slice.payrollRuns.find((r) => r.monthKey === monthKey && r.status === "Locked");
  return lockedRun ? lockedRun.label : null;
}

export interface CreateCompanyInput {
  legalName: string;
  tradeName: string;
  state: string;
  pan: string;
  tan: string;
  epfCode: string;
  esicCode: string;
  ptNumber: string;
  hqName: string;
  hqCity: string;
  hqLat: number;
  hqLon: number;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
}

export interface OnboardEmployeeInput {
  name: string;
  email: string;
  mobile: string;
  designation: string;
  departmentId: string;
  locationId: string;
  employmentType: EmployeeRecord["employmentType"];
  dateOfJoining: string;
  reportsToId: string | null;
  pan: string;
  bankAccount: string;
  bankIfsc: string;
  uan: string;
  esicNumber: string;
  capEpfAt15k: boolean;
  shiftId: string;
  salaryStructureId: string;
  monthlyCtc: number;
  taxRegime: EmployeeRecord["taxRegime"];
  prevEmployerTaxableIncome: number;
  prevEmployerTdsPaid: number;
  // Unified Auto-Account Provisioning (Zero Frappe split!)
  createLoginAccount: boolean;
  loginRole: RoleKey;
  loginScope: DataScope;
  tempPassword: string;
  requireMfa: boolean;
}

export const hrmsApi = {
  resetDemoDb(): void {
    const seed = createInitialSeedDatabase();
    saveDatabase(seed);
  },

  async listCompanies(): Promise<TenantCompany[]> {
    const db = loadDatabase();
    return Object.values(db.tenants).map((t) => t.company);
  },

  async listCompaniesForSession(params: {
    isPlatformOwner: boolean;
    email?: string | null;
  }): Promise<TenantCompany[]> {
    const db = loadDatabase();
    if (params.isPlatformOwner) {
      return Object.values(db.tenants).map((t) => t.company);
    }
    const clean = params.email?.trim().toLowerCase();
    if (!clean) return [];
    return Object.values(db.tenants)
      .filter((t) => t.users.some((u) => u.isActive && u.email.toLowerCase() === clean))
      .map((t) => t.company);
  },

  async getTenantSnapshot(tenantId: string): Promise<TenantDatabaseSlice> {
    const { slice } = requireTenant(tenantId);
    return slice;
  },

  async login(params: {
    identifier: string; // email or empCode
    password: string;
    preferredTenantId?: string;
  }): Promise<{
    platformOwner: PlatformOwnerUser | null;
    matches: Array<{ user: UserAccount; company: TenantCompany }>;
  }> {
    const db = loadDatabase();
    const idClean = params.identifier.trim().toLowerCase();

    // 1. Check SaaS PlatformOwner accounts first (unless caller explicitly requested a client tenant)
    if (!params.preferredTenantId) {
      const pUser = db.platformOwners.find((p) => p.email.toLowerCase() === idClean);
      if (pUser) {
        if (!pUser.isActive) {
          throw new Error("PlatformOwner operator account is suspended.");
        }
        if (pUser.passwordHashOrDemo !== params.password) {
          db.platformAuditLogs.unshift({
            id: `plat-aud-${Date.now()}`,
            timestamp: nowIstTimestamp(),
            actorUserId: pUser.id,
            actorName: pUser.fullName,
            action: "PLATFORM_LOGIN_FAIL",
            target: pUser.email,
            details: "Invalid password attempt on PlatformOwner console",
          });
          saveDatabase(db);
          throw new Error("Invalid platform operator email or password.");
        }
        pUser.lastLoginAt = nowIstTimestamp();
        db.platformAuditLogs.unshift({
          id: `plat-aud-${Date.now()}`,
          timestamp: nowIstTimestamp(),
          actorUserId: pUser.id,
          actorName: pUser.fullName,
          action: "PLATFORM_LOGIN_SUCCESS",
          target: pUser.email,
          details: "Authenticated to Platform Control Console",
        });
        saveDatabase(db);
        return { platformOwner: pUser, matches: [] };
      }
    }

    // 2. Check isolated client company tenants
    const matches: Array<{ user: UserAccount; company: TenantCompany }> = [];
    for (const slice of Object.values(db.tenants)) {
      if (params.preferredTenantId && slice.company.id !== params.preferredTenantId) {
        continue;
      }
      const user = slice.users.find(
        (u) =>
          u.email.toLowerCase() === idClean || (u.empCode && u.empCode.toLowerCase() === idClean),
      );
      if (user) {
        if (slice.company.status === "Suspended") {
          throw new Error(
            `Workspace '${slice.company.tradeName}' is suspended by ServiceDial Platform. Contact platform billing support.`,
          );
        }
        if (!user.isActive) {
          throw new Error("Account is suspended or employee has been marked Left/Inactive.");
        }
        if (user.accessMode === "OwnerDelegated" && user.delegationExpiresAt) {
          const today = new Date().toISOString().slice(0, 10);
          if (user.delegationExpiresAt < today) {
            throw new Error(
              `Delegated owner access expired on ${user.delegationExpiresAt}. Ask your Tenant Owner to renew it.`,
            );
          }
        }
        if (user.passwordHashOrDemo !== params.password) {
          appendAudit(
            slice,
            { id: user.id, fullName: user.fullName, role: user.role },
            "Auth",
            "LOGIN_FAIL",
            `Invalid password for ${params.identifier}`,
          );
          saveDatabase(db);
          throw new Error("Invalid email/employee code or password.");
        }
        user.lastLoginAt = nowIstTimestamp();
        appendAudit(
          slice,
          { id: user.id, fullName: user.fullName, role: user.role },
          "Auth",
          "LOGIN_SUCCESS",
          user.accessMode === "OwnerDelegated"
            ? `${user.email} (Owner Partial-Access Delegate)`
            : `${user.email} (${user.role})`,
        );
        matches.push({ user, company: slice.company });
      }
    }

    if (matches.length === 0) {
      throw new Error("No active account matches that email or employee code.");
    }
    saveDatabase(db);
    return { platformOwner: null, matches };
  },

  async listPlatformOverview(): Promise<{
    platformOwners: PlatformOwnerUser[];
    platformAuditLogs: PlatformAuditLogEntry[];
    tenants: Array<{
      company: TenantCompany;
      tenantOwnerName: string;
      tenantOwnerEmail: string;
      activeEmployees: number;
      totalUsers: number;
      hrAdminCount: number;
      delegateCount: number;
      latestPayrollNet: number;
      pendingLeaves: number;
    }>;
  }> {
    const db = loadDatabase();
    const tenants = Object.values(db.tenants).map((slice) => {
      const owner = slice.users.find((u) => u.role === "TenantOwner");
      const latestRun = slice.payrollRuns[slice.payrollRuns.length - 1];
      return {
        company: slice.company,
        tenantOwnerName: owner?.fullName ?? "Unassigned",
        tenantOwnerEmail: owner?.email ?? "—",
        activeEmployees: slice.employees.filter((e) => e.status !== "Left").length,
        totalUsers: slice.users.length,
        hrAdminCount: slice.users.filter((u) => u.role === "HRAdmin" && u.isActive).length,
        delegateCount: slice.users.filter((u) => u.accessMode === "OwnerDelegated" && u.isActive)
          .length,
        latestPayrollNet: latestRun
          ? latestRun.payslips.reduce((sum, p) => sum + (p.withheld ? 0 : p.netPay), 0)
          : 0,
        pendingLeaves: slice.leaveApplications.filter((l) => l.status === "Pending").length,
      };
    });
    return {
      platformOwners: db.platformOwners,
      platformAuditLogs: db.platformAuditLogs,
      tenants,
    };
  },

  async createPlatformOwner(
    actor: ApiActor,
    input: { fullName: string; email: string; password: string; mfaEnabled?: boolean },
  ): Promise<PlatformOwnerUser> {
    if (actor.role !== "PlatformOwner") {
      throw new Error("Only a PlatformOwner can create another PlatformOwner.");
    }
    const db = loadDatabase();
    const cleanEmail = input.email.trim().toLowerCase();
    if (!cleanEmail.includes("@")) {
      throw new Error("Enter a valid operator email address.");
    }
    if (db.platformOwners.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error(`PlatformOwner '${cleanEmail}' already exists.`);
    }
    const created: PlatformOwnerUser = {
      id: `plat-owner-${Date.now()}`,
      email: cleanEmail,
      fullName: input.fullName.trim(),
      passwordHashOrDemo: input.password || "demo1234",
      role: "PlatformOwner",
      mfaEnabled: Boolean(input.mfaEnabled),
      isActive: true,
      tokenVersion: 1,
      createdByUserId: actor.id,
      createdAt: new Date().toISOString().slice(0, 10),
      lastLoginAt: null,
    };
    db.platformOwners.push(created);
    db.platformAuditLogs.unshift({
      id: `plat-aud-${Date.now()}`,
      timestamp: nowIstTimestamp(),
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: "CREATE_PLATFORM_OWNER",
      target: `${created.fullName} (${created.email})`,
      details: `Provisioned peer PlatformOwner (MFA: ${created.mfaEnabled ? "ON" : "OFF"})`,
    });
    saveDatabase(db);
    return created;
  },

  async updatePlatformOwner(
    actor: ApiActor,
    targetId: string,
    patch: { isActive?: boolean; mfaEnabled?: boolean; revokeSessions?: boolean },
  ): Promise<PlatformOwnerUser> {
    if (actor.role !== "PlatformOwner") {
      throw new Error("Only a PlatformOwner can manage PlatformOwner operators.");
    }
    const db = loadDatabase();
    const target = db.platformOwners.find((p) => p.id === targetId);
    if (!target) throw new Error("PlatformOwner not found.");
    if (target.id === actor.id && patch.isActive === false) {
      throw new Error("You cannot suspend your own active PlatformOwner account.");
    }
    if (patch.isActive !== undefined) target.isActive = patch.isActive;
    if (patch.mfaEnabled !== undefined) target.mfaEnabled = patch.mfaEnabled;
    if (patch.revokeSessions) target.tokenVersion += 1;
    db.platformAuditLogs.unshift({
      id: `plat-aud-${Date.now()}`,
      timestamp: nowIstTimestamp(),
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: "UPDATE_PLATFORM_OWNER",
      target: `${target.fullName} (${target.email})`,
      details: JSON.stringify(patch),
    });
    saveDatabase(db);
    return target;
  },

  async updateTenantPlatformPlan(
    actor: ApiActor,
    tenantId: string,
    patch: { status?: "Active" | "Suspended"; seatLimit?: number; planPePmRate?: number },
  ): Promise<TenantCompany> {
    if (actor.role !== "PlatformOwner") {
      throw new Error("Only a PlatformOwner can change tenant billing plan or suspension status.");
    }
    const { db, slice } = requireTenant(tenantId);
    if (patch.status !== undefined) slice.company.status = patch.status;
    if (patch.seatLimit !== undefined) slice.company.seatLimit = Math.max(10, patch.seatLimit);
    if (patch.planPePmRate !== undefined) {
      slice.company.planPePmRate = Math.max(0, patch.planPePmRate);
    }
    db.platformAuditLogs.unshift({
      id: `plat-aud-${Date.now()}`,
      timestamp: nowIstTimestamp(),
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: "UPDATE_TENANT_SUBSCRIPTION",
      target: `${slice.company.tradeName} (${slice.company.id})`,
      details: `Status=${slice.company.status}, Seats=${slice.company.seatLimit}, PEPM=₹${slice.company.planPePmRate}`,
    });
    saveDatabase(db);
    return slice.company;
  },

  async createCompany(input: CreateCompanyInput): Promise<{
    company: TenantCompany;
    ownerUser: UserAccount;
  }> {
    const db = loadDatabase();
    const slug = input.tradeName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 16);
    const tid = `tenant-${slug || "co"}-${Date.now().toString(36).slice(-4)}`;
    const company: TenantCompany = {
      id: tid,
      legalName: input.legalName.trim(),
      tradeName: input.tradeName.trim(),
      state: input.state,
      pan: input.pan.toUpperCase().trim(),
      tan: input.tan.toUpperCase().trim(),
      epfCode: input.epfCode.trim(),
      esicCode: input.esicCode.trim(),
      ptNumber: input.ptNumber.trim(),
      timezone: "Asia/Kolkata",
      fyStartMonth: 4,
      seatLimit: 500,
      status: "Active",
      planPePmRate: 29,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const slice = buildNewCompanySlice({
      company,
      hqName: input.hqName,
      hqCity: input.hqCity,
      hqLat: input.hqLat,
      hqLon: input.hqLon,
      ownerName: input.ownerName,
      ownerEmail: input.ownerEmail,
      ownerPassword: input.ownerPassword,
    });
    db.tenants[tid] = slice;
    db.platformAuditLogs.unshift({
      id: `plat-aud-${Date.now()}`,
      timestamp: nowIstTimestamp(),
      actorUserId: "plat-owner-1",
      actorName: "Platform Provisioning",
      action: "CREATE_COMPANY",
      target: `${company.tradeName} (${company.state})`,
      details: `Owner: ${input.ownerEmail} · 500 seats · ₹29 PEPM`,
    });
    saveDatabase(db);
    return { company, ownerUser: slice.users[0]! };
  },

  async updateCompanyProfile(
    tenantId: string,
    actor: UserAccount,
    patch: Partial<
      Pick<
        TenantCompany,
        "legalName" | "tradeName" | "state" | "pan" | "tan" | "epfCode" | "esicCode" | "ptNumber"
      >
    >,
  ): Promise<TenantCompany> {
    const { db, slice } = requireTenant(tenantId);
    const before = { ...slice.company };
    slice.company = { ...slice.company, ...patch };
    appendAudit(
      slice,
      actor,
      "Settings",
      "UPDATE_COMPANY_PROFILE",
      slice.company.legalName,
      before,
      slice.company as unknown as Record<string, unknown>,
    );
    saveDatabase(db);
    return slice.company;
  },

  // ---------- ORG: LOCATIONS, DEPARTMENTS, HOLIDAYS ----------

  async saveLocation(
    tenantId: string,
    actor: UserAccount,
    location: Omit<LocationBranch, "id" | "tenantId"> & { id?: string },
  ): Promise<LocationBranch> {
    const { db, slice } = requireTenant(tenantId);
    if (location.geofenceRadiusMeters < 50 || location.geofenceRadiusMeters > 5000) {
      throw new Error("Geofence radius must be between 50m and 5,000m.");
    }
    const saved: LocationBranch = {
      id: location.id ?? `${tenantId}-loc-${Date.now()}`,
      tenantId,
      name: location.name.trim(),
      city: location.city.trim(),
      state: location.state.trim(),
      lat: location.lat,
      lon: location.lon,
      geofenceRadiusMeters: location.geofenceRadiusMeters,
      isHeadquarters: location.isHeadquarters,
    };
    const idx = slice.locations.findIndex((l) => l.id === saved.id);
    if (idx >= 0) slice.locations[idx] = saved;
    else slice.locations.push(saved);
    appendAudit(
      slice,
      actor,
      "Org",
      idx >= 0 ? "UPDATE_LOCATION" : "CREATE_LOCATION",
      `${saved.name} (${saved.city})`,
    );
    saveDatabase(db);
    return saved;
  },

  async saveDepartment(
    tenantId: string,
    actor: UserAccount,
    dept: Omit<DepartmentNode, "id" | "tenantId"> & { id?: string },
  ): Promise<DepartmentNode> {
    const { db, slice } = requireTenant(tenantId);
    const id = dept.id ?? `${tenantId}-dept-${Date.now()}`;
    if (hasDepartmentCycle(slice.departments, id, dept.parentId)) {
      throw new Error(
        "Cycle detected: a department cannot report to itself or one of its sub-departments.",
      );
    }
    const saved: DepartmentNode = { ...dept, id, tenantId };
    const idx = slice.departments.findIndex((d) => d.id === id);
    if (idx >= 0) slice.departments[idx] = saved;
    else slice.departments.push(saved);
    appendAudit(
      slice,
      actor,
      "Org",
      idx >= 0 ? "UPDATE_DEPARTMENT" : "CREATE_DEPARTMENT",
      `${saved.name} (${saved.costCenter})`,
    );
    saveDatabase(db);
    return saved;
  },

  async addHolidayToCalendar(
    tenantId: string,
    actor: UserAccount,
    calendarId: string,
    entry: Omit<HolidayEntry, "id">,
  ): Promise<HolidayCalendar> {
    const { db, slice } = requireTenant(tenantId);
    const cal = slice.holidayCalendars.find((c) => c.id === calendarId);
    if (!cal) throw new Error("Holiday calendar not found.");
    if (cal.entries.some((e) => e.date === entry.date)) {
      throw new Error(`Date ${entry.date} already exists in ${cal.name}.`);
    }
    cal.entries.push({ ...entry, id: `${tenantId}-hol-${Date.now()}` });
    cal.entries.sort((a, b) => a.date.localeCompare(b.date));
    appendAudit(slice, actor, "Org", "ADD_HOLIDAY", `${entry.name} (${entry.date}) -> ${cal.name}`);
    saveDatabase(db);
    return cal;
  },

  async assignHolidayCalendar(
    tenantId: string,
    actor: UserAccount,
    input: Omit<HolidayAssignment, "id" | "tenantId">,
  ): Promise<HolidayAssignment> {
    const { db, slice } = requireTenant(tenantId);
    const overlap = slice.holidayAssignments.find(
      (a) =>
        a.targetType === input.targetType &&
        a.targetId === input.targetId &&
        a.effectiveFrom <= (input.effectiveTo ?? "9999-12-31") &&
        (a.effectiveTo ?? "9999-12-31") >= input.effectiveFrom,
    );
    if (overlap) {
      throw new Error(
        `Overlapping holiday assignment exists for ${input.targetLabel} starting ${overlap.effectiveFrom}. Close or adjust its end date first.`,
      );
    }
    const created: HolidayAssignment = { ...input, id: `${tenantId}-ha-${Date.now()}`, tenantId };
    slice.holidayAssignments.push(created);
    appendAudit(
      slice,
      actor,
      "Org",
      "ASSIGN_HOLIDAY_CALENDAR",
      `${input.targetType}: ${input.targetLabel}`,
    );
    saveDatabase(db);
    return created;
  },

  // ---------- UNIFIED EMPLOYEE ONBOARDING + AUTO-ACCOUNT CREATION ----------

  async onboardEmployee(
    tenantId: string,
    actor: UserAccount,
    input: OnboardEmployeeInput,
  ): Promise<{ employee: EmployeeRecord; createdUser: UserAccount | null }> {
    const { db, slice } = requireTenant(tenantId);

    if (slice.employees.length >= slice.company.seatLimit) {
      throw new Error(
        `Seat limit (${slice.company.seatLimit}) reached. Upgrade workspace seat quota.`,
      );
    }
    if (slice.employees.some((e) => e.email.toLowerCase() === input.email.toLowerCase())) {
      throw new Error(
        `An employee with email '${input.email}' already exists in ${slice.company.tradeName}.`,
      );
    }
    if (input.createLoginAccount && input.loginRole === "TenantOwner") {
      throw new Error(
        "Each company can have only ONE primary TenantOwner. Assign HRAdmin / PayrollAdmin / DeptManager / Employee, or use Owner Partial-Access Delegation in Settings.",
      );
    }
    if (
      input.createLoginAccount &&
      slice.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())
    ) {
      throw new Error(
        `A login account with email '${input.email}' already exists in this workspace.`,
      );
    }

    const nextNum = slice.employees.length + 1;
    const prefix =
      slice.company.tradeName
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "SD";
    const empCode = `${prefix}-${String(nextNum).padStart(3, "0")}`;
    const empId = `${tenantId}-emp-${Date.now()}`;

    if (hasReportingCycle(slice.employees, empId, input.reportsToId)) {
      throw new Error("Reporting manager selection would create a hierarchy cycle.");
    }

    let createdUser: UserAccount | null = null;
    if (input.createLoginAccount) {
      const userId = `${tenantId}-usr-${Date.now()}`;
      createdUser = {
        id: userId,
        tenantId,
        employeeId: empId,
        email: input.email.trim().toLowerCase(),
        empCode,
        fullName: input.name.trim(),
        passwordHashOrDemo: input.tempPassword || "demo1234",
        role: input.loginRole,
        scope: input.loginScope,
        mfaEnabled: input.requireMfa,
        isActive: true,
        tokenVersion: 1,
        lastLoginAt: null,
      };
      slice.users.unshift(createdUser);
    }

    const employee: EmployeeRecord = {
      id: empId,
      tenantId,
      userId: createdUser?.id ?? null,
      code: empCode,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      mobile: input.mobile.trim(),
      designation: input.designation.trim(),
      departmentId: input.departmentId,
      locationId: input.locationId,
      employmentType: input.employmentType,
      status: "Active",
      dateOfJoining: input.dateOfJoining,
      confirmationDate: null,
      relievingDate: null,
      reportsToId: input.reportsToId,
      pan: input.pan.toUpperCase().trim(),
      bankAccount: input.bankAccount.trim(),
      bankIfsc: input.bankIfsc.toUpperCase().trim(),
      uan: input.uan.trim(),
      esicNumber: input.esicNumber.trim(),
      capEpfAt15k: input.capEpfAt15k,
      shiftId: input.shiftId,
      holidayCalendarOverrideId: null,
      salaryStructureId: input.salaryStructureId,
      monthlyCtc: input.monthlyCtc,
      taxRegime: input.taxRegime,
      prevEmployerTaxableIncome: input.prevEmployerTaxableIncome,
      prevEmployerTdsPaid: input.prevEmployerTdsPaid,
      kycStatus: input.pan && input.bankAccount ? "Pending" : "Review",
      kycDocuments: [],
    };
    slice.employees.unshift(employee);

    // Automatically provision initial leave allocations & ledger entries for new joiner!
    const fyStart = "2026-04-01";
    const fyEnd = "2027-03-31";
    for (const lt of slice.leaveTypes.filter((t) => !t.isLwp)) {
      const proratedQuota = Math.max(1, Math.round(lt.annualQuota * 0.5));
      slice.leaveAllocations.push({
        id: `${tenantId}-la-${empCode}-${lt.code}`,
        tenantId,
        employeeId: empId,
        leaveTypeId: lt.id,
        periodStart: fyStart,
        periodEnd: fyEnd,
        newAllocated: proratedQuota,
        carryForwarded: 0,
        cfExpiryDate: null,
      });
      slice.leaveLedger.unshift({
        id: `${tenantId}-ll-${empCode}-${lt.code}`,
        tenantId,
        employeeId: empId,
        leaveTypeId: lt.id,
        txDate: input.dateOfJoining,
        txType: "Allocation",
        bucket: "New",
        deltaDays: proratedQuota,
        referenceId: `ONBOARD-${empCode}`,
        note: `Auto-allocated on joining (${lt.name})`,
      });
    }

    appendAudit(
      slice,
      actor,
      "Employees",
      createdUser ? "PROVISION_EMPLOYEE_AND_USER" : "CREATE_EMPLOYEE",
      `${employee.name} (${employee.code})${createdUser ? ` · Login: ${createdUser.email} (${createdUser.role})` : ""}`,
      null,
      {
        code: employee.code,
        employmentType: employee.employmentType,
        monthlyCtc: employee.monthlyCtc,
        loginProvisioned: Boolean(createdUser),
      },
    );

    saveDatabase(db);
    return { employee, createdUser };
  },

  async updateEmployeeStatus(
    tenantId: string,
    actor: UserAccount,
    employeeId: string,
    status: EmployeeStatus,
    relievingDate: string | null,
  ): Promise<EmployeeRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === employeeId);
    if (!emp) throw new Error("Employee not found.");
    if (relievingDate && relievingDate < emp.dateOfJoining) {
      throw new Error("Relieving date cannot be earlier than Date of Joining.");
    }
    const before = { status: emp.status, relievingDate: emp.relievingDate };
    emp.status = status;
    emp.relievingDate = relievingDate;

    // Immediately deactivate linked UserAccount + bump tokenVersion if Inactive/Left!
    if (emp.userId) {
      const user = slice.users.find((u) => u.id === emp.userId);
      if (user) {
        const shouldBeActive = status === "Active" || status === "Notice";
        user.isActive = shouldBeActive;
        if (!shouldBeActive) user.tokenVersion += 1;
      }
    }

    appendAudit(
      slice,
      actor,
      "Employees",
      "UPDATE_EMPLOYEE_LIFECYCLE",
      `${emp.name} (${emp.code}) -> ${status}`,
      before,
      { status, relievingDate },
    );
    saveDatabase(db);
    return emp;
  },

  async updateEmployeeDetails(
    tenantId: string,
    actor: UserAccount,
    employeeId: string,
    patch: Partial<EmployeeRecord>,
  ): Promise<EmployeeRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === employeeId);
    if (!emp) throw new Error("Employee not found.");
    if (
      patch.reportsToId !== undefined &&
      hasReportingCycle(slice.employees, employeeId, patch.reportsToId)
    ) {
      throw new Error("Manager assignment creates a circular hierarchy.");
    }
    const before = {
      designation: emp.designation,
      departmentId: emp.departmentId,
      monthlyCtc: emp.monthlyCtc,
      shiftId: emp.shiftId,
    };
    Object.assign(emp, patch);
    appendAudit(
      slice,
      actor,
      "Employees",
      "UPDATE_EMPLOYEE_PROFILE",
      `${emp.name} (${emp.code})`,
      before,
      patch as Record<string, unknown>,
    );
    saveDatabase(db);
    return emp;
  },

  async logPiiReveal(
    tenantId: string,
    actor: UserAccount,
    employeeId: string,
    fieldGroup: string,
  ): Promise<void> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === employeeId);
    appendAudit(
      slice,
      actor,
      "Employees",
      "VIEW_SENSITIVE_PII",
      `${emp?.name ?? employeeId} (${emp?.code ?? ""}) · ${fieldGroup}`,
    );
    saveDatabase(db);
  },

  // ---------- ATTENDANCE, SHIFTS & OVERTIME ----------

  async saveShift(
    tenantId: string,
    actor: UserAccount,
    shift: Omit<ShiftDefinition, "id" | "tenantId" | "isOvernight"> & { id?: string },
  ): Promise<ShiftDefinition> {
    const { db, slice } = requireTenant(tenantId);
    const check = evaluateShiftWindow(
      shift.startTime,
      shift.endTime,
      shift.checkinBufferBeforeMin,
      shift.checkoutBufferAfterMin,
    );
    if (!check.isValid) {
      throw new Error(check.error ?? "Invalid shift definition.");
    }
    const saved: ShiftDefinition = {
      ...shift,
      id: shift.id ?? `${tenantId}-sh-${Date.now()}`,
      tenantId,
      isOvernight: check.isOvernight,
    };
    const idx = slice.shifts.findIndex((s) => s.id === saved.id);
    if (idx >= 0) slice.shifts[idx] = saved;
    else slice.shifts.push(saved);
    appendAudit(
      slice,
      actor,
      "Attendance",
      idx >= 0 ? "UPDATE_SHIFT" : "CREATE_SHIFT",
      `${saved.name} (${saved.startTime}-${saved.endTime})`,
    );
    saveDatabase(db);
    return saved;
  },

  async punchEmployeeAttendance(
    tenantId: string,
    actor: UserAccount,
    params: {
      employeeId: string;
      lat?: number;
      lon?: number;
      gpsAccuracy?: number;
      simulateMockGps?: boolean;
    },
  ): Promise<{ record: AttendanceDailyRecord; distanceMeters: number | null }> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === params.employeeId);
    if (!emp) throw new Error("Employee record not found for current user.");

    const today = "2026-12-11";
    const lockedLabel = isDateLockedByPayroll(slice, today);
    if (lockedLabel) {
      throw new Error(`Cannot modify attendance: ${lockedLabel} payroll is locked.`);
    }

    const branch = slice.locations.find((l) => l.id === emp.locationId);
    let distanceMeters: number | null = null;
    let quarantineReason: "OutsideGeofence" | "MockGpsSuspected" | null = null;

    if (params.simulateMockGps) {
      quarantineReason = "MockGpsSuspected";
    } else if (branch && params.lat !== undefined && params.lon !== undefined) {
      distanceMeters = haversineMeters(params.lat, params.lon, branch.lat, branch.lon);
      if (distanceMeters > branch.geofenceRadiusMeters) {
        quarantineReason = "OutsideGeofence";
      }
    }

    const nowHm = new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(new Date());

    const existing = slice.attendance.find(
      (a) => a.employeeId === emp.id && a.attendanceDate === today,
    );

    if (quarantineReason) {
      slice.rawPunches.unshift({
        id: `${tenantId}-rp-${Date.now()}`,
        tenantId,
        employeeId: emp.id,
        logType: existing?.firstIn ? "OUT" : "IN",
        deviceTimestampIst: `${today}T${nowHm}:00+05:30`,
        serverReceivedAt: new Date().toISOString(),
        clockDriftSeconds: 1,
        source: "MobileGPS",
        lat: params.lat,
        lon: params.lon,
        gpsAccuracyMeters: params.gpsAccuracy ?? 15,
        distanceFromBranchMeters: distanceMeters ?? undefined,
        quarantineReason,
      });
      appendAudit(
        slice,
        actor,
        "Attendance",
        "GPS_GEOFENCE_BLOCK",
        `${emp.name} (${quarantineReason})`,
      );
      saveDatabase(db);
      throw new Error(
        quarantineReason === "MockGpsSuspected"
          ? "Mock GPS / Location Spoofing detected. Check-in rejected."
          : `Outside branch geofence (${distanceMeters}m > ${branch?.geofenceRadiusMeters}m limit). Check-in rejected.`,
      );
    }

    let record: AttendanceDailyRecord;
    if (!existing) {
      record = {
        id: `${tenantId}-att-${Date.now()}`,
        tenantId,
        employeeId: emp.id,
        attendanceDate: today,
        shiftId: emp.shiftId,
        firstIn: nowHm,
        lastOut: null,
        workedMinutes: 1,
        overtimeMinutes: 0,
        isLate: nowHm > "09:45",
        lateByMinutes: 0,
        isEarlyExit: false,
        status: "Present",
        source: "MobileGPS",
        note:
          distanceMeters !== null
            ? `GPS verified (${distanceMeters}m from ${branch?.name})`
            : undefined,
      };
      slice.attendance.unshift(record);
    } else if (!existing.firstIn) {
      existing.firstIn = nowHm;
      existing.status = "Present";
      existing.source = "MobileGPS";
      record = existing;
    } else {
      existing.lastOut = nowHm;
      existing.workedMinutes = Math.max(existing.workedMinutes, 510);
      record = existing;
    }

    slice.rawPunches.unshift({
      id: `${tenantId}-rp-${Date.now()}`,
      tenantId,
      employeeId: emp.id,
      logType: existing?.lastOut ? "OUT" : "IN",
      deviceTimestampIst: `${today}T${nowHm}:00+05:30`,
      serverReceivedAt: new Date().toISOString(),
      clockDriftSeconds: 1,
      source: "MobileGPS",
      distanceFromBranchMeters: distanceMeters ?? undefined,
      quarantineReason: null,
    });

    appendAudit(
      slice,
      actor,
      "Attendance",
      existing?.lastOut ? "PUNCH_OUT" : "PUNCH_IN",
      `${emp.name} at ${nowHm}`,
    );
    saveDatabase(db);
    return { record, distanceMeters };
  },

  async markEmployeeAttendanceStatus(
    tenantId: string,
    actor: ApiActor,
    input: {
      employeeId: string;
      attendanceDate: string; // YYYY-MM-DD
      status: "Present" | "HalfDay" | "Absent" | "Clear";
      note?: string;
    },
  ): Promise<AttendanceDailyRecord | null> {
    const { db, slice } = requireTenant(tenantId);
    const lockedLabel = isDateLockedByPayroll(slice, input.attendanceDate);
    if (lockedLabel) {
      throw new Error(`Cannot mark attendance: ${lockedLabel} payroll run is locked.`);
    }
    const emp = slice.employees.find((e) => e.id === input.employeeId);
    if (!emp) throw new Error("Employee not found.");

    const existingIdx = slice.attendance.findIndex(
      (a) => a.employeeId === emp.id && a.attendanceDate === input.attendanceDate,
    );
    const before = existingIdx >= 0 ? { status: slice.attendance[existingIdx]!.status } : null;

    if (input.status === "Clear") {
      if (existingIdx >= 0) {
        slice.attendance.splice(existingIdx, 1);
      }
      appendAudit(
        slice,
        actor,
        "Attendance",
        "CLEAR_ATTENDANCE_CELL",
        `${emp.name} (${input.attendanceDate})`,
        before,
        null,
      );
      saveDatabase(db);
      return null;
    }

    const shift = slice.shifts.find((s) => s.id === emp.shiftId);
    const firstIn = input.status === "Absent" ? null : (shift?.startTime ?? "09:30");
    const lastOut =
      input.status === "Present"
        ? (shift?.endTime ?? "18:30")
        : input.status === "HalfDay"
          ? "13:30"
          : null;
    const workedMinutes = input.status === "Present" ? 510 : input.status === "HalfDay" ? 240 : 0;

    let saved: AttendanceDailyRecord;
    if (existingIdx >= 0) {
      const target = slice.attendance[existingIdx]!;
      target.status = input.status;
      target.firstIn = target.firstIn ?? firstIn;
      target.lastOut = input.status === "Absent" ? null : (target.lastOut ?? lastOut);
      target.workedMinutes = workedMinutes;
      target.source = "Manual";
      target.note = input.note ?? `Marked ${input.status} by ${actor.fullName}`;
      saved = target;
    } else {
      saved = {
        id: `${tenantId}-att-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tenantId,
        employeeId: emp.id,
        attendanceDate: input.attendanceDate,
        shiftId: emp.shiftId,
        firstIn,
        lastOut,
        workedMinutes,
        overtimeMinutes: 0,
        isLate: false,
        lateByMinutes: 0,
        isEarlyExit: false,
        status: input.status,
        source: "Manual",
        note: input.note ?? `Marked ${input.status} by ${actor.fullName}`,
      };
      slice.attendance.unshift(saved);
    }

    appendAudit(
      slice,
      actor,
      "Attendance",
      "MARK_ATTENDANCE_STATUS",
      `${emp.name} (${input.attendanceDate}) -> ${input.status}`,
      before,
      { status: input.status },
    );
    saveDatabase(db);
    return saved;
  },

  async bulkMarkAttendance(
    tenantId: string,
    actor: ApiActor,
    input: {
      attendanceDate: string;
      employeeIds: string[];
      status: "Present" | "HalfDay" | "Absent";
    },
  ): Promise<number> {
    const { db, slice } = requireTenant(tenantId);
    const lockedLabel = isDateLockedByPayroll(slice, input.attendanceDate);
    if (lockedLabel) {
      throw new Error(`Cannot mark attendance: ${lockedLabel} payroll run is locked.`);
    }
    let updatedCount = 0;
    for (const empId of input.employeeIds) {
      const emp = slice.employees.find((e) => e.id === empId);
      if (!emp) continue;
      const existing = slice.attendance.find(
        (a) => a.employeeId === empId && a.attendanceDate === input.attendanceDate,
      );
      if (!existing) {
        const shift = slice.shifts.find((s) => s.id === emp.shiftId);
        slice.attendance.unshift({
          id: `${tenantId}-att-${Date.now()}-${updatedCount}`,
          tenantId,
          employeeId: empId,
          attendanceDate: input.attendanceDate,
          shiftId: emp.shiftId,
          firstIn: input.status === "Absent" ? null : (shift?.startTime ?? "09:30"),
          lastOut:
            input.status === "Present"
              ? (shift?.endTime ?? "18:30")
              : input.status === "HalfDay"
                ? "13:30"
                : null,
          workedMinutes: input.status === "Present" ? 510 : input.status === "HalfDay" ? 240 : 0,
          overtimeMinutes: 0,
          isLate: false,
          lateByMinutes: 0,
          isEarlyExit: false,
          status: input.status,
          source: "Manual",
          note: `Bulk marked ${input.status} by ${actor.fullName}`,
        });
        updatedCount += 1;
      }
    }
    if (updatedCount > 0) {
      appendAudit(
        slice,
        actor,
        "Attendance",
        "BULK_MARK_ATTENDANCE",
        `${updatedCount} staff marked ${input.status} for ${input.attendanceDate}`,
      );
      saveDatabase(db);
    }
    return updatedCount;
  },

  async resolveOvertime(
    tenantId: string,
    actor: UserAccount,
    overtimeId: string,
    status: "Approved" | "Rejected",
  ): Promise<OvertimeRecord> {
    const { db, slice } = requireTenant(tenantId);
    const ot = slice.overtime.find((o) => o.id === overtimeId);
    if (!ot) throw new Error("Overtime entry not found.");
    const lockedLabel = isDateLockedByPayroll(slice, ot.attendanceDate);
    if (lockedLabel) {
      throw new Error(`Cannot change overtime: ${lockedLabel} payroll is locked.`);
    }
    ot.status = status;
    appendAudit(
      slice,
      actor,
      "Attendance",
      `OVERTIME_${status.toUpperCase()}`,
      `${ot.attendanceDate} · ${ot.eligibleOtHours}h (${ot.multiplier}x)`,
    );
    saveDatabase(db);
    return ot;
  },

  // ---------- LEAVE MANAGEMENT ----------

  async applyLeave(
    tenantId: string,
    actor: UserAccount,
    input: {
      employeeId: string;
      leaveTypeId: string;
      fromDate: string;
      toDate: string;
      isHalfDay: boolean;
      halfDayDate: string | null;
      reason: string;
    },
  ): Promise<LeaveApplicationRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === input.employeeId);
    const lt = slice.leaveTypes.find((l) => l.id === input.leaveTypeId);
    if (!emp || !lt) throw new Error("Employee or Leave Type missing.");

    if (input.fromDate < emp.dateOfJoining) {
      throw new Error(`Cannot apply leave before Date of Joining (${emp.dateOfJoining}).`);
    }
    const lockedLabel =
      isDateLockedByPayroll(slice, input.fromDate) ?? isDateLockedByPayroll(slice, input.toDate);
    if (lockedLabel && lt.isLwp) {
      throw new Error(
        `LWP blocked: ${lockedLabel} payroll is already locked. Issue Payroll Correction instead.`,
      );
    }

    // Check overlap
    const overlap = slice.leaveApplications.find(
      (app) =>
        app.employeeId === emp.id &&
        (app.status === "Pending" || app.status === "Approved") &&
        app.fromDate <= input.toDate &&
        app.toDate >= input.fromDate &&
        !(app.isHalfDay && input.isHalfDay && app.halfDayDate === input.halfDayDate),
    );
    if (overlap) {
      throw new Error(
        `Dates overlap existing ${overlap.status} leave (${overlap.fromDate} to ${overlap.toDate}).`,
      );
    }

    const { calendar } = resolveHolidayCalendarForEmployee(
      emp,
      slice.holidayCalendars,
      slice.holidayAssignments,
      input.fromDate,
    );
    const balances = getLeaveBalancesForEmployee(
      emp.id,
      slice.leaveTypes,
      slice.leaveAllocations,
      slice.leaveLedger,
    );
    const bal = balances.find((b) => b.leaveType.id === lt.id);
    const calc = calculateLeavePreview({
      fromDate: input.fromDate,
      toDate: input.toDate,
      isHalfDay: input.isHalfDay,
      halfDayDate: input.halfDayDate,
      leaveType: lt,
      calendar,
      cfBalance: bal?.cfAvailable ?? 0,
      cfExpiryDate: bal?.cfExpiryDate ?? null,
    });
    if (calc.error) throw new Error(calc.error);

    if (lt.maxContinuousDays > 0 && calc.netLeaveDays > lt.maxContinuousDays) {
      throw new Error(
        `${lt.name} allows max ${lt.maxContinuousDays} continuous days (requested ${calc.netLeaveDays}).`,
      );
    }
    if (!lt.allowNegative && !lt.isLwp && calc.netLeaveDays > (bal?.totalAvailable ?? 0)) {
      throw new Error(
        `Insufficient ${lt.name} balance (${bal?.totalAvailable ?? 0} available, ${calc.netLeaveDays} requested).`,
      );
    }

    // Check attendance conflict
    const attConflict = slice.attendance.find(
      (a) =>
        a.employeeId === emp.id &&
        a.attendanceDate >= input.fromDate &&
        a.attendanceDate <= input.toDate &&
        a.status === "Present" &&
        !input.isHalfDay,
    );

    const record: LeaveApplicationRecord = {
      id: `LR-${Date.now().toString().slice(-5)}`,
      tenantId,
      employeeId: emp.id,
      leaveTypeId: lt.id,
      fromDate: input.fromDate,
      toDate: input.toDate,
      isHalfDay: input.isHalfDay,
      halfDayDate: input.isHalfDay ? (input.halfDayDate ?? input.fromDate) : null,
      calendarDays: calc.calendarDays,
      excludedHolidays: calc.excludedHolidays,
      sandwichApplied: calc.sandwichApplied,
      netLeaveDays: calc.netLeaveDays,
      cfSplitDays: calc.cfSplitDays,
      newSplitDays: calc.newSplitDays,
      reason: input.reason.trim() || "Personal",
      status: "Pending",
      conflictWarning: attConflict
        ? `Attendance already marked Present on ${attConflict.attendanceDate}`
        : calc.sandwichApplied && calc.excludedHolidays === 0 && calc.calendarDays > 1
          ? "Sandwich rule includes holidays/weekly-offs inside range"
          : null,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    slice.leaveApplications.unshift(record);
    appendAudit(
      slice,
      actor,
      "Leaves",
      "APPLY_LEAVE",
      `${emp.name} · ${lt.code} (${record.netLeaveDays}d: ${record.fromDate}..${record.toDate})`,
    );
    saveDatabase(db);
    return record;
  },

  async resolveLeaveApplication(
    tenantId: string,
    actor: UserAccount,
    leaveId: string,
    decision: "Approved" | "Rejected",
    rejectionReason?: string,
  ): Promise<LeaveApplicationRecord> {
    const { db, slice } = requireTenant(tenantId);
    const app = slice.leaveApplications.find((a) => a.id === leaveId);
    if (!app) throw new Error("Leave application not found.");
    const lt = slice.leaveTypes.find((l) => l.id === app.leaveTypeId);
    const emp = slice.employees.find((e) => e.id === app.employeeId);
    if (!lt || !emp) throw new Error("Leave type or employee missing.");

    const lockedLabel = isDateLockedByPayroll(slice, app.fromDate);
    if (lockedLabel && lt.isLwp) {
      throw new Error(`Cannot modify LWP overlapping locked payroll ${lockedLabel}.`);
    }

    app.status = decision;
    app.reviewedByUserId = actor.id;
    if (decision === "Rejected") {
      app.rejectionReason = rejectionReason?.trim() || "Rejected by approver";
    } else {
      // Immutable Leave Ledger entries (CF bucket first, then New bucket!)
      if (app.cfSplitDays > 0) {
        slice.leaveLedger.unshift({
          id: `${tenantId}-ll-${Date.now()}-cf`,
          tenantId,
          employeeId: emp.id,
          leaveTypeId: lt.id,
          txDate: new Date().toISOString().slice(0, 10),
          txType: "Consumption",
          bucket: "CF",
          deltaDays: -app.cfSplitDays,
          referenceId: app.id,
          note: `Approved ${lt.code} (Carry-Forward bucket)`,
        });
      }
      if (app.newSplitDays > 0) {
        slice.leaveLedger.unshift({
          id: `${tenantId}-ll-${Date.now()}-new`,
          tenantId,
          employeeId: emp.id,
          leaveTypeId: lt.id,
          txDate: new Date().toISOString().slice(0, 10),
          txType: "Consumption",
          bucket: "New",
          deltaDays: -app.newSplitDays,
          referenceId: app.id,
          note: `Approved ${lt.code} (${app.fromDate} to ${app.toDate})`,
        });
      }

      // Sync Attendance for application dates inside active window!
      const att = slice.attendance.find(
        (a) => a.employeeId === emp.id && a.attendanceDate === app.fromDate,
      );
      if (att) {
        att.status = app.isHalfDay ? "HalfDay" : "OnLeave";
        att.source = "LeaveSync";
      } else {
        slice.attendance.unshift({
          id: `${tenantId}-att-${Date.now()}`,
          tenantId,
          employeeId: emp.id,
          attendanceDate: app.fromDate,
          shiftId: emp.shiftId,
          firstIn: null,
          lastOut: null,
          workedMinutes: 0,
          overtimeMinutes: 0,
          isLate: false,
          lateByMinutes: 0,
          isEarlyExit: false,
          status: app.isHalfDay ? "HalfDay" : "OnLeave",
          source: "LeaveSync",
        });
      }
    }

    appendAudit(
      slice,
      actor,
      "Leaves",
      `LEAVE_${decision.toUpperCase()}`,
      `${emp.name} · ${app.id} (${app.netLeaveDays}d ${lt.code})`,
    );
    saveDatabase(db);
    return app;
  },

  async createLeaveEncashment(
    tenantId: string,
    actor: UserAccount,
    params: { employeeId: string; leaveTypeId: string; days: number; payrollMonth: string },
  ): Promise<LeaveEncashmentRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === params.employeeId);
    const lt = slice.leaveTypes.find((l) => l.id === params.leaveTypeId);
    if (!emp || !lt || !lt.isEncashable) {
      throw new Error("Selected leave type is not encashable.");
    }
    const bal = getLeaveBalancesForEmployee(
      emp.id,
      slice.leaveTypes,
      slice.leaveAllocations,
      slice.leaveLedger,
    ).find((b) => b.leaveType.id === lt.id);
    const maxEncashable = Math.max(0, (bal?.newAvailable ?? 0) - lt.nonEncashableMinBalance);
    if (params.days <= 0 || params.days > maxEncashable) {
      throw new Error(
        `Max encashable days for ${emp.name} is ${maxEncashable} (after retaining ${lt.nonEncashableMinBalance} min balance).`,
      );
    }
    const perDayRate = Math.round(emp.monthlyCtc / 26);
    const totalAmount = Math.round(params.days * perDayRate);

    const enc: LeaveEncashmentRecord = {
      id: `${tenantId}-enc-${Date.now()}`,
      tenantId,
      employeeId: emp.id,
      leaveTypeId: lt.id,
      encashmentDays: params.days,
      perDayRate,
      totalAmount,
      payrollMonth: params.payrollMonth,
      status: "Queued",
    };
    slice.leaveEncashments.unshift(enc);
    slice.leaveLedger.unshift({
      id: `${tenantId}-ll-enc-${Date.now()}`,
      tenantId,
      employeeId: emp.id,
      leaveTypeId: lt.id,
      txDate: new Date().toISOString().slice(0, 10),
      txType: "Encashment",
      bucket: "New",
      deltaDays: -params.days,
      referenceId: enc.id,
      note: `Encashed ${params.days}d @ ₹${perDayRate}/day -> queued for ${params.payrollMonth}`,
    });

    // Push variable earning directly into matching Draft Payroll Run!
    const draftRun = slice.payrollRuns.find(
      (r) => r.monthKey === params.payrollMonth && r.status !== "Locked",
    );
    if (draftRun) {
      draftRun.variables.push({
        id: `${tenantId}-var-enc-${Date.now()}`,
        employeeId: emp.id,
        componentName: `Leave Encashment (${params.days}d ${lt.code})`,
        kind: "Encashment",
        amount: totalAmount,
        deductFullTaxThisMonth: false,
        note: `Ref ${enc.id}`,
      });
    }

    appendAudit(
      slice,
      actor,
      "Leaves",
      "QUEUE_LEAVE_ENCASHMENT",
      `${emp.name} · ${params.days}d = ₹${totalAmount}`,
    );
    saveDatabase(db);
    return enc;
  },

  // ---------- PAYROLL, STATUTORY & FNF ----------

  async addPayrollVariable(
    tenantId: string,
    actor: UserAccount,
    runId: string,
    item: Omit<PayrollVariableItem, "id">,
  ): Promise<PayrollPeriodRun> {
    const { db, slice } = requireTenant(tenantId);
    const run = slice.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error("Payroll run not found.");
    if (run.status === "Locked") throw new Error("Locked payroll cannot be modified.");
    run.variables.push({ ...item, id: `${tenantId}-var-${Date.now()}` });
    appendAudit(
      slice,
      actor,
      "Payroll",
      "ADD_PAYROLL_VARIABLE",
      `${run.label} · ${item.componentName} (₹${item.amount})`,
    );
    saveDatabase(db);
    return run;
  },

  async computePayrollRun(
    tenantId: string,
    actor: UserAccount,
    runId: string,
    targetStep?: 1 | 2 | 3 | 4,
  ): Promise<PayrollPeriodRun> {
    const { db, slice } = requireTenant(tenantId);
    const run = slice.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error("Payroll run not found.");
    if (run.status === "Locked") throw new Error("Payroll run is locked.");

    const cycleDays = run.monthKey.endsWith("02")
      ? 28
      : ["04", "06", "09", "11"].includes(run.monthKey.slice(5, 7))
        ? 30
        : 31;

    const deptMap = new Map(slice.departments.map((d) => [d.id, d.name]));
    const lwpTypeIds = new Set(slice.leaveTypes.filter((l) => l.isLwp).map((l) => l.id));

    const eligibleEmployees = slice.employees.filter(
      (e) =>
        e.status !== "Inactive" &&
        e.dateOfJoining <= run.endDate &&
        (e.relievingDate === null || e.relievingDate >= run.startDate),
    );

    const prevRuns = slice.payrollRuns.filter(
      (r) => r.id !== run.id && r.monthKey < run.monthKey && r.status === "Locked",
    );

    run.payslips = eligibleEmployees.map((emp) => {
      const lwpDays =
        slice.leaveApplications
          .filter(
            (la) =>
              la.employeeId === emp.id &&
              la.status === "Approved" &&
              lwpTypeIds.has(la.leaveTypeId) &&
              la.fromDate.startsWith(run.monthKey),
          )
          .reduce((s, la) => s + la.netLeaveDays, 0) +
        (emp.code === "SD-003" && run.monthKey === "2026-12" ? 1 : 0);

      const absentDays = slice.attendance.filter(
        (a) =>
          a.employeeId === emp.id &&
          a.attendanceDate.startsWith(run.monthKey) &&
          a.status === "Absent",
      ).length;

      const otPay = slice.overtime
        .filter(
          (o) =>
            o.employeeId === emp.id &&
            o.attendanceDate.startsWith(run.monthKey) &&
            o.status === "Approved",
        )
        .reduce((s, o) => s + o.estimatedAmount, 0);

      const structIds =
        slice.salaryStructures.find((s) => s.id === emp.salaryStructureId)?.componentIds ?? [];
      const structComponents = slice.salaryComponents.filter((c) => structIds.includes(c.id));
      const ytdBefore = prevRuns.reduce(
        (sum, pr) => sum + (pr.payslips.find((p) => p.employeeId === emp.id)?.monthlyTds ?? 0),
        0,
      );

      const prevSnap = run.payslips.find((p) => p.employeeId === emp.id);
      const snap = computeEmployeePayslip({
        payrollRunId: run.id,
        monthKey: run.monthKey,
        periodEnd: run.endDate,
        cycleDays,
        employee: emp,
        departmentName: deptMap.get(emp.departmentId) ?? "General",
        lwpDays,
        absentDays,
        overtimePay: otPay,
        variables: run.variables,
        structureComponents: structComponents,
        declaration: slice.taxDeclarations.find((d) => d.employeeId === emp.id),
        ytdTaxPaidBefore: ytdBefore,
      });
      snap.withheld = prevSnap?.withheld ?? false;
      return snap;
    });

    run.step = targetStep ?? 3;
    run.status = "Computed";
    appendAudit(
      slice,
      actor,
      "Payroll",
      "COMPUTE_PAYROLL_RUN",
      `${run.label} (${run.payslips.length} slips)`,
    );
    saveDatabase(db);
    return run;
  },

  async toggleSalaryWithheld(
    tenantId: string,
    actor: UserAccount,
    runId: string,
    employeeId: string,
  ): Promise<PayrollPeriodRun> {
    const { db, slice } = requireTenant(tenantId);
    const run = slice.payrollRuns.find((r) => r.id === runId);
    if (!run || run.status === "Locked") throw new Error("Run unavailable or locked.");
    const slip = run.payslips.find((p) => p.employeeId === employeeId);
    if (!slip) throw new Error("Payslip row not found.");
    slip.withheld = !slip.withheld;
    appendAudit(
      slice,
      actor,
      "Payroll",
      slip.withheld ? "WITHHOLD_SALARY" : "RELEASE_SALARY",
      `${slip.employeeName} (${run.label})`,
    );
    saveDatabase(db);
    return run;
  },

  async lockPayrollRun(
    tenantId: string,
    actor: UserAccount,
    runId: string,
  ): Promise<PayrollPeriodRun> {
    const { db, slice } = requireTenant(tenantId);
    const run = slice.payrollRuns.find((r) => r.id === runId);
    if (!run) throw new Error("Payroll run not found.");
    const negativeSlip = run.payslips.find((p) => p.netPay < 0);
    if (negativeSlip) {
      throw new Error(
        `Cannot lock payroll: ${negativeSlip.employeeName} has negative Net Pay (₹${negativeSlip.netPay}).`,
      );
    }
    run.status = "Locked";
    run.step = 4;
    run.lockedAt = nowIstTimestamp();
    run.lockedByName = actor.fullName;

    // Seal linked overtime entries for this month
    slice.overtime
      .filter((o) => o.attendanceDate.startsWith(run.monthKey) && o.status === "Approved")
      .forEach((o) => {
        o.status = "LockedPaid";
        o.payrollRunId = run.id;
      });

    appendAudit(
      slice,
      actor,
      "Payroll",
      "LOCK_PAYROLL",
      `${run.label} · ${run.payslips.length} payslips frozen`,
    );
    saveDatabase(db);
    return run;
  },

  async assignSalaryStructure(
    tenantId: string,
    actor: UserAccount,
    employeeId: string,
    structureId: string,
    monthlyCtc: number,
    taxRegime: EmployeeRecord["taxRegime"],
  ): Promise<EmployeeRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === employeeId);
    if (!emp) throw new Error("Employee not found.");
    const before = {
      salaryStructureId: emp.salaryStructureId,
      monthlyCtc: emp.monthlyCtc,
      taxRegime: emp.taxRegime,
    };
    emp.salaryStructureId = structureId;
    emp.monthlyCtc = monthlyCtc;
    emp.taxRegime = taxRegime;
    appendAudit(
      slice,
      actor,
      "Payroll",
      "ASSIGN_SALARY_STRUCTURE",
      `${emp.name} (${emp.code}) -> ₹${monthlyCtc}/mo`,
      before,
      { structureId, monthlyCtc, taxRegime },
    );
    saveDatabase(db);
    return emp;
  },

  async verifyTaxDeclaration(
    tenantId: string,
    actor: UserAccount,
    declarationId: string,
    proofStatus: TaxDeclarationRecord["proofStatus"],
  ): Promise<TaxDeclarationRecord> {
    const { db, slice } = requireTenant(tenantId);
    const td = slice.taxDeclarations.find((d) => d.id === declarationId);
    if (!td) throw new Error("Tax declaration not found.");
    td.proofStatus = proofStatus;
    appendAudit(slice, actor, "Payroll", "REVIEW_TAX_PROOF", `${declarationId} -> ${proofStatus}`);
    saveDatabase(db);
    return td;
  },

  async createFnfSettlement(
    tenantId: string,
    actor: UserAccount,
    employeeId: string,
    relievingDate: string,
    noticePayAdjustment: number,
    loanRecovery: number,
  ): Promise<FnfSettlementRecord> {
    const { db, slice } = requireTenant(tenantId);
    const emp = slice.employees.find((e) => e.id === employeeId);
    if (!emp) throw new Error("Employee not found.");
    const structIds =
      slice.salaryStructures.find((s) => s.id === emp.salaryStructureId)?.componentIds ?? [];
    const basicRatio = slice.salaryComponents
      .filter((c) => structIds.includes(c.id))
      .some((c) => c.formula === "ctc * 0.38")
      ? 0.38
      : 0.5;

    const grat = computeGratuityEstimate({
      employmentType: emp.employmentType,
      dateOfJoining: emp.dateOfJoining,
      relievingDate,
      monthlyCtc: emp.monthlyCtc,
      basicRatio,
    });

    const elBal = getLeaveBalancesForEmployee(
      emp.id,
      slice.leaveTypes,
      slice.leaveAllocations,
      slice.leaveLedger,
    ).find((b) => b.leaveType.code === "EL");
    const leaveEncashmentAmount = Math.round((elBal?.newAvailable ?? 0) * (emp.monthlyCtc / 26));
    const unpaidSalaryAmount = Math.round(emp.monthlyCtc * 0.5);
    const netSettlementPayable =
      grat.gratuityAmount +
      unpaidSalaryAmount +
      leaveEncashmentAmount +
      noticePayAdjustment -
      loanRecovery;

    const record: FnfSettlementRecord = {
      id: `${tenantId}-fnf-${Date.now()}`,
      tenantId,
      employeeId: emp.id,
      relievingDate,
      serviceYearsExact: grat.serviceYearsExact,
      gratuityEligible: grat.eligible,
      gratuityReason: grat.reason,
      gratuityAmount: grat.gratuityAmount,
      unpaidSalaryAmount,
      leaveEncashmentAmount,
      noticePayAdjustment,
      loanRecovery,
      netSettlementPayable,
      status: "Finalized",
      finalizedAt: nowIstTimestamp(),
    };
    slice.fnfSettlements.unshift(record);
    emp.status = "Left";
    emp.relievingDate = relievingDate;
    if (emp.userId) {
      const u = slice.users.find((usr) => usr.id === emp.userId);
      if (u) {
        u.isActive = false;
        u.tokenVersion += 1;
      }
    }
    appendAudit(
      slice,
      actor,
      "Payroll",
      "FINALIZE_FNF_EXIT",
      `${emp.name} (${emp.code}) · Net FnF ₹${netSettlementPayable}`,
    );
    saveDatabase(db);
    return record;
  },

  // ---------- ACCESS, RBAC & SESSIONS ----------

  async updateRolePermission(
    tenantId: string,
    actor: UserAccount,
    roleKey: RoleKey,
    patch: { enabled?: boolean; permissions?: PermissionKey[]; scope?: DataScope },
  ): Promise<void> {
    const { db, slice } = requireTenant(tenantId);
    const role = slice.roles.find((r) => r.role === roleKey);
    if (!role) throw new Error("Role not found.");
    const before = { enabled: role.enabled, scope: role.scope, permCount: role.permissions.length };
    if (patch.enabled !== undefined) role.enabled = patch.enabled;
    if (patch.permissions !== undefined) role.permissions = patch.permissions;
    if (patch.scope !== undefined) role.scope = patch.scope;
    appendAudit(
      slice,
      actor,
      "Settings",
      "UPDATE_RBAC_ROLE",
      `${role.label}`,
      before,
      patch as Record<string, unknown>,
    );
    saveDatabase(db);
  },

  async updateUserAccountAccess(
    tenantId: string,
    actor: ApiActor,
    targetUserId: string,
    patch: {
      role?: RoleKey;
      scope?: DataScope;
      accessMode?: "RoleDefault" | "OwnerDelegated";
      customPermissions?: PermissionKey[];
      delegationNote?: string | null;
      delegationExpiresAt?: string | null;
      mfaEnabled?: boolean;
      isActive?: boolean;
      revokeSessions?: boolean;
    },
  ): Promise<UserAccount> {
    const { db, slice } = requireTenant(tenantId);
    const u = slice.users.find((usr) => usr.id === targetUserId);
    if (!u) throw new Error("User account not found.");
    if (patch.role === "TenantOwner" && u.role !== "TenantOwner") {
      const existingOwner = slice.users.find(
        (usr) => usr.role === "TenantOwner" && usr.id !== targetUserId,
      );
      if (existingOwner) {
        throw new Error(
          `Company already has its single TenantOwner (${existingOwner.fullName}). Grant Owner Partial Access instead of adding a 2nd TenantOwner.`,
        );
      }
    }
    if (u.role === "TenantOwner" && patch.role && patch.role !== "TenantOwner") {
      throw new Error("A company must retain its primary TenantOwner account.");
    }
    const before = {
      role: u.role,
      scope: u.scope,
      accessMode: u.accessMode ?? "RoleDefault",
      customPermissions: u.customPermissions ?? [],
      mfaEnabled: u.mfaEnabled,
      isActive: u.isActive,
      tokenVersion: u.tokenVersion,
    };
    if (patch.role !== undefined) u.role = patch.role;
    if (patch.scope !== undefined) u.scope = patch.scope;
    if (patch.accessMode !== undefined) u.accessMode = patch.accessMode;
    if (patch.customPermissions !== undefined) u.customPermissions = patch.customPermissions;
    if (patch.delegationNote !== undefined) u.delegationNote = patch.delegationNote;
    if (patch.delegationExpiresAt !== undefined) u.delegationExpiresAt = patch.delegationExpiresAt;
    if (patch.mfaEnabled !== undefined) u.mfaEnabled = patch.mfaEnabled;
    if (patch.isActive !== undefined) u.isActive = patch.isActive;
    if (patch.revokeSessions) {
      u.tokenVersion += 1;
      slice.sessions = slice.sessions.filter((s) => s.userId !== u.id || s.isCurrent);
    }
    appendAudit(
      slice,
      actor,
      "Settings",
      "UPDATE_USER_ACCESS",
      `${u.fullName} (${u.email})`,
      before,
      patch as Record<string, unknown>,
    );
    saveDatabase(db);
    return u;
  },

  async createDelegatedOwnerAccess(
    tenantId: string,
    actor: ApiActor,
    input: {
      fullName: string;
      email: string;
      password: string;
      scope: DataScope;
      customPermissions: PermissionKey[];
      delegationNote: string;
      delegationExpiresAt: string | null;
      mfaEnabled?: boolean;
    },
  ): Promise<UserAccount> {
    if (actor.role !== "TenantOwner" && actor.role !== "PlatformOwner") {
      throw new Error("Only the TenantOwner can grant partial owner access to another email.");
    }
    if (input.customPermissions.length === 0) {
      throw new Error("Select at least one feature permission to delegate.");
    }
    const { db, slice } = requireTenant(tenantId);
    const cleanEmail = input.email.trim().toLowerCase();
    if (!cleanEmail.includes("@")) {
      throw new Error("Enter a valid email address for delegated access.");
    }
    if (slice.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error(`An account with '${cleanEmail}' already exists in this company.`);
    }
    const delegated: UserAccount = {
      id: `${tenantId}-usr-del-${Date.now()}`,
      tenantId,
      employeeId: null,
      email: cleanEmail,
      empCode: null,
      fullName: input.fullName.trim(),
      passwordHashOrDemo: input.password || "demo1234",
      role: "Employee",
      scope: input.scope,
      accessMode: "OwnerDelegated",
      customPermissions: [...input.customPermissions],
      delegatedByUserId: actor.id,
      delegationNote:
        input.delegationNote.trim() || "Delegated partial feature access by Tenant Owner",
      delegationExpiresAt: input.delegationExpiresAt || null,
      mfaEnabled: Boolean(input.mfaEnabled),
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: null,
    };
    slice.users.unshift(delegated);
    appendAudit(
      slice,
      actor,
      "Settings",
      "GRANT_OWNER_PARTIAL_ACCESS",
      `${delegated.fullName} (${delegated.email})`,
      null,
      {
        scope: delegated.scope,
        customPermissions: delegated.customPermissions,
        expiresAt: delegated.delegationExpiresAt,
      },
    );
    saveDatabase(db);
    return delegated;
  },

  async revokeSession(tenantId: string, actor: UserAccount, sessionId: string): Promise<void> {
    const { db, slice } = requireTenant(tenantId);
    const sess = slice.sessions.find((s) => s.id === sessionId);
    slice.sessions = slice.sessions.filter((s) => s.id !== sessionId);
    appendAudit(
      slice,
      actor,
      "Auth",
      "REVOKE_SESSION",
      sess ? `${sess.device} (${sess.ipAddress})` : sessionId,
    );
    saveDatabase(db);
  },
};

export function hasStoredSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(STORAGE_KEY));
}
