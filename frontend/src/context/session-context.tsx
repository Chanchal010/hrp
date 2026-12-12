import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { getVisibleEmployeeIds, userHasEffectivePermission } from "@/lib/domain-engine";
import { hrmsApi, qk } from "@/services/hrms-api";
import type {
  PermissionKey,
  PlatformOwnerUser,
  RoleKey,
  TenantCompany,
  TenantDatabaseSlice,
  UserAccount,
} from "@/types/hrms";

interface PersistedSession {
  authenticated: boolean;
  sessionType: "platform" | "tenant";
  tenantId: string;
  inspectedTenantId: string | null;
  userId: string;
  viewRoleOverride: RoleKey | null;
}

const SESSION_STORAGE_KEY = "servicedial_session_v1";

const DEFAULT_SESSION: PersistedSession = {
  authenticated: false,
  sessionType: "tenant",
  tenantId: "",
  inspectedTenantId: null,
  userId: "",
  viewRoleOverride: null,
};

function loadPersistedSession(): PersistedSession {
  if (typeof window === "undefined") return DEFAULT_SESSION;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_SESSION;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    const authenticated = parsed.authenticated === true;
    if (!authenticated) return DEFAULT_SESSION;
    return {
      authenticated: true,
      sessionType: parsed.sessionType ?? "tenant",
      tenantId: parsed.tenantId ?? "",
      inspectedTenantId: parsed.inspectedTenantId ?? null,
      userId: parsed.userId ?? "",
      viewRoleOverride: parsed.viewRoleOverride ?? null,
    };
  } catch {
    return DEFAULT_SESSION;
  }
}

