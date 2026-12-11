import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BadgeIndianRupee,
  CalendarCheck2,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock3,
  Fingerprint,
  Play,
  ShieldAlert,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, MetricCard, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () => pageHead("Overview | ServiceDial HRMS", "See today's people operations, pending approvals, alerts, attendance, and monthly payroll at a glance."),
  component: Overview,
});

const alerts = [
  { icon: Fingerprint, title: "3 unmapped biometric punches", description: "Bengaluru HQ · Device 02", to: "/attendance" as const, tone: "bg-warning-soft text-warning" },
  { icon: Clock3, title: "12 leave balances expire soon", description: "Earned Leave · expires 31 Dec", to: "/leave" as const, tone: "bg-info-soft text-info" },
  { icon: ShieldAlert, title: "Wage compliance needs review", description: "2 employees below the 50% wage rule", to: "/payroll" as const, tone: "bg-destructive/10 text-destructive" },
];

function Overview() {
  const { activeEmployeeCount, leaveRequests, approvals, resolveApproval, setAddEmployeeOpen, setApplyLeaveOpen, viewMode } = useHR();
  const pendingLeaves = leaveRequests.filter((request) => request.status === "Pending").length;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge variant="success" className="rounded-full px-2.5 font-medium"><span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-success" />All systems synced</Badge>
            <span className="text-xs text-muted-foreground">Last updated just now</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Good afternoon, Chanchal</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Here’s what needs your attention across ServiceDial today.</p>
        </div>
        <p className="text-xs font-medium text-muted-foreground">Payroll cycle · <span className="text-foreground">December 2026</span></p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Active Employees" value={String(activeEmployeeCount)} detail="from last month" trend="+12" icon={<UsersRound className="h-5 w-5" />} />
        <MetricCard label="Present Today" value="231" detail="93.1% attendance rate" icon={<CalendarCheck2 className="h-5 w-5" />} />
        <MetricCard label="Pending Leaves" value={String(pendingLeaves)} detail="requests awaiting review" icon={<Clock3 className="h-5 w-5" />} />
        <MetricCard label="Monthly Payroll" value="₹18.64L" detail="December 2026 · draft" icon={<BadgeIndianRupee className="h-5 w-5" />} />
      </div>

      <Card className="mt-5 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-sm font-bold">Quick actions</h2>
          <p className="mt-1 text-xs text-muted-foreground">Move routine people operations forward.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {viewMode === "Admin" ? <Button variant="outline" onClick={() => setAddEmployeeOpen(true)}><UserPlus />Add Employee</Button> : null}
          {viewMode === "Admin" ? <Button asChild><Link to="/payroll"><Play />Run Payroll</Link></Button> : null}
          <Button variant={viewMode === "Admin" ? "secondary" : "default"} onClick={() => setApplyLeaveOpen(true)}><CalendarPlus />Apply Leave</Button>
        </div>
      </Card>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Card className="overflow-hidden">
          <div className="border-b p-5">
            <SectionTitle title="Pending approvals" description="Requests that need a decision from you." action={<Badge variant="secondary" className="rounded-full">{approvals.length} open</Badge>} />
          </div>
          <div className="divide-y">
            {approvals.length ? approvals.slice(0, 5).map((approval) => (
              <div key={approval.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <EmployeeAvatar name={approval.employee} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold">{approval.employee}</p>
                      <Badge variant="secondary" className="rounded-full px-2 py-0.5 text-[10px]">{approval.kind}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{approval.title} · {approval.detail}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2 pl-12 sm:pl-0">
                  <Button size="sm" variant="outline" className="h-8 border-success/25 text-success hover:bg-success-soft hover:text-success" onClick={() => resolveApproval(approval.id, "Approved")}><Check />Approve</Button>
                  <Button size="sm" variant="ghost" className="h-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => resolveApproval(approval.id, "Rejected")}><X />Reject</Button>
                </div>
              </div>
            )) : (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success"><CheckCircle2 className="h-6 w-6" /></span>
                <p className="mt-4 text-sm font-semibold">All approvals are cleared</p>
                <p className="mt-1 text-xs text-muted-foreground">New requests will appear here.</p>
              </div>
            )}
          </div>
          {approvals.length > 0 ? <div className="border-t bg-muted/30 px-5 py-3"><Link to="/leave" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">View all requests<ArrowRight className="h-3.5 w-3.5" /></Link></div> : null}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Alerts & exceptions" description="Issues worth reviewing before payroll." action={<AlertTriangle className="h-4 w-4 text-warning" />} /></div>
          <div className="divide-y">
            {alerts.map((alert) => (
              <div key={alert.title} className="p-5">
                <div className="flex gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${alert.tone}`}><alert.icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold leading-5">{alert.title}</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">{alert.description}</p>
                    <Link to={alert.to} className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">Review now<ArrowRight className="h-3 w-3" /></Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t bg-muted/30 px-5 py-4">
            <div className="flex items-center justify-between text-xs"><span className="text-muted-foreground">Compliance health</span><StatusBadge status="Attention" /></div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full w-[86%] rounded-full bg-success" /></div>
            <p className="mt-2 text-[11px] text-muted-foreground">86% of pre-payroll checks are complete</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
