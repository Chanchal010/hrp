# ServiceDial HRMS — Living Frontend Architecture & Relational Working Spec (`WORKING_DOC.md`)

> **Purpose:** Exact module-by-module, screen-by-screen, component-by-component engineering specification for the ServiceDial HRMS frontend. Updated continuously alongside every implementation phase so frontend UX and backend API shapes stay 100% synchronized.

---

## 1. Frontend Engineering Architecture (Lightweight Production SPA)
* **Runtime Stack:** Vite 8 + React 19.2 + TypeScript 5.8 (`strict: true`) + `@tanstack/react-router` (client SPA mode, code-split routes) + `@tanstack/react-query` v5 + `react-hook-form` + `zod` + Tailwind CSS v4 + shadcn/ui + `lucide-react` + `sonner`.
* **Why Pure Static SPA (Zero SSR):** Eliminates Nitro/Node SSR memory (`~150–300 MB`), simplifies auth cookie/JWT session handling with FastAPI, produces compressed static assets served straight off disk by Caddy at `<1 ms` TTFB.
* **Code Splitting & DOM Budget:**
  * Route-level lazy loading (`lazyRouteComponent` or dynamic imports) keeps initial JS bundle slim.
  * Every table uses pagination (`10 / 25` rows/page) + memoized search/filters so rendering 1,000 employees stays smooth on budget Android/laptop clients.
* **State Architecture (3 Clean Tiers):**
  1. **Session & Tenant Context (`SessionProvider`):** Holds `currentUser`, `activeTenantId`, `activeRole`, `effectivePermissions`, `login()`, `logout()`, `switchTenant()`.
  2. **Server-Ready Query State (`TanStack Query` + `hrmsApi`):** All domain collections (`companies`, `locations`, `departments`, `holidays`, `employees`, `shifts`, `attendance`, `biometricDevices`, `leaveTypes`, `leaveRequests`, `leaveLedger`, `salaryStructures`, `payrollRuns`, `userAccounts`, `auditLogs`) live inside `hrmsApi` backed by an isolated `MockTenantStore` persisted in `localStorage` (`servicedial_hrms_v1`), keyed strictly by `tenantId`.
  3. **Local UI State:** Dialog open/close, active tabs, filter dropdowns, wizard steps (`useState` / `react-hook-form`).

---

## 2. Cross-Module Relational Dependency Map (How Everything Connects)

| Source Action | Immediate Relational Side Effects Across Other Modules |
| :--- | :--- |
| **Create / Switch Company (`Phase 1`)** | Switches `activeTenantId` -> invalidates all TanStack Query keys -> loads isolated Locations, Departments, Holiday Calendars, Employees, Attendance, Leaves, Payroll, RBAC Users, Audit Logs. New Company creation auto-seeds default Shift (`General 09:30–18:30`), Leave Types (`EL`, `CL`, `SL`, `LWP`), WB Holiday Calendar, and Standard Salary Structure. |
| **Add / Onboard Employee (`Phase 2`)** | Validates Department, Location, Reporting Manager (cycle guard!), DOJ <= Relieving Date -> Creates `Employee` record **+ atomically provisions `UserAccount`** (`loginEmail`, `tempPassword`, `role`, `scope`, `isActive`) **+ initializes Leave Allocations (`EL/CL/SL`) + creates `ShiftAssignment` + creates `SalaryAssignment`** + appends `ONBOARD_EMPLOYEE` & `PROVISION_USER` to Audit Log. |
| **Edit Employee Status (`Left` / `Inactive`) (`Phase 2`)** | Automatically disables login access on linked `UserAccount`, stops future earned-leave accrual, unlocks FnF & Gratuity eligibility in Payroll, and writes Audit Log entry. |
| **Log / Process Attendance (`Phase 3`)** | Checks employee's assigned Location Geofence `(lat, lon, radius)` + assigned Shift Window (including overnight `start > end` attribution to `shift_start.date()`) + active Holiday Calendar (halving thresholds on `Half-Day` holidays). Quarantine punch mapping -> resolves raw biometric `enrollId` to Employee -> recalculates daily status + OT hours -> feeds Payroll Step 1 `payment_days` & Step 2 `overtimeHours`. |
| **Apply / Approve Leave (`Phase 4`)** | Checks Payroll Lock first (blocks LWP/backdated changes on locked cycles!). Computes `netDays` by expanding `[from, to]`, reading employee's Holiday Calendar (`Location -> Dept -> Company`), applying `Half-Day` or `Sandwich Rule`, previews **FIFO Carry-Forward bucket split**. On `Approve`: posts signed entry to immutable `LeaveLedger`, updates `Attendance` (`On Leave` / `Half Day`), updates Payroll `lwpDays`. |
| **Run & Lock Payroll (`Phase 5`)** | Reads `Active/Notice` employees (`DOJ <= cycleEnd`, `relievingDate >= cycleStart`), pulls real `Attendance` (`absent`, `unmarked`, `half-absent`, `approvedOT`), pulls `Leave` (`LWP/PPL`, `Encashment`), applies Structure + AST Formula + `50% Wage Check` + `EPF` + `ESIC` + `WB Oct 2026 PT` + `WB LWF (Jun/Dec)` + `TDS Smoothing`. **On Lock:** freezes snapshot, blocks edits to Attendance/OT/Leaves for that cycle, enables Bank/ECR/Payslip downloads & Employee self-service payslip view, logs `LOCK_PAYROLL`. |
| **Manage Users / RBAC (`Phase 6`)** | Shows every Employee's auto-created `UserAccount`. Disabling role or revoking sessions updates `SessionContext`/access immediately and writes to Audit Log. |
| **Overview Dashboard (`Phase 7`)** | Computes live counts directly from current Tenant's Employees, today's Attendance, Pending Leave/OT Approvals, Biometric Quarantine queue, 50% Wage Compliance exceptions, and current Payroll Run net total—filtered dynamically by `Admin/HR/Manager/Employee` permissions! |

