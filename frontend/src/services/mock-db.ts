import { computeEmployeePayslip } from "@/lib/domain-engine";
import type {
  EmployeeRecord,
  LeaveTypeConfig,
  PermissionKey,
  PlatformAuditLogEntry,
  PlatformOwnerUser,
  RoleDefinition,
  RootMockDatabase,
  SalaryComponentDef,
  SalaryStructureDef,
  ShiftDefinition,
  TenantCompany,
  TenantDatabaseSlice,
} from "@/types/hrms";

export const STORAGE_KEY = "servicedial_hrms_db_v1";

export const ALL_PERMISSIONS: PermissionKey[] = [
  "employees:view",
  "employees:edit",
  "employees:pii_reveal",
  "org:manage",
  "attendance:view",
  "attendance:approve",
  "leaves:apply",
  "leaves:approve",
  "leaves:policy",
  "payroll:view_own",
  "payroll:run",
  "payroll:lock",
  "payroll:export",
  "settings:manage",
  "audit:view",
];

export function defaultRolesForTenant(tenantId: string): RoleDefinition[] {
  return [
    {
      tenantId,
      role: "TenantOwner",
      label: "Tenant Owner",
      description: "Full multi-module control, billing seats, and payroll sign-off.",
      scope: "ALL",
      permissions: [...ALL_PERMISSIONS],
      enabled: true,
    },
    {
      tenantId,
      role: "HRAdmin",
      label: "HR Admin",
      description: "Onboarding, attendance, shifts, leave policies, and employee master.",
      scope: "ALL",
      permissions: [
        "employees:view",
        "employees:edit",
        "employees:pii_reveal",
        "org:manage",
        "attendance:view",
        "attendance:approve",
        "leaves:apply",
        "leaves:approve",
        "leaves:policy",
        "payroll:view_own",
        "audit:view",
      ],
      enabled: true,
    },
    {
      tenantId,
      role: "PayrollAdmin",
      label: "Payroll Admin",
      description: "Salary structures, statutory compliance, payroll locks, and ECR/NEFT exports.",
      scope: "ALL",
      permissions: [
        "employees:view",
        "employees:pii_reveal",
        "attendance:view",
        "leaves:apply",
        "payroll:view_own",
        "payroll:run",
        "payroll:lock",
        "payroll:export",
        "audit:view",
      ],
      enabled: true,
    },
    {
      tenantId,
      role: "DeptManager",
      label: "Dept Manager",
      description: "Team directory, attendance review, overtime, and leave approvals.",
      scope: "DEPARTMENT_TREE",
      permissions: [
        "employees:view",
        "attendance:view",
        "attendance:approve",
        "leaves:apply",
        "leaves:approve",
        "payroll:view_own",
      ],
      enabled: true,
    },
    {
      tenantId,
      role: "Employee",
      label: "Employee",
      description: "Self-service punch-in, leave balance, tax declarations, and own payslips.",
      scope: "SELF",
      permissions: ["attendance:view", "leaves:apply", "payroll:view_own"],
      enabled: true,
    },
  ];
}

export function defaultLeaveTypesForTenant(tenantId: string): LeaveTypeConfig[] {
  return [
    {
      id: `${tenantId}-lt-el`,
      tenantId,
      code: "EL",
      name: "Earned Leave",
      isLwp: false,
      isPpl: false,
      pplPayFraction: 1,
      allowNegative: false,
      includeHolidaysSandwich: false,
      maxContinuousDays: 15,
      annualQuota: 18,
      carryForwardEnabled: true,
      maxCarryForwardDays: 10,
      cfExpiryDays: 90,
      isEncashable: true,
      nonEncashableMinBalance: 5,
    },
    {
      id: `${tenantId}-lt-cl`,
      tenantId,
      code: "CL",
      name: "Casual Leave",
      isLwp: false,
      isPpl: false,
      pplPayFraction: 1,
      allowNegative: false,
      includeHolidaysSandwich: true, // Sandwich rule enabled for CL!
      maxContinuousDays: 3,
      annualQuota: 9,
      carryForwardEnabled: false,
      maxCarryForwardDays: 0,
      cfExpiryDays: 0,
      isEncashable: false,
      nonEncashableMinBalance: 0,
    },
    {
      id: `${tenantId}-lt-sl`,
      tenantId,
      code: "SL",
      name: "Sick Leave",
      isLwp: false,
      isPpl: false,
      pplPayFraction: 1,
      allowNegative: false,
      includeHolidaysSandwich: false,
      maxContinuousDays: 7,
      annualQuota: 10,
      carryForwardEnabled: false,
      maxCarryForwardDays: 0,
      cfExpiryDays: 0,
      isEncashable: false,
      nonEncashableMinBalance: 0,
    },
    {
      id: `${tenantId}-lt-lwp`,
      tenantId,
      code: "LWP",
      name: "Leave Without Pay",
      isLwp: true,
      isPpl: false,
      pplPayFraction: 0,
      allowNegative: true,
      includeHolidaysSandwich: true,
      maxContinuousDays: 60,
      annualQuota: 0,
      carryForwardEnabled: false,
      maxCarryForwardDays: 0,
      cfExpiryDays: 0,
      isEncashable: false,
      nonEncashableMinBalance: 0,
    },
  ];
}

export function defaultComponentsForTenant(tenantId: string): SalaryComponentDef[] {
  return [
    {
      id: `${tenantId}-cmp-basic`,
      tenantId,
      code: "BASIC",
      name: "Basic Pay",
      category: "Earning",
      formula: "ctc * 0.50",
      fixedAmount: null,
      dependsOnPaymentDays: true,
      isTaxable: true,
      isEpfWage: true,
      isEsicWage: true,
      isArrearEligible: true,
      roundNearestRupee: true,
    },
    {
      id: `${tenantId}-cmp-hra`,
      tenantId,
      code: "HRA",
      name: "House Rent Allowance",
      category: "Earning",
      formula: "BASIC * 0.40",
      fixedAmount: null,
      dependsOnPaymentDays: true,
      isTaxable: true,
      isEpfWage: false,
      isEsicWage: true,
      isArrearEligible: true,
      roundNearestRupee: true,
    },
    {
      id: `${tenantId}-cmp-special`,
      tenantId,
      code: "SPECIAL",
      name: "Special Allowance",
      category: "Earning",
      formula: "ctc - BASIC - HRA",
      fixedAmount: null,
      dependsOnPaymentDays: true,
      isTaxable: true,
      isEpfWage: false,
      isEsicWage: true,
      isArrearEligible: true,
      roundNearestRupee: true,
    },
    {
      id: `${tenantId}-cmp-basic-low`,
      tenantId,
      code: "BASIC",
      name: "Basic Pay (Legacy 38% Structure)",
      category: "Earning",
      formula: "ctc * 0.38",
      fixedAmount: null,
      dependsOnPaymentDays: true,
      isTaxable: true,
      isEpfWage: true,
      isEsicWage: true,
      isArrearEligible: true,
      roundNearestRupee: true,
    },
    {
      id: `${tenantId}-cmp-epf`,
      tenantId,
      code: "EPF_EMP",
      name: "Employee PF (12%)",
      category: "Deduction",
      formula: "min(STAT_WAGE, 15000) * 0.12",
      fixedAmount: null,
      dependsOnPaymentDays: false,
      isTaxable: false,
      isEpfWage: false,
      isEsicWage: false,
      isArrearEligible: false,
      roundNearestRupee: true,
    },
    {
      id: `${tenantId}-cmp-tds`,
      tenantId,
      code: "TDS",
      name: "Income Tax (Monthly Smoothed TDS)",
      category: "Deduction",
      formula: null,
      fixedAmount: null,
      dependsOnPaymentDays: false, // Guardrail: NEVER prorate smoothed TDS!
      isTaxable: false,
      isEpfWage: false,
      isEsicWage: false,
      isArrearEligible: false,
      roundNearestRupee: true,
      isStatutoryTds: true,
    },
  ];
}

