import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import type { PlatformOwnerUser, TenantCompany, UserAccount } from "@/types/hrms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

const DEMO_PERSONAS = [
  {
    label: "PlatformOwner (SaaS Control)",
    identifier: "platform@servicedial.in",
    role: "All Companies",
    tenantId: undefined as string | undefined,
  },
  {
    label: "Tenant Owner (ServiceDial)",
    identifier: "chanchal@servicedial.in",
    role: "1 TenantOwner",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "HR Admin (Priya · SD-002)",
    identifier: "priya@servicedial.in",
    role: "HRAdmin (MFA)",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "Payroll Admin (Ananya · SD-004)",
    identifier: "ananya@servicedial.in",
    role: "PayrollAdmin (MFA)",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "Dept Manager (Aarav · SD-001)",
    identifier: "SD-001",
    role: "DeptManager",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "Employee / Staff (Rahul · SD-003)",
    identifier: "SD-003",
    role: "Employee",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "CA Delegate (Saurabh)",
    identifier: "ca@servicedial.in",
    role: "Owner Partial-Access",
    tenantId: "tenant-sd-wb",
  },
  {
    label: "Company 2 Owner (Hooghly Mart)",
    identifier: "subhajit@hooghlymart.in",
    role: "Tenant 2",
    tenantId: "tenant-hr-wb",
  },
];

