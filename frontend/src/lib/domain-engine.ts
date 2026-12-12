import type {
  DepartmentNode,
  EmployeeRecord,
  HolidayCalendar,
  HolidayAssignment,
  LeaveAllocationRecord,
  LeaveLedgerEntry,
  LeaveTypeConfig,
  PayrollVariableItem,
  PayslipSnapshot,
  PermissionKey,
  RoleDefinition,
  RoleKey,
  SalaryComponentDef,
  TaxDeclarationRecord,
  TenantDatabaseSlice,
  UserAccount,
} from "@/types/hrms";

export function formatINR(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatDateIN(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function maskPan(pan: string): string {
  if (pan.length < 10) return pan;
  return `${pan.slice(0, 5)}****${pan.slice(9)}`;
}

export function maskBankAccount(acct: string): string {
  if (acct.length <= 4) return acct;
  return `${"*".repeat(Math.max(4, acct.length - 4))}${acct.slice(-4)}`;
}

export function nowIstTimestamp(): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(new Date()) + " IST"
  );
}

/** Haversine distance in meters between two WGS84 coordinates. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/** Detect ancestor cycle when assigning a parent department. */
export function hasDepartmentCycle(
  departments: DepartmentNode[],
  deptId: string,
  candidateParentId: string | null,
): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === deptId) return true;
  const byId = new Map(departments.map((d) => [d.id, d]));
  const visited = new Set<string>([deptId]);
  let cursor: string | null = candidateParentId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return false;
}

/** Detect reporting manager hierarchy cycle. */
export function hasReportingCycle(
  employees: EmployeeRecord[],
  empId: string,
  candidateManagerId: string | null,
): boolean {
  if (!candidateManagerId) return false;
  if (candidateManagerId === empId) return true;
  const byId = new Map(employees.map((e) => [e.id, e]));
  const visited = new Set<string>([empId]);
  let cursor: string | null = candidateManagerId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = byId.get(cursor)?.reportsToId ?? null;
  }
  return false;
}

/** Resolve active holiday calendar using Employee -> Location -> Department -> Company precedence. */
export function resolveHolidayCalendarForEmployee(
  employee: EmployeeRecord,
  calendars: HolidayCalendar[],
  assignments: HolidayAssignment[],
  asOfDate: string,
): { calendar: HolidayCalendar | null; sourceTier: string } {
  const activeOnDate = assignments.filter(
    (a) => a.effectiveFrom <= asOfDate && (a.effectiveTo === null || a.effectiveTo >= asOfDate),
  );

  const byTier: Array<{
    tier: string;
    match: HolidayAssignment | undefined;
  }> = [
    {
      tier: "Employee Override",
      match: employee.holidayCalendarOverrideId
        ? {
            id: "direct",
            tenantId: employee.tenantId,
            calendarId: employee.holidayCalendarOverrideId,
            targetType: "Employee",
            targetId: employee.id,
            targetLabel: employee.name,
            effectiveFrom: employee.dateOfJoining,
            effectiveTo: null,
          }
        : activeOnDate.find((a) => a.targetType === "Employee" && a.targetId === employee.id),
    },
    {
      tier: "Location Branch",
      match: activeOnDate.find(
        (a) => a.targetType === "Location" && a.targetId === employee.locationId,
      ),
    },
    {
      tier: "Department",
      match: activeOnDate.find(
        (a) => a.targetType === "Department" && a.targetId === employee.departmentId,
      ),
    },
    {
      tier: "Company Default",
      match: activeOnDate.find((a) => a.targetType === "Company"),
    },
  ];

  for (const item of byTier) {
    if (item.match) {
      const cal = calendars.find((c) => c.id === item.match?.calendarId) ?? null;
      if (cal) return { calendar: cal, sourceTier: item.tier };
    }
  }
  return { calendar: calendars[0] ?? null, sourceTier: "Default" };
}