export function defaultStructuresForTenant(
  tenantId: string,
  components: SalaryComponentDef[],
): SalaryStructureDef[] {
  const stdIds = components.filter((c) => c.id !== `${tenantId}-cmp-basic-low`).map((c) => c.id);
  const legacyIds = components.filter((c) => c.id !== `${tenantId}-cmp-basic`).map((c) => c.id);

  return [
    {
      id: `${tenantId}-str-standard`,
      tenantId,
      name: "Standard 50% Wage CTC",
      description: "Code on Wages compliant structure (Basic = 50% CTC, HRA = 20%, Special = 30%).",
      componentIds: stdIds,
    },
    {
      id: `${tenantId}-str-legacy38`,
      tenantId,
      name: "Legacy 38% Basic (Needs Restructuring)",
      description: "Triggers Code on Wages 50% add-back statutory floor for PF/Gratuity.",
      componentIds: legacyIds,
    },
  ];
}

export function defaultShiftsForTenant(tenantId: string): ShiftDefinition[] {
  return [
    {
      id: `${tenantId}-sh-gen`,
      tenantId,
      name: "General Day Shift",
      startTime: "09:30",
      endTime: "18:30",
      isOvernight: false,
      checkinBufferBeforeMin: 60,
      checkoutBufferAfterMin: 60,
      lateGraceMin: 15,
      earlyExitGraceMin: 15,
      absentThresholdHours: 4.0,
      halfDayThresholdHours: 7.0,
      allowOvertime: true,
      minOvertimeMin: 30,
      maxDailyOvertimeHours: 4,
      punchMode: "StrictLogType",
    },
    {
      id: `${tenantId}-sh-night`,
      tenantId,
      name: "Plant Night Shift",
      startTime: "22:00",
      endTime: "06:00",
      isOvernight: true,
      checkinBufferBeforeMin: 60,
      checkoutBufferAfterMin: 60,
      lateGraceMin: 15,
      earlyExitGraceMin: 15,
      absentThresholdHours: 4.0,
      halfDayThresholdHours: 6.5,
      allowOvertime: true,
      minOvertimeMin: 30,
      maxDailyOvertimeHours: 4,
      punchMode: "AlternatingPairs",
    },
  ];
}

export function buildNewCompanySlice(params: {
  company: TenantCompany;
  hqName: string;
  hqCity: string;
  hqLat: number;
  hqLon: number;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
}): TenantDatabaseSlice {
  const tid = params.company.id;
  const hqId = `${tid}-loc-hq`;
  const deptHrId = `${tid}-dept-hr`;
  const deptOpsId = `${tid}-dept-ops`;
  const calId = `${tid}-cal-wb-2026`;
  const ownerUserId = `${tid}-usr-owner`;

  const roles = defaultRolesForTenant(tid);
  const leaveTypes = defaultLeaveTypesForTenant(tid);
  const salaryComponents = defaultComponentsForTenant(tid);
  const salaryStructures = defaultStructuresForTenant(tid, salaryComponents);
  const shifts = defaultShiftsForTenant(tid);

  return {
    company: params.company,
    locations: [
      {
        id: hqId,
        tenantId: tid,
        name: params.hqName,
        city: params.hqCity,
        state: params.company.state,
        lat: params.hqLat,
        lon: params.hqLon,
        geofenceRadiusMeters: 250,
        isHeadquarters: true,
      },
    ],
    departments: [
      {
        id: deptHrId,
        tenantId: tid,
        name: "Administration & HR",
        parentId: null,
        costCenter: "CC-ADM-01",
        headEmployeeId: null,
        approverUserIds: [ownerUserId],
        leaveBlockDaysActive: false,
      },
      {
        id: deptOpsId,
        tenantId: tid,
        name: "Operations",
        parentId: null,
        costCenter: "CC-OPS-02",
        headEmployeeId: null,
        approverUserIds: [ownerUserId],
        leaveBlockDaysActive: false,
      },
    ],
    holidayCalendars: [
      {
        id: calId,
        tenantId: tid,
        name: `${params.company.state} Calendar 2026`,
        year: 2026,
        state: params.company.state,
        entries: [
          {
            id: `${tid}-h1`,
            date: "2026-01-26",
            name: "Republic Day",
            isWeeklyOff: false,
            isHalfDay: false,
          },
          {
            id: `${tid}-h2`,
            date: "2026-08-15",
            name: "Independence Day",
            isWeeklyOff: false,
            isHalfDay: false,
          },
          {
            id: `${tid}-h3`,
            date: "2026-10-02",
            name: "Gandhi Jayanti",
            isWeeklyOff: false,
            isHalfDay: false,
          },
          {
            id: `${tid}-h4`,
            date: "2026-12-24",
            name: "Christmas Eve",
            isWeeklyOff: false,
            isHalfDay: true,
          },
          {
            id: `${tid}-h5`,
            date: "2026-12-25",
            name: "Christmas Day",
            isWeeklyOff: false,
            isHalfDay: false,
          },
        ],
      },
    ],
    holidayAssignments: [
      {
        id: `${tid}-ha-company`,
        tenantId: tid,
        calendarId: calId,
        targetType: "Company",
        targetId: tid,
        targetLabel: params.company.tradeName,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
      },
    ],
    roles,
    users: [
      {
        id: ownerUserId,
        tenantId: tid,
        employeeId: null,
        email: params.ownerEmail,
        empCode: null,
        fullName: params.ownerName,
        passwordHashOrDemo: params.ownerPassword,
        role: "TenantOwner",
        scope: "ALL",
        accessMode: "RoleDefault",
        mfaEnabled: false,
        isActive: true,
        tokenVersion: 1,
        lastLoginAt: "11 Dec 2026, 10:00 IST",
      },
    ],
    sessions: [
      {
        id: `${tid}-sess-1`,
        tenantId: tid,
        userId: ownerUserId,
        device: "Chrome 132 · Windows 11",
        ipAddress: "49.37.184.22",
        location: `${params.hqCity}, India`,
        lastActiveAt: "11 Dec 2026, 19:50 IST",
        isCurrent: true,
      },
    ],
    employees: [],
    shifts,
    rawPunches: [],
    attendance: [],
    overtime: [],
    leaveTypes,
    leaveAllocations: [],
    leaveLedger: [],
    leaveApplications: [],
    leaveEncashments: [],
    salaryComponents,
    salaryStructures,
    payrollRuns: [
      {
        id: `${tid}-run-2026-12`,
        tenantId: tid,
        monthKey: "2026-12",
        label: "December 2026",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
        step: 1,
        status: "Draft",
        lockedAt: null,
        lockedByName: null,
        variables: [],
        payslips: [],
      },
    ],
    taxDeclarations: [],
    fnfSettlements: [],
    auditLogs: [
      {
        id: `${tid}-aud-1`,
        tenantId: tid,
        timestamp: "11 Dec 2026, 09:00 IST",
        actorUserId: ownerUserId,
        actorName: params.ownerName,
        actorRole: "TenantOwner",
        module: "Org",
        action: "CREATE_COMPANY",
        target: `${params.company.legalName} (${params.company.state})`,
        ipAddress: "49.37.184.22",
        beforeJson: null,
        afterJson: { legalName: params.company.legalName, state: params.company.state },
      },
    ],
  };
}

