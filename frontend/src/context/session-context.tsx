import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { roleHasPermission } from "@/lib/domain-engine";
import { hrmsApi, qk } from "@/services/hrms-api";
import type {
  PermissionKey,
  RoleKey,
  TenantCompany,
  TenantDatabaseSlice,
  UserAccount,
} from "@/types/hrms";

interface PersistedSession {
  authenticated: boolean;
  tenantId: string;
  userId: string;
  viewRoleOverride: RoleKey | null;
}

const SESSION_STORAGE_KEY = "servicedial_session_v1";

const DEFAULT_SESSION: PersistedSession = {
  authenticated: true,
  tenantId: "tenant-sd-wb",
  userId: "tenant-sd-wb-usr-owner",
  viewRoleOverride: null,
};

function loadPersistedSession(): PersistedSession {
  if (typeof window === "undefined") return DEFAULT_SESSION;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return DEFAULT_SESSION;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    return {
      authenticated: parsed.authenticated ?? true,
      tenantId: parsed.tenantId || DEFAULT_SESSION.tenantId,
      userId: parsed.userId || DEFAULT_SESSION.userId,
      viewRoleOverride: parsed.viewRoleOverride ?? null,
    };
  } catch {
    return DEFAULT_SESSION;
  }
}

interface SessionContextValue {
  authenticated: boolean;
  activeTenantId: string;
  companies: TenantCompany[];
  snapshot: TenantDatabaseSlice | undefined;
  isLoading: boolean;
  currentUser: UserAccount | null;
  effectiveRole: RoleKey;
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
  setViewRoleOverride: (role: RoleKey | null) => void;
  completeLogin: (tenantId: string, user: UserAccount) => void;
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

  const companiesQuery = useQuery({
    queryKey: qk.companies,
    queryFn: () => hrmsApi.listCompanies(),
  });

  const snapshotQuery = useQuery({
    queryKey: qk.tenantSnapshot(session.tenantId),
    queryFn: () => hrmsApi.getTenantSnapshot(session.tenantId),
    enabled: Boolean(session.tenantId),
  });

  const snapshot = snapshotQuery.data;
  const currentUser = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.users.find((u) => u.id === session.userId) ??
      snapshot.users.find((u) => u.role === "TenantOwner") ??
      snapshot.users[0] ??
      null
    );
  }, [snapshot, session.userId]);

  const effectiveRole: RoleKey =
    session.viewRoleOverride ?? currentUser?.role ?? "Employee";

  function hasPermission(perm: PermissionKey): boolean {
    if (!snapshot) return false;
    return roleHasPermission(snapshot.roles, effectiveRole, perm);
  }

  async function invalidateTenant() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.companies }),
      queryClient.invalidateQueries({
        queryKey: qk.tenantSnapshot(session.tenantId),
      }),
    ]);
  }

  async function switchTenant(tenantId: string) {
    const targetSlice = await hrmsApi.getTenantSnapshot(tenantId);
    const ownerOrFirst =
      targetSlice.users.find((u) => u.role === "TenantOwner") ??
      targetSlice.users[0];
    setDirectorySearch("");
    setSession({
      authenticated: true,
      tenantId,
      userId: ownerOrFirst?.id ?? "",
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
      tenantId,
      userId: user.id,
      viewRoleOverride: null,
    });
    void queryClient.invalidateQueries({ queryKey: qk.companies });
    void queryClient.invalidateQueries({ queryKey: qk.tenantSnapshot(tenantId) });
  }

  function setViewRoleOverride(role: RoleKey | null) {
    setSession((prev) => ({ ...prev, viewRoleOverride: role }));
  }

  function logout() {
    setSession((prev) => ({ ...prev, authenticated: false, viewRoleOverride: null }));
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
    activeTenantId: session.tenantId,
    companies: companiesQuery.data ?? [],
    snapshot,
    isLoading: snapshotQuery.isLoading || companiesQuery.isLoading,
    currentUser,
    effectiveRole,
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
    setViewRoleOverride,
    completeLogin,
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