interface SessionContextValue {
  authenticated: boolean;
  isPlatformOwner: boolean;
  platformUser: PlatformOwnerUser | null;
  inspectedTenantId: string | null;
  activeTenantId: string;
  companies: TenantCompany[];
  snapshot: TenantDatabaseSlice | undefined;
  isLoading: boolean;
  currentUser: UserAccount | null;
  effectiveRole: RoleKey;
  visibleEmployeeIds: Set<string>;
  viewRoleOverride: RoleKey | null;
  hasPermission: (perm: PermissionKey) => boolean;
  directorySearch: string;
  setDirectorySearch: (q: string) => void;
  addEmployeeOpen: boolean;
  setAddEmployeeOpen: (open: boolean) => void;
  applyLeaveOpen: boolean;
  setApplyLeaveOpen: (open: boolean) => void;
  createCompanyOpen: boolean;
  setCreateCompanyOpen: (open: boolean) => void;
  switchTenant: (tenantId: string) => Promise<void>;
  inspectCompany: (tenantId: string) => Promise<void>;
  exitInspection: () => void;
  setViewRoleOverride: (role: RoleKey | null) => void;
  completeLogin: (tenantId: string, user: UserAccount) => void;
  completePlatformLogin: (owner: PlatformOwnerUser) => void;
  logout: () => void;
  invalidateTenant: () => Promise<void>;
  resetDemoWorkspace: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<PersistedSession>(loadPersistedSession);
  const [directorySearch, setDirectorySearch] = useState("");
  const [addEmployeeOpen, setAddEmployeeOpen] = useState(false);
  const [applyLeaveOpen, setApplyLeaveOpen] = useState(false);
  const [createCompanyOpen, setCreateCompanyOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }, [session]);

  const isPlatformOwner = session.authenticated && session.sessionType === "platform";
  const inspectedTenantId = isPlatformOwner ? session.inspectedTenantId : null;
  const resolvedTenantId = !session.authenticated
    ? ""
    : isPlatformOwner
      ? (session.inspectedTenantId ?? "")
      : session.tenantId;

  const platformQuery = useQuery({
    queryKey: qk.platformOverview,
    queryFn: () => hrmsApi.listPlatformOverview(),
    enabled: session.authenticated && isPlatformOwner,
  });

  const snapshotQuery = useQuery({
    queryKey: qk.tenantSnapshot(resolvedTenantId),
    queryFn: () => hrmsApi.getTenantSnapshot(resolvedTenantId),
    enabled: session.authenticated && Boolean(resolvedTenantId),
  });

  const snapshot = snapshotQuery.data;

  const platformUser = useMemo(() => {
    if (!isPlatformOwner) return null;
    const list = platformQuery.data?.platformOwners ?? [];
    return list.find((p) => p.id === session.userId) ?? list[0] ?? null;
  }, [isPlatformOwner, platformQuery.data?.platformOwners, session.userId]);

  const currentUser = useMemo<UserAccount | null>(() => {
    if (!session.authenticated) return null;
    if (isPlatformOwner) {
      if (!platformUser) return null;
      return {
        id: platformUser.id,
        tenantId: resolvedTenantId,
        employeeId: null,
        email: platformUser.email,
        empCode: null,
        fullName: platformUser.fullName,
        passwordHashOrDemo: "",
        role: "TenantOwner",
        scope: "ALL",
        accessMode: "RoleDefault",
        mfaEnabled: platformUser.mfaEnabled,
        isActive: platformUser.isActive,
        tokenVersion: platformUser.tokenVersion,
        lastLoginAt: platformUser.lastLoginAt,
      };
    }
    if (!snapshot) return null;
    return (
      snapshot.users.find((u) => u.id === session.userId) ??
      snapshot.users.find((u) => u.role === "TenantOwner") ??
      snapshot.users[0] ??
      null
    );
  }, [
    session.authenticated,
    isPlatformOwner,
    platformUser,
    snapshot,
    session.userId,
    resolvedTenantId,
  ]);

  const companiesQuery = useQuery({
    queryKey: [...qk.companies, isPlatformOwner ? "platform" : (currentUser?.email ?? "anon")],
    queryFn: () =>
      hrmsApi.listCompaniesForSession({
        isPlatformOwner,
        email: currentUser?.email ?? null,
      }),
    enabled: session.authenticated && (isPlatformOwner || Boolean(currentUser?.email)),
  });

  const effectiveRole: RoleKey = session.viewRoleOverride ?? currentUser?.role ?? "Employee";

  const visibleEmployeeIds = useMemo(
    () =>
      getVisibleEmployeeIds({
        snapshot,
        currentUser,
        effectiveRole,
        isPlatformOwner,
      }),
    [snapshot, currentUser, effectiveRole, isPlatformOwner],
  );

  function hasPermission(perm: PermissionKey): boolean {
    if (!snapshot)
      return isPlatformOwner && Boolean(inspectedTenantId) && !session.viewRoleOverride;
    return userHasEffectivePermission({
      roles: snapshot.roles,
      roleKey: effectiveRole,
      user: isPlatformOwner ? null : currentUser,
      viewRoleOverride: session.viewRoleOverride,
      isPlatformOwner,
      permission: perm,
    });
  }

  async function invalidateTenant() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.companies }),
      queryClient.invalidateQueries({ queryKey: qk.platformOverview }),
      ...(resolvedTenantId
        ? [queryClient.invalidateQueries({ queryKey: qk.tenantSnapshot(resolvedTenantId) })]
        : []),
    ]);
  }

  async function inspectCompany(tenantId: string) {
    const targetSlice = await hrmsApi.getTenantSnapshot(tenantId);
    setDirectorySearch("");
    setSession((prev) => ({
      ...prev,
      authenticated: true,
      sessionType: "platform",
      tenantId,
      inspectedTenantId: tenantId,
      viewRoleOverride: null,
    }));
    await queryClient.invalidateQueries({ queryKey: qk.tenantSnapshot(tenantId) });
    toast.success(`LIVE Inspecting: ${targetSlice.company.tradeName}`, {
      description: "Read-only client workspace view unlocked in sidebar.",
    });
  }

  function exitInspection() {
    setDirectorySearch("");
    setSession((prev) => ({
      ...prev,
      inspectedTenantId: null,
      tenantId: "",
      viewRoleOverride: null,
    }));
    toast.info("Exited live company inspection — back to Platform Control");
  }

  async function switchTenant(tenantId: string) {
    if (isPlatformOwner) {
      await inspectCompany(tenantId);
      return;
    }
    const targetSlice = await hrmsApi.getTenantSnapshot(tenantId);
    setDirectorySearch("");
    const matched =
      targetSlice.users.find(
        (u) => u.email.toLowerCase() === (currentUser?.email ?? "").toLowerCase(),
      ) ??
      targetSlice.users.find((u) => u.role === "TenantOwner") ??
      targetSlice.users[0];
    setSession({
      authenticated: true,
      sessionType: "tenant",
      tenantId,
      inspectedTenantId: null,
      userId: matched?.id ?? "",
      viewRoleOverride: null,
    });
    await queryClient.invalidateQueries({ queryKey: qk.tenantSnapshot(tenantId) });
    toast.success(`Switched workspace to ${targetSlice.company.tradeName}`, {
      description: "Data isolated strictly to this company.",
    });
  }

  function completeLogin(tenantId: string, user: UserAccount) {
    setDirectorySearch("");
    setSession({
      authenticated: true,
      sessionType: "tenant",
      tenantId,
      inspectedTenantId: null,
      userId: user.id,
      viewRoleOverride: null,
    });
    void queryClient.invalidateQueries({ queryKey: qk.companies });
    void queryClient.invalidateQueries({ queryKey: qk.tenantSnapshot(tenantId) });
  }

  function completePlatformLogin(owner: PlatformOwnerUser) {
    setDirectorySearch("");
    setSession({
      authenticated: true,
      sessionType: "platform",
      tenantId: "",
      inspectedTenantId: null,
      userId: owner.id,
      viewRoleOverride: null,
    });
    void queryClient.invalidateQueries({ queryKey: qk.platformOverview });
    void queryClient.invalidateQueries({ queryKey: qk.companies });
  }

  function setViewRoleOverride(role: RoleKey | null) {
    setSession((prev) => ({ ...prev, viewRoleOverride: role }));
  }

  function logout() {
    setDirectorySearch("");
    setSession(DEFAULT_SESSION);
    queryClient.removeQueries();
    toast.info("Signed out of ServiceDial HRMS");
  }

  async function resetDemoWorkspace() {
    hrmsApi.resetDemoDb();
    setDirectorySearch("");
    setSession(DEFAULT_SESSION);
    await queryClient.invalidateQueries();
    toast.success("Demo workspaces restored to initial seed");
  }

  const value: SessionContextValue = {
    authenticated: session.authenticated,
    isPlatformOwner,
    platformUser,
    inspectedTenantId,
    activeTenantId: resolvedTenantId,
    companies: companiesQuery.data ?? [],
    snapshot,
    isLoading:
      (Boolean(resolvedTenantId) && snapshotQuery.isLoading) ||
      companiesQuery.isLoading ||
      (isPlatformOwner && platformQuery.isLoading),
    currentUser,
    effectiveRole,
    visibleEmployeeIds,
    viewRoleOverride: session.viewRoleOverride,
    hasPermission,
    directorySearch,
    setDirectorySearch,
    addEmployeeOpen,
    setAddEmployeeOpen,
    applyLeaveOpen,
    setApplyLeaveOpen,
    createCompanyOpen,
    setCreateCompanyOpen,
    switchTenant,
    inspectCompany,
    exitInspection,
    setViewRoleOverride,
    completeLogin,
    completePlatformLogin,
    logout,
    invalidateTenant,
    resetDemoWorkspace,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
