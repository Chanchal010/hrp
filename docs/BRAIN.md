# ServiceDial HRMS — Master Project Brain (`BRAIN.md`)

> **Purpose:** Persistent architectural memory across every phase, subagent, and session. Every agent working on `servicedial-hrms` MUST read this file first and update the Progress & Rulings sections upon completing each phase.

---

## 1. Business & Infrastructure Non-Negotiables (Never Forget)
1. **Target Market & Unit Economics:** Indian MSMEs, retailers, and SMBs (initially **200–1,000 employees**, multi-tenant SaaS). Competitive PEPM quote target is **₹25–₹35/employee/month**, requiring lean server costs so the entire platform runs comfortably on a **2 GB – 4 GB VPS** in early stages (scaling to 8 GB at 1,000+ employees).
2. **Zero Bloat / Lightweight Engineering:**
   - **Frontend:** Pure **static Vite + React 19 SPA** (`TanStack Router` + `TanStack Query v5` + `Tailwind v4` + `shadcn/ui` + `Lucide React`). **NO Nitro, NO Node SSR server, NO Recharts/Chart.js, NO Framer Motion.** Caddy serves the built `dist/` directly from disk with virtually **0 MB app RAM**.
   - **Backend (Future Phase):** FastAPI + Granian (`BSD-3`) + SQLAlchemy 2.0 (`asyncpg`) + PostgreSQL 16/17 (`RLS` + `PgBouncer`) + Procrastinate (`MIT`, Postgres-backed transactional queue for Stage 1) + Typst (`Apache-2.0`, 50–100 ms PDF, 10–30 MB RAM).
3. **Never Replicate Frappe/ERPNext Friction:**
   - **Unified Employee + Account Provisioning:** When HR/Admin creates an Employee (capturing recruitment/joining data), their **Login ID, initial password/invite link, RBAC Role, and Tenant membership are created atomically in the same flow**. Never force HR to separately create User -> Employee -> User Permissions.
   - **Two-Plane Governance (Platform vs. Client Tenant):**
     - **Vendor Control Plane (`PlatformOwner`):** Synced at the platform root (`platformOwners` / `platformAuditLogs`), invisible inside client HR directories. Any `PlatformOwner` can manage all client companies (headcount, PEPM pricing, seat caps, Active/Suspended state, workspace inspection) AND create peer `PlatformOwner` accounts.
     - **Client Company Roles (5 Fixed Roles + Owner Partial-Access):** Every company has **strictly ONE primary `TenantOwner`** (full 16 permissions). Multiple `HRAdmin`, `PayrollAdmin`, `DeptManager`, and `Employee` accounts are unrestricted. To let someone act on the owner's behalf on selected features without creating a second `TenantOwner`, the `TenantOwner` issues an **`OwnerDelegated` Partial-Access** login (`email + password + customPermissions[] + optional expiry`).
   - **Strict Multi-Tenant Isolation:** Every piece of data belongs to `tenant_id`. Client users only see their own company (or companies they explicitly belong to)—never unrelated client companies. Switching from Company A to Company B (available across all tenants only to `PlatformOwner`) never leaks employees, holidays, attendance, leaves, payroll, or audit records.
   - **Role-Based Experience:** Admins/HR/Managers see management scopes; `OwnerDelegated` users see strictly the modules/actions granted in their custom permissions; provisioned Employees logging in see strictly Employee Self-Service (`Overview`, `My Attendance & Quick Punch`, `My Leaves & Balances`, `My Payslips & Tax Declarations`).

---

