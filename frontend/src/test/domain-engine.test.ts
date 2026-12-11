import { describe, expect, it } from "vitest";

import {
  calculateLeavePreview,
  computeAnnualNewRegimeTax,
  computeGratuityEstimate,
  computeWestBengalPt,
  evaluateShiftWindow,
  haversineMeters,
} from "@/lib/domain-engine";
import { defaultLeaveTypesForTenant } from "@/services/mock-db";

describe("Indian HRMS & Statutory Domain Engine", () => {
  it("applies West Bengal Oct 1, 2026 PT slabs and retains legacy slabs pre-Oct 2026", () => {
    expect(computeWestBengalPt(20000, "2026-12-31")).toBe(0);
    expect(computeWestBengalPt(25000, "2026-12-31")).toBe(100);
    expect(computeWestBengalPt(45000, "2026-12-31")).toBe(140);
    expect(computeWestBengalPt(85000, "2026-12-31")).toBe(170);
    expect(computeWestBengalPt(125000, "2026-12-31")).toBe(208);

    // Historical pre-Oct 2026 slab
    expect(computeWestBengalPt(125000, "2026-09-30")).toBe(200);
  });

  it("calculates FY26-27 New Tax Regime zero tax up to 12.75L via Sec 87A and applies Marginal Relief", () => {
    expect(computeAnnualNewRegimeTax(1_275_000)).toBe(0);
    // Just above 12.75L (12.85L -> taxable 12.10L -> excess 10k capped before 4% cess = 10,400)
    expect(computeAnnualNewRegimeTax(1_285_000)).toBe(10_400);
  });

  it("grants 1-year pro-rata Gratuity to Fixed-Term Employees vs 5-year rule for Permanent staff", () => {
    const fte = computeGratuityEstimate({
      employmentType: "FixedTerm",
      dateOfJoining: "2025-07-01",
      relievingDate: "2026-12-31",
      monthlyCtc: 62000,
    });
    expect(fte.eligible).toBe(true);
    expect(fte.gratuityAmount).toBeGreaterThan(0);

    const permUnder5 = computeGratuityEstimate({
      employmentType: "Permanent",
      dateOfJoining: "2024-01-01",
      relievingDate: "2026-12-31",
      monthlyCtc: 62000,
    });
    expect(permUnder5.eligible).toBe(false);
    expect(permUnder5.gratuityAmount).toBe(0);
  });

  it("validates overnight shifts and blocks circular >=24h shift buffers", () => {
    const night = evaluateShiftWindow("22:00", "06:00", 60, 60);
    expect(night.isOvernight).toBe(true);
    expect(night.isValid).toBe(true);

    const circular = evaluateShiftWindow("00:00", "23:00", 60, 60);
    expect(circular.isValid).toBe(false);
  });

  it("computes leave holiday exclusions, sandwich rule, and FIFO Carry-Forward split", () => {
    const leaveTypes = defaultLeaveTypesForTenant("t1");
    const el = leaveTypes.find((l) => l.code === "EL")!;
    const cl = leaveTypes.find((l) => l.code === "CL")!;
    const cal = {
      id: "cal",
      tenantId: "t1",
      name: "WB",
      year: 2026,
      state: "West Bengal",
      entries: [
        { id: "h1", date: "2026-12-13", name: "Sunday", isWeeklyOff: true, isHalfDay: false },
      ],
    };

    const elSplit = calculateLeavePreview({
      fromDate: "2026-12-11",
      toDate: "2026-12-14",
      isHalfDay: false,
      halfDayDate: null,
      leaveType: el,
      calendar: cal,
      cfBalance: 2,
      cfExpiryDate: "2027-03-31",
    });
    expect(elSplit.excludedHolidays).toBe(1);
    expect(elSplit.netLeaveDays).toBe(3);
    expect(elSplit.cfSplitDays).toBe(2);
    expect(elSplit.newSplitDays).toBe(1);

    const clSandwich = calculateLeavePreview({
      fromDate: "2026-12-12",
      toDate: "2026-12-14",
      isHalfDay: false,
      halfDayDate: null,
      leaveType: cl,
      calendar: cal,
      cfBalance: 0,
      cfExpiryDate: null,
    });
    expect(clSandwich.excludedHolidays).toBe(0);
    expect(clSandwich.netLeaveDays).toBe(3);
  });

  it("computes Haversine GPS distance accurately for branch geofences", () => {
    const sameSpot = haversineMeters(22.5726, 88.4317, 22.5726, 88.4317);
    expect(sameSpot).toBe(0);
    const farAway = haversineMeters(22.5726, 88.4317, 22.5958, 88.2636);
    expect(farAway).toBeGreaterThan(15_000);
  });
});