/** Validate shift duration & buffers against 24-hour circular shift overlap rule (< 1440 min). */
export function evaluateShiftWindow(
  startTime: string,
  endTime: string,
  beforeMin: number,
  afterMin: number,
): {
  isOvernight: boolean;
  coreMinutes: number;
  totalWindowMinutes: number;
  isValid: boolean;
  error: string | null;
} {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (
    sh === undefined ||
    sm === undefined ||
    eh === undefined ||
    em === undefined ||
    Number.isNaN(sh + sm + eh + em)
  ) {
    return {
      isOvernight: false,
      coreMinutes: 0,
      totalWindowMinutes: 0,
      isValid: false,
      error: "Invalid shift time format.",
    };
  }
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin === endMin) {
    return {
      isOvernight: false,
      coreMinutes: 0,
      totalWindowMinutes: 0,
      isValid: false,
      error: "Shift start and end times cannot be identical.",
    };
  }
  const isOvernight = startMin > endMin;
  const coreMinutes = isOvernight ? 1440 - startMin + endMin : endMin - startMin;
  const totalWindowMinutes = coreMinutes + beforeMin + afterMin;
  if (totalWindowMinutes >= 1440) {
    return {
      isOvernight,
      coreMinutes,
      totalWindowMinutes,
      isValid: false,
      error: `Shift core (${coreMinutes}m) + buffers (${beforeMin + afterMin}m) = ${totalWindowMinutes}m, which reaches >= 1440m circular shift limit.`,
    };
  }
  return {
    isOvernight,
    coreMinutes,
    totalWindowMinutes,
    isValid: true,
    error: null,
  };
}

export function getLeaveBalancesForEmployee(
  employeeId: string,
  leaveTypes: LeaveTypeConfig[],
  allocations: LeaveAllocationRecord[],
  ledger: LeaveLedgerEntry[],
): Array<{
  leaveType: LeaveTypeConfig;
  cfAvailable: number;
  newAvailable: number;
  totalAvailable: number;
  cfExpiryDate: string | null;
}> {
  return leaveTypes.map((lt) => {
    const entries = ledger.filter((e) => e.employeeId === employeeId && e.leaveTypeId === lt.id);
    const cfAvailable = Math.max(
      0,
      entries.filter((e) => e.bucket === "CF").reduce((acc, e) => acc + e.deltaDays, 0),
    );
    const newRaw = entries
      .filter((e) => e.bucket === "New")
      .reduce((acc, e) => acc + e.deltaDays, 0);
    const newAvailable = lt.allowNegative || lt.isLwp ? newRaw : Math.max(0, newRaw);
    const alloc = allocations.find((a) => a.employeeId === employeeId && a.leaveTypeId === lt.id);
    return {
      leaveType: lt,
      cfAvailable: Number(cfAvailable.toFixed(2)),
      newAvailable: Number(newAvailable.toFixed(2)),
      totalAvailable: Number((cfAvailable + newAvailable).toFixed(2)),
      cfExpiryDate: alloc?.cfExpiryDate ?? null,
    };
  });
}

