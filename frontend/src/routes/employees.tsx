import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Building2, CalendarDays, Download, MapPin, Plus, Search, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { useHR } from "@/components/hr/hr-context";
import { EmployeeAvatar, PageHeader, SectionTitle, StatusBadge } from "@/components/hr/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { departments } from "@/lib/hr-data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/employees")({
  head: () => pageHead("Employees & Org | ServiceDial HRMS", "Manage the ServiceDial employee directory, departments, cost centers, KYC status, and holiday calendars."),
  component: EmployeesPage,
});

function EmployeesPage() {
  const { employees, directorySearch, setDirectorySearch, setAddEmployeeOpen, activeEmployeeCount } = useHR();
  const [statusFilter, setStatusFilter] = useState("All");

  const filteredEmployees = employees.filter((employee) => {
    const matchesSearch = `${employee.name} ${employee.code} ${employee.department} ${employee.location}`.toLowerCase().includes(directorySearch.toLowerCase());
    const matchesStatus = statusFilter === "All" || employee.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  function exportDirectory() {
    const rows = [["Emp Code", "Name", "Department", "Location", "Type", "Manager", "KYC", "Status"], ...filteredEmployees.map((employee) => [employee.code, employee.name, employee.department, employee.location, employee.type, employee.manager, employee.kyc, employee.status])];
    const csv = rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "servicedial-employees.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Employee directory exported");
  }

  return (
    <div>
      <PageHeader title="Employee directory" description="One reliable record for every person, team, and work location." actions={<><Button variant="outline" onClick={exportDirectory}><Download />Export</Button><Button onClick={() => setAddEmployeeOpen(true)}><Plus />Add Employee</Button></>} />

      <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={directorySearch} onChange={(event) => setDirectorySearch(event.target.value)} placeholder="Search by name, code, team or location" className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-10 sm:w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>{["All", "Active", "On leave", "Inactive"].map((status) => <SelectItem key={status} value={status}>{status === "All" ? "All statuses" : status}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex items-center gap-2 text-xs text-muted-foreground sm:ml-auto"><UsersRound className="h-4 w-4" /><span><strong className="font-semibold text-foreground">{filteredEmployees.length}</strong> people shown</span></div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b px-5 py-4"><SectionTitle title="All employees" description="Statutory, KYC, and employment details in one view." /></div>
        <Table>
          <TableHeader><TableRow className="bg-muted/40 hover:bg-muted/40"><TableHead>Emp Code</TableHead><TableHead>Name</TableHead><TableHead>Department</TableHead><TableHead>Location</TableHead><TableHead>Employment Type</TableHead><TableHead>Manager</TableHead><TableHead>Statutory / KYC</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {filteredEmployees.map((employee) => (
              <TableRow key={employee.id}>
                <TableCell className="whitespace-nowrap text-xs font-semibold text-muted-foreground">{employee.code}</TableCell>
                <TableCell><div className="flex min-w-44 items-center gap-3"><EmployeeAvatar name={employee.name} /><div><p className="font-semibold">{employee.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{employee.email}</p></div></div></TableCell>
                <TableCell className="whitespace-nowrap">{employee.department}</TableCell>
                <TableCell className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5 text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{employee.location}</span></TableCell>
                <TableCell className="whitespace-nowrap">{employee.type}</TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">{employee.manager}</TableCell>
                <TableCell><StatusBadge status={employee.kyc} /></TableCell>
                <TableCell><StatusBadge status={employee.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {filteredEmployees.length === 0 ? <div className="py-12 text-center"><p className="text-sm font-semibold">No matching employees</p><p className="mt-1 text-xs text-muted-foreground">Try a different search or status filter.</p><Button variant="outline" size="sm" className="mt-4" onClick={() => { setDirectorySearch(""); setStatusFilter("All"); }}>Clear filters</Button></div> : null}
        <div className="flex flex-col gap-2 border-t bg-muted/30 px-5 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><span>Showing {filteredEmployees.length} of {activeEmployeeCount} employees</span><span>Directory synced 2 minutes ago</span></div>
      </Card>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Departments & cost centers" description="Headcount across your primary organisation units." action={<Building2 className="h-4 w-4 text-muted-foreground" />} /></div>
          <div className="grid sm:grid-cols-2">
            {departments.map((department) => <div key={department.name} className="flex items-center justify-between border-b p-4 last:border-b-0 sm:odd:border-r sm:[&:nth-last-child(2)]:border-b-0"><div><p className="text-sm font-semibold">{department.name}</p><p className="mt-1 text-xs text-muted-foreground">{department.costCenter}</p></div><Badge variant="secondary" className="rounded-full">{department.people} people</Badge></div>)}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b p-5"><SectionTitle title="Holiday calendars" description="India · 2026" action={<CalendarDays className="h-4 w-4 text-muted-foreground" />} /></div>
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Christmas Day</p><p className="mt-1 text-xs text-muted-foreground">All locations</p></div><Badge variant="secondary">25 Dec</Badge></div>
            <div className="flex items-center justify-between"><div><p className="text-sm font-semibold">New Year’s Day</p><p className="mt-1 text-xs text-muted-foreground">All locations</p></div><Badge variant="secondary">01 Jan</Badge></div>
            <div className="flex items-center justify-between"><div><p className="text-sm font-semibold">Makar Sankranti</p><p className="mt-1 text-xs text-muted-foreground">Bengaluru, Pune, Kolkata</p></div><Badge variant="secondary">14 Jan</Badge></div>
            <Button variant="outline" size="sm" className="w-full" onClick={() => toast.info("Holiday calendar is up to date", { description: "3 regional calendars · 24 holidays in 2026" })}>View calendar</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