## 2. Strict Relational Build Sequence (Do Not Build Out of Order)
Each feature connects directly to the ones before it:
1. **Phase 0 — Workspace, Docs & Lightweight Vite SPA Conversion:** Strip Nitro/SSR + unused template bloat from `screenshot-perfect` copy into `servicedial-hrms/frontend/`, fix Vitest, verify clean static `dist/` build.
2. **Phase 1 — Multi-Tenant Company Setup & Auth Entry (`/login` + Company/Org Foundation):** Company creation/switching (`tenant_id`), Branch Locations (Geofence), Departments & Cost Centers (hierarchy + cycle guard), Approver Fallback Chain, Holiday Calendars (`Public`, `Weekly Off`, `Half-Day`), auto-seeding defaults for new companies.
3. **Phase 2 — Unified Employee Master & Onboarding + Auto-Account Creation (`/employees` & `/employees/$id`):** Recruitment/joining data capture (Personal, DOJ/Relieving, `Permanent` vs `FixedTerm` vs `Contract`, Masked Bank/PAN/UAN/ESIC, Shift/Leave/Holiday assignment, Salary CTC) **+ instant Login ID & Role provisioning**, Bulk Import preview, 360° audited PII profile.
4. **Phase 3 — Attendance, Shifts & Overtime (`/attendance`):** Monthly `1–31` Attendance Sheet (inline cell popover for `Present / Half Day / Absent`), Daily Register (`[P] [HD] [A]` 1-click inline mark across all visible staff + Bulk Mark Today), Shift Templates (midnight-crossing overnight support + `<24h` circular validation), team-scoped Shift Roster, Mobile GPS Punch, and Overtime Approvals (blocked when Payroll Locked; Biometric hardware removed from scope).
5. **Phase 4 — Leave Management (`/leave`):** Leave Types (`LWP`, `PPL`, `Sandwich`, `Carry-Forward Cap & Expiry`, `Encashable`), Apply Leave with holiday exclusion + half-day + **FIFO CF split** preview, Conflict & Overlap checks, Manager Approvals (`Approve`/`Reject` syncing Attendance + Ledger), Immutable Leave Ledger, Encashment queued to Payroll, Payroll-Lock protection.
6. **Phase 5 — Payroll & Payslip Engine (`/payroll`):** 4-Step Wizard syncing real Attendance `payment_days` + Approved `Overtime` + Leave `LWP/Encashment` + Variable Adjustments/Arrears (`+/-`), **50% Wage Rule** compliance check, **EPF (12%/₹15k)**, **ESIC (0.75%/3.25%/₹21k)**, **West Bengal Oct 2026 PT Slabs (`₹0–₹208`)**, **WB LWF (Jun/Dec)**, **New vs Old Tax Regime YTD + Monthly TDS Smoothing**, Structure & Formula Tester, Payslip Preview matching Typst PDF, Lock Run (freezes Attendance/Leaves!), Exports (Bank NEFT/ECR/Statutory), **FnF & Gratuity (`1-Yr FTE` / `5-Yr Perm`, `15/26`)**.
7. **Phase 6 — Access & Settings (`/settings`):** Company Statutory Editor, Live synced **Auto-Created Employee User Accounts** (Reset Password, MFA toggle, Suspend, Role/Scope matrix), Real UI RBAC Enforcement across all routes/buttons, Filterable 180-Day CERT-In Audit Log with JSON Before/After Diff drawer.
8. **Phase 7 — Live Relational Overview Dashboard (`/`) & Final E2E Frontend Audit:** Replace all hardcoded KPIs (`231`, `₹18.64L`) with real live computed metrics per Company & Role, full Vitest suite, `tsc --noEmit`, `eslint`, and static `vite build` verification.
9. **Phase 8 — PlatformOwner Console (`/platform`), Single-TenantOwner Guard & Owner Partial-Access Delegation:** Separate vendor control plane (`PlatformOwner` role with peer-operator creation, client PEPM billing/seat/suspension controls, & workspace inspection), strict client sidebar tenant isolation (`listCompaniesForSession`), 1-`TenantOwner`-per-company rule, and `OwnerDelegated` partial-permission logins in `/settings`.
10. **Phase 9 — Strict Role UI/Data Scoping, Biometric Removal, Monthly 1–31 Register & Bottom Swipe Toasts:** Removed header role-switch toggle, enforced `getVisibleEmployeeIds` across all routes/tabs/search/notifications, stripped all Biometric UI/hardware features cleanly, moved notifications to bottom-right with swipe-to-dismiss (`Sonner`), and built the inline-clickable Monthly `1–31` + Daily attendance register.
11. **Phase 11 — Unauthenticated First-Load Guard & GitHub Actions Frontend CI/CD (`Chanchal010/hrp`):** Fixed `DEFAULT_SESSION.authenticated` from `true` to `false` so first-time browser visits always land on `/login` instead of auto-entering `ServiceDial`, prevented `<AppShell>` flash before redirect, pushed repo to `https://github.com/Chanchal010/hrp.git` (`main`), and added `.github/workflows/deploy-frontend.yml` (`frontend/**` path-filtered CI lint/test/build + compressed `tar`-over-`ssh` atomic swap to `/var/www/servicedial-hrms`, ready to pair later with a separate `backend/**` workflow).

---

## 3. State Management & API Readiness Standards
1. **Single Typed Contract (`src/types/hrms.ts`):** All money fields use integer paise or exact numeric rupees rounded via deterministic helpers; all dates use `YYYY-MM-DD`; all timestamps use ISO UTC strings formatted to `IST` in UI.
2. **TanStack Query + Service Adapter Pattern (`src/services/hrms-api.ts`):**
   - Components **never** mutate raw mock arrays directly.
   - All reads/writes go through `useQuery` / `useMutation` calling `hrmsApi.*` with tenant-scoped query keys (`['tenant', tenantId, 'employees']`, etc.) and clean cache invalidation + optimistic UX + rollback on validation failure.
   - Right now, `hrmsApi` reads/writes an isolated multi-tenant in-memory + `localStorage`-persisted store (`MockTenantStore`). When FastAPI goes live, ONLY `src/services/hrms-api.ts` swaps from `mockTransport` to `fetch('/api/v1/...')`—zero page rewrite needed!
