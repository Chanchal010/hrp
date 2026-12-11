import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Building2,
  Check,
  Download,
  Eye,
  FileClock,
  KeyRound,
  MonitorSmartphone,
  Save,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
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
import { hrmsApi } from "@/services/hrms-api";
import type { AuditLogEntry, DataScope, RoleKey } from "@/types/hrms";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } = useSession();
  const canManage = hasPermission("settings:manage");

  const company = snapshot?.company;
  const roles = snapshot?.roles ?? [];
  const users = snapshot?.users ?? [];
  const sessions = snapshot?.sessions ?? [];
  const auditLogs = snapshot?.auditLogs ?? [];

  const [profile, setProfile] = useState({
    legalName: company?.legalName ?? "",
    tradeName: company?.tradeName ?? "",
    state: company?.state ?? "West Bengal",
    pan: company?.pan ?? "",
    tan: company?.tan ?? "",
    epfCode: company?.epfCode ?? "",
    esicCode: company?.esicCode ?? "",
    ptNumber: company?.ptNumber ?? "",
  });

  useEffect(() => {
    if (!company) return;
    setProfile({
      legalName: company.legalName,
      tradeName: company.tradeName,
      state: company.state,
      pan: company.pan,
      tan: company.tan,
      epfCode: company.epfCode,
      esicCode: company.esicCode,
      ptNumber: company.ptNumber,
    });
  }, [company]);

  const [moduleFilter, setModuleFilter] = useState("ALL");
  const [auditSearch, setAuditSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const filteredLogs = auditLogs.filter((l) => {
    const modOk = moduleFilter === "ALL" || l.module === moduleFilter;
    const qOk = `${l.actorName} ${l.action} ${l.target}`
      .toLowerCase()
      .includes(auditSearch.toLowerCase());
    return modOk && qOk;
  });

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    await hrmsApi.updateCompanyProfile(activeTenantId, currentUser, profile);
    await invalidateTenant();
    toast.success("Company & statutory profile updated");
  }

  async function updateUser(
    userId: string,
    patch: {
      role?: RoleKey;
      scope?: DataScope;
      mfaEnabled?: boolean;
      isActive?: boolean;
      revokeSessions?: boolean;
    },
  ) {
    if (!currentUser) return;
    await hrmsApi.updateUserAccountAccess(activeTenantId, currentUser, userId, patch);
    await invalidateTenant();
    toast.success(
      patch.revokeSessions
        ? "User tokenVersion bumped — active sessions invalidated"
        : "User account access updated",
    );
  }

  async function toggleRole(role: RoleKey, enabled: boolean) {
    if (!currentUser) return;
    await hrmsApi.updateRolePermission(activeTenantId, currentUser, role, { enabled });
    await invalidateTenant();
    toast.success(`${role} ${enabled ? "enabled" : "disabled"}`);
  }

  function exportAuditCsv() {
    const rows = [
      ["Timestamp", "Actor", "Role", "Module", "Action", "Target", "IP"],
      ...filteredLogs.map((l) => [
        l.timestamp,
        l.actorName,
        l.actorRole,
        l.module,
        l.action,
        l.target,
        l.ipAddress,
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `servicedial-certin-audit-${activeTenantId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("180-day CERT-In audit CSV exported");
  }

  return (
    <div>
      <PageHeader
        title="Access, RBAC & security"
        description="Unified employee user accounts, RBAC scopes, active sessions, and CERT-In 180-day immutable audit logs."
        actions={
          <Badge variant="success" className="rounded-full px-3 py-1.5">
            <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
            India Residency · RLS Enforced
          </Badge>
        }
      />

      <Tabs defaultValue="users" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="users">User Accounts &amp; RBAC ({users.length})</TabsTrigger>
          <TabsTrigger value="company">Company &amp; Statutory IDs</TabsTrigger>
          <TabsTrigger value="sessions">Sessions ({sessions.length})</TabsTrigger>
          <TabsTrigger value="audit">180-Day Audit Logs ({auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="Provisioned employee & admin accounts"
                description="Automatically created during Employee Onboarding — manage roles, data scopes, MFA, or force logout instantly."
                action={<UsersRound className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>User &amp; Login ID</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Visibility Scope</TableHead>
                  <TableHead>MFA</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Sessions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <p className="font-semibold">{u.fullName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {u.email} {u.empCode ? `· ${u.empCode}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="w-44">
                      <Select
                        disabled={!canManage || u.id === currentUser?.id}
                        value={u.role}
                        onValueChange={(r) => void updateUser(u.id, { role: r as RoleKey })}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {roles.map((r) => (
                            <SelectItem key={r.role} value={r.role}>
                              {r.role}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="w-40">
                      <Select
                        disabled={!canManage}
                        value={u.scope}
                        onValueChange={(s) => void updateUser(u.id, { scope: s as DataScope })}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">ALL</SelectItem>
                          <SelectItem value="DEPARTMENT_TREE">DEPARTMENT_TREE</SelectItem>
                          <SelectItem value="DIRECT_REPORTS">DIRECT_REPORTS</SelectItem>
                          <SelectItem value="SELF">SELF</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Switch
                        disabled={!canManage}
                        checked={u.mfaEnabled}
                        onCheckedChange={(mfaEnabled) => void updateUser(u.id, { mfaEnabled })}
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        disabled={!canManage || u.id === currentUser?.id}
                        checked={u.isActive}
                        onCheckedChange={(isActive) => void updateUser(u.id, { isActive })}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canManage}
                        onClick={() => void updateUser(u.id, { revokeSessions: true })}
                      >
                        Revoke (v{u.tokenVersion})
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="RBAC Role & Permission Matrix"
                description="Controls navigation, button actions, PII reveal, and payroll lock privileges."
                action={<KeyRound className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Role &amp; Scope</TableHead>
                  <TableHead>Members</TableHead>
                  <TableHead>Granted Capabilities</TableHead>
                  <TableHead className="text-right">Enabled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((r) => (
                  <TableRow key={r.role}>
                    <TableCell>
                      <p className="font-semibold">{r.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.description} (Default: {r.scope})
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {users.filter((u) => u.role === r.role).length}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {r.permissions.slice(0, 6).map((p) => (
                          <span
                            key={p}
                            className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
                          >
                            <Check className="h-2.5 w-2.5 text-success" />
                            {p}
                          </span>
                        ))}
                        {r.permissions.length > 6 ? (
                          <Badge variant="secondary" className="text-[10px]">
                            +{r.permissions.length - 6} more
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Switch
                        disabled={!canManage || r.role === "TenantOwner"}
                        checked={r.enabled}
                        onCheckedChange={(en) => void toggleRole(r.role, en)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="company">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="Company & statutory profile"
                description="Printed on Typst payslips, EPFO ECR headers, and Form 16 schedules."
                action={<Building2 className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
            <form onSubmit={saveProfile}>
              <div className="grid gap-4 p-5 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium">
                  Legal Entity Name
                  <Input
                    required
                    value={profile.legalName}
                    onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Trade / Display Name
                  <Input
                    required
                    value={profile.tradeName}
                    onChange={(e) => setProfile({ ...profile, tradeName: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Primary State
                  <Input
                    required
                    value={profile.state}
                    onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  PT Registration No
                  <Input
                    value={profile.ptNumber}
                    onChange={(e) => setProfile({ ...profile, ptNumber: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Company PAN
                  <Input
                    required
                    maxLength={10}
                    value={profile.pan}
                    onChange={(e) => setProfile({ ...profile, pan: e.target.value.toUpperCase() })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  TAN
                  <Input
                    required
                    maxLength={10}
                    value={profile.tan}
                    onChange={(e) => setProfile({ ...profile, tan: e.target.value.toUpperCase() })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  EPF Establishment Code
                  <Input
                    value={profile.epfCode}
                    onChange={(e) => setProfile({ ...profile, epfCode: e.target.value })}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  ESIC Employer Code
                  <Input
                    value={profile.esicCode}
                    onChange={(e) => setProfile({ ...profile, esicCode: e.target.value })}
                  />
                </label>
              </div>
              <div className="flex items-center justify-between border-t bg-muted/30 px-5 py-4 text-xs text-muted-foreground">
                <span>Seat capacity: {company?.seatLimit ?? 500} employees · TZ: Asia/Kolkata</span>
                <Button type="submit" disabled={!canManage}>
                  <Save />
                  Save Statutory Profile
                </Button>
              </div>
            </form>
          </Card>
        </TabsContent>

        <TabsContent value="sessions">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="Active login sessions"
                description="Tracks refresh-token devices synced to NIC/NPL NTP (CERT-In requirement)."
                action={<MonitorSmartphone className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Device &amp; Browser</TableHead>
                  <TableHead>IP &amp; Location</TableHead>
                  <TableHead>Last Active</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">
                      {s.device} {s.isCurrent ? <Badge variant="success">Current</Badge> : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {s.ipAddress} · {s.location}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {s.lastActiveAt}
                    </TableCell>
                    <TableCell className="text-right">
                      {!s.isCurrent ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!currentUser) return;
                            await hrmsApi.revokeSession(activeTenantId, currentUser, s.id);
                            await invalidateTenant();
                            toast.success("Session revoked");
                          }}
                        >
                          Revoke
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Active</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <Card className="flex flex-wrap items-center gap-3 p-4">
            <Input
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Filter actor, action, target..."
              className="max-w-sm"
            />
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="h-10 w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[
                  "ALL",
                  "Auth",
                  "Org",
                  "Employees",
                  "Attendance",
                  "Leaves",
                  "Payroll",
                  "Settings",
                ].map((m) => (
                  <SelectItem key={m} value={m}>
                    {m === "ALL" ? "All modules" : m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" className="ml-auto" onClick={exportAuditCsv}>
              <Download />
              Export Audit CSV
            </Button>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b p-5">
              <SectionTitle
                title="Immutable 180-day CERT-In audit logs"
                description="Click any log entry to inspect Before/After JSON snapshot."
              />
              <FileClock className="h-4 w-4 text-muted-foreground" />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Timestamp (IST)</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Module &amp; Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead className="text-right">Diff</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.slice(0, 40).map((log) => (
                  <TableRow
                    key={log.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedLog(log)}
                  >
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {log.timestamp}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {log.actorName}{" "}
                      <span className="text-muted-foreground">({log.actorRole})</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="mr-1.5 text-[10px]">
                        {log.module}
                      </Badge>
                      <span className="font-mono text-xs">{log.action}</span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{log.target}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      <Sheet
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selectedLog ? (
            <>
              <SheetHeader className="border-b pb-4">
                <SheetTitle>{selectedLog.action}</SheetTitle>
                <SheetDescription>
                  {selectedLog.timestamp} · {selectedLog.actorName} ({selectedLog.ipAddress})
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 py-4 text-xs">
                <div>
                  <p className="mb-1 font-bold uppercase tracking-wider text-muted-foreground">
                    Before Snapshot
                  </p>
                  <pre className="overflow-x-auto rounded-xl border bg-muted p-3 font-mono">
                    {JSON.stringify(selectedLog.beforeJson ?? null, null, 2)}
                  </pre>
                </div>
                <div>
                  <p className="mb-1 font-bold uppercase tracking-wider text-muted-foreground">
                    After Snapshot
                  </p>
                  <pre className="overflow-x-auto rounded-xl border bg-muted p-3 font-mono">
                    {JSON.stringify(selectedLog.afterJson ?? null, null, 2)}
                  </pre>
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