---

## 3. Detailed UI & Route Specification (Phase-by-Phase Blueprint)

### Auth Entry (`/login`)
* Email/Emp Code + Password + Show/Hide + Demo Quick Login Buttons (1-click sign-in as `Tenant Admin`, `HR Manager`, `Payroll Admin`, or an auto-created `Employee` e.g. `aarav@servicedial.in` so multi-role & self-service isolation can be tested immediately!)
* Multi-Company Tenant Picker when user belongs to ≥2 companies + Rate-Limit lock state + MFA 6-digit TOTP verification modal when MFA is enabled on that user.

### Module 1 & 2: Company/Org (`/employees` Tabs + Company Onboarding Modal)
* **Top Company Switcher & `+ New Company` Wizard:** Create isolated MSME tenant (Legal Name, State e.g. `West Bengal`, PAN, EPF/ESIC/PT codes, Initial Branch HQ + Geofence coords).
* **Employees & Org Tabs:**
  1. `Directory`: Search, Filters (`Dept`, `Location`, `Employment Type`, `Status`), `+ Onboard Employee` multi-section drawer (Step/Section 1: Joining & Org, Section 2: Bank & Statutory + `PAN`/`Bank` reveal audit, Section 3: Work Setup [Shift/Holiday/Salary CTC], Section 4: **Auto-Provision Login ID & Role**), `Bulk Import (.csv/.xlsx)` validation modal, `Export CSV`, Row Actions -> `360° Profile Drawer` (`Overview`, `Audited PII`, `Holiday Precedence`, `CTC`, `KYC Docs`).
  2. `Departments & Reporting`: Interactive Dept tree + Cost Center + Ordered Approver Fallback Chain + Manager Cycle Guard.
  3. `Holidays & Locations`: Branch Geofences (`Lat`, `Lon`, `Radius m`), Year Holiday Calendars (`Public`, `Weekly Off`, `Half-Day`), Assignment target precedence (`Location`, `Department`, `Company`).

### Module 3: Attendance, Shifts & Overtime (`/attendance` Tabs)
1. `Daily Register`: Date picker, Shift/Status filters, Live `Mobile GPS Punch In/Out` with distance badge, `Run Auto-Attendance` button, Register Table, `Inspect Punches` timeline drawer (with overnight shift & duplicate-tap flags) + `Manual Regularize` modal (Payroll-Lock protected).
2. `Shifts & Roster`: Shift CRUD (`Core Hours`, `Overnight` auto-detection, `<24h` circular validation, `Grace Mins`, `Half-Day/Absent` thresholds, `OT` flags) + Monthly Roster bulk assignment.
3. `Biometric Devices & Quarantine`: ADMS `/iclock/cdata?SN=...` registry + `Map Orphaned Enroll ID -> Employee & Reprocess` action.
4. `Overtime Ledger`: Eligible OT rows with `Regular 1.0x` / `Weekend 1.5x` / `Holiday 2.0x` multipliers, bulk `Approve/Reject` (Payroll-Lock protected).