3. **Every Action Must Be Accountable:** Every button performs a real state transition, validation check, cross-module sync, and appends a timestamped entry to the tenant's Audit Log.

---

## 4. Indian Statutory Reference Snapshot (Verified Nov 2025 – Oct 2026)
* **Code on Wages (effective Nov 21, 2025):** `Basic + DA + Retaining >= 50%` of total CTC/remuneration; excess allowances add back to statutory wage base for EPF/Gratuity.
* **Gratuity (Code on Social Security):** Permanent `>= 5 years`; Direct **Fixed-Term Employees (FTE) >= 1 year pro-rata**; formula `(Last Drawn 50%-Adjusted Wages * 15 * Years) / 26` (>6 months rounds up).
* **West Bengal Professional Tax (effective Oct 1, 2026):** `<=20k: ₹0` | `20,001–30k: ₹100` | `30,001–50k: ₹140` | `50,001–100k: ₹170` | `>100k: ₹208` *(keep pre-Oct 2026 legacy scale in date-versioned config for historical runs)*.
* **EPF:** `12%` Emp (`₹15k` cap option) | `3.67% EPF + 8.33% EPS + 0.50% EDLI + 0.50% Admin` Employer.
* **ESIC:** Gross `<= ₹21,000` (`₹25k` PwD) -> `0.75%` Emp + `3.25%` Employer (`ROUND_CEILING`).
* **WB LWF:** Half-yearly in **June & December** (`₹3` Emp + `₹30` Employer).
* **Income Tax (New Regime Default FY 2026–27):** Std Deduction `₹75,000`; `0–4L: 0%`, `4–8L: 5%`, `8–12L: 10%`, `12–16L: 15%`, `16–20L: 20%`, `20–24L: 25%`, `>24L: 30%`; Sec 87A rebate up to `₹60,000` (zero tax up to `₹12.75L` salaried) + Marginal Relief + `4%` Cess.
* **Security & Retention:** CERT-In `180-day` ICT/auth/audit log retention; DPDP Rules phased compliance -> Indian data residency + masked/encrypted PAN/Bank/Aadhaar with logged PII reveal.

---

## 5. Active Phase Ledger & Rulings
* **[Status]** Phases 0–11 Frontend COMPLETE & VERIFIED. Ready for live HTTPS verification (`hrp.servicedialtm.com`) and FastAPI + PostgreSQL RLS backend build.
* **Ruling 0.1:** Preserved `screenshot-perfect/` untouched to respect Lovable git history; copied clean source into `servicedial-hrms/frontend/` and removed Nitro/TanStack Start SSR + unused `recharts`/`embla` template bloat so frontend builds strictly as static HTML/JS/CSS for Caddy.
* **Ruling 1.1:** `domain-engine.ts` + `hrms-api.ts` enforce strict `tenantId` isolation, cycle checks, date-versioned WB PT (Oct 1, 2026), FY26-27 New Tax Regime Sec 87A + marginal relief, and Code on Wages 50% Rule as pure functions verified by Vitest.
* **Ruling 7.1:** Code-split vendor chunks (`react-vendor`, `tanstack-vendor`, `radix-vendor`, `icons-vendor`) + dynamic route chunks via `@tanstack/router-plugin` `autoCodeSplitting: true` so every static asset chunk stays lightweight on budget servers.
* **Ruling 8.1:** `PlatformOwner` lives in `RootMockDatabase.platformOwners` outside tenant slices, can provision peer `PlatformOwner`s and suspend/price client tenants, and sees all companies; client company users (`TenantOwner` through `Employee`) have strict `listCompaniesForSession` isolation, max `1 TenantOwner` per company, and optional `OwnerDelegated` custom-permission grants managed in `/settings`.
* **Ruling 9.1:** Header Admin/Employee toggle removed; every route enforces `getVisibleEmployeeIds` (`SELF` -> 1 employee, `DeptManager` -> dept sub-tree, `ALL` -> company) and hides unrelated tabs (`Shifts & Roster` hidden for `Employee`, `CTC`/PII hidden from `DeptManager`, `Policies` hidden unless `leaves:policy`). Biometric hardware/quarantine removed from frontend scope; Monthly `1–31` Sheet + Daily `[P]/[HD]/[A]` inline register + bottom-right swipe-dismiss notifications shipped cleanly.
* **Ruling 10.1:** `PlatformOwner` logs in with `inspectedTenantId = null` showing **only** `/platform` (`Platform Control`) in the sidebar. Clicking `Inspect` enters live inspection (`LIVE` header pill + `Exit` button, and hides `Inspect` on that active row in `/platform`). During inspection, Overview/Payroll/Attendance/Leave approvals stay in **safe Read-Only Support Mode** (no payroll execution, variable edits, locking, or approvals) while Directory/PF/ESIC, calculation breakdown, Payslip previews, and RBAC inspection stay accessible; Overview Pending Approvals displays full Emp Code, Dept, dates/hours, and Leave Reason details.
