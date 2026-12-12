import { useState } from "react";
import {
  Building2,
  CalendarDays,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import {
  formatDateIN,
  formatINR,
  maskBankAccount,
  maskPan,
  resolveHolidayCalendarForEmployee,
} from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { EmployeeRecord, EmployeeStatus } from "@/types/hrms";
import { EmployeeAvatar, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function EmployeeProfileSheet({
  employee,
  open,
  onOpenChange,
}: {
  employee: EmployeeRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } = useSession();
  const [piiVisible, setPiiVisible] = useState(false);
  const [relievingDate, setRelievingDate] = useState(employee?.relievingDate ?? "2026-12-31");

  if (!employee || !snapshot) return null;

  const dept = snapshot.departments.find((d) => d.id === employee.departmentId);
  const loc = snapshot.locations.find((l) => l.id === employee.locationId);
  const shift = snapshot.shifts.find((s) => s.id === employee.shiftId);
  const struct = snapshot.salaryStructures.find((s) => s.id === employee.salaryStructureId);
  const linkedUser = snapshot.users.find((u) => u.id === employee.userId);
  const manager = snapshot.employees.find((e) => e.id === employee.reportsToId);

  const holidayInfo = resolveHolidayCalendarForEmployee(
    employee,
    snapshot.holidayCalendars,
    snapshot.holidayAssignments,
    "2026-12-11",
  );

  async function handleRevealPii() {
    if (!currentUser) return;
    if (!piiVisible) {
      await hrmsApi.logPiiReveal(activeTenantId, currentUser, employee!.id, "PAN & Bank Account");
      await invalidateTenant();
      toast.info("Sensitive PII revealed", {
        description: "Recorded in immutable CERT-In Audit Trail.",
      });
    }
    setPiiVisible(!piiVisible);
  }

  async function handleLifecycleChange(status: EmployeeStatus) {
    if (!currentUser) return;
    try {
      await hrmsApi.updateEmployeeStatus(
        activeTenantId,
        currentUser,
        employee!.id,
        status,
        status === "Left" || status === "Notice" ? relievingDate : null,
      );
      await invalidateTenant();
      toast.success(`Lifecycle status updated to ${status}`, {
        description:
          status === "Left" || status === "Inactive"
            ? "Linked user login automatically suspended."
            : undefined,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handleHolidayOverride(calendarId: string) {
    if (!currentUser) return;
    await hrmsApi.updateEmployeeDetails(activeTenantId, currentUser, employee!.id, {
      holidayCalendarOverrideId: calendarId === "INHERIT" ? null : calendarId,
    });
    await invalidateTenant();
    toast.success("Holiday preference updated");
  }

  async function simulateKycUpload(docType: "PAN" | "Aadhaar" | "BankCheque" | "OfferLetter") {
    if (!currentUser) return;
    const nextDocs = [
      ...employee!.kycDocuments,
      {
        id: `doc-${Date.now()}`,
        type: docType,
        fileName: `${employee!.code.toLowerCase()}_${docType.toLowerCase()}.pdf`,
        storageKey: `r2://kyc/${employee!.code}/${docType.toLowerCase()}.pdf`,
        uploadedAt: new Date().toISOString().slice(0, 10),
        status: "Verified" as const,
      },
    ];
    await hrmsApi.updateEmployeeDetails(activeTenantId, currentUser, employee!.id, {
      kycDocuments: nextDocs,
      kycStatus: "Verified",
    });
    await invalidateTenant();
    toast.success(`${docType} uploaded to Cloudflare R2 object storage`);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b pb-4">
          <div className="flex items-center gap-3">
            <EmployeeAvatar name={employee.name} className="h-11 w-11" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle>{employee.name}</SheetTitle>
                <Badge variant="secondary">{employee.code}</Badge>
                <StatusBadge status={employee.status} />
              </div>
              <SheetDescription>
                {employee.designation} · {dept?.name} · {loc?.name}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <Tabs defaultValue="lifecycle" className="py-4">
          <TabsList className="flex w-full flex-wrap">
            <TabsTrigger value="lifecycle">Lifecycle</TabsTrigger>
            {hasPermission("employees:pii_reveal") ? (
              <TabsTrigger value="pii">Statutory PII</TabsTrigger>
            ) : null}
            <TabsTrigger value="work">Shift/Holiday</TabsTrigger>
            {hasPermission("payroll:run") || hasPermission("employees:pii_reveal") ? (
              <TabsTrigger value="comp">CTC</TabsTrigger>
            ) : null}
            {hasPermission("employees:edit") || hasPermission("employees:pii_reveal") ? (
              <TabsTrigger value="login">Login &amp; KYC</TabsTrigger>
            ) : null}
          </TabsList>

          <TabsContent value="lifecycle" className="mt-4 space-y-4 text-sm">
            <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Employment Type</p>
                <p className="font-semibold">
                  {employee.employmentType === "FixedTerm"
                    ? "Fixed-Term (1-Yr Pro-Rata Gratuity)"
                    : employee.employmentType}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Date of Joining</p>
                <p className="font-semibold">{formatDateIN(employee.dateOfJoining)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Reporting Manager</p>
                <p className="font-semibold">{manager?.name ?? "Executive / Direct"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">KYC Status</p>
                <p className="font-semibold">{employee.kycStatus}</p>
              </div>
            </div>

            {hasPermission("employees:edit") ? (
              <div className="space-y-3 rounded-xl border p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Lifecycle Transition (Auto-Syncs User Login)
                </p>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="grid gap-1 text-xs font-medium">
                    Relieving Date (if Notice / Left)
                    <Input
                      type="date"
                      value={relievingDate}
                      onChange={(e) => setRelievingDate(e.target.value)}
                      className="w-44"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(["Active", "Notice", "Left", "Inactive"] as const).map((st) => (
                      <Button
                        key={st}
                        type="button"
                        size="sm"
                        variant={employee.status === st ? "default" : "outline"}
                        onClick={() => void handleLifecycleChange(st)}
                      >
                        {st}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </TabsContent>

          <TabsContent value="pii" className="mt-4 space-y-4 text-sm">
            <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-4">
              <div>
                <p className="font-semibold">Encrypted Payroll &amp; Bank Identifiers</p>
                <p className="text-xs text-muted-foreground">
                  Masked by default under DPDP data minimization; revealing records an Audit Log
                  event.
                </p>
              </div>
              {hasPermission("employees:pii_reveal") ? (
                <Button size="sm" variant="outline" onClick={() => void handleRevealPii()}>
                  {piiVisible ? <EyeOff /> : <Eye />}
                  {piiVisible ? "Hide PII" : "Reveal PII"}
                </Button>
              ) : null}
            </div>
            <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">PAN</p>
                <p className="font-mono font-semibold">
                  {piiVisible ? employee.pan : maskPan(employee.pan)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Bank Account &amp; IFSC</p>
                <p className="font-mono font-semibold">
                  {piiVisible
                    ? `${employee.bankAccount} (${employee.bankIfsc})`
                    : `${maskBankAccount(employee.bankAccount)} (${employee.bankIfsc})`}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">EPF UAN</p>
                <p className="font-mono font-semibold">{employee.uan || "Not Assigned"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">ESIC IP Number</p>
                <p className="font-mono font-semibold">
                  {employee.esicNumber || "Not Applicable (>₹21k)"}
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="work" className="mt-4 space-y-4 text-sm">
            <div className="rounded-xl border p-4">
              <div className="flex items-center gap-2 font-semibold">
                <CalendarDays className="h-4 w-4 text-primary" />
                Effective Holiday Precedence
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Active Calendar:{" "}
                <strong className="text-foreground">{holidayInfo.calendar?.name}</strong> (Resolved
                via <Badge variant="secondary">{holidayInfo.sourceTier}</Badge>)
              </p>
              {hasPermission("employees:edit") ? (
                <label className="mt-3 grid gap-1.5 text-xs font-medium">
                  Employee Holiday Calendar Override
                  <Select
                    value={employee.holidayCalendarOverrideId ?? "INHERIT"}
                    onValueChange={(v) => void handleHolidayOverride(v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INHERIT">
                        Inherit (Location &gt; Dept &gt; Company)
                      </SelectItem>
                      {snapshot.holidayCalendars.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              ) : null}
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-xs text-muted-foreground">Assigned Shift</p>
              <p className="mt-1 font-semibold">
                {shift?.name} ({shift?.startTime} – {shift?.endTime})
                {shift?.isOvernight ? " · Overnight" : ""}
              </p>
            </div>
          </TabsContent>

          <TabsContent value="comp" className="mt-4 space-y-4 text-sm">
            <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Monthly CTC</p>
                <p className="font-display text-xl font-bold">{formatINR(employee.monthlyCtc)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Salary Structure</p>
                <p className="font-semibold">{struct?.name}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Tax Regime (FY 26-27)</p>
                <Badge variant="secondary">{employee.taxRegime} Regime</Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Prev Employer Income / TDS</p>
                <p className="font-semibold">
                  {formatINR(employee.prevEmployerTaxableIncome)} /{" "}
                  {formatINR(employee.prevEmployerTdsPaid)}
                </p>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="login" className="mt-4 space-y-4 text-sm">
            <div className="rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  <KeyRound className="h-4 w-4 text-primary" />
                  Auto-Provisioned Login Account
                </div>
                <Badge variant={linkedUser?.isActive ? "success" : "destructive"}>
                  {linkedUser ? (linkedUser.isActive ? "Active" : "Suspended") : "None"}
                </Badge>
              </div>
              {linkedUser ? (
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">Login Email / Code:</span>{" "}
                    <strong className="font-mono">
                      {linkedUser.email} / {employee.code}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">RBAC Role &amp; Scope:</span>{" "}
                    <strong>
                      {linkedUser.role} ({linkedUser.scope})
                    </strong>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  <FileCheck2 className="h-4 w-4 text-primary" />
                  KYC Documents (Cloudflare R2 Offload)
                </div>
                {hasPermission("employees:edit") ? (
                  <Button size="sm" variant="outline" onClick={() => void simulateKycUpload("PAN")}>
                    <Upload />
                    Upload PAN PDF
                  </Button>
                ) : null}
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {employee.kycDocuments.length ? (
                  employee.kycDocuments.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2"
                    >
                      <span className="font-medium">
                        {d.type} · {d.fileName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-success">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {d.storageKey}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground">
                    No KYC files attached yet. Presigned upload stores directly in R2 (0 MB VPS disk
                    bloat).
                  </p>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
