import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Building2,
  Crown,
  FileClock,
  Info,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { MetricCard, PageHeader, SectionTitle } from "@/components/hr/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { formatINR } from "@/lib/domain-engine";
import { hrmsApi, qk } from "@/services/hrms-api";

export const Route = createFileRoute("/platform")({
  component: PlatformConsolePage,
});

function PlatformConsolePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    isPlatformOwner,
    platformUser,
    inspectedTenantId,
    setCreateCompanyOpen,
    inspectCompany,
    exitInspection,
  } = useSession();

  const overviewQuery = useQuery({
    queryKey: qk.platformOverview,
    queryFn: () => hrmsApi.listPlatformOverview(),
    enabled: isPlatformOwner,
  });

  const [search, setSearch] = useState("");
  const [addOwnerOpen, setAddOwnerOpen] = useState(false);
  const [ownerForm, setOwnerForm] = useState({
    fullName: "",
    email: "",
    password: "",
    mfaEnabled: false,
  });
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({ seatLimit: "500", planPePmRate: "29" });

  if (!isPlatformOwner || !platformUser) {
    return (
      <Card className="mx-auto mt-10 max-w-lg p-6 text-center">
        <Crown className="mx-auto h-8 w-8 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-bold">PlatformOwner Access Required</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Only SaaS vendor operators signed in with a <code>PlatformOwner</code> account can view
          all client companies, PEPM subscriptions, and peer platform operators.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={() => void navigate({ to: "/" })}>
            Return to Overview
          </Button>
          <Button onClick={() => void navigate({ to: "/login" })}>Sign In as PlatformOwner</Button>
        </div>
      </Card>
    );
  }

  const overview = overviewQuery.data;
  const tenants = overview?.tenants ?? [];
  const platformOwners = overview?.platformOwners ?? [];
  const platformAuditLogs = overview?.platformAuditLogs ?? [];

  const filteredTenants = tenants.filter((t) =>
    `${t.company.tradeName} ${t.company.legalName} ${t.company.state} ${t.tenantOwnerEmail}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const activeCompanyCount = tenants.filter((t) => t.company.status === "Active").length;
  const totalActiveEmployees = tenants.reduce((s, t) => s + t.activeEmployees, 0);
  const estimatedMonthlyRevenue = tenants
    .filter((t) => t.company.status === "Active")
    .reduce((s, t) => s + t.activeEmployees * t.company.planPePmRate, 0);

  async function refreshPlatform() {
    await queryClient.invalidateQueries({ queryKey: qk.platformOverview });
    await queryClient.invalidateQueries({ queryKey: qk.companies });
  }

  async function handleInspectWorkspace(tenantId: string) {
    await inspectCompany(tenantId);
    await navigate({ to: "/" });
  }

  async function handleToggleCompanyStatus(
    tenantId: string,
    currentStatus: "Active" | "Suspended",
  ) {
    if (!platformUser) return;
    const nextStatus = currentStatus === "Active" ? "Suspended" : "Active";
    await hrmsApi.updateTenantPlatformPlan(platformUser, tenantId, { status: nextStatus });
    await refreshPlatform();
    toast.success(`Company status changed to ${nextStatus}`);
  }

  async function handleSavePlan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!platformUser || !editingCompanyId) return;
    await hrmsApi.updateTenantPlatformPlan(platformUser, editingCompanyId, {
      seatLimit: Number(planForm.seatLimit) || 50,
      planPePmRate: Number(planForm.planPePmRate) || 29,
    });
    await refreshPlatform();
    setEditingCompanyId(null);
    toast.success("Client seat limit & PEPM rate updated");
  }

  async function handleCreatePlatformOwner(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!platformUser) return;
    try {
      const created = await hrmsApi.createPlatformOwner(platformUser, ownerForm);
      await refreshPlatform();
      setAddOwnerOpen(false);
      setOwnerForm({ fullName: "", email: "", password: "", mfaEnabled: false });
      toast.success(`PlatformOwner created: ${created.fullName}`, {
        description: `They can now sign in at /login with ${created.email}`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create PlatformOwner");
    }
  }

  async function handleUpdateOperator(
    targetId: string,
    patch: { isActive?: boolean; mfaEnabled?: boolean; revokeSessions?: boolean },
  ) {
    if (!platformUser) return;
    try {
      await hrmsApi.updatePlatformOwner(platformUser, targetId, patch);
      await refreshPlatform();
      toast.success("PlatformOwner operator updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Owner Console"
        description="SaaS vendor control plane — manage all client companies, PEPM seats, workspace health, and peer PlatformOwner operators."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setAddOwnerOpen(true)}>
              <UserPlus />
              Add PlatformOwner
            </Button>
            <Button onClick={() => setCreateCompanyOpen(true)}>
              <Plus />
              Provision Client Company
            </Button>
          </div>
        }
      />

      <Alert className="border-primary/25 bg-primary-soft/40">
        <Info className="h-4 w-4 text-primary" />
        <AlertTitle className="text-sm font-bold">
          {inspectedTenantId
            ? `LIVE Inspection Active: ${tenants.find((t) => t.company.id === inspectedTenantId)?.company.tradeName ?? inspectedTenantId}`
            : "Attention — Client Workspace Inspection Policy"}
        </AlertTitle>
        <AlertDescription className="mt-1 flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span>
            {inspectedTenantId
              ? "Sidebar client modules (Overview, Employees, Attendance, Leave, Payroll, Settings) are unlocked in safe Read-Only Support View. Client payroll execution stays protected."
              : "For operational safety, sidebar modules remain hidden until you click Inspect on a client company below. Client payroll execution stays disabled during PlatformOwner inspection."}
          </span>
          {inspectedTenantId ? (
            <div className="flex shrink-0 gap-2">
              <Button size="sm" variant="outline" onClick={() => exitInspection()}>
                <X className="h-3.5 w-3.5" />
                Exit Live
              </Button>
              <Button size="sm" onClick={() => void navigate({ to: "/" })}>
                Go to Live Overview
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : null}
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Client Companies"
          value={String(tenants.length)}
          detail={`${activeCompanyCount} active · ${tenants.length - activeCompanyCount} suspended`}
          icon={<Building2 className="h-5 w-5" />}
        />
        <MetricCard
          label="Total Active Staff"
          value={String(totalActiveEmployees)}
          detail="Across all isolated client tenants"
          icon={<UsersRound className="h-5 w-5" />}
        />
        <MetricCard
          label="Projected PEPM Billing"
          value={formatINR(estimatedMonthlyRevenue)}
          detail="Monthly active-headcount SaaS MRR"
          icon={<Crown className="h-5 w-5" />}
        />
        <MetricCard
          label="Platform Operators"
          value={String(platformOwners.length)}
          detail={`${platformOwners.filter((p) => p.isActive).length} active PlatformOwners`}
          icon={<ShieldCheck className="h-5 w-5" />}
        />
      </div>

      <Tabs defaultValue="companies" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="companies">Client Companies ({tenants.length})</TabsTrigger>
          <TabsTrigger value="operators">PlatformOwners ({platformOwners.length})</TabsTrigger>
          <TabsTrigger value="audit">Platform Audit ({platformAuditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="companies" className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
              <SectionTitle
                title="Managed Client Companies"
                description="Each company retains exactly 1 TenantOwner while allowing multiple HR/Payroll Admins, Managers, Employees, and Owner Delegates."
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, state, owner email..."
                className="w-64"
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Company &amp; Statutory ID</TableHead>
                  <TableHead>Single TenantOwner</TableHead>
                  <TableHead>Headcount / Seats</TableHead>
                  <TableHead>PEPM Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Controls</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTenants.map((t) => {
                  const isLive = t.company.id === inspectedTenantId;
                  return (
                    <TableRow
                      key={t.company.id}
                      className={isLive ? "bg-success-soft/25" : undefined}
                    >
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-foreground">{t.company.tradeName}</p>
                          {isLive ? (
                            <Badge variant="success" className="gap-1.5 text-[10px]">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                              LIVE
                            </Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {t.company.legalName} · {t.company.state}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          PAN: {t.company.pan} · EPF: {t.company.epfCode}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold">{t.tenantOwnerName}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {t.tenantOwnerEmail}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {t.hrAdminCount} HR · {t.delegateCount} Owner Delegates · {t.totalUsers}{" "}
                          total logins
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">
                          {t.activeEmployees} / {t.company.seatLimit}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Est. Payroll: {formatINR(t.latestPayrollNet)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold">₹{t.company.planPePmRate} / emp</p>
                        <p className="text-[11px] text-muted-foreground">
                          MRR: {formatINR(t.activeEmployees * t.company.planPePmRate)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant={t.company.status === "Active" ? "success" : "destructive"}>
                          {t.company.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingCompanyId(t.company.id);
                              setPlanForm({
                                seatLimit: String(t.company.seatLimit),
                                planPePmRate: String(t.company.planPePmRate),
                              });
                            }}
                          >
                            Edit Plan
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void handleToggleCompanyStatus(t.company.id, t.company.status)
                            }
                          >
                            {t.company.status === "Active" ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" />
                                Suspend
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </Button>
                          {isLive ? (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void navigate({ to: "/" })}
                              >
                                Open Live
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => exitInspection()}>
                                Exit
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => void handleInspectWorkspace(t.company.id)}
                            >
                              Inspect
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="operators">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
              <SectionTitle
                title="PlatformOwner Operators"
                description="Invisible to client companies. Any PlatformOwner can create additional PlatformOwner accounts for your team."
              />
              <Button size="sm" onClick={() => setAddOwnerOpen(true)}>
                <Plus />
                Create PlatformOwner
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Operator</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Last Login</TableHead>
                  <TableHead>MFA</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Session Security</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {platformOwners.map((po) => (
                  <TableRow key={po.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold">{po.fullName}</p>
                        {po.id === platformUser.id ? (
                          <Badge variant="info" className="text-[10px]">
                            You
                          </Badge>
                        ) : null}
                      </div>
                      <p className="font-mono text-xs text-muted-foreground">{po.email}</p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{po.createdAt}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {po.lastLoginAt ?? "Never signed in"}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={po.mfaEnabled}
                        onCheckedChange={(mfaEnabled) =>
                          void handleUpdateOperator(po.id, { mfaEnabled })
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Switch
                        disabled={po.id === platformUser.id}
                        checked={po.isActive}
                        onCheckedChange={(isActive) =>
                          void handleUpdateOperator(po.id, { isActive })
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleUpdateOperator(po.id, { revokeSessions: true })}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Revoke (v{po.tokenVersion})
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card className="overflow-hidden">
            <div className="border-b p-5">
              <SectionTitle
                title="Platform Control Audit Log"
                description="Tracks tenant provisioning, billing plan updates, suspensions, and PlatformOwner creation."
                action={<FileClock className="h-4 w-4 text-muted-foreground" />}
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {platformAuditLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {log.timestamp}
                    </TableCell>
                    <TableCell className="text-xs font-semibold">{log.actorName}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{log.target}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{log.details}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Peer PlatformOwner Dialog */}
      <Dialog open={addOwnerOpen} onOpenChange={setAddOwnerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Peer PlatformOwner</DialogTitle>
            <DialogDescription>
              Grant another operator full ServiceDial SaaS platform control across all client
              companies. They will never appear inside client HR directories.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePlatformOwner} className="space-y-3.5">
            <label className="grid gap-1 text-xs font-medium">
              Full Name *
              <Input
                required
                placeholder="e.g. Arindam Bose (Ops Co-Owner)"
                value={ownerForm.fullName}
                onChange={(e) => setOwnerForm({ ...ownerForm, fullName: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Operator Email *
              <Input
                required
                type="email"
                placeholder="ops.owner@servicedial.in"
                value={ownerForm.email}
                onChange={(e) => setOwnerForm({ ...ownerForm, email: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              Initial Password *
              <Input
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={ownerForm.password}
                onChange={(e) => setOwnerForm({ ...ownerForm, password: e.target.value })}
              />
            </label>
            <label className="flex items-center justify-between rounded-lg border p-3 text-xs">
              <span className="font-medium">Require 6-digit TOTP MFA on login</span>
              <Switch
                checked={ownerForm.mfaEnabled}
                onCheckedChange={(mfaEnabled) => setOwnerForm({ ...ownerForm, mfaEnabled })}
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOwnerOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create PlatformOwner</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Client Seat & PEPM Rate Dialog */}
      <Dialog
        open={Boolean(editingCompanyId)}
        onOpenChange={(o) => !o && setEditingCompanyId(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Client Seat Cap &amp; PEPM Pricing</DialogTitle>
            <DialogDescription>
              Adjust commercial subscription limits for this client workspace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePlan} className="space-y-3.5">
            <label className="grid gap-1 text-xs font-medium">
              Employee Seat Limit *
              <Input
                required
                type="number"
                min={10}
                value={planForm.seatLimit}
                onChange={(e) => setPlanForm({ ...planForm, seatLimit: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium">
              PEPM Billing Rate (₹ per active employee / month) *
              <Input
                required
                type="number"
                min={0}
                value={planForm.planPePmRate}
                onChange={(e) => setPlanForm({ ...planForm, planPePmRate: e.target.value })}
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditingCompanyId(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Plan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
