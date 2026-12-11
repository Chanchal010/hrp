import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, Check, FileClock, KeyRound, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { auditLogs as initialAuditLogs } from "@/lib/hr-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/settings")({
  head: () => pageHead("Access & Settings | ServiceDial HRMS", "Manage company statutory details, role permissions, workspace access, and the audit trail."),
  component: SettingsPage,
});

const initialRoles = [
  { role: "Admin", members: 2, description: "Full workspace control", permissions: ["All modules", "Payroll lock", "Settings"], enabled: true },
  { role: "HR", members: 4, description: "People operations", permissions: ["Employees", "Attendance", "Leave"], enabled: true },
  { role: "Manager", members: 12, description: "Team-level access", permissions: ["Team directory", "Approvals", "Reports"], enabled: true },
  { role: "Employee", members: 248, description: "Self-service access", permissions: ["Own profile", "Punch", "Payslips"], enabled: true },
];

function SettingsPage() {
  const [profile, setProfile] = useState({ company: "ServiceDial Pvt Ltd", pan: "AABCS1234F", tan: "BLRS12345B", epf: "KN/BLR/1234567/000", esic: "53000123450000999" });
  const [roles, setRoles] = useState(initialRoles);
  const [logs, setLogs] = useState(initialAuditLogs);

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLogs((current) => [{ timestamp: "11 Dec 2026 · just now", actor: "Chanchal Bag", action: "Updated statutory profile", target: profile.company }, ...current]);
    toast.success("Company profile saved", { description: "Statutory details are updated for future payroll runs." });
  }

  function toggleRole(role: string, enabled: boolean) {
    setRoles((current) => current.map((item) => item.role === role ? { ...item, enabled } : item));
    setLogs((current) => [{ timestamp: "11 Dec 2026 · just now", actor: "Chanchal Bag", action: `${enabled ? "Enabled" : "Disabled"} role access`, target: `${role} role` }, ...current]);
    toast.success(`${role} access ${enabled ? "enabled" : "disabled"}`);
  }

  return (
    <div>
      <PageHeader title="Access & settings" description="Keep company details, permissions, and accountability in one place." actions={<Badge variant="success" className="rounded-full px-3 py-1.5"><ShieldCheck className="mr-1.5 h-3.5 w-3.5" />Workspace secure</Badge>} />

      <div className="grid items-start gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Company & statutory profile" description="Used on payslips, filings, and statutory reports." action={<Building2 className="h-4 w-4 text-muted-foreground" />} /></div>
          <form onSubmit={saveProfile}>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <label className="grid gap-2 text-sm font-medium sm:col-span-2">Legal company name<Input value={profile.company} onChange={(event) => setProfile({ ...profile, company: event.target.value })} required /></label>
              <label className="grid gap-2 text-sm font-medium">PAN<Input value={profile.pan} onChange={(event) => setProfile({ ...profile, pan: event.target.value.toUpperCase() })} maxLength={10} required /></label>
              <label className="grid gap-2 text-sm font-medium">TAN<Input value={profile.tan} onChange={(event) => setProfile({ ...profile, tan: event.target.value.toUpperCase() })} maxLength={10} required /></label>
              <label className="grid gap-2 text-sm font-medium">EPF establishment ID<Input value={profile.epf} onChange={(event) => setProfile({ ...profile, epf: event.target.value })} required /></label>
              <label className="grid gap-2 text-sm font-medium">ESIC employer code<Input value={profile.esic} onChange={(event) => setProfile({ ...profile, esic: event.target.value })} required /></label>
            </div>
            <div className="flex items-center justify-between border-t bg-muted/30 px-5 py-4"><p className="text-xs text-muted-foreground">Last verified · 08 Dec 2026</p><Button type="submit"><Save />Save profile</Button></div>
          </form>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Roles & permissions" description="Control what each role can see and change." action={<KeyRound className="h-4 w-4 text-muted-foreground" />} /></div>
          <Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Role</TableHead><TableHead>Members</TableHead><TableHead>Permissions</TableHead><TableHead className="text-right">Access</TableHead></TableRow></TableHeader><TableBody>{roles.map((role) => <TableRow key={role.role}><TableCell><div className="min-w-32"><p className="font-semibold">{role.role}</p><p className="mt-1 text-xs text-muted-foreground">{role.description}</p></div></TableCell><TableCell><Badge variant="secondary" className="rounded-full">{role.members}</Badge></TableCell><TableCell><div className="flex min-w-64 flex-wrap gap-1.5">{role.permissions.map((permission) => <span key={permission} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground"><Check className="h-3 w-3 text-success" />{permission}</span>)}</div></TableCell><TableCell className="text-right"><Switch checked={role.enabled} onCheckedChange={(enabled) => toggleRole(role.role, enabled)} aria-label={`${role.role} access`} /></TableCell></TableRow>)}</TableBody></Table>
          <div className="border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground">Changes apply to new sessions and are recorded below.</div>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="flex items-center justify-between border-b p-5"><SectionTitle title="Audit logs" description="A timestamped trail of sensitive workspace activity." /><FileClock className="h-4 w-4 text-muted-foreground" /></div>
        <Table><TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Timestamp</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Target</TableHead></TableRow></TableHeader><TableBody>{logs.slice(0, 8).map((log, index) => <TableRow key={`${log.timestamp}-${index}`}><TableCell className="whitespace-nowrap text-xs text-muted-foreground">{log.timestamp}</TableCell><TableCell className="font-medium">{log.actor}</TableCell><TableCell>{log.action}</TableCell><TableCell className="min-w-52 text-muted-foreground">{log.target}</TableCell></TableRow>)}</TableBody></Table>
        <div className="flex items-center justify-between border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground"><span>Showing latest {Math.min(logs.length, 8)} events</span><StatusBadge status="Complete" /></div>
      </Card>
    </div>
  );
}