function LoginPage() {
  const navigate = useNavigate();
  const { completeLogin, completePlatformLogin, setCreateCompanyOpen } = useSession();

  const [identifier, setIdentifier] = useState("platform@servicedial.in");
  const [password, setPassword] = useState("demo1234");
  const [showPass, setShowPass] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [mfaPending, setMfaPending] = useState<{
    user: UserAccount;
    company: TenantCompany;
  } | null>(null);
  const [mfaPendingPlatform, setMfaPendingPlatform] = useState<PlatformOwnerUser | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [multiMatches, setMultiMatches] = useState<Array<{
    user: UserAccount;
    company: TenantCompany;
  }> | null>(null);

  const isLockedOut = failedCount >= 5;

  async function attemptLogin(idValue: string, passValue: string, preferredTenantId?: string) {
    if (isLockedOut) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const { platformOwner, matches } = await hrmsApi.login({
        identifier: idValue,
        password: passValue,
        preferredTenantId,
      });
      setFailedCount(0);
      if (platformOwner) {
        if (platformOwner.mfaEnabled) {
          setMfaPendingPlatform(platformOwner);
          return;
        }
        completePlatformLogin(platformOwner);
        toast.success("Signed in as PlatformOwner", {
          description: `Welcome, ${platformOwner.fullName}`,
        });
        navigate({ to: "/platform" });
        return;
      }
      if (matches.length > 1) {
        setMultiMatches(matches);
        return;
      }
      const chosen = matches[0]!;
      if (chosen.user.mfaEnabled) {
        setMfaPending(chosen);
        return;
      }
      completeLogin(chosen.company.id, chosen.user);
      toast.success(`Signed in to ${chosen.company.tradeName}`, {
        description:
          chosen.user.accessMode === "OwnerDelegated"
            ? `Welcome, ${chosen.user.fullName} (Owner Partial-Access Delegate)`
            : `Welcome back, ${chosen.user.fullName} (${chosen.user.role})`,
      });
      navigate({ to: "/" });
    } catch (err) {
      const nextFails = failedCount + 1;
      setFailedCount(nextFails);
      setErrorMsg(
        nextFails >= 5
          ? "Too many failed attempts (SlowAPI limit). Login locked for 5 minutes."
          : err instanceof Error
            ? err.message
            : "Authentication failed",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void attemptLogin(identifier, password);
  }

  function handleVerifyMfa(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      setErrorMsg("Enter a valid 6-digit authenticator code (demo: any 6 digits).");
      return;
    }
    if (mfaPendingPlatform) {
      completePlatformLogin(mfaPendingPlatform);
      toast.success("Platform MFA verified", {
        description: `Signed in as ${mfaPendingPlatform.fullName}`,
      });
      navigate({ to: "/platform" });
      return;
    }
    if (!mfaPending) return;
    completeLogin(mfaPending.company.id, mfaPending.user);
    toast.success("MFA verified", {
      description: `Signed in as ${mfaPending.user.fullName}`,
    });
    navigate({ to: "/" });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary font-display text-lg font-extrabold text-primary-foreground">
          S
        </span>
        <div>
          <p className="font-display text-xl font-extrabold tracking-tight">ServiceDial HRMS</p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Multi-Tenant Workforce & Payroll
          </p>
        </div>
      </div>

      <Card className="w-full max-w-md overflow-hidden p-6">
        {multiMatches ? (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg font-bold">Select Company Workspace</h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Your account has access to multiple isolated company workspaces.
              </p>
            </div>
            <div className="space-y-2.5">
              {multiMatches.map((m) => (
                <button
                  key={m.company.id}
                  onClick={() => {
                    if (m.user.mfaEnabled) {
                      setMultiMatches(null);
                      setMfaPending(m);
                    } else {
                      completeLogin(m.company.id, m.user);
                      navigate({ to: "/" });
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition-colors hover:bg-accent"
                >
                  <div className="flex items-center gap-3">
                    <Building2 className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-sm font-semibold">{m.company.tradeName}</p>
                      <p className="text-xs text-muted-foreground">{m.company.state}</p>
                    </div>
                  </div>
                  <Badge variant="secondary">{m.user.role}</Badge>
                </button>
              ))}
            </div>
          </div>
        ) : mfaPending || mfaPendingPlatform ? (
          <form onSubmit={handleVerifyMfa} className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <KeyRound className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-bold">Two-Factor Verification</h1>
                <p className="text-xs text-muted-foreground">
                  TOTP required for{" "}
                  {mfaPendingPlatform
                    ? `${mfaPendingPlatform.fullName} (PlatformOwner)`
                    : `${mfaPending!.user.fullName} (${mfaPending!.user.role})`}
                </p>
              </div>
            </div>
            {errorMsg ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            ) : null}
            <label className="grid gap-1.5 text-sm font-medium">
              6-Digit Authenticator Code
              <Input
                required
                maxLength={6}
                inputMode="numeric"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="e.g. 123456"
              />
            </label>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMfaPending(null);
                  setMfaPendingPlatform(null);
                  setOtpCode("");
                  setErrorMsg(null);
                }}
              >
                Back
              </Button>
              <Button type="submit" className="flex-1">
                <ShieldCheck />
                Verify & Enter
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold">Sign in to your workspace</h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Sign in with your work email or auto-provisioned Employee ID (e.g. SD-001).
              </p>
            </div>

            {errorMsg ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Sign-in blocked</AlertTitle>
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            ) : null}

            <label className="grid gap-1.5 text-sm font-medium">
              Work Email or Employee Code
              <Input
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@company.in or SD-001"
              />
            </label>

            <label className="grid gap-1.5 text-sm font-medium">
              Password
              <div className="relative">
                <Input
                  required
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <Button type="submit" className="w-full" disabled={loading || isLockedOut}>
              <Lock />
              {loading ? "Authenticating..." : isLockedOut ? "Locked (Demo)" : "Sign In"}
            </Button>

            <div className="border-t pt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  1-Click Role & Tenant Test Login
                </p>
                {failedCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setFailedCount(0);
                      setErrorMsg(null);
                    }}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Reset Lock
                  </button>
                ) : null}
              </div>
              <div className="grid gap-1.5">
                {DEMO_PERSONAS.map((demo) => (
                  <button
                    key={demo.identifier}
                    type="button"
                    onClick={() => {
                      setIdentifier(demo.identifier);
                      setPassword("demo1234");
                      void attemptLogin(demo.identifier, "demo1234", demo.tenantId);
                    }}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors hover:bg-muted"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <UserCheck className="h-3.5 w-3.5 text-primary" />
                      {demo.label}
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {demo.role}
                    </Badge>
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}
      </Card>

      <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <span>New MSME client?</span>
        <button
          type="button"
          onClick={() => {
            setCreateCompanyOpen(true);
            navigate({ to: "/" });
          }}
          className="font-semibold text-primary hover:underline"
        >
          Register a new Company Workspace
        </button>
      </div>
    </div>
  );
}
