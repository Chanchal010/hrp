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
  1. **Session & Tenant Context (`SessionProvider`):** Holds `isPlatformOwner`, `platformUser`, `currentUser`, `activeTenantId`, `effectiveRole`, `hasPermission()`, `login()`, `completePlatformLogin()`, `logout()`, `switchTenant()`. Sidebar tenant switcher only shows companies accessible to the signed-in user (all companies for `PlatformOwner`, strictly member companies for client users).
  2. **Server-Ready Query State (`TanStack Query` + `hrmsApi`):** All domain collections (`platformOwners`, `platformAuditLogs`, `companies`, `locations`, `departments`, `holidays`, `employees`, `shifts`, `attendance`, `biometricDevices`, `leaveTypes`, `leaveRequests`, `leaveLedger`, `salaryStructures`, `payrollRuns`, `userAccounts`, `auditLogs`) live inside `hrmsApi` backed by an isolated `MockTenantStore` persisted in `localStorage` (`servicedial_hrms_db_v1`, schema `version: 2`), keyed strictly by `tenantId`.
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
| **Manage Users / RBAC (`Phase 6`)** | Shows every Employee's auto-created `UserAccount` + Owner Partial-Access Delegates. Enforces strict `1 TenantOwner per company` while allowing multiple `HRAdmin`/`PayrollAdmin`/`DeptManager`/`Employee` accounts. Disabling role, editing `customPermissions`, or revoking sessions updates access immediately and writes to Audit Log. |
| **PlatformOwner Console (`Phase 8 & 10`)** | Authenticated `PlatformOwner` signs into `/platform` with **only `Platform Control` in the sidebar** until clicking `Inspect` on a company. On `/platform`, an Attention policy banner explains safe inspection; the actively inspected company shows **`● LIVE`** (hiding its `Inspect` button) with a header **`LIVE: <Company> [Exit]`** pill. Client modules open in **Read-Only Support Mode** on Payroll runs, Leave/OT approvals, and Attendance marking so platform operators cannot mutate client money accidentally. |
| **Overview Dashboard (`Phase 7`)** | Computes live counts directly from current Tenant's Employees, today's Attendance, Pending Leave/OT Approvals, Biometric Quarantine queue, 50% Wage Compliance exceptions, and current Payroll Run net total—filtered dynamically by `Admin/HR/Manager/Employee` permissions! |

---

## 3. Detailed UI & Route Specification (Phase-by-Phase Blueprint)

### Auth Entry (`/login`) & Vendor Console (`/platform`)
* **Auth Entry (`/login`):** Email/Emp Code + Password + Show/Hide + 1-Click Test Personas (`PlatformOwner`, `Company Owner`, `CA Delegate (Owner Partial-Access)`, `HR Admin` with MFA, `Dept Manager`, `Employee Self-Service`, and `Company 2` isolated tenant) + Multi-Company Tenant Picker + Rate-Limit lockout + MFA TOTP modal for both client users and `PlatformOwner`.
* **PlatformOwner Console (`/platform` — PlatformOwner Only):**
  1. `Attention Policy & LIVE State`: Sidebar client tabs stay hidden until clicking `Inspect`. Once active, the row swaps `Inspect` -> `● LIVE` (`Open Live` / `Exit`) and top bar displays `LIVE: <Company> [Exit]`.
  2. `Client Companies`: Searchable directory showing each client's statutory PAN/EPF, single `TenantOwner`, active seat usage, `HRAdmin` & `OwnerDelegated` counts, PEPM rate, `Active / Suspended` status, `Edit Plan` modal, `Suspend / Activate`, `+ Provision Client Company`, and `Inspect`.
  3. `PlatformOwners`: Lists all vendor operators + `+ Create PlatformOwner` modal + `MFA`, `Active`, and `Revoke Sessions` controls (self-suspension blocked).
  4. `Platform Audit`: Logs `CREATE_PLATFORM_OWNER`, `UPDATE_TENANT_SUBSCRIPTION`, `CREATE_COMPANY`, and `PLATFORM_LOGIN_SUCCESS`.

