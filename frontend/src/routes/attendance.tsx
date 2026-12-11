import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Check, CheckCircle2, Clock3, Fingerprint, Laptop, Play, RotateCw, Router, Smartphone, X } from "lucide-react";
import { toast } from "sonner";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/attendance")({
  head: () => pageHead("Attendance & Shifts | ServiceDial HRMS", "Track daily attendance, shifts, biometric punches, overtime, and attendance exceptions."),
  component: AttendancePage,
});

const sourceIcons = { Biometric: Fingerprint, Mobile: Smartphone, Web: Laptop, "Auto-sync": RotateCw, "—": Clock3 };

function AttendancePage() {
  const { attendance, punchedIn, togglePunch, runAutoAttendance, approvals, resolveApproval } = useHR();
  const [date, setDate] = useState("2026-12-11");
  const [shift, setShift] = useState("All");
  const [quarantineCount, setQuarantineCount] = useState(3);
  const overtimeApprovals = approvals.filter((approval) => approval.kind === "Overtime");
  const filteredAttendance = attendance.filter((record) => shift === "All" || record.shift.startsWith(shift));

  function handleAutoAttendance() {
    runAutoAttendance();
    setQuarantineCount(2);
  }

  return (
    <div>
      <PageHeader title="Daily attendance" description="Match punches, shifts, and overtime before they reach payroll." actions={<><Button variant={punchedIn ? "outline" : "default"} onClick={togglePunch} className={cn(punchedIn && "border-success/30 bg-success-soft text-success hover:bg-success-soft")}><Fingerprint />{punchedIn ? "Punch Out" : "Punch In"}</Button><Button variant="secondary" onClick={handleAutoAttendance}><RotateCw />Run Auto-Attendance</Button></>} />

      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative sm:w-48"><CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="pl-9" /></div>
        <Select value={shift} onValueChange={setShift}><SelectTrigger className="h-10 sm:w-56"><SelectValue /></SelectTrigger><SelectContent>{["All", "General", "Flexible", "Evening"].map((item) => <SelectItem key={item} value={item}>{item === "All" ? "All shifts" : `${item} shift`}</SelectItem>)}</SelectContent></Select>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground sm:ml-auto">
          <span><strong className="font-semibold text-success">231</strong> present</span><span><strong className="font-semibold text-warning">8</strong> late</span><span><strong className="font-semibold text-foreground">9</strong> absent / leave</span>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><SectionTitle title="Attendance register" description="Friday, 11 December 2026 · All locations" /><Badge variant="info" className="w-fit rounded-full">Live sync on</Badge></div>
        <Table>
          <TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Employee</TableHead><TableHead>Shift</TableHead><TableHead>First In</TableHead><TableHead>Last Out</TableHead><TableHead>Worked Hours</TableHead><TableHead>Overtime Hours</TableHead><TableHead>Status</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
          <TableBody>{filteredAttendance.map((record) => {
            const SourceIcon = sourceIcons[record.source];
            return <TableRow key={record.id}>
              <TableCell><div className="flex min-w-40 items-center gap-3"><EmployeeAvatar name={record.employee} /><span className="font-semibold">{record.employee}</span></div></TableCell>
              <TableCell className="min-w-48 text-xs text-muted-foreground">{record.shift}</TableCell>
              <TableCell className="font-medium">{record.firstIn}</TableCell><TableCell className="text-muted-foreground">{record.lastOut}</TableCell><TableCell>{record.worked}</TableCell><TableCell className={record.overtime !== "—" ? "font-semibold text-warning" : "text-muted-foreground"}>{record.overtime}</TableCell>
              <TableCell><StatusBadge status={record.status} /></TableCell>
              <TableCell><span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground"><SourceIcon className="h-3.5 w-3.5" />{record.source}</span></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
        <div className="border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground">Showing {filteredAttendance.length} recent records · Times shown in IST</div>
      </Card>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Biometric devices & quarantine" description="Device health and punches that need employee mapping." action={<Router className="h-4 w-4 text-muted-foreground" />} /></div>
          <div className="space-y-4 p-5">
            {[["Bengaluru HQ · Device 02", "Connected", "Last sync 1 min ago"], ["Mumbai Andheri · Device 01", "Connected", "Last sync 3 min ago"], ["Delhi Okhla · Device 03", "Offline", "Last sync 42 min ago"]].map(([device, status, sync]) => <div key={device} className="flex items-center gap-3"><span className={cn("h-2 w-2 rounded-full", status === "Connected" ? "bg-success" : "bg-destructive")} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{device}</p><p className="mt-0.5 text-xs text-muted-foreground">{sync}</p></div><StatusBadge status={status ?? "Offline"} /></div>)}
            <div className="flex flex-col gap-3 rounded-xl border border-warning/20 bg-warning-soft p-4 sm:flex-row sm:items-center"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-warning"><Fingerprint className="h-4 w-4" /></span><div className="flex-1"><p className="text-sm font-semibold">{quarantineCount} punches in quarantine</p><p className="mt-1 text-xs text-muted-foreground">No employee ID matched these entries.</p></div><Button size="sm" variant="outline" onClick={() => { setQuarantineCount(0); toast.success("Quarantine queue reviewed", { description: "Unmapped punches were assigned for manual review." }); }}>Review queue</Button></div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Pending overtime approvals" description="Approved hours will flow into the current payroll run." action={<Clock3 className="h-4 w-4 text-muted-foreground" />} /></div>
          <div className="divide-y">
            {overtimeApprovals.length ? overtimeApprovals.map((approval) => <div key={approval.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center"><EmployeeAvatar name={approval.employee} /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{approval.employee}</p><p className="mt-1 text-xs text-muted-foreground">{approval.detail} · Evening shift</p></div><div className="flex gap-2"><Button size="sm" variant="outline" className="h-8 text-success" onClick={() => resolveApproval(approval.id, "Approved")}><Check />Approve</Button><Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={() => resolveApproval(approval.id, "Rejected")}><X /></Button></div></div>) : <div className="flex flex-col items-center py-10 text-center"><CheckCircle2 className="h-8 w-8 text-success" /><p className="mt-3 text-sm font-semibold">No overtime waiting</p><p className="mt-1 text-xs text-muted-foreground">All extra hours have been reviewed.</p></div>}
            <div className="flex items-center justify-between bg-muted/30 px-5 py-4 text-xs"><span className="text-muted-foreground">Approved this cycle</span><span className="font-semibold">18.5 hours</span></div>
          </div>
        </Card>
      </div>
    </div>
  );
}
