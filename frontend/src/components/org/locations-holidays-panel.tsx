import { useState, type FormEvent } from "react";
import { CalendarDays, MapPin, Plus } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { formatDateIN } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export function LocationsHolidaysPanel() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } =
    useSession();
  const canEdit = hasPermission("org:manage");

  const locations = snapshot?.locations ?? [];
  const calendars = snapshot?.holidayCalendars ?? [];
  const assignments = snapshot?.holidayAssignments ?? [];
  const departments = snapshot?.departments ?? [];

  const [selectedCalId, setSelectedCalId] = useState(calendars[0]?.id ?? "");
  const activeCalendar =
    calendars.find((c) => c.id === selectedCalId) ?? calendars[0] ?? null;

  const [locOpen, setLocOpen] = useState(false);
  const [locForm, setLocForm] = useState({
    name: "",
    city: "Kolkata",
    state: snapshot?.company.state ?? "West Bengal",
    lat: "22.5726",
    lon: "88.3639",
    geofenceRadiusMeters: "250",
    isHeadquarters: false,
  });

  const [holOpen, setHolOpen] = useState(false);
  const [holForm, setHolForm] = useState({
    date: "2026-10-19",
    name: "",
    isWeeklyOff: false,
    isHalfDay: false,
  });

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({
    calendarId: calendars[0]?.id ?? "",
    targetType: "Location" as "Company" | "Location" | "Department",
    targetId: locations[0]?.id ?? "",
    effectiveFrom: "2027-01-01",
    effectiveTo: "2027-12-31",
  });

  async function handleSaveLocation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    try {
      await hrmsApi.saveLocation(activeTenantId, currentUser, {
        name: locForm.name,
        city: locForm.city,
        state: locForm.state,
        lat: Number(locForm.lat),
        lon: Number(locForm.lon),
        geofenceRadiusMeters: Number(locForm.geofenceRadiusMeters),
        isHeadquarters: locForm.isHeadquarters,
      });
      await invalidateTenant();
      setLocOpen(false);
      setLocForm({ ...locForm, name: "" });
      toast.success("Branch geofence location added");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save location");
    }
  }

  async function handleAddHoliday(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !activeCalendar) return;
    try {
      await hrmsApi.addHolidayToCalendar(
        activeTenantId,
        currentUser,
        activeCalendar.id,
        holForm,
      );
      await invalidateTenant();
      setHolOpen(false);
      setHolForm({ ...holForm, name: "" });
      toast.success("Holiday added to calendar");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add holiday");
    }
  }

  async function handleAssignCalendar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser || !snapshot) return;
    const calId = assignForm.calendarId || activeCalendar?.id || "";
    let targetLabel = snapshot.company.tradeName;
    let targetId = snapshot.company.id;
    if (assignForm.targetType === "Location") {
      const l = locations.find((x) => x.id === assignForm.targetId) ?? locations[0];
      if (!l) return;
      targetId = l.id;
      targetLabel = l.name;
    } else if (assignForm.targetType === "Department") {
      const d =
        departments.find((x) => x.id === assignForm.targetId) ?? departments[0];
      if (!d) return;
      targetId = d.id;
      targetLabel = d.name;
    }
    try {
      await hrmsApi.assignHolidayCalendar(activeTenantId, currentUser, {
        calendarId: calId,
        targetType: assignForm.targetType,
        targetId,
        targetLabel,
        effectiveFrom: assignForm.effectiveFrom,
        effectiveTo: assignForm.effectiveTo || null,
      });
      await invalidateTenant();
      setAssignOpen(false);
      toast.success("Holiday calendar assigned cleanly");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Overlap detected");
    }
  }

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold">
              Branch Locations &amp; Mobile GPS Geofences
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Defines branch work state (for PT/LWF) and Haversine geofence radius for mobile check-ins.
            </p>
          </div>
          {canEdit ? (
            <Button size="sm" onClick={() => setLocOpen(true)}>
              <Plus />
              Add Branch Location
            </Button>
          ) : null}
        </div>
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Branch Name</TableHead>
              <TableHead>City / State</TableHead>
              <TableHead>Coordinates (WGS84)</TableHead>
              <TableHead>Geofence Radius</TableHead>
              <TableHead>Type</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {locations.map((loc) => (
              <TableRow key={loc.id}>
                <TableCell className="font-semibold">
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    {loc.name}
                  </span>
                </TableCell>
                <TableCell>
                  {loc.city}, {loc.state}
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {loc.lat.toFixed(4)}, {loc.lon.toFixed(4)}
                </TableCell>
                <TableCell>{loc.geofenceRadiusMeters} m</TableCell>
                <TableCell>
                  <Badge variant={loc.isHeadquarters ? "success" : "secondary"}>
                    {loc.isHeadquarters ? "Headquarters" : "Branch / Plant"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-5">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" />
              <h3 className="font-display text-base font-bold">
                Holiday Calendar Dates
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Select
                value={activeCalendar?.id ?? ""}
                onValueChange={setSelectedCalId}
              >
                <SelectTrigger className="h-9 w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {calendars.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {canEdit ? (
                <Button size="sm" variant="outline" onClick={() => setHolOpen(true)}>
                  <Plus />
                  Add Date
                </Button>
              ) : null}
            </div>
          </div>
          <div className="divide-y">
            {activeCalendar?.entries.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between px-5 py-3 text-sm"
              >
                <div>
                  <p className="font-medium">{h.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateIN(h.date)}
                  </p>
                </div>
                <Badge
                  variant={
                    h.isHalfDay
                      ? "warning"
                      : h.isWeeklyOff
                        ? "secondary"
                        : "info"
                  }
                >
                  {h.isHalfDay
                    ? "Half-Day (0.5x)"
                    : h.isWeeklyOff
                      ? "Weekly Off"
                      : "Public Holiday"}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-5">
            <div>
              <h3 className="font-display text-base font-bold">
                Calendar Precedence Assignments
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Resolution order: Employee &gt; Location &gt; Department &gt; Company.
              </p>
            </div>
            {canEdit ? (
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <Plus />
                Assign
              </Button>
            ) : null}
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Tier &amp; Target</TableHead>
                <TableHead>Calendar</TableHead>
                <TableHead>Effective Range</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.map((a) => {
                const calName =
                  calendars.find((c) => c.id === a.calendarId)?.name ?? "Calendar";
                return (
                  <TableRow key={a.id}>
                    <TableCell>
                      <Badge variant="secondary" className="mr-2">
                        {a.targetType}
                      </Badge>
                      <span className="font-medium">{a.targetLabel}</span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {calName}
                    </TableCell>
                    <TableCell className="text-xs">
                      {a.effectiveFrom} → {a.effectiveTo ?? "Ongoing"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Add Location Dialog */}
      <Dialog open={locOpen} onOpenChange={setLocOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add Branch Location &amp; Geofence</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveLocation} className="space-y-3.5">
            <label className="grid gap-1 text-sm font-medium">
              Branch Name
              <Input
                required
                value={locForm.name}
                onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                placeholder="e.g. Durgapur Warehouse"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                City
                <Input
                  required
                  value={locForm.city}
                  onChange={(e) => setLocForm({ ...locForm, city: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                State
                <Input
                  required
                  value={locForm.state}
                  onChange={(e) => setLocForm({ ...locForm, state: e.target.value })}
                />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="grid gap-1 text-xs font-medium">
                Latitude
                <Input
                  required
                  value={locForm.lat}
                  onChange={(e) => setLocForm({ ...locForm, lat: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Longitude
                <Input
                  required
                  value={locForm.lon}
                  onChange={(e) => setLocForm({ ...locForm, lon: e.target.value })}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium">
                Radius (m)
                <Input
                  required
                  type="number"
                  min={50}
                  max={5000}
                  value={locForm.geofenceRadiusMeters}
                  onChange={(e) =>
                    setLocForm({
                      ...locForm,
                      geofenceRadiusMeters: e.target.value,
                    })
                  }
                />
              </label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setLocOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Branch</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Holiday Dialog */}
      <Dialog open={holOpen} onOpenChange={setHolOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Add Holiday to {activeCalendar?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddHoliday} className="space-y-3.5">
            <label className="grid gap-1 text-sm font-medium">
              Date
              <Input
                required
                type="date"
                value={holForm.date}
                onChange={(e) => setHolForm({ ...holForm, date: e.target.value })}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Holiday Name
              <Input
                required
                value={holForm.name}
                onChange={(e) => setHolForm({ ...holForm, name: e.target.value })}
                placeholder="e.g. Durga Puja Dashami"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={holForm.isWeeklyOff}
                onCheckedChange={(v) =>
                  setHolForm({ ...holForm, isWeeklyOff: Boolean(v) })
                }
              />
              <span>Weekly Off (affects OT Weekend multiplier)</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={holForm.isHalfDay}
                onCheckedChange={(v) =>
                  setHolForm({ ...holForm, isHalfDay: Boolean(v) })
                }
              />
              <span>Half-Day Holiday (halves shift thresholds &amp; 0.5x leave)</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setHolOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Holiday</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Calendar Dialog */}
      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Assign Holiday Calendar (With Overlap Check)</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAssignCalendar} className="space-y-3.5">
            <label className="grid gap-1 text-sm font-medium">
              Calendar
              <Select
                value={assignForm.calendarId || activeCalendar?.id || ""}
                onValueChange={(calendarId) =>
                  setAssignForm({ ...assignForm, calendarId })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {calendars.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Target Tier
              <Select
                value={assignForm.targetType}
                onValueChange={(targetType) =>
                  setAssignForm({
                    ...assignForm,
                    targetType: targetType as "Company" | "Location" | "Department",
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Company">Company Default</SelectItem>
                  <SelectItem value="Location">Location Branch</SelectItem>
                  <SelectItem value="Department">Department</SelectItem>
                </SelectContent>
              </Select>
            </label>
            {assignForm.targetType === "Location" ? (
              <label className="grid gap-1 text-sm font-medium">
                Select Location
                <Select
                  value={assignForm.targetId || locations[0]?.id || ""}
                  onValueChange={(targetId) =>
                    setAssignForm({ ...assignForm, targetId })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ) : null}
            {assignForm.targetType === "Department" ? (
              <label className="grid gap-1 text-sm font-medium">
                Select Department
                <Select
                  value={assignForm.targetId || departments[0]?.id || ""}
                  onValueChange={(targetId) =>
                    setAssignForm({ ...assignForm, targetId })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">
                Effective From
                <Input
                  required
                  type="date"
                  value={assignForm.effectiveFrom}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, effectiveFrom: e.target.value })
                  }
                />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Effective To
                <Input
                  type="date"
                  value={assignForm.effectiveTo}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, effectiveTo: e.target.value })
                  }
                />
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Assign Calendar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
