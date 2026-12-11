import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clock3,
  Fingerprint,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
import { useHR, type ViewMode } from "@/components/hr/hr-context";
import { EmployeeAvatar } from "@/components/hr/shared";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

const navItems = [
  { title: "Overview", url: "/", icon: LayoutDashboard, adminOnly: false },
  { title: "Employees & Org", url: "/employees", icon: UsersRound, adminOnly: true },
  { title: "Attendance & Shifts", url: "/attendance", icon: Clock3, adminOnly: false },
  { title: "Leave Management", url: "/leave", icon: CalendarDays, adminOnly: false },
  { title: "Payroll & Payslips", url: "/payroll", icon: WalletCards, adminOnly: true },
  { title: "Access & Settings", url: "/settings", icon: Settings2, adminOnly: true },
] as const;

const pageTitles: Record<string, string> = {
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
  const { employees, viewMode, setViewMode, punchedIn, togglePunch, setDirectorySearch } = useHR();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => setMobileOpen(false), [pathname]);

  const visibleNav = navItems.filter((item) => viewMode === "Admin" || !item.adminOnly);
  const searchResults = query.trim() ? employees.filter((employee) => `${employee.name} ${employee.code} ${employee.department}`.toLowerCase().includes(query.toLowerCase())).slice(0, 5) : [];

  function changeView(mode: ViewMode) {
    setViewMode(mode);
    if (mode === "Employee" && navItems.find((item) => item.url === pathname)?.adminOnly) navigate({ to: "/" });
    toast.info(`${mode} view enabled`, { description: mode === "Admin" ? "All administration tools are visible." : "Showing self-service attendance and leave tools." });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!query.trim()) return;
    setDirectorySearch(query);
    setSearchOpen(false);
    navigate({ to: "/employees" });
  }

  return (
    <div className="min-h-screen bg-background">
      {mobileOpen ? <button aria-label="Close navigation" className="fixed inset-0 z-40 bg-foreground/30 lg:hidden" onClick={() => setMobileOpen(false)} /> : null}
      <aside className={cn("fixed inset-y-0 left-0 z-50 flex w-72 -translate-x-full flex-col border-r bg-sidebar transition-all duration-200 lg:translate-x-0", mobileOpen && "translate-x-0", collapsed ? "lg:w-20" : "lg:w-64")}>
        <div className="flex h-16 shrink-0 items-center border-b px-5">
          <Link to="/" className="flex items-center gap-3" aria-label="ServiceDial HRMS home">
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <span className="font-display text-lg font-extrabold">S</span>
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-success" />
            </span>
            <span className={cn("min-w-0", collapsed && "lg:hidden")}>
              <span className="block font-display text-[17px] font-extrabold tracking-tight text-foreground">ServiceDial</span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">HRMS & Payroll</span>
            </span>
          </Link>
          <Button variant="ghost" size="icon" className="ml-auto lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X /></Button>
        </div>

        <Button variant="outline" size="icon" onClick={() => setCollapsed(!collapsed)} className="absolute -right-3.5 top-[84px] hidden h-7 w-7 rounded-full bg-card lg:flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
        </Button>

        <div className="flex-1 overflow-y-auto px-3 py-6">
          <p className={cn("mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground", collapsed && "lg:text-center lg:px-0")}>{collapsed ? "•••" : "Workspace"}</p>
          <nav className="space-y-1" aria-label="Main navigation">
            {visibleNav.map((item) => {
              const active = pathname === item.url;
              return (
                <Link key={item.url} to={item.url} onClick={() => setMobileOpen(false)} title={collapsed ? item.title : undefined} className={cn("group flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground", active && "bg-sidebar-accent font-semibold text-sidebar-primary", collapsed && "lg:justify-center lg:px-0")}>
                  <item.icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-primary")} />
                  <span className={cn(collapsed && "lg:hidden")}>{item.title}</span>
                  {active ? <span className={cn("ml-auto h-1.5 w-1.5 rounded-full bg-primary", collapsed && "lg:hidden")} /> : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t p-3">
          <div className={cn("flex items-center gap-3 rounded-lg bg-muted/70 p-3", collapsed && "lg:justify-center lg:bg-transparent lg:p-1")}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-card"><Building2 className="h-4 w-4" /></span>
            <div className={cn("min-w-0", collapsed && "lg:hidden")}>
              <p className="truncate text-xs font-semibold text-foreground">ServiceDial Pvt Ltd</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">India workspace</p>
            </div>
            <ChevronRight className={cn("ml-auto h-3.5 w-3.5 text-muted-foreground", collapsed && "lg:hidden")} />
          </div>
        </div>
      </aside>

      <div className={cn("min-h-screen transition-[padding] duration-200", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu /></Button>
          <div className="min-w-0 shrink-0">
            <p className="truncate font-display text-sm font-bold text-foreground sm:text-base">{pageTitles[pathname] ?? "ServiceDial HRMS"}</p>
            <p className="hidden text-[11px] text-muted-foreground sm:block">Friday, 11 December</p>
          </div>

          <div className="relative mx-auto hidden min-w-0 flex-1 max-w-sm md:block">
            <form onSubmit={submitSearch} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onBlur={(event) => { if (!event.currentTarget.parentElement?.parentElement?.contains(event.relatedTarget)) setSearchOpen(false); }} placeholder="Search people, departments…" className="h-9 rounded-lg border-transparent bg-muted pl-9 pr-12 shadow-none focus-visible:border-input" aria-label="Search employees" />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">⌘ K</span>
            </form>
            {searchOpen && query.trim() ? (
              <div className="absolute left-0 right-0 top-11 overflow-hidden rounded-xl border bg-popover p-1.5 shadow-lg">
                {searchResults.length ? searchResults.map((employee) => (
                  <button key={employee.id} className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-accent" onClick={() => { setDirectorySearch(employee.name); setQuery(""); setSearchOpen(false); navigate({ to: "/employees" }); }}>
                    <EmployeeAvatar name={employee.name} className="h-8 w-8" />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{employee.name}</span><span className="block text-xs text-muted-foreground">{employee.code} · {employee.department}</span></span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </button>
                )) : <p className="px-3 py-6 text-center text-sm text-muted-foreground">No employees found</p>}
              </div>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <div className="hidden rounded-lg border bg-card p-0.5 xl:flex" aria-label="View mode">
              {(["Admin", "Employee"] as const).map((mode) => <button key={mode} onClick={() => changeView(mode)} className={cn("rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors", viewMode === mode && "bg-secondary font-semibold text-secondary-foreground")}>{mode}</button>)}
            </div>
            <Button variant={punchedIn ? "outline" : "default"} size="sm" onClick={togglePunch} className={cn("h-9", punchedIn && "border-success/30 bg-success-soft text-success hover:bg-success-soft")}>
              <Fingerprint className={cn(punchedIn && "text-success")} /><span className="hidden sm:inline">{punchedIn ? "Punch out" : "Quick punch in"}</span>
            </Button>
            <Button variant="ghost" size="icon" className="relative hidden sm:flex" aria-label="Notifications" onClick={() => toast.info("You're all caught up", { description: "No new notifications since your last visit." })}><Bell /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-destructive" /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 px-1.5 sm:px-2">
                  <EmployeeAvatar name="Chanchal Bag" className="h-8 w-8 bg-primary text-primary-foreground" />
                  <span className="hidden text-left lg:block"><span className="block text-xs font-semibold">Chanchal Bag</span><span className="block text-[10px] font-normal text-muted-foreground">Workspace admin</span></span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5">
                <DropdownMenuLabel><span className="block">Chanchal Bag</span><span className="mt-0.5 block text-xs font-normal text-muted-foreground">chanchal@servicedial.in</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate({ to: "/settings" })}><UserRound />Account settings</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => changeView(viewMode === "Admin" ? "Employee" : "Admin")}><UsersRound />Switch to {viewMode === "Admin" ? "employee" : "admin"} view</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => toast.info("Demo session active", { description: "Sign-in is not required for this dashboard preview." })}><LogOut />Sign out</DropdownMenuItem>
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
      <Toaster position="top-right" closeButton />
    </div>
  );
}