function buildTenantOne(): TenantDatabaseSlice {
  const tid = "tenant-sd-wb";
  const slice = buildNewCompanySlice({
    company: {
      id: tid,
      legalName: "ServiceDial Precision Works Pvt Ltd",
      tradeName: "ServiceDial Technologies",
      state: "West Bengal",
      pan: "AABCS9821F",
      tan: "CALP08124D",
      epfCode: "WB/CAL/0084512/000",
      esicCode: "41000845120000901",
      ptNumber: "19412845120",
      timezone: "Asia/Kolkata",
      fyStartMonth: 4,
      seatLimit: 500,
      status: "Active",
      planPePmRate: 29,
      createdAt: "2025-04-01",
    },
    hqName: "Salt Lake Sector V HQ",
    hqCity: "Kolkata",
    hqLat: 22.5726,
    hqLon: 88.4317,
    ownerName: "Chanchal Bag",
    ownerEmail: "chanchal@servicedial.in",
    ownerPassword: "demo1234",
  });

  // Add 2nd location (Howrah Plant) & richer departments + WB 2026 holidays
  const locHqId = slice.locations[0]!.id;
  const locPlantId = `${tid}-loc-plant`;
  slice.locations.push({
    id: locPlantId,
    tenantId: tid,
    name: "Howrah Manufacturing Plant",
    city: "Howrah",
    state: "West Bengal",
    lat: 22.5958,
    lon: 88.2636,
    geofenceRadiusMeters: 350,
    isHeadquarters: false,
  });

  const deptHrId = slice.departments[0]!.id;
  const deptOpsId = slice.departments[1]!.id;
  const deptEngId = `${tid}-dept-eng`;
  const deptSalesId = `${tid}-dept-sales`;
  const deptFinId = `${tid}-dept-fin`;

  slice.departments = [
    {
      ...slice.departments[0]!,
      name: "People Ops & HR",
      approverUserIds: [`${tid}-usr-owner`, `${tid}-usr-priya`],
    },
    {
      ...slice.departments[1]!,
      name: "Plant Operations",
      costCenter: "CC-PLT-02",
      approverUserIds: [`${tid}-usr-owner`, `${tid}-usr-aarav`],
    },
    {
      id: deptEngId,
      tenantId: tid,
      name: "Engineering",
      parentId: null,
      costCenter: "CC-ENG-03",
      headEmployeeId: `${tid}-emp-1`,
      approverUserIds: [`${tid}-usr-aarav`, `${tid}-usr-priya`],
      leaveBlockDaysActive: true,
    },
    {
      id: deptSalesId,
      tenantId: tid,
      name: "Retail & Field Sales",
      parentId: null,
      costCenter: "CC-SAL-04",
      headEmployeeId: `${tid}-emp-3`,
      approverUserIds: [`${tid}-usr-ananya`, `${tid}-usr-owner`],
      leaveBlockDaysActive: false,
    },
    {
      id: deptFinId,
      tenantId: tid,
      name: "Finance & Payroll",
      parentId: deptHrId,
      costCenter: "CC-FIN-05",
      headEmployeeId: `${tid}-emp-4`,
      approverUserIds: [`${tid}-usr-ananya`, `${tid}-usr-owner`],
      leaveBlockDaysActive: false,
    },
  ];

  // Richer WB Holiday Calendar including Sundays & Half-day holidays
  const calWb = slice.holidayCalendars[0]!;
  calWb.name = "West Bengal HQ Calendar 2026";
  calWb.entries.push(
    {
      id: `${tid}-h-sun1`,
      date: "2026-12-06",
      name: "Sunday Weekly Off",
      isWeeklyOff: true,
      isHalfDay: false,
    },
    {
      id: `${tid}-h-sun2`,
      date: "2026-12-13",
      name: "Sunday Weekly Off",
      isWeeklyOff: true,
      isHalfDay: false,
    },
    {
      id: `${tid}-h-sun3`,
      date: "2026-12-20",
      name: "Sunday Weekly Off",
      isWeeklyOff: true,
      isHalfDay: false,
    },
    {
      id: `${tid}-h-sun4`,
      date: "2026-12-27",
      name: "Sunday Weekly Off",
      isWeeklyOff: true,
      isHalfDay: false,
    },
  );

  // Plant calendar override for Howrah Plant
  const calPlantId = `${tid}-cal-plant-2026`;
  slice.holidayCalendars.push({
    id: calPlantId,
    tenantId: tid,
    name: "Howrah Plant Shift Calendar 2026",
    year: 2026,
    state: "West Bengal",
    entries: [
      {
        id: `${tid}-hp1`,
        date: "2026-09-17",
        name: "Vishwakarma Puja",
        isWeeklyOff: false,
        isHalfDay: false,
      },
      {
        id: `${tid}-hp2`,
        date: "2026-12-13",
        name: "Sunday Weekly Off",
        isWeeklyOff: true,
        isHalfDay: false,
      },
      {
        id: `${tid}-hp3`,
        date: "2026-12-25",
        name: "Christmas Day",
        isWeeklyOff: false,
        isHalfDay: false,
      },
    ],
  });
  slice.holidayAssignments.push({
    id: `${tid}-ha-plant`,
    tenantId: tid,
    calendarId: calPlantId,
    targetType: "Location",
    targetId: locPlantId,
    targetLabel: "Howrah Manufacturing Plant",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
  });

  const shDay = slice.shifts[0]!.id;
  const shNight = slice.shifts[1]!.id;
  const strStd = slice.salaryStructures[0]!.id;
  const strLegacy = slice.salaryStructures[1]!.id;

  const employees: EmployeeRecord[] = [
    {
      id: `${tid}-emp-1`,
      tenantId: tid,
      userId: `${tid}-usr-aarav`,
      code: "SD-001",
      name: "Aarav Sharma",
      email: "aarav@servicedial.in",
      mobile: "+919830112201",
      designation: "Engineering Lead",
      departmentId: deptEngId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2021-03-10",
      confirmationDate: "2021-09-10",
      relievingDate: null,
      reportsToId: null,
      pan: "ABCDE1234F",
      bankAccount: "312009481204",
      bankIfsc: "HDFC0000104",
      uan: "101289401234",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 145000, // ~17.4L/yr -> smoothed monthly TDS
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [
        {
          id: "doc-1",
          type: "PAN",
          fileName: "aarav_pan.pdf",
          storageKey: "r2://kyc/sd001/pan.pdf",
          uploadedAt: "2025-04-05",
          status: "Verified",
        },
      ],
    },
    {
      id: `${tid}-emp-2`,
      tenantId: tid,
      userId: `${tid}-usr-priya`,
      code: "SD-002",
      name: "Priya Menon",
      email: "priya@servicedial.in",
      mobile: "+919830112202",
      designation: "HR Manager",
      departmentId: deptHrId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2022-06-01",
      confirmationDate: "2022-12-01",
      relievingDate: null,
      reportsToId: null,
      pan: "BCDEF2345G",
      bankAccount: "501004281911",
      bankIfsc: "ICIC0000291",
      uan: "101289401235",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 85000, // 10.2L/yr -> New Regime Sec 87A zero TDS!
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-3`,
      tenantId: tid,
      userId: `${tid}-usr-rahul`,
      code: "SD-003",
      name: "Rahul Verma",
      email: "rahul@servicedial.in",
      mobile: "+919830112203",
      designation: "Field Sales Executive",
      departmentId: deptSalesId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2024-02-15",
      confirmationDate: "2024-08-15",
      relievingDate: null,
      reportsToId: `${tid}-emp-4`,
      pan: "CDEFG3456H",
      bankAccount: "918010028374",
      bankIfsc: "SBIN0001829",
      uan: "101289401236",
      esicNumber: "4109827162",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 19500, // <=20,000 WB PT Nil + ESIC 0.75%!
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Pending",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-4`,
      tenantId: tid,
      userId: `${tid}-usr-ananya`,
      code: "SD-004",
      name: "Ananya Iyer",
      email: "ananya@servicedial.in",
      mobile: "+919830112204",
      designation: "Finance Controller",
      departmentId: deptFinId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2020-01-12",
      confirmationDate: "2020-07-12",
      relievingDate: null,
      reportsToId: null,
      pan: "DEFGH4567J",
      bankAccount: "221009812345",
      bankIfsc: "HDFC0000104",
      uan: "101289401237",
      esicNumber: "",
      capEpfAt15k: false,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 235000, // Executive 28.2L/yr -> Old Regime or New Regime TDS
      taxRegime: "Old",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-5`,
      tenantId: tid,
      userId: `${tid}-usr-kabir`,
      code: "SD-005",
      name: "Kabir Nair",
      email: "kabir@servicedial.in",
      mobile: "+919830112205",
      designation: "QA Automation Specialist",
      departmentId: deptEngId,
      locationId: locHqId,
      employmentType: "FixedTerm",
      status: "Notice", // Fixed-term with 1.4+ yrs -> eligible 1-yr Gratuity in FnF!
      dateOfJoining: "2025-07-01",
      confirmationDate: null,
      relievingDate: "2026-12-31",
      reportsToId: `${tid}-emp-1`,
      pan: "EFGHI5678K",
      bankAccount: "778001293847",
      bankIfsc: "UTIB0000412",
      uan: "101289401238",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 62000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-6`,
      tenantId: tid,
      userId: `${tid}-usr-rohan`,
      code: "SD-006",
      name: "Rohan Das",
      email: "rohan@servicedial.in",
      mobile: "+919830112206",
      designation: "CNC Machine Operator",
      departmentId: deptOpsId,
      locationId: locPlantId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2023-05-02",
      confirmationDate: "2023-11-02",
      relievingDate: null,
      reportsToId: `${tid}-emp-1`,
      pan: "FGHIJ6789L",
      bankAccount: "445001928371",
      bankIfsc: "SBIN0004411",
      uan: "101289401239",
      esicNumber: "4109827999",
      capEpfAt15k: true,
      shiftId: shNight, // Overnight 22:00 - 06:00 shift!
      holidayCalendarOverrideId: null,
      salaryStructureId: strLegacy, // 38% Basic -> Code on Wages 50% Rule flag!
      monthlyCtc: 24500,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Review",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-7`,
      tenantId: tid,
      userId: `${tid}-usr-meera`,
      code: "SD-007",
      name: "Meera Joshi",
      email: "meera@servicedial.in",
      mobile: "+919830112207",
      designation: "Senior Backend Engineer",
      departmentId: deptEngId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2024-09-01",
      confirmationDate: "2025-03-01",
      relievingDate: null,
      reportsToId: `${tid}-emp-1`,
      pan: "GHIJK7890M",
      bankAccount: "601928374655",
      bankIfsc: "HDFC0000104",
      uan: "101289401240",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 96000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-8`,
      tenantId: tid,
      userId: `${tid}-usr-sana`,
      code: "SD-008",
      name: "Sana Khan",
      email: "sana@servicedial.in",
      mobile: "+919830112208",
      designation: "Product Designer",
      departmentId: deptEngId,
      locationId: locHqId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2026-10-01", // Mid-FY joiner with previous employer opening TDS!
      confirmationDate: null,
      relievingDate: null,
      reportsToId: `${tid}-emp-1`,
      pan: "HIJKL8901N",
      bankAccount: "112009482731",
      bankIfsc: "ICIC0000291",
      uan: "101289401241",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: shDay,
      holidayCalendarOverrideId: null,
      salaryStructureId: strStd,
      monthlyCtc: 112000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 480000,
      prevEmployerTdsPaid: 14500,
      kycStatus: "Verified",
      kycDocuments: [],
    },
  ];

  slice.employees = employees;

  // Provision unified UserAccounts linked to employees!
  slice.users = [
    ...slice.users,
    {
      id: `${tid}-usr-aarav`,
      tenantId: tid,
      employeeId: employees[0]!.id,
      email: "aarav@servicedial.in",
      empCode: "SD-001",
      fullName: "Aarav Sharma",
      passwordHashOrDemo: "demo1234",
      role: "DeptManager",
      scope: "DEPARTMENT_TREE",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:20 IST",
    },
    {
      id: `${tid}-usr-priya`,
      tenantId: tid,
      employeeId: employees[1]!.id,
      email: "priya@servicedial.in",
      empCode: "SD-002",
      fullName: "Priya Menon",
      passwordHashOrDemo: "demo1234",
      role: "HRAdmin",
      scope: "ALL",
      mfaEnabled: true,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:12 IST",
    },
    {
      id: `${tid}-usr-rahul`,
      tenantId: tid,
      employeeId: employees[2]!.id,
      email: "rahul@servicedial.in",
      empCode: "SD-003",
      fullName: "Rahul Verma",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:42 IST",
    },
    {
      id: `${tid}-usr-ananya`,
      tenantId: tid,
      employeeId: employees[3]!.id,
      email: "ananya@servicedial.in",
      empCode: "SD-004",
      fullName: "Ananya Iyer",
      passwordHashOrDemo: "demo1234",
      role: "PayrollAdmin",
      scope: "ALL",
      mfaEnabled: true,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 11:05 IST",
    },
    {
      id: `${tid}-usr-kabir`,
      tenantId: tid,
      employeeId: employees[4]!.id,
      email: "kabir@servicedial.in",
      empCode: "SD-005",
      fullName: "Kabir Nair",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "10 Dec 2026, 18:10 IST",
    },
    {
      id: `${tid}-usr-rohan`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      email: "rohan@servicedial.in",
      empCode: "SD-006",
      fullName: "Rohan Das",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 06:15 IST",
    },
    {
      id: `${tid}-usr-meera`,
      tenantId: tid,
      employeeId: employees[6]!.id,
      email: "meera@servicedial.in",
      empCode: "SD-007",
      fullName: "Meera Joshi",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "10 Dec 2026, 14:30 IST",
    },
    {
      id: `${tid}-usr-sana`,
      tenantId: tid,
      employeeId: employees[7]!.id,
      email: "sana@servicedial.in",
      empCode: "SD-008",
      fullName: "Sana Khan",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:28 IST",
    },
    {
      id: `${tid}-usr-delegate-ca`,
      tenantId: tid,
      employeeId: null,
      email: "ca@servicedial.in",
      empCode: null,
      fullName: "Saurabh Sen (CA Delegate)",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "ALL",
      accessMode: "OwnerDelegated",
      customPermissions: [
        "employees:view",
        "attendance:view",
        "payroll:view_own",
        "payroll:run",
        "payroll:export",
        "audit:view",
      ],
      delegatedByUserId: `${tid}-usr-owner`,
      delegationNote: "Partial access granted by Tenant Owner for statutory audit & ECR exports",
      delegationExpiresAt: "2027-03-31",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 16:40 IST",
    },
  ];

  // Verified Web & MobileGPS Punches (no biometric hardware dependency)
  slice.rawPunches = [
    {
      id: `${tid}-rp-1`,
      tenantId: tid,
      employeeId: employees[0]!.id,
      logType: "IN",
      deviceTimestampIst: "2026-12-11T09:22:10+05:30",
      serverReceivedAt: "2026-12-11T03:52:12Z",
      clockDriftSeconds: 2,
      source: "Web",
      quarantineReason: null,
    },
    {
      id: `${tid}-rp-3`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      logType: "IN",
      deviceTimestampIst: "2026-12-10T21:54:00+05:30",
      serverReceivedAt: "2026-12-10T16:24:01Z",
      clockDriftSeconds: 1,
      source: "MobileGPS",
      quarantineReason: null,
    },
    {
      id: `${tid}-rp-4`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      logType: "OUT",
      deviceTimestampIst: "2026-12-11T07:32:00+05:30",
      serverReceivedAt: "2026-12-11T02:02:02Z",
      clockDriftSeconds: 2,
      source: "MobileGPS",
      quarantineReason: null,
    },
  ];

  // Historical Dec 1-9 attendance so Monthly Register (1..31) renders live month-to-date grid
  const earlyDates = [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-07",
    "2026-12-08",
    "2026-12-09",
  ];
  const seededDecHistory = earlyDates.flatMap((dStr, dIdx) =>
    employees.map((emp, eIdx) => {
      const isHalf = (dIdx === 3 && eIdx === 2) || (dIdx === 6 && eIdx === 4);
      const isAbs = dIdx === 4 && eIdx === 7;
      return {
        id: `${tid}-att-hist-${dStr}-${eIdx}`,
        tenantId: tid,
        employeeId: emp.id,
        attendanceDate: dStr,
        shiftId: emp.shiftId,
        firstIn: isAbs ? null : "09:26",
        lastOut: isAbs ? null : isHalf ? "13:45" : "18:35",
        workedMinutes: isAbs ? 0 : isHalf ? 259 : 549,
        overtimeMinutes: 0,
        isLate: false,
        lateByMinutes: 0,
        isEarlyExit: false,
        status: (isAbs ? "Absent" : isHalf ? "HalfDay" : "Present") as
          "Present" | "HalfDay" | "Absent",
        source: "Manual" as const,
      };
    }),
  );

  slice.attendance = [
    {
      id: `${tid}-att-1`,
      tenantId: tid,
      employeeId: employees[0]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:22",
      lastOut: null,
      workedMinutes: 308,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "Web",
    },
    {
      id: `${tid}-att-2`,
      tenantId: tid,
      employeeId: employees[1]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:18",
      lastOut: null,
      workedMinutes: 312,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
    },
    {
      id: `${tid}-att-3`,
      tenantId: tid,
      employeeId: employees[2]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:56",
      lastOut: null,
      workedMinutes: 274,
      overtimeMinutes: 0,
      isLate: true,
      lateByMinutes: 26,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
      note: "Arrived 26m after 09:30 shift start (15m grace)",
    },
    {
      id: `${tid}-att-4`,
      tenantId: tid,
      employeeId: employees[3]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:25",
      lastOut: null,
      workedMinutes: 305,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "Web",
    },
    {
      id: `${tid}-att-5`,
      tenantId: tid,
      employeeId: employees[4]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:29",
      lastOut: null,
      workedMinutes: 301,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
    },
    {
      id: `${tid}-att-6`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      attendanceDate: "2026-12-10",
      shiftId: shNight,
      firstIn: "21:54",
      lastOut: "07:32 (+1d)",
      workedMinutes: 578,
      overtimeMinutes: 90,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
      note: "Overnight shift attributed to start date 10 Dec",
    },
    {
      id: `${tid}-att-7`,
      tenantId: tid,
      employeeId: employees[6]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: null,
      lastOut: null,
      workedMinutes: 0,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "OnLeave",
      source: "LeaveSync",
    },
    {
      id: `${tid}-att-8`,
      tenantId: tid,
      employeeId: employees[7]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shDay,
      firstIn: "09:28",
      lastOut: null,
      workedMinutes: 302,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
    },
    ...seededDecHistory,
  ];

  slice.overtime = [
    {
      id: `${tid}-ot-1`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      attendanceDate: "2026-12-10",
      shiftStandardHours: 8,
      workedHours: 9.6,
      eligibleOtHours: 1.5,
      dayType: "Regular",
      multiplier: 1.0,
      hourlyBaseRate: 118,
      estimatedAmount: 177,
      status: "Pending",
      payrollRunId: null,
    },
    {
      id: `${tid}-ot-2`,
      tenantId: tid,
      employeeId: employees[5]!.id,
      attendanceDate: "2026-12-06",
      shiftStandardHours: 8,
      workedHours: 12,
      eligibleOtHours: 4.0,
      dayType: "WeeklyOff",
      multiplier: 2.0,
      hourlyBaseRate: 118,
      estimatedAmount: 944,
      status: "Approved",
      payrollRunId: null,
    },
  ];

  // Leave allocations & ledger (demonstrating CF expiring 31 Mar 2027!)
  const ltEl = slice.leaveTypes[0]!.id;
  const ltCl = slice.leaveTypes[1]!.id;
  const ltSl = slice.leaveTypes[2]!.id;
  const ltLwp = slice.leaveTypes[3]!.id;

  employees.forEach((emp, idx) => {
    const cfDays = idx === 0 ? 4.0 : idx === 6 ? 3.5 : 0;
    slice.leaveAllocations.push(
      {
        id: `${tid}-la-${emp.code}-el`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltEl,
        periodStart: "2026-04-01",
        periodEnd: "2027-03-31",
        newAllocated: 12,
        carryForwarded: cfDays,
        cfExpiryDate: cfDays > 0 ? "2027-03-31" : null,
      },
      {
        id: `${tid}-la-${emp.code}-cl`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltCl,
        periodStart: "2026-04-01",
        periodEnd: "2027-03-31",
        newAllocated: 9,
        carryForwarded: 0,
        cfExpiryDate: null,
      },
      {
        id: `${tid}-la-${emp.code}-sl`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltSl,
        periodStart: "2026-04-01",
        periodEnd: "2027-03-31",
        newAllocated: 10,
        carryForwarded: 0,
        cfExpiryDate: null,
      },
    );
    if (cfDays > 0) {
      slice.leaveLedger.push({
        id: `${tid}-ll-${emp.code}-cf`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltEl,
        txDate: "2026-04-01",
        txType: "CarryForward",
        bucket: "CF",
        deltaDays: cfDays,
        referenceId: `LA-${emp.code}`,
        note: `Carry-forward from FY25-26 (expires 31 Mar 2027)`,
      });
    }
    slice.leaveLedger.push(
      {
        id: `${tid}-ll-${emp.code}-el`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltEl,
        txDate: "2026-04-01",
        txType: "Allocation",
        bucket: "New",
        deltaDays: 12,
        referenceId: `LA-${emp.code}`,
        note: "FY26-27 Earned Leave accrual to Dec",
      },
      {
        id: `${tid}-ll-${emp.code}-cl`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltCl,
        txDate: "2026-04-01",
        txType: "Allocation",
        bucket: "New",
        deltaDays: 9,
        referenceId: `LA-${emp.code}`,
        note: "FY26-27 Casual Leave quota",
      },
      {
        id: `${tid}-ll-${emp.code}-sl`,
        tenantId: tid,
        employeeId: emp.id,
        leaveTypeId: ltSl,
        txDate: "2026-04-01",
        txType: "Allocation",
        bucket: "New",
        deltaDays: 10,
        referenceId: `LA-${emp.code}`,
        note: "FY26-27 Sick Leave quota",
      },
    );
  });

  // 1 approved LWP ledger record for Rahul Verma (0.5 day) & 3 pending leave applications
  slice.leaveLedger.push({
    id: `${tid}-ll-rahul-lwp`,
    tenantId: tid,
    employeeId: employees[2]!.id,
    leaveTypeId: ltLwp,
    txDate: "2026-12-03",
    txType: "Consumption",
    bucket: "New",
    deltaDays: -1.0,
    referenceId: "LR-1042",
    note: "Approved 1 day LWP (Deducted in Dec payroll)",
  });

  slice.leaveApplications = [
    {
      id: "LR-1048",
      tenantId: tid,
      employeeId: employees[6]!.id, // Meera
      leaveTypeId: ltEl,
      fromDate: "2026-12-11",
      toDate: "2026-12-14",
      isHalfDay: false,
      halfDayDate: null,
      calendarDays: 4,
      excludedHolidays: 1, // Dec 13 Sunday excluded
      sandwichApplied: false,
      netLeaveDays: 3,
      cfSplitDays: 3,
      newSplitDays: 0,
      reason: "Family function in Pune",
      status: "Pending",
      conflictWarning: null,
      createdAt: "2026-12-10",
    },
    {
      id: "LR-1047",
      tenantId: tid,
      employeeId: employees[2]!.id, // Rahul
      leaveTypeId: ltCl,
      fromDate: "2026-12-12",
      toDate: "2026-12-14",
      isHalfDay: false,
      halfDayDate: null,
      calendarDays: 3,
      excludedHolidays: 0,
      sandwichApplied: true, // Sunday sandwiched under CL!
      netLeaveDays: 3,
      cfSplitDays: 0,
      newSplitDays: 3,
      reason: "Personal travel (Sandwich rule includes Sunday)",
      status: "Pending",
      conflictWarning: "Sandwich rule included 13 Dec Weekly Off",
      createdAt: "2026-12-10",
    },
    {
      id: "LR-1046",
      tenantId: tid,
      employeeId: employees[7]!.id, // Sana
      leaveTypeId: ltSl,
      fromDate: "2026-12-18",
      toDate: "2026-12-18",
      isHalfDay: true,
      halfDayDate: "2026-12-18",
      calendarDays: 1,
      excludedHolidays: 0,
      sandwichApplied: false,
      netLeaveDays: 0.5,
      cfSplitDays: 0,
      newSplitDays: 0.5,
      reason: "Dental appointment (Afternoon)",
      status: "Pending",
      conflictWarning: null,
      createdAt: "2026-12-11",
    },
  ];

  slice.taxDeclarations = [
    {
      id: `${tid}-td-ananya`,
      tenantId: tid,
      employeeId: employees[3]!.id,
      financialYear: "2026-27",
      regime: "Old",
      annualRentPaid: 420000,
      isMetroCity: true,
      landlordPan: "LMNOP5678Q",
      section80C: 150000,
      section80D: 50000,
      proofStatus: "Submitted",
    },
  ];

  // Build Locked November 2026 run + Active Draft December 2026 run
  const deptById = new Map(slice.departments.map((d) => [d.id, d.name]));
  const novPayslips = employees.map((emp) =>
    computeEmployeePayslip({
      payrollRunId: `${tid}-run-2026-11`,
      monthKey: "2026-11",
      periodEnd: "2026-11-30",
      cycleDays: 30,
      employee: emp,
      departmentName: deptById.get(emp.departmentId) ?? "General",
      lwpDays: emp.code === "SD-003" ? 1 : 0,
      absentDays: 0,
      overtimePay: 0,
      variables: [],
      structureComponents: slice.salaryComponents.filter((c) =>
        slice.salaryStructures
          .find((s) => s.id === emp.salaryStructureId)
          ?.componentIds.includes(c.id),
      ),
      declaration: slice.taxDeclarations.find((t) => t.employeeId === emp.id),
      ytdTaxPaidBefore: 0,
    }),
  );

  const decPayslips = employees.map((emp) =>
    computeEmployeePayslip({
      payrollRunId: `${tid}-run-2026-12`,
      monthKey: "2026-12",
      periodEnd: "2026-12-31",
      cycleDays: 31,
      employee: emp,
      departmentName: deptById.get(emp.departmentId) ?? "General",
      lwpDays: emp.code === "SD-003" ? 1 : 0,
      absentDays: 0,
      overtimePay: emp.code === "SD-006" ? 944 : 0,
      variables: [],
      structureComponents: slice.salaryComponents.filter((c) =>
        slice.salaryStructures
          .find((s) => s.id === emp.salaryStructureId)
          ?.componentIds.includes(c.id),
      ),
      declaration: slice.taxDeclarations.find((t) => t.employeeId === emp.id),
      ytdTaxPaidBefore: novPayslips.find((p) => p.employeeId === emp.id)?.monthlyTds ?? 0,
    }),
  );

  slice.payrollRuns = [
    {
      id: `${tid}-run-2026-11`,
      tenantId: tid,
      monthKey: "2026-11",
      label: "November 2026",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      step: 4,
      status: "Locked",
      lockedAt: "30 Nov 2026, 18:10 IST",
      lockedByName: "Ananya Iyer",
      variables: [],
      payslips: novPayslips,
    },
    {
      id: `${tid}-run-2026-12`,
      tenantId: tid,
      monthKey: "2026-12",
      label: "December 2026",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      step: 2,
      status: "Draft",
      lockedAt: null,
      lockedByName: null,
      variables: [
        {
          id: `${tid}-var-ot`,
          employeeId: employees[5]!.id,
          componentName: "Approved Weekly-Off OT (4 hrs @ 2.0x)",
          kind: "Overtime",
          amount: 944,
          deductFullTaxThisMonth: false,
          note: "Synced from Attendance OT Ledger",
        },
      ],
      payslips: decPayslips,
    },
  ];

  slice.auditLogs = [
    {
      id: `${tid}-aud-1`,
      tenantId: tid,
      timestamp: "11 Dec 2026, 11:05 IST",
      actorUserId: `${tid}-usr-ananya`,
      actorName: "Ananya Iyer",
      actorRole: "PayrollAdmin",
      module: "Payroll",
      action: "COMPUTE_PAYROLL_PREVIEW",
      target: "December 2026 (8 active employees)",
      ipAddress: "49.37.184.22",
      beforeJson: { status: "Draft" },
      afterJson: { step: 2, totalEmployees: 8 },
    },
    {
      id: `${tid}-aud-2`,
      tenantId: tid,
      timestamp: "10 Dec 2026, 18:15 IST",
      actorUserId: `${tid}-usr-priya`,
      actorName: "Priya Menon",
      actorRole: "HRAdmin",
      module: "Employees",
      action: "PROVISION_EMPLOYEE_AND_USER",
      target: "Sana Khan (SD-008 · Role: Employee)",
      ipAddress: "49.37.184.22",
      beforeJson: null,
      afterJson: { empCode: "SD-008", email: "sana@servicedial.in", accountCreated: true },
    },
    {
      id: `${tid}-aud-3`,
      tenantId: tid,
      timestamp: "30 Nov 2026, 18:10 IST",
      actorUserId: `${tid}-usr-ananya`,
      actorName: "Ananya Iyer",
      actorRole: "PayrollAdmin",
      module: "Payroll",
      action: "LOCK_PAYROLL",
      target: "November 2026 Payroll Snapshot",
      ipAddress: "49.37.184.22",
      beforeJson: { status: "Computed" },
      afterJson: { status: "Locked", slipsFrozen: 8 },
    },
  ];

  return slice;
}

function buildTenantTwo(): TenantDatabaseSlice {
  const tid = "tenant-hr-wb";
  const slice = buildNewCompanySlice({
    company: {
      id: tid,
      legalName: "Hooghly Retail Mart LLP",
      tradeName: "Hooghly Mart",
      state: "West Bengal",
      pan: "AAHFH4412K",
      tan: "CALH09221A",
      epfCode: "WB/CAL/0099110/000",
      esicCode: "41000991100000102",
      ptNumber: "19419911000",
      timezone: "Asia/Kolkata",
      fyStartMonth: 4,
      seatLimit: 100,
      status: "Active",
      planPePmRate: 35,
      createdAt: "2026-01-10",
    },
    hqName: "Salt Lake City Centre Store",
    hqCity: "Kolkata",
    hqLat: 22.5891,
    hqLon: 88.4092,
    ownerName: "Subhajit Roy",
    ownerEmail: "subhajit@hooghlymart.in",
    ownerPassword: "demo1234",
  });

  const locId = slice.locations[0]!.id;
  const deptId = slice.departments[1]!.id;
  const shId = slice.shifts[0]!.id;
  const strId = slice.salaryStructures[0]!.id;

  const retailStaff: EmployeeRecord[] = [
    {
      id: `${tid}-emp-1`,
      tenantId: tid,
      userId: `${tid}-usr-ritu`,
      code: "HM-001",
      name: "Ritu Sen",
      email: "ritu@hooghlymart.in",
      mobile: "+919831001101",
      designation: "Store Supervisor",
      departmentId: deptId,
      locationId: locId,
      employmentType: "Permanent",
      status: "Active",
      dateOfJoining: "2024-04-01",
      confirmationDate: "2024-10-01",
      relievingDate: null,
      reportsToId: null,
      pan: "JKLMN1234P",
      bankAccount: "339001122334",
      bankIfsc: "SBIN0001920",
      uan: "101500991101",
      esicNumber: "4108877101",
      capEpfAt15k: true,
      shiftId: shId,
      holidayCalendarOverrideId: null,
      salaryStructureId: strId,
      monthlyCtc: 28000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
    {
      id: `${tid}-emp-2`,
      tenantId: tid,
      userId: `${tid}-usr-sourav`,
      code: "HM-002",
      name: "Sourav Mondal",
      email: "sourav@hooghlymart.in",
      mobile: "+919831001102",
      designation: "Cashier",
      departmentId: deptId,
      locationId: locId,
      employmentType: "FixedTerm",
      status: "Active",
      dateOfJoining: "2025-10-01",
      confirmationDate: null,
      relievingDate: null,
      reportsToId: `${tid}-emp-1`,
      pan: "KLMNO2345Q",
      bankAccount: "339001122999",
      bankIfsc: "HDFC0000221",
      uan: "101500991102",
      esicNumber: "4108877102",
      capEpfAt15k: true,
      shiftId: shId,
      holidayCalendarOverrideId: null,
      salaryStructureId: strId,
      monthlyCtc: 16500,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      kycStatus: "Verified",
      kycDocuments: [],
    },
  ];

  slice.employees = retailStaff;
  slice.users.push(
    {
      id: `${tid}-usr-ritu`,
      tenantId: tid,
      employeeId: retailStaff[0]!.id,
      email: "ritu@hooghlymart.in",
      empCode: "HM-001",
      fullName: "Ritu Sen",
      passwordHashOrDemo: "demo1234",
      role: "DeptManager",
      scope: "DEPARTMENT_TREE",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:45 IST",
    },
    {
      id: `${tid}-usr-sourav`,
      tenantId: tid,
      employeeId: retailStaff[1]!.id,
      email: "sourav@hooghlymart.in",
      empCode: "HM-002",
      fullName: "Sourav Mondal",
      passwordHashOrDemo: "demo1234",
      role: "Employee",
      scope: "SELF",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      lastLoginAt: "11 Dec 2026, 09:50 IST",
    },
  );
  slice.attendance = [
    {
      id: `${tid}-att-1`,
      tenantId: tid,
      employeeId: retailStaff[0]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shId,
      firstIn: "09:24",
      lastOut: null,
      workedMinutes: 306,
      overtimeMinutes: 0,
      isLate: false,
      lateByMinutes: 0,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
    },
    {
      id: `${tid}-att-2`,
      tenantId: tid,
      employeeId: retailStaff[1]!.id,
      attendanceDate: "2026-12-11",
      shiftId: shId,
      firstIn: "09:48",
      lastOut: null,
      workedMinutes: 282,
      overtimeMinutes: 0,
      isLate: true,
      lateByMinutes: 18,
      isEarlyExit: false,
      status: "Present",
      source: "MobileGPS",
    },
  ];

  const decSlips = retailStaff.map((emp) =>
    computeEmployeePayslip({
      payrollRunId: `${tid}-run-2026-12`,
      monthKey: "2026-12",
      periodEnd: "2026-12-31",
      cycleDays: 31,
      employee: emp,
      departmentName: "Operations",
      lwpDays: 0,
      absentDays: 0,
      overtimePay: 0,
      variables: [],
      structureComponents: slice.salaryComponents,
    }),
  );
  slice.payrollRuns[0]!.payslips = decSlips;

  return slice;
}

export function defaultPlatformOwners(): PlatformOwnerUser[] {
  return [
    {
      id: "plat-owner-1",
      email: "platform@servicedial.in",
      fullName: "Chanchal Bag (Platform Owner)",
      passwordHashOrDemo: "demo1234",
      role: "PlatformOwner",
      mfaEnabled: false,
      isActive: true,
      tokenVersion: 1,
      createdByUserId: null,
      createdAt: "2025-04-01",
      lastLoginAt: "12 Dec 2026, 09:00 IST",
    },
  ];
}

export function defaultPlatformAuditLogs(): PlatformAuditLogEntry[] {
  return [
    {
      id: "plat-aud-1",
      timestamp: "12 Dec 2026, 09:05 IST",
      actorUserId: "plat-owner-1",
      actorName: "Chanchal Bag (Platform Owner)",
      action: "PROVISION_TENANT",
      target: "Hooghly Mart (tenant-hr-wb)",
      details: "Activated workspace · 100 seats · ₹35 PEPM",
    },
    {
      id: "plat-aud-2",
      timestamp: "11 Dec 2026, 18:15 IST",
      actorUserId: "plat-owner-1",
      actorName: "Chanchal Bag (Platform Owner)",
      action: "PLATFORM_HEALTH_CHECK",
      target: "All Tenants (2 Active)",
      details: "Verified multi-tenant RLS & statutory rule parity",
    },
  ];
}

export function createInitialSeedDatabase(): RootMockDatabase {
  const t1 = buildTenantOne();
  const t2 = buildTenantTwo();
  return {
    version: 2,
    platformOwners: defaultPlatformOwners(),
    platformAuditLogs: defaultPlatformAuditLogs(),
    tenants: {
      [t1.company.id]: t1,
      [t2.company.id]: t2,
    },
  };
}

export function loadDatabase(): RootMockDatabase {
  if (typeof window === "undefined") {
    return createInitialSeedDatabase();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<RootMockDatabase>;
    if (!parsed || !parsed.tenants || (parsed.version !== 1 && parsed.version !== 2)) {
      const seed = createInitialSeedDatabase();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    if (parsed.version === 1 || !parsed.platformOwners) {
      const migratedTenants: Record<string, TenantDatabaseSlice> = {};
      for (const [tid, slice] of Object.entries(parsed.tenants)) {
        migratedTenants[tid] = {
          ...slice,
          company: {
            ...slice.company,
            status: slice.company.status ?? "Active",
            planPePmRate: slice.company.planPePmRate ?? 29,
          },
        };
      }
      const upgraded: RootMockDatabase = {
        version: 2,
        platformOwners: defaultPlatformOwners(),
        platformAuditLogs: defaultPlatformAuditLogs(),
        tenants: migratedTenants,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(upgraded));
      return upgraded;
    }
    return parsed as RootMockDatabase;
  } catch {
    return createInitialSeedDatabase();
  }
}

export function saveDatabase(db: RootMockDatabase): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}
