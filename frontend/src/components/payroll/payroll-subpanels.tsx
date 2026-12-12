import { useState, type FormEvent } from "react";
import { Building2, Check, Printer, ShieldAlert, UserMinus, X } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import {
  computeGratuityEstimate,
  computeWestBengalPt,
  formatINR,
  maskPan,
} from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { PayslipSnapshot, TaxRegime } from "@/types/hrms";
import { EmployeeAvatar, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function StructuresTab() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();
  const canRun = !isPlatformOwner && hasPermission("payroll:run");

  const structures = snapshot?.salaryStructures ?? [];
  const components = snapshot?.salaryComponents ?? [];
  const employees = snapshot?.employees ?? [];

  const [sampleCtc, setSampleCtc] = useState("45000");
  const [sampleMode, setSampleMode] = useState<"50" | "38">("50");

  const ctcVal = Math.max(0, Number(sampleCtc) || 0);
  const basicRatio = sampleMode === "50" ? 0.5 : 0.38;
  const basicSim = Math.round(ctcVal * basicRatio);
  const hraSim = Math.round(basicSim * 0.4);
  const specialSim = Math.max(0, ctcVal - basicSim - hraSim);
  const addBack = sampleMode === "38" ? Math.round(ctcVal * 0.5 - basicSim) : 0;
  const statWage = basicSim + addBack;
  const epfSim = Math.round(Math.min(statWage, 15000) * 0.12);
  const esicSim = ctcVal <= 21000 ? Math.ceil(ctcVal * 0.0075) : 0;
  const ptSim = computeWestBengalPt(ctcVal, "2026-12-31");

  async function reassignStructure(
    empId: string,
    structureId: string,
    ctc: number,
    regime: TaxRegime,
  ) {
    if (!currentUser) return;
    try {
      await hrmsApi.assignSalaryStructure(
        activeTenantId,
        currentUser,
        empId,
        structureId,
        ctc,
        regime,
      );
      await invalidateTenant();
      toast.success("Salary structure assignment updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle
              title="Code on Wages 50% Rule & AST Formula Sandbox"
              description="Tests component dependencies cleanly; prevents prorating smoothed TDS."
            />
          </div>
          <div className="space-y-4 p-5 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 font-medium">
                Sample Monthly CTC (₹)
                <Input
                  type="number"
                  min={5000}
                  value={sampleCtc}
                  onChange={(e) => setSampleCtc(e.target.value)}
                />
              </label>
              <label className="grid gap-1 font-medium">
                Structure Formula Preset
                <Select value={sampleMode} onValueChange={(v) => setSampleMode(v as "50" | "38")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="50">Standard (`ctc * 0.50` Basic)</SelectItem>
                    <SelectItem value="38">Legacy (`ctc * 0.38` Basic)</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>

            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  Basic Ratio: {Math.round(basicRatio * 100)}% of Remuneration
                </span>
                <Badge variant={sampleMode === "50" ? "success" : "warning"}>
                  {sampleMode === "50"
                    ? "50% Rule Compliant"
                    : `Add-Back +${formatINR(addBack)} Statutory Base`}
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-3">
                <div>
                  Basic: <strong>{formatINR(basicSim)}</strong>
                </div>
                <div>
                  HRA: <strong>{formatINR(hraSim)}</strong>
                </div>
                <div>
                  Special: <strong>{formatINR(specialSim)}</strong>
                </div>
                <div>
                  Statutory Wage Base: <strong>{formatINR(statWage)}</strong>
                </div>
                <div>
                  Employee EPF (12%): <strong>{formatINR(epfSim)}</strong>
                </div>
                <div>
                  ESIC / WB PT:{" "}
                  <strong>
                    {formatINR(esicSim)} / {formatINR(ptSim)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle
              title="Salary Components & Proration Guardrails"
              description="TDS is locked against payment-day proration to avoid double-deduction."
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead>Component</TableHead>
                <TableHead>Formula</TableHead>
                <TableHead>Flags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {components.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <p className="text-xs font-semibold">{c.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{c.code}</p>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {c.formula ?? "Tax Engine"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {c.dependsOnPaymentDays ? (
                        <Badge variant="secondary" className="text-[10px]">
                          Prorates
                        </Badge>
                      ) : null}
                      {c.isStatutoryTds ? (
                        <Badge variant="info" className="text-[10px]">
                          No Proration (Safe TDS)
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <SectionTitle
            title="Employee CTC & Structure Assignments"
            description="Switch employees from Legacy 38% to Standard 50% or update FY 2026-27 Tax Regime."
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Employee</TableHead>
              <TableHead>Assigned Structure</TableHead>
              <TableHead>Monthly CTC</TableHead>
              <TableHead>Tax Regime</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {employees.map((emp) => (
              <TableRow key={emp.id}>
                <TableCell className="font-semibold">
                  {emp.name} ({emp.code})
                </TableCell>
                <TableCell className="w-64">
                  <Select
                    disabled={!canRun}
                    value={emp.salaryStructureId}
                    onValueChange={(v) =>
                      void reassignStructure(emp.id, v, emp.monthlyCtc, emp.taxRegime)
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {structures.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="font-semibold tabular-nums">
                  {formatINR(emp.monthlyCtc)}
                </TableCell>
                <TableCell className="w-40">
                  <Select
                    disabled={!canRun}
                    value={emp.taxRegime}
                    onValueChange={(v) =>
                      void reassignStructure(
                        emp.id,
                        emp.salaryStructureId,
                        emp.monthlyCtc,
                        v as TaxRegime,
                      )
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="New">New Regime</SelectItem>
                      <SelectItem value="Old">Old Regime</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function StatutoryTaxTab() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();
  const canViewAll = isPlatformOwner || hasPermission("payroll:run");
  const canReview = !isPlatformOwner && hasPermission("payroll:run");
  const [wbPeriod, setWbPeriod] = useState<"OCT_2026" | "PRE_OCT_2026">("OCT_2026");

  const allDeclarations = snapshot?.taxDeclarations ?? [];
  const declarations = canViewAll
    ? allDeclarations
    : allDeclarations.filter((d) => d.employeeId === currentUser?.employeeId);
  const empMap = new Map((snapshot?.employees ?? []).map((e) => [e.id, e]));

  async function reviewProof(id: string, status: "Verified" | "Rejected") {
    if (!currentUser) return;
    await hrmsApi.verifyTaxDeclaration(activeTenantId, currentUser, id, status);
    await invalidateTenant();
    toast.success(`Tax proof marked ${status}`);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle
              title="FY 2026–27 New Tax Regime (Default)"
              description="Includes ₹75,000 Std Deduction, Sec 87A ₹60,000 Rebate (zero tax <= ₹12.75L salaried), Marginal Relief & 4% Cess."
            />
          </div>
          <div className="divide-y text-xs">
            {[
              ["Up to ₹4,00,000", "0% (Nil)"],
              ["₹4,00,001 – ₹8,00,000", "5%"],
              ["₹8,00,001 – ₹12,00,000", "10% (Rebated under Sec 87A up to ₹12.75L gross)"],
              ["₹12,00,001 – ₹16,00,000", "15% (Marginal relief applied near 12L)"],
              ["₹16,00,001 – ₹20,00,000", "20%"],
              ["₹20,00,001 – ₹24,00,000", "25%"],
              ["Above ₹24,00,000", "30% (+ 4% Health & Education Cess)"],
            ].map(([slab, rate]) => (
              <div key={slab} className="flex items-center justify-between px-5 py-2.5">
                <span className="font-medium">{slab}</span>
                <Badge variant="secondary">{rate}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
            <div>
              <h3 className="font-display text-base font-bold">
                West Bengal PT (Date-Versioned) &amp; LWF
              </h3>
              <p className="text-xs text-muted-foreground">
                Automatically selects slab version from payroll period end date.
              </p>
            </div>
            <Select
              value={wbPeriod}
              onValueChange={(v) => setWbPeriod(v as "OCT_2026" | "PRE_OCT_2026")}
            >
              <SelectTrigger className="h-9 w-48 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="OCT_2026">Effective 01 Oct 2026</SelectItem>
                <SelectItem value="PRE_OCT_2026">Legacy Pre-Oct 2026</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="divide-y text-xs">
            {(wbPeriod === "OCT_2026"
              ? [
                  ["Up to ₹20,000", "Nil (₹0)"],
                  ["₹20,001 – ₹30,000", "₹100 / mo"],
                  ["₹30,001 – ₹50,000", "₹140 / mo"],
                  ["₹50,001 – ₹1,00,000", "₹170 / mo"],
                  ["Above ₹1,00,000", "₹208 / mo (Max ₹2,496/yr)"],
                ]
              : [
                  ["Up to ₹10,000", "Nil (₹0)"],
                  ["₹10,001 – ₹15,000", "₹110 / mo"],
                  ["₹15,001 – ₹25,000", "₹130 / mo"],
                  ["₹25,001 – ₹40,000", "₹150 / mo"],
                  ["Above ₹40,000", "₹200 / mo"],
                ]
            ).map(([slab, tax]) => (
              <div key={slab} className="flex items-center justify-between px-5 py-2.5">
                <span className="font-medium">{slab}</span>
                <span className="font-semibold tabular-nums">{tax}</span>
              </div>
            ))}
            <div className="bg-muted/40 px-5 py-3 text-muted-foreground">
              <strong>WB LWF (Act 1974):</strong> Auto-deducted June &amp; December only (₹3 Emp /
              ₹30 Employer). <strong>EPF:</strong> 12% + 0.5% EDLI + 0.5% Admin.{" "}
              <strong>ESIC:</strong> 0.75% / 3.25% &le; ₹21,000.
            </div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <SectionTitle
            title="Employee Tax Declarations & Proof Verification (Old Regime)"
            description="Verified HRA/80C/80D proofs adjust projected FY TDS smoothing."
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Employee</TableHead>
              <TableHead>Regime</TableHead>
              <TableHead>Annual Rent (HRA)</TableHead>
              <TableHead>80C / 80D</TableHead>
              <TableHead>Proof Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {declarations.length ? (
              declarations.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-semibold">
                    {empMap.get(d.employeeId)?.name ?? "Employee"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{d.regime}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatINR(d.annualRentPaid)} ({d.isMetroCity ? "50% Metro" : "40%"})
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatINR(d.section80C)} / {formatINR(d.section80D)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={d.proofStatus === "Verified" ? "Verified" : "Review"} />
                  </TableCell>
                  <TableCell className="text-right">
                    {canReview && d.proofStatus !== "Verified" ? (
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-success"
                          onClick={() => void reviewProof(d.id, "Verified")}
                        >
                          <Check />
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-destructive"
                          onClick={() => void reviewProof(d.id, "Rejected")}
                        >
                          <X />
                        </Button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                  All employees are on Default New Tax Regime (zero proof paperwork needed).
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

export function FnfGratuityTab() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();
  const canLock = !isPlatformOwner && hasPermission("payroll:lock");

  const employees = snapshot?.employees ?? [];
  const noticeOrActive = employees.filter((e) => e.status !== "Left");
  const defaultNotice = noticeOrActive.find((e) => e.status === "Notice") ?? noticeOrActive[0];

  const [empId, setEmpId] = useState(defaultNotice?.id ?? "");
  const [relievingDate, setRelievingDate] = useState(defaultNotice?.relievingDate ?? "2026-12-31");
  const [noticePay, setNoticePay] = useState("0");
  const [loanRec, setLoanRec] = useState("0");

  const emp = employees.find((e) => e.id === empId) ?? defaultNotice;
  const gratuity = emp
    ? computeGratuityEstimate({
        employmentType: emp.employmentType,
        dateOfJoining: emp.dateOfJoining,
        relievingDate,
        monthlyCtc: emp.monthlyCtc,
      })
    : null;

  async function finalizeFnf(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !emp) return;
    try {
      const rec = await hrmsApi.createFnfSettlement(
        activeTenantId,
        currentUser,
        emp.id,
        relievingDate,
        Number(noticePay) || 0,
        Number(loanRec) || 0,
      );
      await invalidateTenant();
      toast.success(`FnF finalized for ${emp.name}: ${formatINR(rec.netSettlementPayable)}`, {
        description: "Employee marked Left and login access revoked automatically.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "FnF failed");
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <SectionTitle
            title="Full & Final (FnF) & Gratuity Calculator"
            description="Enforces Code on Social Security: Fixed-Term Employees qualify pro-rata at 1 year vs Permanent at 5 years (15/26 formula)."
          />
        </div>
        <form onSubmit={finalizeFnf} className="space-y-4 p-5 text-sm">
          <label className="grid gap-1 text-xs font-medium">
            Select Exiting Employee
            <Select
              value={emp?.id ?? ""}
              onValueChange={(id) => {
                setEmpId(id);
                const target = employees.find((x) => x.id === id);
                if (target?.relievingDate) setRelievingDate(target.relievingDate);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name} ({e.code} · {e.employmentType} · {e.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-xs font-medium">
              Relieving Date
              <Input
                required
                type="date"
                value={relievingDate}
                onChange={(e) => setRelievingDate(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Notice Pay (+/- ₹)
              <Input
                type="number"
                value={noticePay}
                onChange={(e) => setNoticePay(e.target.value)}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Loan Recovery (₹)
              <Input
                type="number"
                min={0}
                value={loanRec}
                onChange={(e) => setLoanRec(e.target.value)}
              />
            </label>
          </div>

          {emp && gratuity ? (
            <div className="space-y-2 rounded-xl border bg-muted/40 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  Service Tenure: {gratuity.serviceYearsExact} yrs (DOJ: {emp.dateOfJoining})
                </span>
                <Badge variant={gratuity.eligible ? "success" : "secondary"}>
                  {gratuity.eligible ? "Gratuity Eligible" : "Not Eligible"}
                </Badge>
              </div>
              <p className="text-muted-foreground">{gratuity.reason}</p>
              <div className="flex justify-between border-t pt-2 font-semibold">
                <span>Gratuity (15/26 on {formatINR(gratuity.statutoryWageBase)}):</span>
                <span>{formatINR(gratuity.gratuityAmount)}</span>
              </div>
            </div>
          ) : null}

          {canLock && emp && emp.status !== "Left" ? (
            <Button type="submit" variant="destructive">
              <UserMinus />
              Finalize FnF &amp; Mark Employee Left
            </Button>
          ) : null}
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b p-5">
          <SectionTitle
            title="Finalized Exit Settlements"
            description="Completed FnF records for this tenant."
          />
        </div>
        <div className="divide-y">
          {(snapshot?.fnfSettlements ?? []).length ? (
            snapshot!.fnfSettlements.map((f) => (
              <div key={f.id} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {empMap(employees, f.employeeId)?.name}
                  </span>
                  <Badge variant="success">{formatINR(f.netSettlementPayable)}</Badge>
                </div>
                <p className="text-muted-foreground">
                  Relieved: {f.relievingDate} · Tenure: {f.serviceYearsExact} yrs · Gratuity:{" "}
                  {formatINR(f.gratuityAmount)}
                </p>
              </div>
            ))
          ) : (
            <div className="py-12 text-center text-xs text-muted-foreground">
              No finalized FnF settlements yet. Try selecting Kabir Nair (Fixed-Term 1.5 yrs) on the
              left.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

function empMap(employees: Array<{ id: string; name: string }>, id: string) {
  return employees.find((e) => e.id === id);
}

export function PayslipPreviewDialog({
  payslip,
  companyName,
  companyPan,
  employeePan,
  employeeUan,
  monthLabel,
  onClose,
}: {
  payslip: PayslipSnapshot | null;
  companyName: string;
  companyPan: string;
  employeePan: string;
  employeeUan: string;
  monthLabel: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={payslip !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl rounded-2xl p-0">
        {payslip ? (
          <>
            <DialogHeader className="border-b px-6 py-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <DialogTitle>Payslip Preview (Typst PDF Layout)</DialogTitle>
                  <DialogDescription>
                    {companyName} (PAN: {companyPan}) · {monthLabel}
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="space-y-4 px-6 py-5">
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-4">
                <EmployeeAvatar name={payslip.employeeName} className="h-11 w-11" />
                <div>
                  <p className="font-semibold">
                    {payslip.employeeName} ({payslip.empCode})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {payslip.departmentName} · Paid {payslip.paidDays}/{payslip.cycleDays} days
                    {payslip.lwpDays > 0 ? ` (${payslip.lwpDays} LWP)` : ""} · PAN:{" "}
                    {maskPan(employeePan)} · UAN: {employeeUan || "—"}
                  </p>
                </div>
                <Badge
                  variant={payslip.withheld ? "destructive" : "success"}
                  className="ml-auto rounded-full"
                >
                  {payslip.withheld ? "Withheld" : `${payslip.taxRegime} Regime`}
                </Badge>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 text-xs">
                <div className="space-y-2 rounded-xl border p-4">
                  <p className="font-bold uppercase tracking-wider text-muted-foreground">
                    Earnings
                  </p>
                  <div className="flex justify-between">
                    <span>Basic Pay</span>
                    <span className="font-medium tabular-nums">
                      {formatINR(payslip.basicEarned)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>HRA</span>
                    <span className="font-medium tabular-nums">{formatINR(payslip.hraEarned)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Special Allowance</span>
                    <span className="font-medium tabular-nums">
                      {formatINR(payslip.specialEarned)}
                    </span>
                  </div>
                  {payslip.overtimePay > 0 ? (
                    <div className="flex justify-between">
                      <span>Overtime Pay</span>
                      <span className="font-medium tabular-nums">
                        {formatINR(payslip.overtimePay)}
                      </span>
                    </div>
                  ) : null}
                  {payslip.variableEarnings > 0 ? (
                    <div className="flex justify-between">
                      <span>Variable / Encashment</span>
                      <span className="font-medium tabular-nums">
                        {formatINR(payslip.variableEarnings)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t pt-2 font-bold">
                    <span>Gross Earned</span>
                    <span className="tabular-nums">{formatINR(payslip.grossEarned)}</span>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border p-4">
                  <p className="font-bold uppercase tracking-wider text-muted-foreground">
                    Deductions
                  </p>
                  <div className="flex justify-between">
                    <span>Employee EPF (12%)</span>
                    <span className="tabular-nums">{formatINR(payslip.epfEmployee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ESIC (0.75%)</span>
                    <span className="tabular-nums">{formatINR(payslip.esicEmployee)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Professional Tax (WB)</span>
                    <span className="tabular-nums">{formatINR(payslip.professionalTax)}</span>
                  </div>
                  {payslip.lwfEmployee > 0 ? (
                    <div className="flex justify-between">
                      <span>Labour Welfare Fund</span>
                      <span className="tabular-nums">{formatINR(payslip.lwfEmployee)}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span>Income Tax (TDS Smoothed)</span>
                    <span className="tabular-nums">{formatINR(payslip.monthlyTds)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2 font-bold">
                    <span>Total Deductions</span>
                    <span className="tabular-nums">{formatINR(payslip.totalDeductions)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-primary-soft px-5 py-4">
                <div>
                  <span className="text-sm font-semibold text-primary">Net Payable</span>
                  {payslip.belowFiftyPercentRule ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-warning">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      50% Wage Rule applied (Statutory base: {formatINR(payslip.statutoryWageBase)})
                    </p>
                  ) : null}
                </div>
                <span className="font-display text-2xl font-bold tabular-nums text-primary">
                  {formatINR(payslip.netPay)}
                </span>
              </div>

              <div className="rounded-lg bg-muted/40 px-4 py-2.5 text-[11px] text-muted-foreground">
                Employer Contributions (Off-Slip): EPF {formatINR(payslip.epfEmployerEpf)} + EPS{" "}
                {formatINR(payslip.epfEmployerEps)} + EDLI/Admin {formatINR(payslip.epfEdliAdmin)} +
                ESIC {formatINR(payslip.esicEmployer)} + LWF {formatINR(payslip.lwfEmployer)}
              </div>
            </div>
            <DialogFooter className="border-t bg-muted/40 px-6 py-4">
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button
                onClick={() => {
                  toast.info("Print dialog opened (Typst PDF backend connects next)");
                  window.print();
                }}
              >
                <Printer />
                Print / Save PDF
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
