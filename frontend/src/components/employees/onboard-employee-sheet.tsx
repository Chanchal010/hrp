import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Copy, KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { formatINR } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { DataScope, EmploymentType, RoleKey, TaxRegime } from "@/types/hrms";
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function OnboardEmployeeSheet() {
  const {
    activeTenantId,
    snapshot,
    currentUser,
    addEmployeeOpen,
    setAddEmployeeOpen,
    invalidateTenant,
  } = useSession();

  const departments = snapshot?.departments ?? [];
  const locations = snapshot?.locations ?? [];
  const shifts = snapshot?.shifts ?? [];
  const structures = snapshot?.salaryStructures ?? [];
  const employees = snapshot?.employees ?? [];

  const [tab, setTab] = useState("joining");
  const [submitting, setSubmitting] = useState(false);
  const [provisionedCreds, setProvisionedCreds] = useState<{
    name: string;
    code: string;
    email: string;
    password: string;
    role: RoleKey;
  } | null>(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    mobile: "+919830000000",
    designation: "Executive",
    departmentId: "",
    locationId: "",
    employmentType: "Permanent" as EmploymentType,
    dateOfJoining: "2026-12-11",
    reportsToId: "NONE",
    pan: "ABCDE1234F",
    bankAccount: "312009481200",
    bankIfsc: "HDFC0000104",
    uan: "",
    esicNumber: "",
    capEpfAt15k: true,
    biometricEnrollId: "",
    shiftId: "",
    salaryStructureId: "",
    monthlyCtc: "38000",
    taxRegime: "New" as TaxRegime,
    prevEmployerTaxableIncome: "0",
    prevEmployerTdsPaid: "0",
    createLoginAccount: true,
    loginRole: "Employee" as RoleKey,
    loginScope: "SELF" as DataScope,
    tempPassword: "demo1234",
    requireMfa: false,
  });

  useEffect(() => {
    if (!addEmployeeOpen) return;
    setForm((prev) => ({
      ...prev,
      departmentId: prev.departmentId || departments[0]?.id || "",
      locationId: prev.locationId || locations[0]?.id || "",
      shiftId: prev.shiftId || shifts[0]?.id || "",
      salaryStructureId: prev.salaryStructureId || structures[0]?.id || "",
    }));
  }, [addEmployeeOpen, departments, locations, shifts, structures]);

  const ctcNumber = Number(form.monthlyCtc) || 0;
  const selectedStructure = structures.find((s) => s.id === form.salaryStructureId);
  const isBelow50Rule = selectedStructure?.name.includes("38%") ?? false;
  const isEsicRange = ctcNumber > 0 && ctcNumber <= 21000;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    if (!PAN_REGEX.test(form.pan.toUpperCase())) {
      toast.error("Invalid PAN format (expected 10 chars e.g. ABCDE1234F)");
      setTab("statutory");
      return;
    }
    if (form.bankIfsc && !IFSC_REGEX.test(form.bankIfsc.toUpperCase())) {
      toast.error("Invalid IFSC code (expected 11 chars e.g. HDFC0000104)");
      setTab("statutory");
      return;
    }

    setSubmitting(true);
    try {
      const { employee, createdUser } = await hrmsApi.onboardEmployee(
        activeTenantId,
        currentUser,
        {
          name: form.name,
          email: form.email,
          mobile: form.mobile,
          designation: form.designation,
          departmentId: form.departmentId || departments[0]!.id,
          locationId: form.locationId || locations[0]!.id,
          employmentType: form.employmentType,
          dateOfJoining: form.dateOfJoining,
          reportsToId: form.reportsToId === "NONE" ? null : form.reportsToId,
          pan: form.pan,
          bankAccount: form.bankAccount,
          bankIfsc: form.bankIfsc,
          uan: form.uan,
          esicNumber: form.esicNumber,
          capEpfAt15k: form.capEpfAt15k,
          shiftId: form.shiftId || shifts[0]!.id,
          salaryStructureId: form.salaryStructureId || structures[0]!.id,
          monthlyCtc: ctcNumber,
          taxRegime: form.taxRegime,
          prevEmployerTaxableIncome: Number(form.prevEmployerTaxableIncome) || 0,
          prevEmployerTdsPaid: Number(form.prevEmployerTdsPaid) || 0,
          biometricEnrollId: form.biometricEnrollId,
          createLoginAccount: form.createLoginAccount,
          loginRole: form.loginRole,
          loginScope: form.loginScope,
          tempPassword: form.tempPassword,
          requireMfa: form.requireMfa,
        },
      );
      await invalidateTenant();

      if (createdUser) {
        setProvisionedCreds({
          name: employee.name,
          code: employee.code,
          email: createdUser.email,
          password: form.tempPassword,
          role: createdUser.role,
        });
      } else {
        setAddEmployeeOpen(false);
      }
      toast.success(`${employee.name} (${employee.code}) onboarded`, {
        description: createdUser
          ? `Login account & Leave allocations provisioned atomically.`
          : "Employee saved without login account.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to onboard employee");
    } finally {
      setSubmitting(false);
    }
  }

  function closeAndReset() {
    setProvisionedCreds(null);
    setTab("joining");
    setForm((prev) => ({
      ...prev,
      name: "",
      email: "",
      uan: "",
      esicNumber: "",
      biometricEnrollId: "",
    }));
    setAddEmployeeOpen(false);
  }

  return (
    <Sheet open={addEmployeeOpen} onOpenChange={setAddEmployeeOpen}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader className="border-b pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <SheetTitle>Unified Employee Onboarding &amp; Account Setup</SheetTitle>
              <SheetDescription>
                Captures joining/recruitment data, statutory IDs, compensation, and auto-provisions Login ID + Role in one step.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {provisionedCreds ? (
          <div className="space-y-4 py-6">
            <div className="rounded-xl border border-success/30 bg-success-soft p-5">
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="h-5 w-5" />
                <h3 className="font-display text-base font-bold">
                  Employee Onboarded &amp; Login Ready
                </h3>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Zero separate account creation needed. Share these credentials or test signing in via `/login`:
              </p>
              <div className="mt-4 space-y-2 rounded-lg border bg-card p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Employee &amp; Code</span>
                  <span className="font-semibold">
                    {provisionedCreds.name} ({provisionedCreds.code})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Login Email / Emp Code</span>
                  <span className="font-mono font-semibold">{provisionedCreds.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Temporary Password</span>
                  <span className="font-mono font-semibold">{provisionedCreds.password}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Assigned Role</span>
                  <Badge variant="secondary">{provisionedCreds.role}</Badge>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      `Login: ${provisionedCreds.email} (or ${provisionedCreds.code}) / Password: ${provisionedCreds.password}`,
                    );
                    toast.success("Credentials copied");
                  }}
                >
                  <Copy />
                  Copy Credentials
                </Button>
                <Button type="button" size="sm" onClick={closeAndReset}>
                  Done
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="py-4">
            <Tabs value={tab} onValueChange={setTab} className="space-y-4">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="joining">1. Joining</TabsTrigger>
                <TabsTrigger value="statutory">2. Statutory</TabsTrigger>
                <TabsTrigger value="comp">3. Shift &amp; CTC</TabsTrigger>
                <TabsTrigger value="login">4. Login ID</TabsTrigger>
              </TabsList>

              <TabsContent value="joining" className="grid gap-3.5 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium">
                  Full Name *
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Subhashis Chatterjee"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Work Email (Also Login ID) *
                  <Input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="subhashis@company.in"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Indian Mobile (+91) *
                  <Input
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Designation *
                  <Input
                    required
                    value={form.designation}
                    onChange={(e) =>
                      setForm({ ...form, designation: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Department
                  <Select
                    value={form.departmentId || departments[0]?.id || ""}
                    onValueChange={(departmentId) =>
                      setForm({ ...form, departmentId })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name} ({d.costCenter})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Branch Location (Geofence &amp; PT State)
                  <Select
                    value={form.locationId || locations[0]?.id || ""}
                    onValueChange={(locationId) =>
                      setForm({ ...form, locationId })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name} ({l.state})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Employment Type (Gratuity Rule)
                  <Select
                    value={form.employmentType}
                    onValueChange={(employmentType) =>
                      setForm({
                        ...form,
                        employmentType: employmentType as EmploymentType,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Permanent">
                        Permanent (5-Yr Gratuity)
                      </SelectItem>
                      <SelectItem value="FixedTerm">
                        Fixed-Term (1-Yr Pro-Rata Gratuity)
                      </SelectItem>
                      <SelectItem value="Contract">Contract / Agency</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Date of Joining *
                  <Input
                    required
                    type="date"
                    value={form.dateOfJoining}
                    onChange={(e) =>
                      setForm({ ...form, dateOfJoining: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                  Reporting Manager
                  <Select
                    value={form.reportsToId}
                    onValueChange={(reportsToId) =>
                      setForm({ ...form, reportsToId })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Reports to Company Head</SelectItem>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.name} ({emp.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              </TabsContent>

              <TabsContent value="statutory" className="grid gap-3.5 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium">
                  PAN Number *
                  <Input
                    required
                    maxLength={10}
                    value={form.pan}
                    onChange={(e) =>
                      setForm({ ...form, pan: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Bank Account Number *
                  <Input
                    required
                    value={form.bankAccount}
                    onChange={(e) =>
                      setForm({ ...form, bankAccount: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  IFSC Code *
                  <Input
                    required
                    maxLength={11}
                    value={form.bankIfsc}
                    onChange={(e) =>
                      setForm({ ...form, bankIfsc: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Biometric Device Enroll ID
                  <Input
                    value={form.biometricEnrollId}
                    onChange={(e) =>
                      setForm({ ...form, biometricEnrollId: e.target.value })
                    }
                    placeholder="Auto-assigned if blank"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  EPF UAN (12 digits)
                  <Input
                    value={form.uan}
                    onChange={(e) => setForm({ ...form, uan: e.target.value })}
                    placeholder="10128940xxxx"
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  ESIC IP Number {isEsicRange ? "(Recommended <= ₹21k)" : ""}
                  <Input
                    value={form.esicNumber}
                    onChange={(e) =>
                      setForm({ ...form, esicNumber: e.target.value })
                    }
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border p-3 text-xs sm:col-span-2">
                  <span>Cap Employer/Employee EPF at ₹15,000 statutory wage ceiling</span>
                  <Switch
                    checked={form.capEpfAt15k}
                    onCheckedChange={(capEpfAt15k) =>
                      setForm({ ...form, capEpfAt15k })
                    }
                  />
                </label>
              </TabsContent>

              <TabsContent value="comp" className="grid gap-3.5 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-medium">
                  Default Shift
                  <Select
                    value={form.shiftId || shifts[0]?.id || ""}
                    onValueChange={(shiftId) => setForm({ ...form, shiftId })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {shifts.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name} ({s.startTime}–{s.endTime})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Monthly Gross / CTC (₹) *
                  <Input
                    required
                    type="number"
                    min={5000}
                    value={form.monthlyCtc}
                    onChange={(e) =>
                      setForm({ ...form, monthlyCtc: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Salary Structure
                  <Select
                    value={form.salaryStructureId || structures[0]?.id || ""}
                    onValueChange={(salaryStructureId) =>
                      setForm({ ...form, salaryStructureId })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {structures.map((st) => (
                        <SelectItem key={st.id} value={st.id}>
                          {st.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Income Tax Regime (FY 2026-27)
                  <Select
                    value={form.taxRegime}
                    onValueChange={(taxRegime) =>
                      setForm({ ...form, taxRegime: taxRegime as TaxRegime })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="New">New Regime (Default)</SelectItem>
                      <SelectItem value="Old">Old Regime (HRA / 80C)</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Prev Employer Taxable Income (Mid-FY Joiner)
                  <Input
                    type="number"
                    min={0}
                    value={form.prevEmployerTaxableIncome}
                    onChange={(e) =>
                      setForm({ ...form, prevEmployerTaxableIncome: e.target.value })
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  Prev Employer TDS Already Paid (₹)
                  <Input
                    type="number"
                    min={0}
                    value={form.prevEmployerTdsPaid}
                    onChange={(e) =>
                      setForm({ ...form, prevEmployerTdsPaid: e.target.value })
                    }
                  />
                </label>
                <div className="rounded-lg border bg-muted/40 p-3 text-xs sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      Code on Wages 50% Rule Preview ({formatINR(ctcNumber)}/mo)
                    </span>
                    <Badge variant={isBelow50Rule ? "warning" : "success"}>
                      {isBelow50Rule ? "38% Basic — Add-Back Triggered" : "50% Basic — Compliant"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    Initial Leave Balances (EL/CL/SL) will also auto-allocate on onboarding.
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="login" className="space-y-3.5">
                <label className="flex items-center justify-between rounded-xl border bg-primary-soft/50 p-3.5 text-sm">
                  <span className="flex items-center gap-2 font-semibold text-primary">
                    <KeyRound className="h-4 w-4" />
                    Auto-Create Login ID &amp; Access on Onboarding
                  </span>
                  <Switch
                    checked={form.createLoginAccount}
                    onCheckedChange={(createLoginAccount) =>
                      setForm({ ...form, createLoginAccount })
                    }
                  />
                </label>

                {form.createLoginAccount ? (
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs font-medium">
                      Assigned Role
                      <Select
                        value={form.loginRole}
                        onValueChange={(loginRole) =>
                          setForm({
                            ...form,
                            loginRole: loginRole as RoleKey,
                            loginScope:
                              loginRole === "Employee"
                                ? "SELF"
                                : loginRole === "DeptManager"
                                  ? "DEPARTMENT_TREE"
                                  : "ALL",
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Employee">
                            Employee (Self-Service Only)
                          </SelectItem>
                          <SelectItem value="DeptManager">
                            Dept Manager (Team Approvals)
                          </SelectItem>
                          <SelectItem value="HRAdmin">HR Admin</SelectItem>
                          <SelectItem value="PayrollAdmin">Payroll Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium">
                      Data Visibility Scope
                      <Select
                        value={form.loginScope}
                        onValueChange={(loginScope) =>
                          setForm({ ...form, loginScope: loginScope as DataScope })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="SELF">SELF (Own Records Only)</SelectItem>
                          <SelectItem value="DIRECT_REPORTS">Direct Reports</SelectItem>
                          <SelectItem value="DEPARTMENT_TREE">Department Tree</SelectItem>
                          <SelectItem value="ALL">Company-Wide</SelectItem>
                        </SelectContent>
                      </Select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                      Initial Password
                      <Input
                        required
                        minLength={6}
                        value={form.tempPassword}
                        onChange={(e) =>
                          setForm({ ...form, tempPassword: e.target.value })
                        }
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-lg border p-3 text-xs sm:col-span-2">
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-primary" />
                        Enforce 6-Digit MFA (TOTP) on sign-in
                      </span>
                      <Switch
                        checked={form.requireMfa}
                        onCheckedChange={(requireMfa) =>
                          setForm({ ...form, requireMfa })
                        }
                      />
                    </label>
                  </div>
                ) : null}
              </TabsContent>
            </Tabs>

            <SheetFooter className="mt-6 border-t pt-4">
              <Button type="button" variant="outline" onClick={closeAndReset}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <UserPlus />
                {submitting ? "Provisioning..." : "Onboard Employee & Create ID"}
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