export function calculateLeavePreview(params: {
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  halfDayDate: string | null;
  leaveType: LeaveTypeConfig;
  calendar: HolidayCalendar | null;
  cfBalance: number;
  cfExpiryDate: string | null;
}): {
  calendarDays: number;
  excludedHolidays: number;
  sandwichApplied: boolean;
  netLeaveDays: number;
  cfSplitDays: number;
  newSplitDays: number;
  error: string | null;
} {
  const start = new Date(`${params.fromDate}T00:00:00`);
  const end = new Date(`${params.toDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return {
      calendarDays: 0,
      excludedHolidays: 0,
      sandwichApplied: false,
      netLeaveDays: 0,
      cfSplitDays: 0,
      newSplitDays: 0,
      error: "To date must be on or after From date.",
    };
  }

  const holidayMap = new Map((params.calendar?.entries ?? []).map((e) => [e.date, e]));

  let calendarDays = 0;
  let excludedHolidays = 0;
  let daysBeforeOrOnCfExpiry = 0;

  const cursor = new Date(start);
  while (cursor <= end) {
    const iso = cursor.toISOString().slice(0, 10);
    calendarDays += 1;
    const holiday = holidayMap.get(iso);
    const dayWeight =
      holiday && !params.leaveType.includeHolidaysSandwich ? (holiday.isHalfDay ? 0.5 : 0) : 1;
    if (holiday && !params.leaveType.includeHolidaysSandwich) {
      excludedHolidays += holiday.isHalfDay ? 0.5 : 1;
    }
    if (dayWeight > 0 && params.cfExpiryDate && iso <= params.cfExpiryDate) {
      daysBeforeOrOnCfExpiry += dayWeight;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  let netLeaveDays = calendarDays - excludedHolidays;
  if (params.isHalfDay) {
    const targetHalfDate = params.fromDate === params.toDate ? params.fromDate : params.halfDayDate;
    if (!targetHalfDate || targetHalfDate < params.fromDate || targetHalfDate > params.toDate) {
      return {
        calendarDays,
        excludedHolidays,
        sandwichApplied: params.leaveType.includeHolidaysSandwich,
        netLeaveDays: 0,
        cfSplitDays: 0,
        newSplitDays: 0,
        error: "Half-day date must fall within the selected range.",
      };
    }
    const halfHoliday = holidayMap.get(targetHalfDate);
    if (halfHoliday && !halfHoliday.isHalfDay && !params.leaveType.includeHolidaysSandwich) {
      return {
        calendarDays,
        excludedHolidays,
        sandwichApplied: false,
        netLeaveDays: 0,
        cfSplitDays: 0,
        newSplitDays: 0,
        error: "Half-day date cannot be on a full holiday.",
      };
    }
    netLeaveDays = Math.max(0, netLeaveDays - 0.5);
    if (params.cfExpiryDate && targetHalfDate <= params.cfExpiryDate) {
      daysBeforeOrOnCfExpiry = Math.max(0, daysBeforeOrOnCfExpiry - 0.5);
    }
  }

  if (netLeaveDays <= 0) {
    return {
      calendarDays,
      excludedHolidays,
      sandwichApplied: params.leaveType.includeHolidaysSandwich,
      netLeaveDays: 0,
      cfSplitDays: 0,
      newSplitDays: 0,
      error: "Selected dates contain only holidays/weekly-offs.",
    };
  }

  const cfSplitDays = Math.min(params.cfBalance, daysBeforeOrOnCfExpiry, netLeaveDays);
  const newSplitDays = Number((netLeaveDays - cfSplitDays).toFixed(2));

  return {
    calendarDays,
    excludedHolidays,
    sandwichApplied: params.leaveType.includeHolidaysSandwich,
    netLeaveDays: Number(netLeaveDays.toFixed(2)),
    cfSplitDays: Number(cfSplitDays.toFixed(2)),
    newSplitDays,
    error: null,
  };
}

/** West Bengal Professional Tax slabs (Date-Versioned: Oct 1, 2026 vs Legacy Pre-Oct 2026). */
export function computeWestBengalPt(monthlyGross: number, payrollPeriodEnd: string): number {
  if (monthlyGross <= 0) return 0;
  // Amended WB PT effective 2026-10-01
  if (payrollPeriodEnd >= "2026-10-01") {
    if (monthlyGross <= 20_000) return 0;
    if (monthlyGross <= 30_000) return 100;
    if (monthlyGross <= 50_000) return 140;
    if (monthlyGross <= 100_000) return 170;
    return 208;
  }
  // Legacy WB PT pre-Oct 2026 (kept for historical/arrear runs)
  if (monthlyGross <= 10_000) return 0;
  if (monthlyGross <= 15_000) return 110;
  if (monthlyGross <= 25_000) return 130;
  if (monthlyGross <= 40_000) return 150;
  return 200;
}

/** FY 2026-27 New Tax Regime (Std Deduction 75k, Sec 87A rebate up to 60k -> zero <=12.75L + Marginal Relief + 4% Cess). */
export function computeAnnualNewRegimeTax(annualGrossTaxable: number): number {
  const taxable = Math.max(0, annualGrossTaxable - 75_000);
  if (taxable <= 400_000) return 0;

  let slabTax = 0;
  const slabs: Array<[number, number, number]> = [
    [400_000, 800_000, 0.05],
    [800_000, 1_200_000, 0.1],
    [1_200_000, 1_600_000, 0.15],
    [1_600_000, 2_000_000, 0.2],
    [2_000_000, 2_400_000, 0.25],
    [2_400_000, Infinity, 0.3],
  ];
  for (const [low, high, rate] of slabs) {
    if (taxable > low) {
      slabTax += (Math.min(taxable, high) - low) * rate;
    }
  }

  // Sec 87A Rebate up to 60,000 when taxable <= 12,00,000
  if (taxable <= 1_200_000) {
    slabTax = Math.max(0, slabTax - 60_000);
  } else {
    // Marginal relief just above 12L threshold
    const excessOver12L = taxable - 1_200_000;
    if (slabTax > excessOver12L) {
      slabTax = excessOver12L;
    }
  }

  return Math.round(slabTax * 1.04); // + 4% Health & Education Cess
}

/** Old Regime annual tax estimator (Std Deduction 50k + Declared/Verified Exemptions + 4% Cess). */
export function computeAnnualOldRegimeTax(
  annualGrossTaxable: number,
  declaration: TaxDeclarationRecord | undefined,
  annualBasic: number,
  annualHra: number,
): number {
  let exemptions = 50_000;
  if (declaration) {
    const hraExempt =
      declaration.annualRentPaid > 0
        ? Math.max(
            0,
            Math.min(
              annualHra,
              declaration.annualRentPaid - 0.1 * annualBasic,
              (declaration.isMetroCity ? 0.5 : 0.4) * annualBasic,
            ),
          )
        : 0;
    exemptions +=
      hraExempt +
      Math.min(150_000, declaration.section80C) +
      Math.min(75_000, declaration.section80D);
  }
  const taxable = Math.max(0, annualGrossTaxable - exemptions);
  if (taxable <= 500_000) return 0; // Sec 87A old regime threshold

  let slabTax = 0;
  if (taxable > 250_000) slabTax += (Math.min(taxable, 500_000) - 250_000) * 0.05;
  if (taxable > 500_000) slabTax += (Math.min(taxable, 1_000_000) - 500_000) * 0.2;
  if (taxable > 1_000_000) slabTax += (taxable - 1_000_000) * 0.3;
  return Math.round(slabTax * 1.04);
}

/** Build deterministic preview payslip obeying Code on Wages 50% Rule, WB PT Oct 2026, EPF/ESIC, LWF, and Monthly TDS Smoothing. */
export function computeEmployeePayslip(params: {
  payrollRunId: string;
  monthKey: string; // YYYY-MM
  periodEnd: string;
  cycleDays: number;
  employee: EmployeeRecord;
  departmentName: string;
  lwpDays: number;
  absentDays: number;
  overtimePay: number;
  variables: PayrollVariableItem[];
  structureComponents: SalaryComponentDef[];
  declaration?: TaxDeclarationRecord;
  ytdTaxPaidBefore?: number;
}): PayslipSnapshot {
  const emp = params.employee;
  const paidDays = Math.max(0, params.cycleDays - params.lwpDays - params.absentDays);
  const prorationFactor = params.cycleDays > 0 ? paidDays / params.cycleDays : 0;

  // Determine structure split (default 50/20/30 unless employee is configured below 50% to test Code on Wages alert)
  const basicRatio =
    params.structureComponents.find((c) => c.code === "BASIC")?.formula === "ctc * 0.38"
      ? 0.38
      : 0.5;
  const hraRatio = 0.2;

  const basicBase = Math.round(emp.monthlyCtc * basicRatio);
  const hraBase = Math.round(emp.monthlyCtc * hraRatio);
  const specialBase = Math.max(0, emp.monthlyCtc - basicBase - hraBase);

  const basicEarned = Math.round(basicBase * prorationFactor);
  const hraEarned = Math.round(hraBase * prorationFactor);
  const specialEarned = Math.round(specialBase * prorationFactor);

  const positiveVarEarnings = params.variables
    .filter((v) => v.employeeId === emp.id && v.kind !== "LoanEmi" && v.amount > 0)
    .reduce((s, v) => s + v.amount, 0);
  const negativeArrear = params.variables
    .filter((v) => v.employeeId === emp.id && v.kind === "Arrear" && v.amount < 0)
    .reduce((s, v) => s + Math.abs(v.amount), 0);
  const loanOrAdvanceRecovery = params.variables
    .filter((v) => v.employeeId === emp.id && v.kind === "LoanEmi")
    .reduce((s, v) => s + Math.abs(v.amount), 0);

  const grossEarned = Math.max(
    0,
    basicEarned +
      hraEarned +
      specialEarned +
      Math.round(params.overtimePay) +
      Math.round(positiveVarEarnings) -
      Math.round(negativeArrear),
  );

  // Code on Wages Section 2(y) 50% Wage Rule Check
  const excludedAllowances = Math.max(0, grossEarned - basicEarned);
  const fiftyPercentCap = grossEarned * 0.5;
  const belowFiftyPercentRule = grossEarned > 0 && basicEarned < fiftyPercentCap;
  const statutoryWageBase = belowFiftyPercentRule
    ? Math.round(basicEarned + (excludedAllowances - fiftyPercentCap))
    : basicEarned;

  // EPF: 12% on capped ₹15,000 or full statutory wage base
  const epfEligibleWage = emp.capEpfAt15k ? Math.min(statutoryWageBase, 15_000) : statutoryWageBase;
  const epfEmployee =
    emp.employmentType === "Contract" && !emp.uan ? 0 : Math.round(epfEligibleWage * 0.12);
  const epfEmployerEps =
    epfEmployee > 0 ? Math.round(Math.min(epfEligibleWage, 15_000) * 0.0833) : 0;
  const epfEmployerEpf = Math.max(0, epfEmployee - epfEmployerEps);
  const epfEdliAdmin = epfEmployee > 0 ? Math.round(epfEligibleWage * 0.01) : 0; // 0.5% EDLI + 0.5% Admin

  // ESIC: Gross ceiling ₹21,000 -> 0.75% Emp + 3.25% Employer rounded UP
  const esicEligible = grossEarned > 0 && emp.monthlyCtc <= 21_000;
  const esicEmployee = esicEligible ? Math.ceil(grossEarned * 0.0075) : 0;
  const esicEmployer = esicEligible ? Math.ceil(grossEarned * 0.0325) : 0;

  // West Bengal PT
  const professionalTax = computeWestBengalPt(grossEarned, params.periodEnd);

  // WB LWF: Half-yearly June (06) and December (12)
  const monthNum = Number(params.monthKey.split("-")[1] ?? "1");
  const isLwfMonth = monthNum === 6 || monthNum === 12;
  const lwfEmployee = isLwfMonth ? 3 : 0;
  const lwfEmployer = isLwfMonth ? 30 : 0;

  // Remaining FY months (Apr=1 .. Mar=12 -> Apr=12, Dec=4, Mar=1)
  const remainingFyMonths = monthNum >= 4 ? 16 - monthNum : 4 - monthNum;
  const projectedAnnualGross =
    emp.prevEmployerTaxableIncome +
    grossEarned +
    emp.monthlyCtc * Math.max(0, remainingFyMonths - 1);
  const annualTaxProjected =
    emp.taxRegime === "Old"
      ? computeAnnualOldRegimeTax(
          projectedAnnualGross,
          params.declaration,
          basicBase * 12,
          hraBase * 12,
        )
      : computeAnnualNewRegimeTax(projectedAnnualGross);

  const ytdTaxPaidBefore = emp.prevEmployerTdsPaid + (params.ytdTaxPaidBefore ?? 0);
  const monthlyTds = Math.max(
    0,
    Math.round((annualTaxProjected - ytdTaxPaidBefore) / Math.max(1, remainingFyMonths)),
  );

  const totalDeductions =
    epfEmployee + esicEmployee + professionalTax + lwfEmployee + monthlyTds + loanOrAdvanceRecovery;
  const netPay = grossEarned - totalDeductions;

  return {
    id: `PS-${params.monthKey}-${emp.code}`,
    tenantId: emp.tenantId,
    payrollRunId: params.payrollRunId,
    employeeId: emp.id,
    employeeName: emp.name,
    empCode: emp.code,
    departmentName: params.departmentName,
    employmentType: emp.employmentType,
    cycleDays: params.cycleDays,
    eligibleDays: params.cycleDays,
    lwpDays: params.lwpDays,
    absentDays: params.absentDays,
    paidDays,
    monthlyCtc: emp.monthlyCtc,
    basicEarned,
    hraEarned,
    specialEarned,
    overtimePay: Math.round(params.overtimePay),
    variableEarnings: Math.round(positiveVarEarnings),
    grossEarned,
    statutoryWageBase,
    belowFiftyPercentRule,
    epfEmployee,
    epfEmployerEpf,
    epfEmployerEps,
    epfEdliAdmin,
    esicEmployee,
    esicEmployer,
    professionalTax,
    lwfEmployee,
    lwfEmployer,
    monthlyTds,
    loanOrAdvanceRecovery,
    totalDeductions,
    netPay,
    annualTaxProjected,
    ytdTaxPaidBefore,
    remainingFyMonths,
    withheld: false,
    taxRegime: emp.taxRegime,
  };
}

/** Gratuity Calculator under Code on Social Security (1-Yr FTE vs 5-Yr Permanent, 15/26 rule). */
export function computeGratuityEstimate(params: {
  employmentType: EmployeeRecord["employmentType"];
  dateOfJoining: string;
  relievingDate: string;
  monthlyCtc: number;
  basicRatio?: number;
}): {
  serviceYearsExact: number;
  roundedYears: number;
  eligible: boolean;
  reason: string;
  statutoryWageBase: number;
  gratuityAmount: number;
} {
  const doj = new Date(`${params.dateOfJoining}T00:00:00`);
  const rel = new Date(`${params.relievingDate}T00:00:00`);
  const days = Math.max(0, Math.round((rel.getTime() - doj.getTime()) / 86_400_000));
  const serviceYearsExact = Number((days / 365.25).toFixed(2));
  const fullYears = Math.floor(serviceYearsExact);
  const remainderMonths = (serviceYearsExact - fullYears) * 12;
  const roundedYears = remainderMonths > 6 ? fullYears + 1 : fullYears;

  const basic = params.monthlyCtc * (params.basicRatio ?? 0.5);
  const statutoryWageBase = Math.max(basic, params.monthlyCtc * 0.5); // 50% Wage Rule floor

  if (params.employmentType === "FixedTerm") {
    const eligible = serviceYearsExact >= 1.0;
    const gratuityAmount = eligible
      ? Math.min(2_000_000, Math.round((statutoryWageBase * 15 * serviceYearsExact) / 26))
      : 0;
    return {
      serviceYearsExact,
      roundedYears,
      eligible,
      reason: eligible
        ? "Eligible: Direct Fixed-Term Employee >= 1 year continuous service (Code on Social Security pro-rata rule)."
        : "Not eligible: Fixed-Term contract under 1 year.",
      statutoryWageBase: Math.round(statutoryWageBase),
      gratuityAmount,
    };
  }

  if (params.employmentType === "Contract") {
    return {
      serviceYearsExact,
      roundedYears,
      eligible: false,
      reason: "Contract / Agency worker excluded from direct employer gratuity.",
      statutoryWageBase: Math.round(statutoryWageBase),
      gratuityAmount: 0,
    };
  }

  const eligible = serviceYearsExact >= 4.65; // ~5 yrs (or 4y 240d threshold)
  const yearsForFormula = Math.max(5, roundedYears);
  const gratuityAmount = eligible
    ? Math.min(2_000_000, Math.round((statutoryWageBase * 15 * yearsForFormula) / 26))
    : 0;
  return {
    serviceYearsExact,
    roundedYears,
    eligible,
    reason: eligible
      ? `Eligible: Permanent employee >= 5 years (${roundedYears} completed years via 15/26 rule).`
      : `Not eligible: Permanent employee needs 5 years continuous service (current: ${serviceYearsExact} yrs).`,
    statutoryWageBase: Math.round(statutoryWageBase),
    gratuityAmount,
  };
}

export function roleHasPermission(
  roles: RoleDefinition[],
  roleKey: RoleKey,
  permission: PermissionKey,
): boolean {
  const role = roles.find((r) => r.role === roleKey);
  if (!role || !role.enabled) return false;
  return role.permissions.includes(permission);
}

/** Resolve effective permissions for either a standard role user or an Owner Partial-Access Delegate. */
export function userHasEffectivePermission(params: {
  roles: RoleDefinition[];
  roleKey: RoleKey;
  user?: {
    role: RoleKey;
    accessMode?: "RoleDefault" | "OwnerDelegated";
    customPermissions?: PermissionKey[];
    delegationExpiresAt?: string | null;
    isActive: boolean;
  } | null;
  viewRoleOverride?: RoleKey | null;
  isPlatformOwner?: boolean;
  permission: PermissionKey;
  todayIso?: string;
}): boolean {
  if (params.isPlatformOwner) {
    // PlatformOwner holds full permissions unless explicitly previewing a tenant role
    if (params.viewRoleOverride) {
      return roleHasPermission(params.roles, params.viewRoleOverride, params.permission);
    }
    return true;
  }

  // When TenantOwner simulates another role view, evaluate that simulated role matrix
  if (params.viewRoleOverride) {
    return roleHasPermission(params.roles, params.viewRoleOverride, params.permission);
  }

  const usr = params.user;
  if (usr) {
    if (!usr.isActive) return false;
    if (usr.accessMode === "OwnerDelegated") {
      const today = params.todayIso ?? new Date().toISOString().slice(0, 10);
      if (usr.delegationExpiresAt && usr.delegationExpiresAt < today) {
        return false;
      }
      return Boolean(usr.customPermissions?.includes(params.permission));
    }
  }

  return roleHasPermission(params.roles, params.roleKey, params.permission);
}

/**
 * Determine which Employee IDs the active user may view/manage based on role and scope.
 * - PlatformOwner or ALL-scoped Admin/Owner: all employees in the active company
 * - DEPARTMENT_TREE (DeptManager): own profile + managed dept sub-trees + reporting descendants
 * - DIRECT_REPORTS: own profile + direct reports
 * - SELF / Employee: strictly own employeeId
 */
export function getVisibleEmployeeIds(params: {
  snapshot?: TenantDatabaseSlice | null;
  currentUser: UserAccount | null;
  effectiveRole: RoleKey;
  isPlatformOwner: boolean;
}): Set<string> {
  const { snapshot, currentUser, effectiveRole, isPlatformOwner } = params;
  if (!snapshot) return new Set();

  if (isPlatformOwner) {
    return new Set(snapshot.employees.map((e) => e.id));
  }
  if (!currentUser) return new Set();

  const effectiveScope =
    currentUser.accessMode === "OwnerDelegated"
      ? currentUser.scope
      : effectiveRole === "Employee"
        ? "SELF"
        : currentUser.scope;

  if (effectiveScope === "ALL") {
    return new Set(snapshot.employees.map((e) => e.id));
  }

  const allowed = new Set<string>();
  const myEmpId = currentUser.employeeId;
  if (myEmpId) allowed.add(myEmpId);

  if (effectiveScope === "SELF") {
    return allowed;
  }

  if (effectiveScope === "DIRECT_REPORTS") {
    if (myEmpId) {
      for (const e of snapshot.employees) {
        if (e.reportsToId === myEmpId) allowed.add(e.id);
      }
    }
    return allowed;
  }

  // DEPARTMENT_TREE: traverse managed departments + recursive reporting chain
  const managedDepts = new Set<string>();
  for (const d of snapshot.departments) {
    if ((myEmpId && d.headEmployeeId === myEmpId) || d.approverUserIds.includes(currentUser.id)) {
      managedDepts.add(d.id);
    }
  }
  let expandedDept = true;
  while (expandedDept) {
    expandedDept = false;
    for (const d of snapshot.departments) {
      if (d.parentId && managedDepts.has(d.parentId) && !managedDepts.has(d.id)) {
        managedDepts.add(d.id);
        expandedDept = true;
      }
    }
  }

  for (const e of snapshot.employees) {
    if (managedDepts.has(e.departmentId)) {
      allowed.add(e.id);
    }
  }

  let expandedStaff = true;
  while (expandedStaff) {
    expandedStaff = false;
    for (const e of snapshot.employees) {
      if (e.reportsToId && allowed.has(e.reportsToId) && !allowed.has(e.id)) {
        allowed.add(e.id);
        expandedStaff = true;
      }
    }
  }

  return allowed;
}
