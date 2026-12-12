import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";

import { SessionProvider, useSession } from "@/context/session-context";
import { getVisibleEmployeeIds, userHasEffectivePermission } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import { defaultRolesForTenant } from "@/services/mock-db";

function makeSessionWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(
      QueryClientProvider,
      { client: qc },
      createElement(SessionProvider, null, children),
    );
  };
}

describe("PlatformOwner Governance, Single TenantOwner & Partial-Access Delegation", () => {
  beforeEach(() => {
    window.localStorage.clear();
    hrmsApi.resetDemoDb();
  });

  it("authenticates PlatformOwner, creates peer PlatformOwners, and controls client tenant status", async () => {
    const auth = await hrmsApi.login({
      identifier: "platform@servicedial.in",
      password: "demo1234",
    });
    expect(auth.platformOwner).not.toBeNull();
    expect(auth.platformOwner?.role).toBe("PlatformOwner");

    const peer = await hrmsApi.createPlatformOwner(auth.platformOwner!, {
      fullName: "Co-Owner Ops",
      email: "co.owner@servicedial.in",
      password: "ops9999",
      mfaEnabled: false,
    });
    expect(peer.role).toBe("PlatformOwner");

    const peerAuth = await hrmsApi.login({
      identifier: "co.owner@servicedial.in",
      password: "ops9999",
    });
    expect(peerAuth.platformOwner?.id).toBe(peer.id);

    // Suspending a client company blocks logins to that tenant immediately
    await hrmsApi.updateTenantPlatformPlan(peer, "tenant-hr-wb", {
      status: "Suspended",
      planPePmRate: 39,
    });
    await expect(
      hrmsApi.login({
        identifier: "subhajit@hooghlymart.in",
        password: "demo1234",
      }),
    ).rejects.toThrow(/suspended/i);
  });

  it("isolates company list so only PlatformOwner sees all client companies", async () => {
    const forPlatform = await hrmsApi.listCompaniesForSession({ isPlatformOwner: true });
    expect(forPlatform.length).toBeGreaterThanOrEqual(2);

    const forServiceDialOwner = await hrmsApi.listCompaniesForSession({
      isPlatformOwner: false,
      email: "chanchal@servicedial.in",
    });
    expect(forServiceDialOwner).toHaveLength(1);
    expect(forServiceDialOwner[0]?.id).toBe("tenant-sd-wb");
  });

  it("enforces strictly 1 TenantOwner per company while permitting multiple HRAdmins and partial-access delegates", async () => {
    const tid = "tenant-sd-wb";
    const ownerAuth = await hrmsApi.login({
      identifier: "chanchal@servicedial.in",
      password: "demo1234",
    });
    const owner = ownerAuth.matches[0]!.user;
    const snap = await hrmsApi.getTenantSnapshot(tid);

    // Trying to promote an existing HR/Employee to a 2nd TenantOwner must throw
    const secondUser = snap.users.find((u) => u.role === "HRAdmin")!;
    await expect(
      hrmsApi.updateUserAccountAccess(tid, owner, secondUser.id, { role: "TenantOwner" }),
    ).rejects.toThrow(/single TenantOwner/i);

    // Onboarding another HRAdmin succeeds cleanly (multiple HRs allowed)
    const hr2 = await hrmsApi.onboardEmployee(tid, owner, {
      name: "Neha Kulkarni",
      email: "neha.hr@servicedial.in",
      mobile: "+91 9830099887",
      designation: "HR Executive",
      departmentId: snap.departments[0]!.id,
      locationId: snap.locations[0]!.id,
      employmentType: "Permanent",
      dateOfJoining: "2026-12-01",
      reportsToId: null,
      pan: "ABCDE9988K",
      bankAccount: "998877665544",
      bankIfsc: "HDFC0000123",
      uan: "100998877665",
      esicNumber: "",
      capEpfAt15k: false,
      shiftId: snap.shifts[0]!.id,
      salaryStructureId: snap.salaryStructures[0]!.id,
      monthlyCtc: 42000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      createLoginAccount: true,
      loginRole: "HRAdmin",
      loginScope: "ALL",
      tempPassword: "hrpass12",
      requireMfa: false,
    });
    expect(hr2.createdUser?.role).toBe("HRAdmin");

    // TenantOwner grants partial access to an external email without creating a 2nd TenantOwner
    const delegate = await hrmsApi.createDelegatedOwnerAccess(tid, owner, {
      fullName: "External Statutory CA",
      email: "audit.ca@servicedial.in",
      password: "capass12",
      scope: "ALL",
      customPermissions: ["payroll:run", "audit:view"],
      delegationNote: "Audit window only",
      delegationExpiresAt: "2027-03-31",
    });

    const roles = defaultRolesForTenant(tid);
    expect(
      userHasEffectivePermission({
        roles,
        roleKey: delegate.role,
        user: delegate,
        permission: "payroll:run",
        todayIso: "2026-12-12",
      }),
    ).toBe(true);
    expect(
      userHasEffectivePermission({
        roles,
        roleKey: delegate.role,
        user: delegate,
        permission: "settings:manage",
        todayIso: "2026-12-12",
      }),
    ).toBe(false);
    // Past expiry denies even granted permissions
    expect(
      userHasEffectivePermission({
        roles,
        roleKey: delegate.role,
        user: delegate,
        permission: "payroll:run",
        todayIso: "2027-04-01",
      }),
    ).toBe(false);
  });

  it("enforces strict role & team employee visibility (Employee sees self only, DeptManager sees dept tree)", async () => {
    const snap = await hrmsApi.getTenantSnapshot("tenant-sd-wb");
    const rahulEmpUser = snap.users.find((u) => u.empCode === "SD-003")!;
    const aaravMgrUser = snap.users.find((u) => u.empCode === "SD-001")!;
    const priyaHrUser = snap.users.find((u) => u.empCode === "SD-002")!;
    const kabirEngUser = snap.users.find((u) => u.empCode === "SD-005")!;

    const rahulVisible = getVisibleEmployeeIds({
      snapshot: snap,
      currentUser: rahulEmpUser,
      effectiveRole: "Employee",
      isPlatformOwner: false,
    });
    expect(rahulVisible.size).toBe(1);
    expect(rahulVisible.has(rahulEmpUser.employeeId!)).toBe(true);
    expect(rahulVisible.has(aaravMgrUser.employeeId!)).toBe(false);

    const aaravVisible = getVisibleEmployeeIds({
      snapshot: snap,
      currentUser: aaravMgrUser,
      effectiveRole: "DeptManager",
      isPlatformOwner: false,
    });
    expect(aaravVisible.has(aaravMgrUser.employeeId!)).toBe(true);
    expect(aaravVisible.has(kabirEngUser.employeeId!)).toBe(true);
    // Unrelated Retail Sales Rahul & HR Admin Priya are outside Aarav's reporting tree
    expect(aaravVisible.has(rahulEmpUser.employeeId!)).toBe(false);
    expect(aaravVisible.has(priyaHrUser.employeeId!)).toBe(false);

    const hrVisible = getVisibleEmployeeIds({
      snapshot: snap,
      currentUser: priyaHrUser,
      effectiveRole: "HRAdmin",
      isPlatformOwner: false,
    });
    expect(hrVisible.size).toBe(snap.employees.length);
  });

  it("keeps PlatformOwner outside client tenants until Inspect is triggered, then exits cleanly", async () => {
    const auth = await hrmsApi.login({
      identifier: "platform@servicedial.in",
      password: "demo1234",
    });
    const { result } = renderHook(() => useSession(), { wrapper: makeSessionWrapper() });

    await act(async () => {
      result.current.completePlatformLogin(auth.platformOwner!);
    });
    expect(result.current.isPlatformOwner).toBe(true);
    expect(result.current.inspectedTenantId).toBeNull();
    expect(result.current.activeTenantId).toBe("");

    await act(async () => {
      await result.current.inspectCompany("tenant-hr-wb");
    });
    await waitFor(() => expect(result.current.snapshot?.company.id).toBe("tenant-hr-wb"));
    expect(result.current.inspectedTenantId).toBe("tenant-hr-wb");

    act(() => {
      result.current.exitInspection();
    });
    expect(result.current.inspectedTenantId).toBeNull();
    expect(result.current.activeTenantId).toBe("");
  });
});
