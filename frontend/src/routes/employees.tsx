import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  MapPin,
  Plus,
  Search,
  UserCheck,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";

import { BulkImportDialog } from "@/components/employees/bulk-import-dialog";
import { EmployeeProfileSheet } from "@/components/employees/employee-profile-sheet";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { DepartmentsPanel } from "@/components/org/departments-panel";
import { LocationsHolidaysPanel } from "@/components/org/locations-holidays-panel";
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
import type { EmployeeRecord } from "@/types/hrms";

export const Route = createFileRoute("/employees")({
  component: EmployeesPage,
});

const PAGE_SIZE = 25;

function EmployeesPage() {
  const {
    snapshot,
    visibleEmployeeIds,
    hasPermission,
    directorySearch,
    setDirectorySearch,
    setAddEmployeeOpen,
  } = useSession();

  const [statusFilter, setStatusFilter] = useState("All");
  const [deptFilter, setDeptFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");
  const [kycOnlyFilter, setKycOnlyFilter] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const companyEmployees = snapshot?.employees ?? [];
  const allEmployees = companyEmployees.filter((e) => visibleEmployeeIds.has(e.id));
  const departments = snapshot?.departments ?? [];
  const locations = snapshot?.locations ?? [];
  const users = snapshot?.users ?? [];

  const canManageOrg = hasPermission("org:manage");
  const canSeeComp = hasPermission("payroll:run") || hasPermission("employees:pii_reveal");
  const empById = new Map(companyEmployees.map((e) => [e.id, e]));

  const deptById = new Map(departments.map((d) => [d.id, d.name]));
  const locById = new Map(locations.map((l) => [l.id, l]));
  const userById = new Map(users.map((u) => [u.id, u]));

  const activeCount = allEmployees.filter((e) => e.status === "Active").length;
  const noticeCount = allEmployees.filter((e) => e.status === "Notice").length;
  const exitedCount = allEmployees.filter(
    (e) => e.status === "Left" || e.status === "Inactive",
  ).length;
  const pendingKycCount = allEmployees.filter((e) => e.kycStatus !== "Verified").length;

  const filtered = allEmployees.filter((emp) => {
    const deptName = deptById.get(emp.departmentId) ?? "";
    const locName = locById.get(emp.locationId)?.city ?? "";
    const matchesSearch =
      `${emp.name} ${emp.code} ${emp.email} ${emp.designation} ${deptName} ${locName}`
        .toLowerCase()
        .includes(directorySearch.toLowerCase());
    const matchesStatus = statusFilter === "All" || emp.status === statusFilter;
    const matchesDept = deptFilter === "All" || emp.departmentId === deptFilter;
    const matchesType = typeFilter === "All" || emp.employmentType === typeFilter;
    const matchesKyc = !kycOnlyFilter || emp.kycStatus !== "Verified";
    return matchesSearch && matchesStatus && matchesDept && matchesType && matchesKyc;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selectedEmployee: EmployeeRecord | null =
    allEmployees.find((e) => e.id === selectedEmpId) ?? null;

  function exportDirectory() {
    const rows = [
      ["Emp Code", "Name", "Email", "Department", "Location", "Type", "CTC/Mo", "KYC", "Status"],
      ...filtered.map((emp) => [
        emp.code,
        emp.name,
        emp.email,
        deptById.get(emp.departmentId) ?? "",
        locById.get(emp.locationId)?.name ?? "",
        emp.employmentType,
        String(emp.monthlyCtc),
        emp.kycStatus,
        emp.status,
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${snapshot?.company.tradeName.toLowerCase().replace(/\s+/g, "-") ?? "servicedial"}-employees.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Employee directory exported");
  }

  return (
    <div>
      <PageHeader
        title="Employees & organization"
        description={`${snapshot?.company.legalName ?? "Workspace"} — onboarding automatically creates employee login IDs, statutory mappings, and leave quotas.`}
        actions={
          <>
            <Button variant="outline" onClick={exportDirectory}>
              <Download />
              Export CSV
            </Button>
            {hasPermission("employees:edit") ? (
              <>
                <Button variant="outline" onClick={() => setBulkOpen(true)}>
                  <FileSpreadsheet />
                  Bulk Import
                </Button>
                <Button onClick={() => setAddEmployeeOpen(true)}>
                  <Plus />
                  Onboard Employee
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Tabs defaultValue="directory" className="space-y-5">
        <TabsList className="flex-wrap">
          <TabsTrigger value="directory">
            {visibleEmployeeIds.size < companyEmployees.length
              ? `Team Directory (${allEmployees.length})`
              : `Employee Directory (${allEmployees.length})`}
          </TabsTrigger>
          {canManageOrg ? (
            <>
              <TabsTrigger value="departments">
                Departments &amp; Approvers ({departments.length})
              </TabsTrigger>
              <TabsTrigger value="locations">
                Locations &amp; Holidays ({locations.length})
              </TabsTrigger>
            </>
          ) : null}
        </TabsList>

        <TabsContent value="directory" className="space-y-5">
          {/* 4-Card Lifecycle Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card
              className="cursor-pointer p-4 transition-colors hover:bg-muted/30"
              onClick={() => {
                setStatusFilter("Active");
                setKycOnlyFilter(false);
              }}
            >
              <p className="text-xs font-medium text-muted-foreground">Active Staff</p>
              <p className="mt-2 font-display text-2xl font-bold">{activeCount}</p>
            </Card>
            <Card
              className="cursor-pointer p-4 transition-colors hover:bg-muted/30"
              onClick={() => {
                setStatusFilter("Notice");
                setKycOnlyFilter(false);
              }}
            >
              <p className="text-xs font-medium text-muted-foreground">On Notice Period</p>
              <p className="mt-2 font-display text-2xl font-bold text-warning">{noticeCount}</p>
            </Card>
            <Card
              className="cursor-pointer p-4 transition-colors hover:bg-muted/30"
              onClick={() => {
                setStatusFilter("Left");
                setKycOnlyFilter(false);
              }}
            >
              <p className="text-xs font-medium text-muted-foreground">Inactive / Relieved</p>
              <p className="mt-2 font-display text-2xl font-bold">{exitedCount}</p>
            </Card>
            <Card
              className="cursor-pointer p-4 transition-colors hover:bg-muted/30"
              onClick={() => {
                setStatusFilter("All");
                setKycOnlyFilter((v) => !v);
              }}
            >
              <p className="text-xs font-medium text-muted-foreground">
                Pending KYC / Docs {kycOnlyFilter ? "(Filtered)" : ""}
              </p>
              <p className="mt-2 font-display text-2xl font-bold text-info">{pendingKycCount}</p>
            </Card>
          </div>

          <Card className="flex flex-wrap items-center gap-3 p-4">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={directorySearch}
                onChange={(event) => {
                  setDirectorySearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search name, code, email, or city"
                className="pl-9"
              />
            </div>
            <Select value={deptFilter} onValueChange={setDeptFilter}>
              <SelectTrigger className="h-10 w-44">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All departments</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-10 w-40">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All types</SelectItem>
                <SelectItem value="Permanent">Permanent</SelectItem>
                <SelectItem value="FixedTerm">Fixed-Term (1yr)</SelectItem>
                <SelectItem value="Contract">Contract</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-10 w-36">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {["All", "Active", "Notice", "Left", "Inactive"].map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === "All" ? "All statuses" : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <UsersRound className="h-4 w-4" />
              <span>
                <strong className="font-semibold text-foreground">{filtered.length}</strong> shown
              </span>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b px-5 py-4">
              <SectionTitle
                title="Company employee directory"
                description="Click any employee row to inspect masked statutory PII (logged), holiday precedence, CTC, and linked login ID."
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Code</TableHead>
                  <TableHead>Employee &amp; Login ID</TableHead>
                  <TableHead>Dept / Branch</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Manager</TableHead>
                  {canSeeComp ? <TableHead>CTC / Mo</TableHead> : null}
                  <TableHead>KYC</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Profile</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((emp) => {
                  const linkedUser = emp.userId ? userById.get(emp.userId) : null;
                  const loc = locById.get(emp.locationId);
                  return (
                    <TableRow
                      key={emp.id}
                      className="cursor-pointer"
                      onClick={() => setSelectedEmpId(emp.id)}
                    >
                      <TableCell className="whitespace-nowrap text-xs font-semibold text-muted-foreground">
                        {emp.code}
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-48 items-center gap-3">
                          <EmployeeAvatar name={emp.name} />
                          <div>
                            <p className="font-semibold">{emp.name}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span>{emp.designation}</span>
                              {linkedUser ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                  <KeyRound className="h-2.5 w-2.5" />
                                  {linkedUser.role}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        <p className="font-medium">{deptById.get(emp.departmentId)}</p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          {loc?.city} ({loc?.state})
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {emp.employmentType === "FixedTerm" ? (
                          <Badge variant="info">Fixed-Term</Badge>
                        ) : (
                          emp.employmentType
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {emp.reportsToId
                          ? (empById.get(emp.reportsToId)?.name ?? "—")
                          : "Executive"}
                      </TableCell>
                      {canSeeComp ? (
                        <TableCell className="whitespace-nowrap font-semibold tabular-nums">
                          {formatINR(emp.monthlyCtc)}
                        </TableCell>
                      ) : null}
                      <TableCell>
                        <StatusBadge status={emp.kycStatus} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={emp.status} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEmpId(emp.id);
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {paginated.length === 0 ? (
              <div className="py-12 text-center">
                <UserCheck className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-semibold">No matching employees</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Clear filters or onboard a new employee into {snapshot?.company.tradeName}.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setDirectorySearch("");
                    setStatusFilter("All");
                    setDeptFilter("All");
                    setTypeFilter("All");
                    setKycOnlyFilter(false);
                  }}
                >
                  Reset filters
                </Button>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>
                Page {currentPage} of {totalPages} · {filtered.length} matching records
              </span>
              {totalPages > 1 ? (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              ) : (
                <span>Isolated tenant: {snapshot?.company.tradeName}</span>
              )}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <DepartmentsPanel />
        </TabsContent>

        <TabsContent value="locations">
          <LocationsHolidaysPanel />
        </TabsContent>
      </Tabs>

      <EmployeeProfileSheet
        employee={selectedEmployee}
        open={Boolean(selectedEmployee)}
        onOpenChange={(open) => {
          if (!open) setSelectedEmpId(null);
        }}
      />
      <BulkImportDialog open={bulkOpen} onOpenChange={setBulkOpen} />
    </div>
  );
}
