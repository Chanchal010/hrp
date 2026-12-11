import { createFileRoute } from "@tanstack/react-router";
import { CalendarPlus, Check, CheckCircle2, Clock3, History, Palmtree, Plus, Stethoscope, WalletCards, X } from "lucide-react";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { leaveLedger } from "@/lib/hr-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/leave")({
  head: () => pageHead("Leave Management | ServiceDial HRMS", "Review leave balances, approve employee requests, and track the complete leave ledger."),
  component: LeavePage,
});

const balances = [
  { name: "Earned Leave", available: "12.5", total: "of 18 days", used: 31, icon: Palmtree, tone: "bg-primary-soft text-primary" },
  { name: "Casual Leave", available: "6", total: "of 9 days", used: 33, icon: Clock3, tone: "bg-info-soft text-info" },
  { name: "Sick Leave", available: "7", total: "of 10 days", used: 30, icon: Stethoscope, tone: "bg-success-soft text-success" },
  { name: "LWP", available: "0.5", total: "days this cycle", used: 8, icon: WalletCards, tone: "bg-warning-soft text-warning" },
];

function LeavePage() {
  const { leaveRequests, resolveLeave, setApplyLeaveOpen } = useHR();
  const pending = leaveRequests.filter((request) => request.status === "Pending");
  const approvedEntries = leaveRequests.filter((request) => request.status === "Approved").map((request) => ({ date: "11 Dec 2026", employee: request.employee, type: request.type, days: `−${request.days}`, note: "Approved just now" }));
  const ledger = [...approvedEntries, ...leaveLedger];

  return (
    <div>
      <PageHeader title="Leave management" description="Balances, requests, and history—without the spreadsheet chase." actions={<Button onClick={() => setApplyLeaveOpen(true)}><Plus />Apply Leave</Button>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.map((balance) => <Card key={balance.name} className="p-5"><div className="flex items-center justify-between"><p className="text-sm font-medium text-muted-foreground">{balance.name}</p><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${balance.tone}`}><balance.icon className="h-4 w-4" /></span></div><div className="mt-3 flex items-baseline gap-2"><span className="font-display text-[28px] font-bold leading-none">{balance.available}</span><span className="text-xs text-muted-foreground">{balance.total}</span></div><div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${balance.used}%` }} /></div><p className="mt-2 text-[11px] text-muted-foreground">Balance as of 11 Dec 2026</p></Card>)}
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="flex items-center justify-between border-b p-5"><SectionTitle title="Pending leave requests" description="Review requests before they affect team availability." /><Badge variant="secondary" className="rounded-full">{pending.length} pending</Badge></div>
        {pending.length ? <Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Employee</TableHead><TableHead>Type</TableHead><TableHead>Dates</TableHead><TableHead>Days</TableHead><TableHead>Reason</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{pending.map((request) => <TableRow key={request.id}><TableCell><div className="flex min-w-40 items-center gap-3"><EmployeeAvatar name={request.employee} /><div><p className="font-semibold">{request.employee}</p><p className="mt-0.5 text-xs text-muted-foreground">{request.id}</p></div></div></TableCell><TableCell><Badge variant="secondary" className="whitespace-nowrap rounded-full">{request.type}</Badge></TableCell><TableCell className="min-w-40 text-muted-foreground">{request.dates}</TableCell><TableCell className="font-semibold">{request.days}</TableCell><TableCell className="min-w-36 text-xs text-muted-foreground">{request.reason}</TableCell><TableCell><div className="flex justify-end gap-2"><Button size="sm" variant="outline" className="h-8 border-success/25 text-success hover:bg-success-soft hover:text-success" onClick={() => resolveLeave(request.id, "Approved")}><Check />Approve</Button><Button size="sm" variant="ghost" className="h-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => resolveLeave(request.id, "Rejected")}><X />Reject</Button></div></TableCell></TableRow>)}</TableBody></Table> : <div className="flex flex-col items-center py-12 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success"><CheckCircle2 className="h-6 w-6" /></span><p className="mt-4 text-sm font-semibold">No pending requests</p><p className="mt-1 text-xs text-muted-foreground">Every leave request has been reviewed.</p></div>}
      </Card>

      <Card className="mt-5 overflow-hidden">
        <div className="flex items-center justify-between border-b p-5"><SectionTitle title="Leave ledger" description="Accruals, deductions, and manual adjustments." /><History className="h-4 w-4 text-muted-foreground" /></div>
        <Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Date</TableHead><TableHead>Employee</TableHead><TableHead>Type</TableHead><TableHead>Days +/−</TableHead><TableHead>Entry</TableHead></TableRow></TableHeader><TableBody>{ledger.map((entry, index) => <TableRow key={`${entry.employee}-${entry.date}-${index}`}><TableCell className="whitespace-nowrap text-muted-foreground">{entry.date}</TableCell><TableCell className="font-medium">{entry.employee}</TableCell><TableCell>{entry.type}</TableCell><TableCell><span className={`font-semibold ${entry.days.startsWith("+") ? "text-success" : "text-foreground"}`}>{entry.days}</span></TableCell><TableCell className="text-xs text-muted-foreground">{entry.note}</TableCell></TableRow>)}</TableBody></Table>
        <div className="flex items-center justify-between border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground"><span>Latest ledger activity</span><span className="inline-flex items-center gap-1.5"><CalendarPlus className="h-3.5 w-3.5" />Next accrual · 01 Jan 2027</span></div>
      </Card>
    </div>
  );
}
