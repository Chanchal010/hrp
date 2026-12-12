import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Crown,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  UserRound,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { AddEmployeeDialog } from "@/components/hr/add-employee-dialog";
import { ApplyLeaveDialog } from "@/components/hr/apply-leave-dialog";
import { EmployeeAvatar } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Toaster } from "@/components/ui/sonner";
import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import { cn } from "@/lib/utils";
import type { PermissionKey } from "@/types/hrms";

const navItems: Array<{
  title: string;
  url: "/platform" | "/" | "/employees" | "/attendance" | "/leave" | "/payroll" | "/settings";
  icon: typeof LayoutDashboard;
  requiredPerm?: PermissionKey;
  platformOnly?: boolean;
}> = [
  { title: "Platform Control", url: "/platform", icon: Crown, platformOnly: true },
  { title: "Overview", url: "/", icon: LayoutDashboard },
  {
    title: "Employees & Org",
    url: "/employees",
    icon: UsersRound,
    requiredPerm: "employees:view",
  },
  {
    title: "Attendance & Shifts",
    url: "/attendance",
    icon: Clock3,
    requiredPerm: "attendance:view",
  },
  {
    title: "Leave Management",
    url: "/leave",
    icon: CalendarDays,
    requiredPerm: "leaves:apply",
  },
  {
    title: "Payroll & Payslips",
    url: "/payroll",
    icon: WalletCards,
    requiredPerm: "payroll:view_own",
  },
  {
    title: "Access & Settings",
    url: "/settings",
    icon: Settings2,
    requiredPerm: "settings:manage",
  },
];

