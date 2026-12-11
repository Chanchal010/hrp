import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HRProvider, useHR } from "@/components/hr/hr-context";

describe("HR dashboard interactions", () => {
  it("adds an employee to the directory", () => {
    const { result } = renderHook(() => useHR(), { wrapper: HRProvider });
    act(() => result.current.addEmployee({ name: "Neha Kapoor", email: "neha@example.com", department: "Engineering", location: "Bengaluru", type: "Full-time", manager: "Priya Menon" }));
    expect(result.current.employees[0]?.name).toBe("Neha Kapoor");
    expect(result.current.employees[0]?.kyc).toBe("Pending");
  });

  it("keeps leave decisions consistent across requests and overview approvals", () => {
    const { result } = renderHook(() => useHR(), { wrapper: HRProvider });
    act(() => result.current.resolveApproval("AP-1048", "Approved"));
    expect(result.current.leaveRequests.find((request) => request.id === "LR-1048")?.status).toBe("Approved");
    expect(result.current.approvals.some((approval) => approval.leaveId === "LR-1048")).toBe(false);
  });

  it("creates a pending approval when leave is requested", () => {
    const { result } = renderHook(() => useHR(), { wrapper: HRProvider });
    act(() => result.current.applyLeave({ employee: "Aarav Sharma", type: "Casual Leave", dates: "18 Dec 2026", days: 1, reason: "Personal work" }));
    const request = result.current.leaveRequests[0];
    expect(request?.status).toBe("Pending");
    expect(result.current.approvals[0]?.leaveId).toBe(request?.id);
  });

  it("toggles the punch state", () => {
    const { result } = renderHook(() => useHR(), { wrapper: HRProvider });
    act(() => result.current.togglePunch());
    expect(result.current.punchedIn).toBe(true);
    act(() => result.current.togglePunch());
    expect(result.current.punchedIn).toBe(false);
  });
});