### Module 1 & 2: Company/Org (`/employees` Tabs + Company Onboarding Modal)
* **Top Company Switcher & `+ New Company` Wizard:** Create isolated MSME tenant (Legal Name, State e.g. `West Bengal`, PAN, EPF/ESIC/PT codes, Initial Branch HQ + Geofence coords).
* **Employees & Org Tabs:**
  1. `Directory`: Search, Filters (`Dept`, `Location`, `Employment Type`, `Status`), `+ Onboard Employee` multi-section drawer (Step/Section 1: Joining & Org, Section 2: Bank & Statutory + `PAN`/`Bank` reveal audit, Section 3: Work Setup [Shift/Holiday/Salary CTC], Section 4: **Auto-Provision Login ID & Role**), `Bulk Import (.csv/.xlsx)` validation modal, `Export CSV`, Row Actions -> `360° Profile Drawer` (`Overview`, `Audited PII`, `Holiday Precedence`, `CTC`, `KYC Docs`).
  2. `Departments & Reporting`: Interactive Dept tree + Cost Center + Ordered Approver Fallback Chain + Manager Cycle Guard.
  3. `Holidays & Locations`: Branch Geofences (`Lat`, `Lon`, `Radius m`), Year Holiday Calendars (`Public`, `Weekly Off`, `Half-Day`), Assignment target precedence (`Location`, `Department`, `Company`).

### Module 3: Attendance, Shifts & Overtime (`/attendance` Tabs)
1. `Daily & Monthly Register`: View toggle between **`Monthly Register (1–31)`** (sticky employee columns + clickable date cells with instant `Present / Half Day / Absent / Clear` popover + `P/HD/A/L` totals + Bulk Mark Today) and **`Daily Register`** (date picker, lists all visible staff with 1-click `[P] [HD] [A]` buttons inline, GPS Check-In/Out, and Check-In Details drawer). For `Employee` (`SELF`), renders strictly 1 row (their own record, read-only).
2. `Shifts & Roster`: Hidden for `Employee`; HR/Owner creates Shift Templates (`Core Hours`, `Overnight` auto-detection, `<24h` circular validation) and assigns shifts across scoped team Roster.
3. `Overtime Ledger`: Scoped via `visibleEmployeeIds`, with `Regular 1.0x` / `Weekend 1.5x` / `Holiday 2.0x` multipliers, Approve/Reject (Payroll-Lock protected). *(All Biometric hardware/ADMS device UI removed in Phase 9).*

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
1. `User Accounts & RBAC`: Lists all provisioned employees + admin accounts (`1 / 1 Unique Owner` badge on `TenantOwner`, multiple allowed for `HRAdmin`, `PayrollAdmin`, `DeptManager`, `Employee`) + **`Grant Owner Partial Access`** modal & inline **`Edit Features`** modal for `OwnerDelegated` logins (`email + password + customPermissions[] + optional expiry`), plus RBAC Role Matrix.
2. `Company & Statutory IDs`
3. `Sessions`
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
* **Phase 8:** Added `PlatformOwner` vendor console (`/platform`) with peer `PlatformOwner` creation & tenant PEPM/suspension management, strict `listCompaniesForSession` client tenant isolation, `1 TenantOwner per company` uniqueness guard, and `OwnerDelegated` custom feature-level partial access grants.
* **Phase 9:** Enforced strict `getVisibleEmployeeIds` scoping across all routes/notifications/search, removed header role switcher, removed all Biometric hardware/quarantine UI, moved toast notifications to `bottom-right` with swipe/slide dismissal, shipped the clickable `1–31` Monthly Attendance Sheet + inline `[P]/[HD]/[A]` Daily Register, and improved mobile `TabsList` wrapping.
* **Phase 10:** Gated `PlatformOwner` sidebar behind `inspectedTenantId` (`Platform Control` only before inspect), added Attention callout & `● LIVE` row/header indicator with `Exit`, enforced safe Read-Only Support Mode on client Payroll/Attendance/Leave approvals during inspection, and enriched Overview Pending Approvals with employee code, department, and leave reason details.
* **Phase 11:** Enforced unauthenticated default session (`authenticated: false` on fresh browser load, redirecting immediately to `/login` before rendering `AppShell`), fixed `/login` "Register a new Company Workspace" modal trigger not to pre-navigate before submission, migrated source repo to `https://github.com/Chanchal010/hrp.git`, and added `.github/workflows/deploy-frontend.yml` (path-scoped `frontend/**` lint/test/build on GitHub runners + compressed `tar`-over-`ssh` atomic swap to `/var/www/servicedial-hrms` with zero VPS build RAM overhead).
