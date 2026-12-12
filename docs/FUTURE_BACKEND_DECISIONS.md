# ServiceDial HRMS — Future Backend Implementation Blueprint (`FUTURE_BACKEND_DECISIONS.md`)

> **Purpose:** Complete FastAPI + PostgreSQL RLS + Typst implementation blueprint directly mapped 1:1 to the frontend TypeScript interfaces and `src/services/hrms-api.ts` client contracts. After the frontend is signed off, we will build and wire each endpoint sequentially ("UI View -> FastAPI Route -> SQLAlchemy/Postgres -> Live E2E Test").

---

## 1. Backend Stack & Server Configuration (Target: 2 GB – 4 GB Stage 1 VPS)
* **Runtime:** Python 3.13/3.14 (`uv`) + **FastAPI** + **Granian** (`BSD-3`, `--workers 2 --threads 1` on 2 vCPU)
* **Database:** **PostgreSQL 16/17** + **PgBouncer (`ISC`, transaction pooling)**
* **ORM & Migrations:** **SQLAlchemy 2.0 Async** (`asyncpg`, `expire_on_commit=False`) + **Alembic** (`run_sync`)
* **Background Queue & Cron:** **Procrastinate (`MIT`, PostgreSQL `LISTEN/NOTIFY` + `SKIP LOCKED`)** for Stage 1 (zero extra broker RAM); migrate to **Valkey (`BSD-3`) + Taskiq (`RedisStreamBroker` with `XACK`)** once throughput exceeds 50 jobs/sec.
* **Security:** `pwdlib[argon2]` + `argon2-cffi` (RFC 9106), `PyJWT >=2.12` (short 15m Access JWT + hashed opaque Refresh Token rotation + `token_version`), `pyotp`, `cryptography` (AES-256-GCM envelope encryption for PAN/Aadhaar/Bank Account), `slowapi`.
* **Engines:** `simpleeval` (safe AST formula sandbox with DAG cycle validation via stdlib `graphlib.TopologicalSorter`), `typst` PyO3 (`await asyncio.to_thread(...)` with pre-cached font dirs), `python-calamine` (fast Excel bulk import), `openpyxl` / CSV / EPFO `#~#` ECR.
* **Storage & Backups:** Cloudflare R2 / Backblaze B2 (`10 GB` free tiers) via `boto3` presigned URLs + daily encrypted `restic` (`BSD-2`) snapshots of `pg_dump -Fc`.

---

## 2. Non-Negotiable PostgreSQL Multi-Tenant & Concurrency Rules
1. **Two-Plane Tables (Platform Control vs. RLS Client Tenants):**
   - `platform_owners` & `platform_audit_logs` live at the SaaS operator plane (no `tenant_id`, invisible to `hrms_app` client RLS queries, queried strictly by `PlatformOwner` endpoints with dedicated `platform_jwt` claims). Support inspection sets an explicit `X-Inspect-Tenant-Id` header/claim evaluated as **Read-Only Support Mode** on Payroll/Attendance/Leave write endpoints (`403 SUPPORT_READ_ONLY`).
   - `tenants(id, legal_name, trade_name, status, plan_pepm_rate, seat_limit, ...)` enforces suspension status at auth/middleware level (`403 TENANT_SUSPENDED`).
2. **Single `TenantOwner` + Owner Partial-Access Delegation Constraints:**
   - Partial unique index on `tenant_memberships`:
     `CREATE UNIQUE INDEX uq_single_tenant_owner ON tenant_memberships(tenant_id) WHERE role = 'TenantOwner';`
   - Multiple `HRAdmin`, `PayrollAdmin`, `DeptManager`, and `Employee` rows per tenant remain unrestricted.
   - Delegated partial access stored directly on `tenant_memberships`: `access_mode ('RoleDefault' | 'OwnerDelegated')`, `custom_permissions JSONB`, `delegated_by_user_id`, `delegation_note`, `delegation_expires_at DATE`. Permission checker evaluates `custom_permissions` & expiry server-side on every request.