### Module 4: Leave Management (`/leave` Tabs)
1. `Approvals & Team`: Pending queue showing computed `Net Days`, Holiday/Sandwich tags, Attendance Conflict warning, `Approve` / `Reject (with reason)`.
2. `My Balances & Apply`: Balance cards with `CF Expiry` countdown pill, `+ Apply Leave` drawer with live `Holiday Exclusion`, `Sandwich Rule`, `Half-Day`, and **`FIFO Carry-Forward Split`** preview, Overlap & Balance guard.
3. `Immutable Leave Ledger`: Chronological signed delta ledger (`+`/`-`, `CF` vs `New` bucket) + `+ Post Manual Adjustment` compensating entry modal.
4. `Policies & Encashment`: Leave Type rules (`Sandwich`, `LWP`, `PPL`, `Max Continuous`, `CF Cap/Expiry`, `Encashable`), `Run Monthly Accrual` / `Expire CF` simulation, and `Leave Encashment` payout queuing directly to Payroll!

### Module 5: Payroll & Payslips (`/payroll` Tabs)
1. `Run Payroll Wizard`: 4-step pipeline (`1. Sync Attendance & LWP -> 2. Variables, OT, Encashment, LWP Reversal & Arrears (+/-) -> 3. Calculation & Statutory Audit Grid -> 4. Lock & Export`). Inspect Row drawer shows complete CTC -> 50% Wage Add-Back -> Statutory (EPF/ESIC/WB Oct 2026 PT/LWF) -> TDS Smoothing math (`(AnnualTax - PaidYTD) / RemainingMonths`).
2. `Payslips`: History list + A4 HTML **Payslip Preview Modal** matching backend Typst PDF layout + masked/unmasked PAN/UAN.
3. `Structures & Formulas`: Component library (with TDS non-proration guard), AST Formula editor + **Live 50% Wage Rule Meter** + DAG circular check + Test CTC evaluator, Employee Salary & Previous-Employer Opening Tax Assignment.
4. `Statutory & Tax Rules`: Date-versioned New vs Old Tax Slabs, West Bengal Oct 1 2026 vs Pre-Oct 2026 PT Table, EPF/ESIC/LWF Rules, Employee Tax Declaration & HR Proof Review queue.
5. `Exit FnF & Gratuity`: Relieved/Notice Employee selector -> **1-Yr FTE vs 5-Yr Permanent Gratuity (`15/26`)** + Leave Encashment + Unpaid Days + Notice Pay + Net Settlement.

### Module 6: Access & Settings (`/settings` Tabs)
1. `Company & Statutory Profile`
2. `Users & RBAC Matrix` (lists every auto-provisioned employee account, reset password/MFA/revoke sessions, toggle permissions per role)
3. `My Security & Active Sessions`
4. `180-Day Audit Logs` (filterable by module/actor/action + `Before/After JSON Diff` drawer + CSV export).

---

## 4. Changelog of Completed Frontend Milestones
* **Phase 0:** Pure static Vite SPA conversion (Nitro/SSR/recharts stripped, TanStack Router + Query v5 + Vitest green).
* **Phase 1:** Multi-Tenant Company Creation & Switcher, `/login` + MFA/Lockout + Demo Persona Login, Org Departments/Approvers (cycle guard) & Branch Geofences/Holiday Calendars.
* **Phase 2:** Unified 4-step Employee Onboarding + Auto-Login ID/Role Creation, 360° Profile Sheet with audited PII reveal & R2 KYC upload, Bulk CSV Validation Modal.
* **Phase 3:** Daily Register, Mobile GPS Haversine Punch + Spoof Quarantine trigger, Overnight Shift definitions (`<1440m` guard), ADMS `/iclock/cdata` Device Registry & Quarantine mapping, Overtime multipliers.
* **Phase 4:** Leave Policies (Sandwich rule, Half-Day, CF Expiry), Apply Leave live FIFO bucket preview, Immutable Leave Ledger, Payroll-Lock protection, and Encashment payout queuing.
* **Phase 5:** 4-Step Payroll Wizard, 50% Wage Rule Add-Back, Date-versioned WB PT (Oct 2026 + Legacy), EPF/ESIC/LWF, New vs Old Tax YTD TDS smoothing, Typst-matching Payslip Modal, Bank NEFT/EPFO ECR exports, and Exit FnF Gratuity (`1-Yr FTE` / `5-Yr Perm`).
* **Phase 6:** Access & Settings (Provisioned Employee User Accounts management, RBAC Matrix, Session Token Revocation, 180-Day CERT-In Audit Log with JSON Before/After Diff viewer).
* **Phase 7:** Live Computed Relational Overview Dashboard + Dedicated Employee Self-Service View + Vendor Code-Splitting.