const pageTitles: Record<string, string> = {
  "/platform": "Platform Owner Console",
  "/": "Overview",
  "/employees": "Employees & Org",
  "/attendance": "Attendance & Shifts",
  "/leave": "Leave Management",
  "/payroll": "Payroll & Payslips",
  "/settings": "Access & Settings",
};

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const {
    isPlatformOwner,
    inspectedTenantId,
    activeTenantId,
    companies,
    snapshot,
    currentUser,
    effectiveRole,
    visibleEmployeeIds,
    hasPermission,
    setDirectorySearch,
    setCreateCompanyOpen,
    switchTenant,
    exitInspection,
    logout,
    invalidateTenant,
    resetDemoWorkspace,
  } = useSession();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => setMobileOpen(false), [pathname]);

  const employees = snapshot?.employees ?? [];
  const activeEmpId = currentUser?.employeeId ?? employees[0]?.id ?? null;
  const todayRec = snapshot?.attendance.find(
    (a) => a.employeeId === activeEmpId && a.attendanceDate === "2026-12-11",
  );
  const punchedIn = Boolean(todayRec?.firstIn && !todayRec?.lastOut);

  const isInspectingClient = isPlatformOwner && Boolean(inspectedTenantId);

  const visibleNav = navItems.filter((item) => {
    if (isPlatformOwner && !inspectedTenantId) {
      return Boolean(item.platformOnly);
    }
    if (item.platformOnly && !isPlatformOwner) return false;
    if (item.requiredPerm && !hasPermission(item.requiredPerm)) return false;
    return true;
  });

  // Guard routes: non-inspecting PlatformOwner stays on /platform; client roles enforce perms
  useEffect(() => {
    if (isPlatformOwner && !inspectedTenantId && pathname !== "/platform") {
      void navigate({ to: "/platform" });
      return;
    }
    const activeItem = navItems.find((i) => i.url === pathname);
    if (activeItem?.platformOnly && !isPlatformOwner) {
      void navigate({ to: "/" });
      return;
    }
    if (activeItem?.requiredPerm && snapshot && !hasPermission(activeItem.requiredPerm)) {
      void navigate({ to: "/" });
    }
  }, [
    pathname,
    effectiveRole,
    isPlatformOwner,
    inspectedTenantId,
    snapshot,
    hasPermission,
    navigate,
  ]);

  const searchResults = query.trim()
    ? employees
        .filter(
          (emp) =>
            visibleEmployeeIds.has(emp.id) &&
            `${emp.name} ${emp.code} ${emp.designation} ${emp.email}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .slice(0, 6)
    : [];

  // Live notification items strictly scoped to user's permissions & team visibility
  const pendingLeaves = hasPermission("leaves:approve")
    ? (snapshot?.leaveApplications.filter(
        (l) => l.status === "Pending" && visibleEmployeeIds.has(l.employeeId),
      ).length ?? 0)
    : 0;
  const pendingOt = hasPermission("attendance:approve")
    ? (snapshot?.overtime.filter(
        (o) => o.status === "Pending" && visibleEmployeeIds.has(o.employeeId),
      ).length ?? 0)
    : 0;
  const fiftyPercentExceptions = hasPermission("payroll:run")
    ? (snapshot?.payrollRuns[snapshot.payrollRuns.length - 1]?.payslips.filter(
        (p) => p.belowFiftyPercentRule,
      ).length ?? 0)
    : 0;
  const totalNotifications = pendingLeaves + pendingOt + fiftyPercentExceptions;

  async function handleQuickPunch() {
    if (!snapshot || !currentUser || !activeEmpId) return;
    const emp = snapshot.employees.find((e) => e.id === activeEmpId);
    const branch = snapshot.locations.find((l) => l.id === emp?.locationId);
    try {
      const { record } = await hrmsApi.punchEmployeeAttendance(activeTenantId, currentUser, {
        employeeId: activeEmpId,
        lat: branch?.lat,
        lon: branch?.lon,
        gpsAccuracy: 12,
      });
      await invalidateTenant();
      toast.success(
        record.lastOut
          ? `Punched out at ${record.lastOut} IST`
          : `Punched in at ${record.firstIn} IST`,
        { description: record.note },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Punch failed");
    }
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setDirectorySearch(query);
    setSearchOpen(false);
    if (hasPermission("employees:view")) {
      void navigate({ to: "/employees" });
    }
  }

  const companyName =
    isPlatformOwner && !inspectedTenantId
      ? "ServiceDial Platform"
      : (snapshot?.company.tradeName ?? "ServiceDial");
  const activeSeats = employees.filter((e) => e.status !== "Left").length;
  const seatLimit = snapshot?.company.seatLimit ?? 500;

  return (
    <div className="min-h-screen bg-background">
      {mobileOpen ? (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-foreground/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 -translate-x-full flex-col border-r bg-sidebar transition-all duration-200 lg:translate-x-0",
          mobileOpen && "translate-x-0",
          collapsed ? "lg:w-20" : "lg:w-64",
        )}
      >
        <div className="flex h-16 shrink-0 items-center border-b px-5">
          <Link to="/" className="flex items-center gap-3" aria-label="ServiceDial HRMS home">
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <span className="font-display text-lg font-extrabold">S</span>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-success" />
            </span>
            <span className={cn("min-w-0", collapsed && "lg:hidden")}>
              <span className="block font-display text-[17px] font-extrabold tracking-tight text-foreground">
                ServiceDial
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                HRMS &amp; Payroll
              </span>
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X />
          </Button>
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => setCollapsed(!collapsed)}
          className="absolute -right-3.5 top-[84px] hidden h-7 w-7 rounded-full bg-card lg:flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </Button>

        <div className="flex-1 overflow-y-auto px-3 py-6">
          <p
            className={cn(
              "mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground",
              collapsed && "lg:px-0 lg:text-center",
            )}
          >
            {collapsed ? "•••" : "Workspace"}
          </p>
          <nav className="space-y-1" aria-label="Main navigation">
            {visibleNav.map((item) => {
              const active = pathname === item.url;
              return (
                <Link
                  key={item.url}
                  to={item.url}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.title : undefined}
                  className={cn(
                    "group flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    active && "bg-sidebar-accent font-semibold text-sidebar-primary",
                    collapsed && "lg:justify-center lg:px-0",
                  )}
                >
                  <item.icon
                    className={cn("h-[18px] w-[18px] shrink-0", active && "text-primary")}
                  />
                  <span className={cn(collapsed && "lg:hidden")}>{item.title}</span>
                  {active ? (
                    <span
                      className={cn(
                        "ml-auto h-1.5 w-1.5 rounded-full bg-primary",
                        collapsed && "lg:hidden",
                      )}
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Multi-Tenant Company Switcher Footer */}
        <div className="border-t p-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg bg-muted/70 p-3 text-left transition-colors hover:bg-muted",
                  collapsed && "lg:justify-center lg:bg-transparent lg:p-1",
                )}
              >
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card shadow-card",
                    isInspectingClient ? "text-success" : "text-primary",
                  )}
                >
                  {isPlatformOwner && !inspectedTenantId ? (
                    <Crown className="h-4 w-4" />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                </span>
                <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
                  <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-foreground">
                    {isInspectingClient ? (
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-success" />
                    ) : null}
                    <span className="truncate">{companyName}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {isPlatformOwner && !inspectedTenantId
                      ? `${companies.length} client companies`
                      : `${activeSeats} / ${seatLimit} seats · ${snapshot?.company.state ?? "India"}`}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    "ml-auto h-3.5 w-3.5 text-muted-foreground",
                    collapsed && "lg:hidden",
                  )}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-64 rounded-xl p-1.5">
              <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {isPlatformOwner ? "All Client Companies" : "Your Company Workspaces"}
              </DropdownMenuLabel>
              {companies.map((c) => (
                <DropdownMenuItem
                  key={c.id}
                  onSelect={() => void switchTenant(c.id)}
                  className="flex items-center justify-between"
                >
                  <span className="min-w-0 truncate">
                    <span className="block truncate text-xs font-semibold">{c.tradeName}</span>
                    <span className="block text-[10px] text-muted-foreground">
                      {c.state} · {c.status}
                    </span>
                  </span>
                  {c.id === activeTenantId ? <Check className="h-4 w-4 text-primary" /> : null}
                </DropdownMenuItem>
              ))}
              {isPlatformOwner ? (
                <>
                  {inspectedTenantId ? (
                    <DropdownMenuItem
                      onSelect={() => {
                        exitInspection();
                        void navigate({ to: "/platform" });
                      }}
                      className="font-medium text-muted-foreground"
                    >
                      <X />
                      Exit Live Inspection
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => setCreateCompanyOpen(true)}
                    className="font-semibold text-primary"
                  >
                    <Plus />
                    Register New Company
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <div
        className={cn(
          "min-h-screen transition-[padding] duration-200",
          collapsed ? "lg:pl-20" : "lg:pl-64",
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </Button>
          <div className="min-w-0 shrink-0">
            <p className="truncate font-display text-sm font-bold text-foreground sm:text-base">
              {pageTitles[pathname] ?? "ServiceDial HRMS"}
            </p>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {isPlatformOwner && !inspectedTenantId
                ? "SaaS Vendor Control Plane · Friday, 11 December 2026"
                : `${companyName} · Friday, 11 December 2026`}
            </p>
          </div>

          {hasPermission("employees:view") && (!isPlatformOwner || Boolean(inspectedTenantId)) ? (
            <div className="relative mx-auto hidden min-w-0 max-w-sm flex-1 md:block">
              <form onSubmit={submitSearch} className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={(event) => {
                    if (
                      !event.currentTarget.parentElement?.parentElement?.contains(
                        event.relatedTarget,
                      )
                    ) {
                      setSearchOpen(false);
                    }
                  }}
                  placeholder={`Search in ${companyName}…`}
                  className="h-9 rounded-lg border-transparent bg-muted pl-9 pr-12 shadow-none focus-visible:border-input"
                  aria-label="Search employees"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  ⌘ K
                </span>
              </form>
              {searchOpen && query.trim() ? (
                <div className="absolute left-0 right-0 top-11 overflow-hidden rounded-xl border bg-popover p-1.5 shadow-lg">
                  {searchResults.length ? (
                    searchResults.map((emp) => (
                      <button
                        key={emp.id}
                        className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-accent"
                        onClick={() => {
                          setDirectorySearch(emp.name);
                          setQuery("");
                          setSearchOpen(false);
                          void navigate({ to: "/employees" });
                        }}
                      >
                        <EmployeeAvatar name={emp.name} className="h-8 w-8" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{emp.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {emp.code} · {emp.designation}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                      </button>
                    ))
                  ) : (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                      No employees found in {companyName}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mx-auto hidden md:block" />
          )}

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {isInspectingClient ? (
              <div className="flex items-center gap-1.5 rounded-full border border-success/40 bg-success-soft px-2.5 py-1 text-xs font-semibold text-success">
                <span className="h-2 w-2 animate-pulse rounded-full bg-success" />
                <span className="hidden sm:inline">LIVE: {companyName}</span>
                <span className="sm:hidden">LIVE</span>
                <button
                  type="button"
                  onClick={() => {
                    exitInspection();
                    void navigate({ to: "/platform" });
                  }}
                  className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground hover:bg-background/80"
                >
                  Exit
                </button>
              </div>
            ) : null}

            <Badge variant="secondary" className="hidden xl:inline-flex">
              {isPlatformOwner
                ? "PlatformOwner"
                : currentUser?.accessMode === "OwnerDelegated"
                  ? "Owner Partial-Access"
                  : effectiveRole}
            </Badge>

            {currentUser?.employeeId && !isPlatformOwner ? (
              <Button
                variant={punchedIn ? "outline" : "default"}
                size="sm"
                onClick={() => void handleQuickPunch()}
                className={cn(
                  "h-9",
                  punchedIn &&
                    "border-success/30 bg-success-soft text-success hover:bg-success-soft",
                )}
              >
                <MapPin className={cn(punchedIn && "text-success")} />
                <span className="hidden sm:inline">
                  {punchedIn ? "GPS Punch out" : "GPS Punch in"}
                </span>
              </Button>
            ) : null}

            {!isPlatformOwner || Boolean(inspectedTenantId) ? (
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative flex"
                    aria-label="Notifications"
                  >
                    <Bell />
                    {totalNotifications > 0 ? (
                      <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                        {totalNotifications}
                      </span>
                    ) : null}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 rounded-xl p-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Tenant Action Center ({companyName})
                  </p>
                  <div className="mt-2.5 space-y-2 text-xs">
                    {pendingLeaves > 0 ? (
                      <Link
                        to="/leave"
                        className="flex items-center justify-between rounded-lg border p-2.5 hover:bg-muted"
                      >
                        <span>{pendingLeaves} pending leave approvals</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                    {pendingOt > 0 ? (
                      <Link
                        to="/attendance"
                        className="flex items-center justify-between rounded-lg border p-2.5 hover:bg-muted"
                      >
                        <span>{pendingOt} overtime requests awaiting review</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                    {fiftyPercentExceptions > 0 ? (
                      <Link
                        to="/payroll"
                        className="flex items-center justify-between rounded-lg border p-2.5 hover:bg-muted"
                      >
                        <span>{fiftyPercentExceptions} below 50% Wage Rule</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                    {totalNotifications === 0 ? (
                      <p className="py-4 text-center text-muted-foreground">
                        All checks are clear for {companyName}.
                      </p>
                    ) : null}
                  </div>
                </PopoverContent>
              </Popover>
            ) : null}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 px-1.5 sm:px-2">
                  <EmployeeAvatar
                    name={currentUser?.fullName ?? "User"}
                    className="h-8 w-8 bg-primary text-primary-foreground"
                  />
                  <span className="hidden text-left lg:block">
                    <span className="block text-xs font-semibold">
                      {currentUser?.fullName ?? "Account"}
                    </span>
                    <span className="block text-[10px] font-normal text-muted-foreground">
                      {isPlatformOwner
                        ? "PlatformOwner"
                        : currentUser?.accessMode === "OwnerDelegated"
                          ? "Owner Partial-Access"
                          : effectiveRole}
                    </span>
                  </span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                <DropdownMenuLabel>
                  <span className="block">{currentUser?.fullName}</span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {currentUser?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isPlatformOwner ? (
                  <DropdownMenuItem onSelect={() => void navigate({ to: "/platform" })}>
                    <Crown />
                    Platform Control Console
                  </DropdownMenuItem>
                ) : null}
                {hasPermission("settings:manage") ? (
                  <DropdownMenuItem onSelect={() => void navigate({ to: "/settings" })}>
                    <UserRound />
                    Access &amp; settings
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => void resetDemoWorkspace()}>
                  <RotateCcw />
                  Reset demo data
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    logout();
                    void navigate({ to: "/login" });
                  }}
                >
                  <LogOut />
                  Sign out / Switch user
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          <div className="mx-auto max-w-[1500px]">{children}</div>
        </main>
      </div>
      <AddEmployeeDialog />
      <ApplyLeaveDialog />
      <Toaster position="bottom-right" closeButton swipeDirections={["right", "left", "bottom"]} />
    </div>
  );
}