3. **Role Separation:**
   - `hrms_migrator` (table owner, runs Alembic migrations only).
   - `hrms_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) used by FastAPI & Procrastinate workers.
4. **Mandatory RLS Enforcement on All Tenant Tables:**
   - Leading composite PK/unique index column `(tenant_id, ...)` on every table.
   - `ALTER TABLE <tbl> ENABLE ROW LEVEL SECURITY; ALTER TABLE <tbl> FORCE ROW LEVEL SECURITY;`
   - Policy checks `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`.
5. **PgBouncer + `asyncpg` Safety:**
   - `create_async_engine(..., connect_args={"statement_cache_size": 0})` (disables prepared statement protocol mismatch under PgBouncer transaction mode).
   - `plan_cache_mode = force_custom_plan` in `postgresql.conf` (prevents 5x–10x generic plan pollution across small vs large tenants).
   - Every query runs inside explicit `async with session.begin():` calling `SELECT set_config('app.tenant_id', :tid, true)` (`SET LOCAL`, never global `SET`).
6. **Database-Level Temporal Exclusion Constraints (`btree_gist`):**
   - `leave_applications`: `EXCLUDE USING gist (tenant_id WITH =, employee_id WITH =, daterange(from_date, to_date, '[]') WITH &&) WHERE (status IN ('Pending','Approved') AND is_half_day = false)`
   - `shift_assignments` & `holiday_assignments`: non-overlapping `daterange` constraints.
   - `payslips`: `EXCLUDE USING gist (tenant_id WITH =, employee_id WITH =, daterange(period_start, period_end, '[]') WITH &&) WHERE (status != 'Cancelled')`
7. **Financial Precision:** Store amounts in `NUMERIC(14, 2)` and compute strictly with Python `decimal.Decimal`. Never store binary PDFs or selfies inside Postgres—store frozen `snapshot_jsonb` + R2 object keys.

---

## 3. Unified Onboarding Transaction (How Employee + User Provisioning Maps to Backend)
When frontend calls `POST /api/v1/employees` with `{ employeeProfile, loginProvisioning, compensationAssignment }`:
1. Begin single ACID transaction under `tenant_id`.
2. Validate department hierarchy, reporting manager cycle (`WITH RECURSIVE`), PAN/IFSC/DOJ.
3. If `createLoginAccount == true`:
   - Upsert global `users` identity (or create new user with Argon2id temp password hash / invite token).
   - Create `tenant_memberships(tenant_id, user_id, employee_id, role_id, scope)` atomically.
4. Insert `employees` row (encrypting `pan`, `bank_account` via tenant DEK).
5. Insert initial `shift_assignment`, `salary_assignment`, and initial `leave_allocations` + `leave_ledger_entries`.
6. Append `audit_logs` (`PROVISION_EMPLOYEE_AND_USER`). Commit once—zero orphaned records!

---

## 4. 1:1 API Contract Map (`src/services/hrms-api.ts` <-> FastAPI Routes)
*(Updated continuously as frontend endpoints solidify during Phases 1–7)*

| Frontend Method (`hrmsApi.*`) | FastAPI Route | Backend Mechanics & Tables |
| :--- | :--- | :--- |
| `auth.login()` / `auth.verifyMfa()` / `auth.switchTenant()` | `POST /api/v1/auth/{login,mfa,refresh,switch-tenant,logout}` | Argon2id (`pwdlib`), checks `platform_owners` + `tenants.status`, `PyJWT` 15m + `user_sessions` SHA-256 refresh rotation, `token_version`, `slowapi` |
| `listPlatformOverview()` / `createPlatformOwner()` / `updatePlatformOwner()` / `updateTenantPlatformPlan()` | `GET /api/v1/platform/overview`, `POST/PATCH /api/v1/platform/owners`, `PATCH /api/v1/platform/tenants/{id}` | `PlatformOwner`-only endpoints; manages peer `platform_owners`, tenant PEPM rate/seat cap/suspension, `platform_audit_logs` |
| `listCompaniesForSession()` / `companies.create()` / `companies.update()` | `GET/POST /api/v1/companies`, `PATCH /api/v1/companies/current` | `tenants` (`PlatformOwner` sees all; client users only own memberships), seeds Shifts, Leave Types, WB PT rules, Standard Salary Structure |
| `org.locations.*` / `org.departments.*` / `org.holidays.*` | `CRUD /api/v1/org/{locations,departments,holidays}` | `locations` (geofence), `departments` (`ltree`), `holiday_calendars`, `holiday_assignments` (`btree_gist`) |
| `employees.list()` / `create()` / `update()` / `revealPii()` / `bulkImport()` | `GET/POST/PATCH /api/v1/employees`, `POST .../reveal-pii`, `POST .../bulk-import` | Unified Employee+User atomic creation, `python-calamine` parser, AES-GCM reveal logged to `audit_logs` |
| `attendance.punch()` / `markEmployeeAttendanceStatus()` / `bulkMarkAttendance()` / `overtime.*` | `POST /api/v1/attendance/punch`, `POST .../mark`, `POST .../bulk-mark`, `GET .../monthly`, `POST .../overtime/approve` | Haversine GPS geofence check, single-cell/bulk `Present`/`HalfDay`/`Absent` marking (Payroll-Lock protected), midnight shift matcher, OT multiplier calc *(Biometric ADMS deferred)* |
| `leaves.apply()` / `resolve()` / `ledger()` / `encash()` | `GET/POST /api/v1/leaves`, `POST .../{approve,reject}`, `GET .../ledger`, `POST .../encash` | `FOR UPDATE` balance lock, holiday/sandwich/CF-FIFO engine, `leave_ledger_entries`, sync `daily_attendance` |
| `payroll.preview()` / `runStep()` / `lock()` / `payslipPdf()` / `fnf()` | `POST /api/v1/payroll/runs`, `POST .../{compute,lock}`, `GET .../payslips/{id}/pdf`, `POST .../fnf` | DAG `TopologicalSorter` + `simpleeval`, 50% Wage validator, EPF/ESIC/WB PT/LWF/TDS smoothing, `typst` PDF stream, Gratuity `15/26` |
| `settings.users.*` / `createDelegatedOwnerAccess()` / `settings.roles.*` / `settings.auditLogs()` | `GET/PATCH /api/v1/settings/{users,roles}`, `POST /api/v1/settings/delegates`, `GET /api/v1/audit-logs` | `tenant_memberships` (`uq_single_tenant_owner` + `custom_permissions` JSONB), `role_permissions`, partitioned `audit_logs` (180d CERT-In) |

---

## 5. Step-by-Step Backend Build Order (After Frontend Sign-Off)
1. Spin up Docker Compose (`PostgreSQL 17` + `PgBouncer` + `Mailpit`) + Alembic migrations (`hrms_migrator` & `hrms_app` RLS policies + `btree_gist` + `ltree`).
2. Implement `Auth + Multi-Tenant RLS Middleware` -> connect `/login` & `/settings` (`Phase 1/6`).
3. Implement `Company/Org + Unified Employee Onboarding` -> connect `/employees` (`Phase 2`).
4. Implement `Attendance/Shifts (Monthly Matrix + GPS) + Procrastinate` -> connect `/attendance` (`Phase 3`). *(Biometric ADMS deferred).*
5. Implement `Leave Ledger + FIFO/Sandwich Engine` -> connect `/leave` (`Phase 4`).
6. Implement Pure Python `Payroll + Tax + Typst + Gratuity` with 100+ `pytest` unit tests -> connect `/payroll` (`Phase 5`).
7. Wire Live Overview aggregations + Run full E2E API & Playwright/Vitest verification (`Phase 7`).
