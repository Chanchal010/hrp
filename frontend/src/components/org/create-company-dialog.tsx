import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Building2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import { Button } from "@/components/ui/button";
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

const INDIAN_STATES = [
  "West Bengal",
  "Maharashtra",
  "Karnataka",
  "Delhi",
  "Tamil Nadu",
  "Gujarat",
  "Telangana",
];

const INITIAL_FORM = {
  legalName: "",
  tradeName: "",
  state: "West Bengal",
  pan: "AABCB1234C",
  tan: "CALB12345E",
  epfCode: "WB/CAL/0091234/000",
  esicCode: "41000912340000101",
  ptNumber: "19419123400",
  hqName: "Main Office HQ",
  hqCity: "Kolkata",
  hqLat: "22.5726",
  hqLon: "88.3639",
  ownerName: "",
  ownerEmail: "",
  ownerPassword: "demo1234",
};

export function CreateCompanyDialog() {
  const navigate = useNavigate();
  const {
    createCompanyOpen,
    setCreateCompanyOpen,
    isPlatformOwner,
    completeLogin,
    invalidateTenant,
  } = useSession();
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { company, ownerUser } = await hrmsApi.createCompany({
        legalName: form.legalName,
        tradeName: form.tradeName || form.legalName,
        state: form.state,
        pan: form.pan,
        tan: form.tan,
        epfCode: form.epfCode,
        esicCode: form.esicCode,
        ptNumber: form.ptNumber,
        hqName: form.hqName,
        hqCity: form.hqCity,
        hqLat: Number(form.hqLat) || 22.5726,
        hqLon: Number(form.hqLon) || 88.3639,
        ownerName: form.ownerName,
        ownerEmail: form.ownerEmail,
        ownerPassword: form.ownerPassword,
      });
      await invalidateTenant();
      if (!isPlatformOwner) {
        completeLogin(company.id, ownerUser);
        void navigate({ to: "/" });
      }
      setCreateCompanyOpen(false);
      setForm(INITIAL_FORM);
      toast.success(`Created isolated workspace: ${company.tradeName}`, {
        description:
          "Default Shifts, Leave Types, Holiday Calendar, 50%-Wage Structure & Owner Login auto-seeded.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create company");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={createCompanyOpen} onOpenChange={setCreateCompanyOpen}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle>Register New Company Workspace</DialogTitle>
              <DialogDescription className="mt-1">
                Step 1 of onboarding: creates an isolated multi-tenant workspace with zero
                cross-company visibility.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Legal Company Name
              <Input
                required
                value={form.legalName}
                onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                placeholder="e.g. Bengal Traders & Retail Pvt Ltd"
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Display / Trade Name
              <Input
                required
                value={form.tradeName}
                onChange={(e) => setForm({ ...form, tradeName: e.target.value })}
                placeholder="e.g. Bengal Traders"
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Primary State (PT & Holidays)
              <Select value={form.state} onValueChange={(state) => setForm({ ...form, state })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INDIAN_STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Company PAN
              <Input
                required
                maxLength={10}
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              TAN Number
              <Input
                required
                maxLength={10}
                value={form.tan}
                onChange={(e) => setForm({ ...form, tan: e.target.value.toUpperCase() })}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              EPF Establishment Code
              <Input
                value={form.epfCode}
                onChange={(e) => setForm({ ...form, epfCode: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              ESIC Employer Code
              <Input
                value={form.esicCode}
                onChange={(e) => setForm({ ...form, esicCode: e.target.value })}
              />
            </label>

            <div className="border-t pt-3 sm:col-span-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Headquarters & Geofence
              </p>
            </div>

            <label className="grid gap-1.5 text-sm font-medium">
              HQ Branch Name
              <Input
                required
                value={form.hqName}
                onChange={(e) => setForm({ ...form, hqName: e.target.value })}
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              City
              <Input
                required
                value={form.hqCity}
                onChange={(e) => setForm({ ...form, hqCity: e.target.value })}
              />
            </label>

            <div className="border-t pt-3 sm:col-span-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Company Owner Login (Auto-Provisioned)
              </p>
            </div>

            <label className="grid gap-1.5 text-sm font-medium">
              Owner Full Name
              <Input
                required
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                placeholder="e.g. Arindam Sen"
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Owner Email
              <Input
                required
                type="email"
                value={form.ownerEmail}
                onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                placeholder="arindam@company.in"
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">
              Initial Password
              <Input
                required
                minLength={6}
                type="password"
                value={form.ownerPassword}
                onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
              />
            </label>

            <div className="flex items-start gap-2 rounded-lg bg-primary-soft p-3 text-xs text-primary sm:col-span-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Auto-seeds isolated Shifts, Leave Types, State Holiday Calendar, Code-on-Wages 50%
                Salary Structure, and TenantOwner RBAC role.
              </span>
            </div>
          </div>

          <DialogFooter className="border-t bg-muted/40 px-6 py-4 sm:space-x-2">
            <Button type="button" variant="outline" onClick={() => setCreateCompanyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <Building2 />
              {submitting ? "Provisioning..." : "Create Company Workspace"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
