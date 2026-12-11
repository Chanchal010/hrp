import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, MapPin, Plus, Search, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { DepartmentsPanel } from "@/components/org/departments-panel";
import { LocationsHolidaysPanel } from "@/components/org/locations-holidays-panel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSession } from "@/context/session-context";

export const Route = createFileRoute("/employees")({
  component: EmployeesPage,
});

function EmployeesPage() {
  const { snapshot, hasPermission } = useSession();
  const { employees, directorySearch, setDirectorySearch, setAddEmployeeOpen, activeEmployeeCount } = useHR();
  const [statusFilter, setStatusFilter] = useState("All");

  const filteredEmployees = employees.filter((employee) => {
    const matchesSearch = `${employee.name} ${employee.code} ${employee.department} ${employee.location}`
      .toLowerCase()
      .includes(directorySearch.toLowerCase());
    const matchesStatus = statusFilter === "All" || employee.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  function exportDirectory() {
    const rows = [
      ["Emp Code", "Name", "Department", "Location", "Type", "Manager", "KYC", "Status"],
      ...filteredEmployees.map((employee) => [
        employee.code,
        employee.name,
        employee.department,
        employee.location,
        employee.type,
        employee.manager,
        employee.kyc,
        employee.status,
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
        description={`${snapshot?.company.legalName ?? "Workspace"} — manage branch geofences, departments, holiday calendars, and employee onboarding.`}
        actions={
          <>
            <Button variant="outline" onClick={exportDirectory}>
              <Download />
              Export CSV
            </Button>
            {hasPermission("employees:edit") ? (
              <Button onClick={() => setAddEmployeeOpen(true)}>
                <Plus />
                Onboard Employee
              </Button>
            ) : null}
          </>
        }
      />

      <Tabs defaultValue="directory" className="space-y-5">
        <TabsList>
          <TabsTrigger value="directory">
            Employee Directory ({employees.length})
          </TabsTrigger>
          <TabsTrigger value="departments">
            Departments &amp; Approvers ({snapshot?.departments.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="locations">
            Locations &amp; Holidays ({snapshot?.locations.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="directory" className="space-y-5">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={directorySearch}
                onChange={(event) => setDirectorySearch(event.target.value)}
                placeholder="Search by name, code, team or location"
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-10 sm:w-40">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                {["All", "Active", "On leave", "Inactive"].map((status) => (
                  <SelectItem key={status} value={status}>
                    {status === "All" ? "All statuses" : status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 text-xs text-muted-foreground sm:ml-auto">
              <UsersRound className="h-4 w-4" />
              <span>
                <strong className="font-semibold text-foreground">{filteredEmployees.length}</strong> people shown
              </span>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b px-5 py-4">
              <SectionTitle
                title="All employees"
                description="Statutory, KYC, and employment details isolated to this company tenant."
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Emp Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Employment Type</TableHead>
                  <TableHead>Manager</TableHead>
                  <TableHead>Statutory / KYC</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((employee) => (
                  <TableRow key={employee.id}>
                    <TableCell className="whitespace-nowrap text-xs font-semibold text-muted-foreground">
                      {employee.code}
                    </TableCell>
                    <TableCell>
                      <div className="flex min-w-44 items-center gap-3">
                        <EmployeeAvatar name={employee.name} />
                        <div>
                          <p className="font-semibold">{employee.name}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{employee.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{employee.department}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" />
                        {employee.location}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{employee.type}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{employee.manager}</TableCell>
                    <TableCell>
                      <StatusBadge status={employee.kyc} />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={employee.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {filteredEmployees.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold">No matching employees</p>
                <p className="mt-1 text-xs text-muted-foreground">Try a different search or status filter.</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setDirectorySearch("");
                    setStatusFilter("All");
                  }}
                >
                  Clear filters
                </Button>
              </div>
            ) : null}
            <div className="flex flex-col gap-2 border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing {filteredEmployees.length} of {activeEmployeeCount} active employees
              </span>
              <span>Isolated tenant: {snapshot?.company.tradeName}</span>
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
    </div>
  );
}
