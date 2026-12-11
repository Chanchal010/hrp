import { useState, type FormEvent } from "react";
import { Building2, Plus, ShieldAlert, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { hasDepartmentCycle } from "@/lib/domain-engine";
import { hrmsApi } from "@/services/hrms-api";
import type { DepartmentNode } from "@/types/hrms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export function DepartmentsPanel() {
  const { activeTenantId, snapshot, currentUser, hasPermission, invalidateTenant } =
    useSession();
  const canEdit = hasPermission("org:manage");

  const departments = snapshot?.departments ?? [];
  const employees = snapshot?.employees ?? [];
  const users = snapshot?.users ?? [];

  const [selectedId, setSelectedId] = useState<string>(departments[0]?.id ?? "");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DepartmentNode | null>(null);
  const [form, setForm] = useState({
    name: "",
    parentId: "NONE",
    costCenter: "",
    headEmployeeId: "NONE",
    leaveBlockDaysActive: false,
  });

  const selectedDept =
    departments.find((d) => d.id === selectedId) ?? departments[0] ?? null;

  function openNew() {
    setEditing(null);
    setForm({
      name: "",
      parentId: "NONE",
      costCenter: `CC-NEW-${String(departments.length + 1).padStart(2, "0")}`,
      headEmployeeId: "NONE",
      leaveBlockDaysActive: false,
    });
    setModalOpen(true);
  }

  function openEdit(dept: DepartmentNode) {
    setEditing(dept);
    setForm({
      name: dept.name,
      parentId: dept.parentId ?? "NONE",
      costCenter: dept.costCenter,
      headEmployeeId: dept.headEmployeeId ?? "NONE",
      leaveBlockDaysActive: dept.leaveBlockDaysActive,
    });
    setModalOpen(true);
  }

  const candidateParent = form.parentId === "NONE" ? null : form.parentId;
  const cycleWarning =
    editing && hasDepartmentCycle(departments, editing.id, candidateParent);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!currentUser) return;
    try {
      const saved = await hrmsApi.saveDepartment(activeTenantId, currentUser, {
        id: editing?.id,
        name: form.name,
        parentId: candidateParent,
        costCenter: form.costCenter.toUpperCase(),
        headEmployeeId:
          form.headEmployeeId === "NONE" ? null : form.headEmployeeId,
        approverUserIds: editing?.approverUserIds ?? [currentUser.id],
        leaveBlockDaysActive: form.leaveBlockDaysActive,
      });
      await invalidateTenant();
      setSelectedId(saved.id);
      setModalOpen(false);
      toast.success(editing ? "Department updated" : "Department created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  }

  async function toggleApprover(userId: string) {
    if (!selectedDept || !currentUser || !canEdit) return;
    const exists = selectedDept.approverUserIds.includes(userId);
    const next = exists
      ? selectedDept.approverUserIds.filter((id) => id !== userId)
      : [...selectedDept.approverUserIds, userId];
    if (next.length === 0) {
      toast.error("At least 1 active approver fallback is required.");
      return;
    }
    try {
      await hrmsApi.saveDepartment(activeTenantId, currentUser, {
        ...selectedDept,
        approverUserIds: next,
      });
      await invalidateTenant();
      toast.success("Department approver fallback chain updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  }

  // Render roots + 1-level/recursive children cleanly
  function renderTreeNodes(parentId: string | null = null, depth = 0) {
    return departments
      .filter((d) => d.parentId === parentId)
      .map((dept) => {
        const count = employees.filter(
          (e) => e.departmentId === dept.id && e.status !== "Left",
        ).length;
        const active = selectedDept?.id === dept.id;
        return (
          <div key={dept.id}>
            <button
              type="button"
              onClick={() => setSelectedId(dept.id)}
              style={{ paddingLeft: `${16 + depth * 20}px` }}
              className={cn(
                "flex w-full items-center justify-between border-b py-3.5 pr-4 text-left transition-colors hover:bg-muted/50",
                active && "bg-primary-soft/60",
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">{dept.name}</span>
                  {dept.leaveBlockDaysActive ? (
                    <Badge variant="warning" className="text-[10px]">
                      Block List
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {dept.costCenter}
                  {parentId ? " · Sub-department" : ""}
                </p>
              </div>
              <Badge variant="secondary" className="rounded-full">
                {count} staff
              </Badge>
            </button>
            {renderTreeNodes(dept.id, depth + 1)}
          </div>
        );
      });
  }

  const activeUsers = users.filter((u) => u.isActive && u.role !== "Employee");

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1.05fr_0.95fr]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b p-5">
          <div>
            <h2 className="font-display text-base font-bold">
              Departments &amp; Cost Centers
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Hierarchical units with circular reporting protection and cost center mapping.
            </p>
          </div>
          {canEdit ? (
            <Button size="sm" onClick={openNew}>
              <Plus />
              Add Dept
            </Button>
          ) : null}
        </div>
        <div>{renderTreeNodes(null, 0)}</div>
      </Card>

      <Card className="overflow-hidden">
        {selectedDept ? (
          <>
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <h3 className="font-display text-base font-bold">
                    {selectedDept.name}
                  </h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Cost Center: {selectedDept.costCenter} ·{" "}
                  {
                    employees.filter((e) => e.departmentId === selectedDept.id)
                      .length
                  }{" "}
                  assigned employees
                </p>
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openEdit(selectedDept)}
                >
                  Edit Unit
                </Button>
              ) : null}
            </div>

            <div className="space-y-5 p-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Approver Fallback Chain (Active Users Only)
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Leaves and shift requests walk up from Direct Manager to this ordered list.
                </p>
                <div className="mt-3 space-y-2">
                  {activeUsers.map((u) => {
                    const orderIdx = selectedDept.approverUserIds.indexOf(u.id);
                    const assigned = orderIdx >= 0;
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold">{u.fullName}</p>
                          <p className="text-muted-foreground">
                            {u.email} · {u.role}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {assigned ? (
                            <Badge variant="success">Priority #{orderIdx + 1}</Badge>
                          ) : (
                            <span className="text-muted-foreground">Not assigned</span>
                          )}
                          {canEdit ? (
                            <Switch
                              checked={assigned}
                              onCheckedChange={() => void toggleApprover(u.id)}
                            />
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-muted/50 p-4 text-xs">
                <div className="flex items-center gap-2 font-semibold">
                  <UsersRound className="h-4 w-4 text-primary" />
                  Department Head
                </div>
                <p className="mt-1 text-muted-foreground">
                  {employees.find((e) => e.id === selectedDept.headEmployeeId)
                    ?.name ?? "Inherited from Tenant Owner"}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Select or create a department.
          </div>
        )}
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Department" : "Add Department"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <label className="grid gap-1.5 text-sm font-medium">
              Department Name
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Retail Dispatch"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Cost Center Code
              <Input
                required
                value={form.costCenter}
                onChange={(e) =>
                  setForm({ ...form, costCenter: e.target.value })
                }
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Parent Department (Hierarchy)
              <Select
                value={form.parentId}
                onValueChange={(parentId) => setForm({ ...form, parentId })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Top-Level Unit (No Parent)</SelectItem>
                  {departments
                    .filter((d) => d.id !== editing?.id)
                    .map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </label>
            {cycleWarning ? (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Cycle detected: cannot assign descendant as parent.
              </div>
            ) : null}
            <label className="grid gap-1.5 text-sm font-medium">
              Department Head
              <Select
                value={form.headEmployeeId}
                onValueChange={(headEmployeeId) =>
                  setForm({ ...form, headEmployeeId })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Unassigned</SelectItem>
                  {employees.map((emp) => (
                    <SelectItem key={emp.id} value={emp.id}>
                      {emp.name} ({emp.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm">
              <span>Enforce Leave Block List during peak days</span>
              <Switch
                checked={form.leaveBlockDaysActive}
                onCheckedChange={(leaveBlockDaysActive) =>
                  setForm({ ...form, leaveBlockDaysActive })
                }
              />
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={Boolean(cycleWarning)}>
                Save Department
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
