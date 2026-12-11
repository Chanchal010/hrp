import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BadgeIndianRupee, Building2, CalendarDays, Check, CheckCircle2, Download, Eye, FileSpreadsheet, FileText, Landmark, Lock, LockOpen, Printer, ReceiptIndianRupee, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR, payrollRegister, type PayrollRecord } from "@/lib/hr-data";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/payroll")({
  head: () => pageHead("Payroll & Payslips | ServiceDial HRMS", "Run payroll, review statutory checks, preview payslips, lock the register, and export bank and ECR files."),
  component: PayrollPage,
});

const steps = ["Attendance", "Variables & OT", "Tax & Statutory", "Lock & Export"];
const statutory = [
  { label: "New Tax Regime", value: "All employees", status: "Complete", icon: ReceiptIndianRupee },
  { label: "Professional Tax", value: "7 states configured", status: "Complete", icon: Landmark },
  { label: "PF / ESIC", value: "92% coverage", status: "Complete", icon: ShieldCheck },
  { label: "50% Wage check", value: "2 exceptions", status: "Attention", icon: BadgeIndianRupee },
];

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function PayrollPage() {
  const { payrollLocked, setPayrollLocked, payrollStep, setPayrollStep } = useHR();
  const [month, setMonth] = useState("December 2026");
  const [selected, setSelected] = useState<PayrollRecord | null>(null);
  const totalNet = payrollRegister.reduce((sum, record) => sum + record.netPay, 0);

  function toggleLock() {
    const next = !payrollLocked;
    setPayrollLocked(next);
    if (next) setPayrollStep(4);
    toast.success(next ? "December payroll locked" : "Payroll unlocked for editing", { description: next ? "Exports are ready and the register is now read-only." : "Changes will be recorded in the audit log." });
  }

  function exportBankSheet() {
    downloadCsv("servicedial-dec-2026-bank-sheet.csv", [["Employee", "Paid Days", "Net Pay", "Status"], ...payrollRegister.map((record) => [record.employee, String(record.paidDays), String(record.netPay), "Ready"])]);
    toast.success("Bank sheet exported", { description: "7 employee records are ready for upload." });
  }

  function exportEcr() {
    downloadCsv("servicedial-dec-2026-ecr.csv", [["Employee", "Gross", "EPF/ESIC", "Net Pay"], ...payrollRegister.map((record) => [record.employee, String(record.gross), String(record.epfEsic), String(record.netPay)])]);
    toast.success("ECR file exported", { description: "PF contribution data has been downloaded." });
  }

  return (
    <div>
      <PageHeader title="Payroll & payslips" description="A controlled path from attendance to compliant payouts." actions={<><Select value={month} onValueChange={setMonth}><SelectTrigger className="h-10 w-44"><CalendarDays className="mr-2 h-4 w-4" /><SelectValue /></SelectTrigger><SelectContent>{["December 2026", "November 2026", "October 2026"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select><StatusBadge status={payrollLocked ? "Complete" : "In progress"} /></>} />

      <Card className="mb-5 p-5">
        <div className="grid gap-3 md:grid-cols-4">
          {steps.map((step, index) => {
            const number = index + 1;
            const complete = payrollLocked || number < payrollStep;
            const current = !payrollLocked && number === payrollStep;
            return <button key={step} disabled={payrollLocked} onClick={() => setPayrollStep(number)} className={cn("relative flex items-center gap-3 rounded-xl border p-3 text-left transition-colors", current ? "border-primary/30 bg-primary-soft" : "border-transparent hover:bg-muted", payrollLocked && "cursor-default")}>
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold", complete ? "border-success bg-success text-success-soft" : current ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground")}>{complete ? <Check className="h-4 w-4" /> : number}</span>
              <span><span className="block text-xs font-semibold">{step}</span><span className="mt-0.5 block text-[10px] text-muted-foreground">{complete ? "Completed" : current ? "In progress" : "Up next"}</span></span>
            </button>;
          })}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between"><SectionTitle title="Payroll register" description={`${month} · 248 employees · 7 recent records shown`} /><Badge variant={payrollLocked ? "success" : "warning"} className="w-fit rounded-full">{payrollLocked ? <><Lock className="mr-1 h-3 w-3" />Locked</> : "Draft register"}</Badge></div>
        <Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Employee</TableHead><TableHead>Paid Days</TableHead><TableHead>Gross</TableHead><TableHead>EPF / ESIC</TableHead><TableHead>PT</TableHead><TableHead>TDS</TableHead><TableHead>Net Pay</TableHead><TableHead className="text-right">Payslip</TableHead></TableRow></TableHeader><TableBody>{payrollRegister.map((record) => <TableRow key={record.id}><TableCell><div className="flex min-w-40 items-center gap-3"><EmployeeAvatar name={record.employee} /><span className="font-semibold">{record.employee}</span></div></TableCell><TableCell>{record.paidDays}</TableCell><TableCell>{formatINR(record.gross)}</TableCell><TableCell className="text-muted-foreground">{formatINR(record.epfEsic)}</TableCell><TableCell className="text-muted-foreground">{formatINR(record.pt)}</TableCell><TableCell className="text-muted-foreground">{formatINR(record.tds)}</TableCell><TableCell className="font-semibold">{formatINR(record.netPay)}</TableCell><TableCell className="text-right"><Button variant="outline" size="sm" onClick={() => setSelected(record)}><Eye />Preview Payslip</Button></TableCell></TableRow>)}</TableBody></Table>
        <div className="flex flex-col gap-2 border-t bg-muted/30 px-5 py-4 text-xs sm:flex-row sm:items-center sm:justify-between"><span className="text-muted-foreground">Gross and deductions verified against current inputs</span><span className="text-muted-foreground">Net pay, shown records · <strong className="text-sm text-foreground">{formatINR(totalNet)}</strong></span></div>
      </Card>

      <Card className="mt-5 overflow-hidden">
        <div className="grid sm:grid-cols-2 xl:grid-cols-4">{statutory.map((item) => <div key={item.label} className="border-b p-5 last:border-b-0 sm:odd:border-r sm:[&:nth-last-child(2)]:border-b-0 xl:border-b-0 xl:border-r xl:last:border-r-0"><div className="flex items-center justify-between"><item.icon className="h-4 w-4 text-muted-foreground" /><StatusBadge status={item.status} /></div><p className="mt-4 text-xs font-medium text-muted-foreground">{item.label}</p><p className="mt-1 text-sm font-semibold">{item.value}</p></div>)}</div>
      </Card>

      <Card className="mt-5 flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-success-soft text-success"><CheckCircle2 className="h-5 w-5" /></span><div><p className="text-sm font-semibold">Ready for final review</p><p className="mt-1 text-xs text-muted-foreground">Resolve the two wage exceptions before disbursing payments.</p></div></div>
        <div className="flex flex-wrap gap-2"><Button variant={payrollLocked ? "secondary" : "default"} onClick={toggleLock}>{payrollLocked ? <LockOpen /> : <Lock />}{payrollLocked ? "Unlock Payroll" : "Lock Payroll"}</Button><Button variant="outline" onClick={() => { toast.info("Print dialog opened", { description: "Choose ‘Save as PDF’ to export the payroll report." }); window.print(); }}><FileText />PDF</Button><Button variant="outline" onClick={exportBankSheet}><FileSpreadsheet />Bank Sheet</Button><Button variant="outline" onClick={exportEcr}><Download />ECR</Button></div>
      </Card>

      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        <DialogContent className="max-w-2xl rounded-2xl p-0">
          {selected ? <><DialogHeader className="border-b px-6 py-5"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary"><Building2 className="h-5 w-5" /></span><div><DialogTitle>Payslip preview</DialogTitle><DialogDescription className="mt-1">ServiceDial Pvt Ltd · {month}</DialogDescription></div></div></DialogHeader><div className="px-6 py-5"><div className="flex items-center gap-3 rounded-xl bg-muted p-4"><EmployeeAvatar name={selected.employee} className="h-11 w-11" /><div><p className="font-semibold">{selected.employee}</p><p className="mt-1 text-xs text-muted-foreground">Paid days · {selected.paidDays}</p></div><Badge variant="success" className="ml-auto rounded-full">Draft</Badge></div><div className="mt-5 grid gap-5 sm:grid-cols-2"><div><p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Earnings</p><div className="space-y-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Gross earnings</span><span className="font-medium">{formatINR(selected.gross)}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Paid days</span><span>{selected.paidDays}</span></div></div></div><div><p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Deductions</p><div className="space-y-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">EPF / ESIC</span><span>{formatINR(selected.epfEsic)}</span></div><div className="flex justify-between"><span className="text-muted-foreground">Professional Tax</span><span>{formatINR(selected.pt)}</span></div><div className="flex justify-between"><span className="text-muted-foreground">TDS</span><span>{formatINR(selected.tds)}</span></div></div></div></div><div className="mt-6 flex items-center justify-between rounded-xl bg-primary-soft px-5 py-4"><span className="text-sm font-semibold text-primary">Net pay</span><span className="font-display text-xl font-bold text-primary">{formatINR(selected.netPay)}</span></div></div><DialogFooter className="border-t bg-muted/40 px-6 py-4 sm:space-x-3"><Button variant="outline" onClick={() => setSelected(null)}>Close</Button><Button onClick={() => window.print()}><Printer />Print / Save PDF</Button></DialogFooter></> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
