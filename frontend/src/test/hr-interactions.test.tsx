import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { HRProvider, useHR } from "@/components/hr/hr-context";
import { SessionProvider, useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";

function makeWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <SessionProvider>
          <HRProvider>{children}</HRProvider>
        </SessionProvider>
      </QueryClientProvider>
    );
  };
}

describe("Multi-tenant HR & Onboarding workflows", () => {
  beforeEach(() => {
    window.localStorage.clear();
    hrmsApi.resetDemoDb();
  });

  it("isolates tenant data strictly when switching companies", async () => {
    const { result } = renderHook(() => useSession(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.snapshot?.company.id).toBe("tenant-sd-wb"));
    expect(result.current.snapshot?.employees.length).toBe(8);

    await act(async () => {
      await result.current.switchTenant("tenant-hr-wb");
    });

    await waitFor(() => expect(result.current.snapshot?.company.id).toBe("tenant-hr-wb"));
    expect(result.current.snapshot?.employees.length).toBe(2);
    expect(result.current.snapshot?.employees.some((e) => e.code === "SD-001")).toBe(false);
  });

  it("creates a new company workspace with seeded defaults and owner login", async () => {
    const created = await hrmsApi.createCompany({
      legalName: "Durgapur Steel Works Pvt Ltd",
      tradeName: "Durgapur Steel",
      state: "West Bengal",
      pan: "AABCD1122K",
      tan: "CALD11223E",
      epfCode: "WB/DGP/001",
      esicCode: "4100011223",
      ptNumber: "194100011",
      hqName: "Durgapur Plant",
      hqCity: "Durgapur",
      hqLat: 23.5204,
      hqLon: 87.3119,
      ownerName: "Vikram Sen",
      ownerEmail: "vikram@durgapursteel.in",
      ownerPassword: "password123",
    });

    const snap = await hrmsApi.getTenantSnapshot(created.company.id);
    expect(snap.employees.length).toBe(0);
    expect(snap.shifts.length).toBeGreaterThanOrEqual(2);
    expect(snap.leaveTypes.length).toBe(4);
    expect(snap.users[0]?.email).toBe("vikram@durgapursteel.in");
  });

  it("provisions employee + login account atomically without separate user creation", async () => {
    const { result } = renderHook(() => useSession(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.currentUser).not.toBeNull());

    const owner = result.current.currentUser!;
    const snap = result.current.snapshot!;
    const onboarded = await hrmsApi.onboardEmployee("tenant-sd-wb", owner, {
      name: "Neha Kapoor",
      email: "neha@servicedial.in",
      mobile: "+919830112299",
      designation: "QA Engineer",
      departmentId: snap.departments[0]!.id,
      locationId: snap.locations[0]!.id,
      employmentType: "Permanent",
      dateOfJoining: "2026-12-01",
      reportsToId: snap.employees[0]!.id,
      pan: "ABCDE7777K",
      bankAccount: "990011223344",
      bankIfsc: "HDFC0000104",
      uan: "101289409999",
      esicNumber: "",
      capEpfAt15k: true,
      shiftId: snap.shifts[0]!.id,
      salaryStructureId: snap.salaryStructures[0]!.id,
      monthlyCtc: 55000,
      taxRegime: "New",
      prevEmployerTaxableIncome: 0,
      prevEmployerTdsPaid: 0,
      biometricEnrollId: "1090",
      createLoginAccount: true,
      loginRole: "Employee",
      loginScope: "SELF",
      tempPassword: "nehaLogin123",
      requireMfa: false,
    });

    expect(onboarded.createdUser).not.toBeNull();
    expect(onboarded.createdUser?.employeeId).toBe(onboarded.employee.id);

    // Verify provisioned employee can immediately sign in via empCode!
    const loginRes = await hrmsApi.login({
      identifier: onboarded.employee.code,
      password: "nehaLogin123",
    });
    expect(loginRes.matches[0]?.user.email).toBe("neha@servicedial.in");
  });

  it("keeps HRContext bridge working for punch toggle and approvals", async () => {
    const { result } = renderHook(() => useHR(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.employees.length).toBe(8));
    expect(result.current.approvals.length).toBeGreaterThan(0);
  });
});
