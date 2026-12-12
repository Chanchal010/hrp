import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Lock,
  Play,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import {
  FnfGratuityTab,
  PayslipPreviewDialog,
  StatutoryTaxTab,
  StructuresTab,
} from "@/components/payroll/payroll-subpanels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/context/session-context";
import { formatINR } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import { cn } from "@/lib/utils";
import type { PayrollVariableItem, PayslipSnapshot } from "@/types/hrms";

export const Route = createFileRoute("/payroll")({
  component: PayrollPage,
});

const STEPS = [
  "Attendance & LWP Sync",
  "Variables, OT & Arrears",
  "Statutory & Tax Audit",
  "Lock & Bank/ECR Export",
];

function downloadFile(filename: string, content: string, mime = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function PayrollPage() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    effectiveRole,
    isPlatformOwner,
    hasPermission,
    invalidateTenant,
  } = useSession();

  const canViewCompany = isPlatformOwner || hasPermission("payroll:run");
  const canExecutePayroll = !isPlatformOwner && hasPermission("payroll:run");
  const canLock = !isPlatformOwner && hasPermission("payroll:lock");
  const isSelfOnly = effectiveRole === "Employee" || !canViewCompany;

  const runs = snapshot?.payrollRuns ?? [];
  const employees = snapshot?.employees ?? [];
  const selfEmpId = currentUser?.employeeId ?? employees[0]?.id ?? "";

  const [selectedMonthKey, setSelectedMonthKey] = useState(
    runs[runs.length - 1]?.monthKey ?? "2026-12",
  );
  const activeRun = runs.find((r) => r.monthKey === selectedMonthKey) ?? runs[runs.length - 1];

  const [previewSlip, setPreviewSlip] = useState<PayslipSnapshot | null>(null);
  const [inspectWorking, setInspectWorking] = useState<PayslipSnapshot | null>(null);
  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);

  const [varOpen, setVarOpen] = useState(false);
  const [varForm, setVarForm] = useState({
    employeeId: employees[0]?.id ?? "",
    componentName: "Performance Bonus",
    kind: "Bonus" as PayrollVariableItem["kind"],
    amount: "5000",
    deductFullTaxThisMonth: false,
    note: "Monthly incentive",
  });

  const empMap = new Map(employees.map((e) => [e.id, e]));

  const scopedSlips = activeRun
    ? isSelfOnly
      ? activeRun.payslips.filter((p) => p.employeeId === selfEmpId)
      : activeRun.payslips
    : [];

  const isLocked = activeRun?.status === "Locked";
  const totalNet = scopedSlips.filter((s) => !s.withheld).reduce((sum, s) => sum + s.netPay, 0);
  const totalGross = scopedSlips.reduce((sum, s) => sum + s.grossEarned, 0);
  const wageAlerts = scopedSlips.filter((s) => s.belowFiftyPercentRule).length;

  async function runCompute(step?: 1 | 2 | 3 | 4) {
    if (!currentUser || !activeRun) return;
    try {
      await hrmsApi.computePayrollRun(activeTenantId, currentUser, activeRun.id, step);
      await invalidateTenant();
      toast.success(`Payroll recomputed for ${activeRun.label}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Compute failed");
    }
  }

  async function handleAddVariable(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !activeRun) return;
    try {
      await hrmsApi.addPayrollVariable(activeTenantId, currentUser, activeRun.id, {
        employeeId: varForm.employeeId || employees[0]!.id,
        componentName: varForm.componentName,
        kind: varForm.kind,
        amount: Number(varForm.amount),
        deductFullTaxThisMonth: varForm.deductFullTaxThisMonth,
        note: varForm.note,
      });
      await hrmsApi.computePayrollRun(activeTenantId, currentUser, activeRun.id, 3);
      await invalidateTenant();
      setVarOpen(false);
      toast.success("Adjustment applied & payroll recalculated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add variable");
    }
  }

  async function handleLockRun() {
    if (!currentUser || !activeRun) return;
    try {
      await hrmsApi.lockPayrollRun(activeTenantId, currentUser, activeRun.id);
      await invalidateTenant();
      setLockConfirmOpen(false);
      toast.success(`${activeRun.label} payroll locked`, {
        description: "Snapshots frozen; Attendance & LWP for this month are now locked.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Lock blocked");
    }
  }

  function exportBankNeft() {
    if (!activeRun) return;
    const rows = [
      ["Emp Code", "Name", "Bank Account", "IFSC", "Net Pay (INR)", "Status"],
      ...activeRun.payslips
        .filter((s) => !s.withheld)
        .map((s) => {
          const emp = empMap.get(s.employeeId);
          return [
            s.empCode,
            s.employeeName,
            emp?.bankAccount ?? "",
            emp?.bankIfsc ?? "",
            String(s.netPay),
            "NEFT_READY",
          ];
        }),
    ];
    downloadFile(
      `servicedial-${activeRun.monthKey}-bank-neft.csv`,
      rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n"),
    );
    toast.success("Bank NEFT payout sheet downloaded");
  }

  function exportEpfoEcr() {
    if (!activeRun) return;
    const lines = activeRun.payslips
      .filter((s) => s.epfEmployee > 0)
      .map((s) => {
        const uan = empMap.get(s.employeeId)?.uan || "000000000000";
        const epfWage = Math.min(s.statutoryWageBase, 15000);
        return [
          uan,
          s.employeeName,
          s.grossEarned,
          epfWage,
          epfWage,
          epfWage,
          s.epfEmployee,
          s.epfEmployerEps,
          s.epfEmployerEpf,
          s.lwpDays + s.absentDays,
          0,
        ].join("#~#");
      });
    downloadFile(
      `servicedial-${activeRun.monthKey}-epfo-ecr.txt`,
      lines.join("\n"),
      "text/plain;charset=utf-8",
    );
    toast.success("EPFO ECR (#~# format) downloaded");
  }

  return (
    <div>
      <PageHeader
        title={isSelfOnly ? "My payslips & tax declarations" : "Payroll & statutory engine"}
        description={
          isSelfOnly
            ? "View your frozen monthly payslips and FY 2026–27 tax declarations."
            : "Controlled 4-step Indian payroll pipeline: Attendance/LWP sync, Code on Wages 50% rule, WB PT Oct 2026, TDS smoothing & FnF Gratuity."
        }
        actions={
          <div className="flex items-center gap-2.5">
            <Select value={activeRun?.monthKey ?? ""} onValueChange={setSelectedMonthKey}>
              <SelectTrigger className="h-10 w-44">
                <CalendarDays className="mr-2 h-4 w-4" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {runs.map((r) => (
                  <SelectItem key={r.id} value={r.monthKey}>
                    {r.label} ({r.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeRun ? <StatusBadge status={isLocked ? "Complete" : "In progress"} /> : null}
          </div>
        }
      />

      <Tabs defaultValue={isSelfOnly ? "payslips" : "run"} className="space-y-5">
        <TabsList className="flex-wrap">
          {!isSelfOnly ? (
            <TabsTrigger value="run">
              {isPlatformOwner ? "Payroll Snapshot (Read-Only)" : "Run Payroll Wizard"}
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="payslips">
            {isSelfOnly ? "My Payslips" : "Payslips & Preview"} ({scopedSlips.length})
          </TabsTrigger>
          {!isSelfOnly ? (
            <TabsTrigger value="structures">Structures &amp; 50% Tester</TabsTrigger>
          ) : null}
          <TabsTrigger value="statutory">Tax Slabs &amp; WB PT</TabsTrigger>
          {!isSelfOnly ? <TabsTrigger value="fnf">Exit FnF &amp; Gratuity</TabsTrigger> : null}
        </TabsList>

        {!isSelfOnly && activeRun ? (
          <TabsContent value="run" className="space-y-5">
            {/* 4-Step Stepper */}
            <Card className="p-5">
              <div className="grid gap-3 md:grid-cols-4">
                {STEPS.map((label, i) => {
                  const num = (i + 1) as 1 | 2 | 3 | 4;
                  const done = isLocked || num < activeRun.step;
                  const current = !isLocked && num === activeRun.step;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={isLocked || !canExecutePayroll}
                      onClick={() => canExecutePayroll && void runCompute(num)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                        current
                          ? "border-primary/30 bg-primary-soft"
                          : "border-transparent hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                          done
                            ? "border-success bg-success text-success-soft"
                            : current
                              ? "border-primary bg-primary text-primary-foreground"
                              : "bg-card text-muted-foreground",
                        )}
                      >
                        {done ? <Check className="h-4 w-4" /> : num}
                      </span>
                      <span>
                        <span className="block text-xs font-semibold">{label}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {done ? "Completed" : current ? "Active step" : "Pending"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Step 2 / Variables Bar */}
            {isPlatformOwner ? (
              <Card className="flex items-center justify-between border-info/30 bg-info-soft/40 p-4 text-xs">
                <span className="font-semibold text-foreground">
                  PlatformOwner Support Read-Only Mode — Payroll execution, adjustments, and locking
                  are reserved for client PayrollAdmin / TenantOwner.
                </span>
              </Card>
            ) : !isLocked ? (
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs">
                  <p className="font-semibold text-foreground">
                    Synced Adjustments &amp; Overtime ({activeRun.variables.length} entries)
                  </p>
                  <p className="text-muted-foreground">
                    Supports Bonuses, Leave Encashment, LWP Reversals, and +/- Salary Arrears.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setVarOpen(true)}>
                    <Plus />
                    Add Variable / Arrear / EMI
                  </Button>
                  <Button size="sm" onClick={() => void runCompute(3)}>
                    <Play />
                    Recompute Register
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="flex items-center justify-between border-success/30 bg-success-soft p-4 text-xs text-success">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Payroll Locked on {activeRun.lockedAt} by {activeRun.lockedByName} — Attendance
                  &amp; LWP are frozen.
                </span>
              </Card>
            )}

            {/* Step 3 Payroll Audit Grid */}
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
                <SectionTitle
                  title={`Payroll calculation grid · ${activeRun.label}`}
                  description={`Total Gross ${formatINR(totalGross)} · Net Payable ${formatINR(totalNet)} · ${wageAlerts} below 50% Wage Rule`}
                />
                {wageAlerts > 0 ? (
                  <Badge variant="warning" className="gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    {wageAlerts} 50% Wage Add-Back
                  </Badge>
                ) : null}
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>Employee</TableHead>
                    <TableHead>Paid Days</TableHead>
                    <TableHead>Gross</TableHead>
                    <TableHead>EPF / ESIC</TableHead>
                    <TableHead>WB PT</TableHead>
                    <TableHead>LWF</TableHead>
                    <TableHead>TDS</TableHead>
                    <TableHead>Net Pay</TableHead>
                    <TableHead className="text-right">Inspect</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scopedSlips.map((slip) => (
                    <TableRow key={slip.id} className={slip.withheld ? "opacity-60" : undefined}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar name={slip.employeeName} className="h-8 w-8" />
                          <div>
                            <p className="font-semibold">
                              {slip.employeeName}
                              {slip.belowFiftyPercentRule ? (
                                <Badge variant="warning" className="ml-1.5 text-[10px]">
                                  &lt;50% Wage
                                </Badge>
                              ) : null}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {slip.empCode} · {slip.taxRegime}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {slip.paidDays}/{slip.cycleDays}
                      </TableCell>
                      <TableCell className="tabular-nums">{formatINR(slip.grossEarned)}</TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {formatINR(slip.epfEmployee + slip.esicEmployee)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {formatINR(slip.professionalTax)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {formatINR(slip.lwfEmployee)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-muted-foreground">
                        {formatINR(slip.monthlyTds)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "font-semibold tabular-nums",
                          slip.netPay < 0 && "text-destructive",
                        )}
                      >
                        {formatINR(slip.netPay)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setInspectWorking(slip)}
                          >
                            Working
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setPreviewSlip(slip)}>
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/30 px-5 py-4">
                <div className="text-xs text-muted-foreground">
                  Total Net Disbursable (excluding withheld):{" "}
                  <strong className="text-sm text-foreground">{formatINR(totalNet)}</strong>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isLocked && canLock ? (
                    <Button onClick={() => setLockConfirmOpen(true)}>
                      <Lock />
                      Approve &amp; Lock Payroll
                    </Button>
                  ) : null}
                  <Button variant="outline" onClick={exportBankNeft}>
                    <FileSpreadsheet />
                    Bank NEFT Sheet
                  </Button>
                  <Button variant="outline" onClick={exportEpfoEcr}>
                    <Download />
                    EPFO ECR (.txt)
                  </Button>
                </div>
              </div>
            </Card>
          </TabsContent>
        ) : null}

        <TabsContent value="payslips">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title={`Payslips · ${activeRun?.label ?? ""}`}
                description="Matches exact backend Typst PDF layout."
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Employee</TableHead>
                  <TableHead>Paid Days</TableHead>
                  <TableHead>Gross</TableHead>
                  <TableHead>Deductions</TableHead>
                  <TableHead>Net Pay</TableHead>
                  <TableHead className="text-right">Preview PDF</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scopedSlips.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-semibold">
                      {s.employeeName} ({s.empCode})
                    </TableCell>
                    <TableCell>
                      {s.paidDays}/{s.cycleDays}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatINR(s.grossEarned)}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {formatINR(s.totalDeductions)}
                    </TableCell>
                    <TableCell className="font-semibold tabular-nums">
                      {formatINR(s.netPay)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setPreviewSlip(s)}>
                        <Eye />
                        Preview Payslip
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {!isSelfOnly ? (
          <TabsContent value="structures">
            <StructuresTab />
          </TabsContent>
        ) : null}

        <TabsContent value="statutory">
          <StatutoryTaxTab />
        </TabsContent>

        {!isSelfOnly ? (
          <TabsContent value="fnf">
            <FnfGratuityTab />
          </TabsContent>
        ) : null}
      </Tabs>

      {/* Inspect Working Sheet */}
      <Sheet
        open={Boolean(inspectWorking)}
        onOpenChange={(open) => {
          if (!open) setInspectWorking(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {inspectWorking ? (
            <>
              <SheetHeader className="border-b pb-4">
                <SheetTitle>Calculation Audit: {inspectWorking.employeeName}</SheetTitle>
                <SheetDescription>
                  {activeRun?.label} · {inspectWorking.empCode}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 py-4 text-xs">
                <div className="rounded-xl border p-4 space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-muted-foreground">
                    50% Wage Rule &amp; Statutory Base
                  </p>
                  <div className="flex justify-between">
                    <span>Basic Earned:</span>
                    <strong>{formatINR(inspectWorking.basicEarned)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Code on Wages Adjusted Base:</span>
                    <strong>{formatINR(inspectWorking.statutoryWageBase)}</strong>
                  </div>
                  {inspectWorking.belowFiftyPercentRule ? (
                    <p className="flex items-center gap-1 pt-1 text-warning">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Basic is under 50% of Gross; excess allowances added back for EPF/Gratuity.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-xl border p-4 space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-muted-foreground">
                    Monthly TDS Smoothing ({inspectWorking.taxRegime} Regime)
                  </p>
                  <div className="flex justify-between">
                    <span>Projected Annual Tax:</span>
                    <strong>{formatINR(inspectWorking.annualTaxProjected)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>YTD Paid Before This Cycle:</span>
                    <strong>{formatINR(inspectWorking.ytdTaxPaidBefore)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Remaining FY Months:</span>
                    <strong>{inspectWorking.remainingFyMonths} months</strong>
                  </div>
                  <div className="flex justify-between border-t pt-1.5 font-semibold">
                    <span>This Month Smoothed TDS:</span>
                    <span>{formatINR(inspectWorking.monthlyTds)}</span>
                  </div>
                </div>

                {!isLocked && canExecutePayroll && activeRun ? (
                  <Button
                    variant={inspectWorking.withheld ? "default" : "outline"}
                    className="w-full"
                    onClick={async () => {
                      if (!currentUser) return;
                      await hrmsApi.toggleSalaryWithheld(
                        activeTenantId,
                        currentUser,
                        activeRun.id,
                        inspectWorking.employeeId,
                      );
                      await invalidateTenant();
                      setInspectWorking(null);
                      toast.info("Withhold status updated");
                    }}
                  >
                    {inspectWorking.withheld
                      ? "Release Withheld Salary"
                      : "Withhold Salary From Payout"}
                  </Button>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Add Variable Dialog */}
      <Dialog open={varOpen} onOpenChange={setVarOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add Payroll Adjustment / Variable</DialogTitle>
            <DialogDescription>
              Use negative amount for downward salary arrears or EMI recovery.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddVariable} className="space-y-3.5">
            <label className="grid gap-1 text-xs font-medium">
              Employee
              <Select
                value={varForm.employeeId || employees[0]?.id || ""}
                onValueChange={(employeeId) => setVarForm({ ...varForm, employeeId })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name} ({e.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Adjustment Kind
              <Select
                value={varForm.kind}
                onValueChange={(k) =>
                  setVarForm({ ...varForm, kind: k as PayrollVariableItem["kind"] })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bonus">Bonus / Incentive (+)</SelectItem>
                  <SelectItem value="Arrear">Salary Revision Arrear (+/-)</SelectItem>
                  <SelectItem value="LwpCorrection">LWP Reversal Correction (+)</SelectItem>
                  <SelectItem value="LoanEmi">Loan / Advance EMI (-)</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-xs font-medium">
                Label
                <Input
                  required
                  value={varForm.componentName}
                  onChange={(e) => setVarForm({ ...varForm, componentName: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Amount (₹)
                <Input
                  required
                  type="number"
                  value={varForm.amount}
                  onChange={(e) => setVarForm({ ...varForm, amount: e.target.value })}
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={varForm.deductFullTaxThisMonth}
                onCheckedChange={(v) =>
                  setVarForm({ ...varForm, deductFullTaxThisMonth: Boolean(v) })
                }
              />
              <span>Deduct full incremental TDS in this cycle</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVarOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Apply &amp; Recompute</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lock Confirm Dialog */}
      <Dialog open={lockConfirmOpen} onOpenChange={setLockConfirmOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Confirm Payroll Lock ({activeRun?.label})</DialogTitle>
            <DialogDescription>
              Freezes {scopedSlips.length} payslip snapshots permanently and locks Attendance,
              Overtime, and LWP modifications for {activeRun?.label}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLockConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleLockRun()}>
              <Lock />
              Lock &amp; Freeze Payroll
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payslip Preview */}
      <PayslipPreviewDialog
        payslip={previewSlip}
        companyName={snapshot?.company.legalName ?? "ServiceDial"}
        companyPan={snapshot?.company.pan ?? ""}
        employeePan={previewSlip ? (empMap.get(previewSlip.employeeId)?.pan ?? "") : ""}
        employeeUan={previewSlip ? (empMap.get(previewSlip.employeeId)?.uan ?? "") : ""}
        monthLabel={activeRun?.label ?? ""}
        onClose={() => setPreviewSlip(null)}
      />
    </div>
  );
}
