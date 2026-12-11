import { useState, type FormEvent } from "react";
import { UserPlus } from "lucide-react";

import { useHR } from "@/components/hr/hr-context";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const initialForm = {
  name: "",
  email: "",
  department: "Engineering",
  location: "Bengaluru",
  type: "Full-time",
  manager: "Priya Menon",
};

export function AddEmployeeDialog() {
  const { addEmployeeOpen, setAddEmployeeOpen, addEmployee } = useHR();
  const [form, setForm] = useState(initialForm);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    addEmployee(form);
    setForm(initialForm);
    setAddEmployeeOpen(false);
  }

  return (
    <Dialog open={addEmployeeOpen} onOpenChange={setAddEmployeeOpen}>
      <DialogContent className="max-w-xl rounded-2xl p-0">
        <DialogHeader className="border-b px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary"><UserPlus className="h-5 w-5" /></span>
            <div>
              <DialogTitle>Add a new employee</DialogTitle>
              <DialogDescription className="mt-1">Create their profile and assign a reporting manager.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">Full name
              <Input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Neha Kapoor" className="h-10 bg-card" />
            </label>
            <label className="grid gap-2 text-sm font-medium">Work email
              <Input required type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="neha@servicedial.in" className="h-10 bg-card" />
            </label>
            <label className="grid gap-2 text-sm font-medium">Department
              <Select value={form.department} onValueChange={(department) => setForm({ ...form, department })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{["Engineering", "People Ops", "Sales", "Finance", "Customer Success", "Operations", "Design"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Location
              <Select value={form.location} onValueChange={(location) => setForm({ ...form, location })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{["Bengaluru", "Mumbai", "Delhi", "Pune", "Kolkata", "Remote"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Employment type
              <Select value={form.type} onValueChange={(type) => setForm({ ...form, type })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{["Full-time", "Part-time", "Contract", "Intern"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">Reporting manager
              <Select value={form.manager} onValueChange={(manager) => setForm({ ...form, manager })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>{["Priya Menon", "Aarav Sharma", "Ananya Iyer", "Chanchal Bag"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
              </Select>
            </label>
          </div>
          <DialogFooter className="border-t bg-muted/40 px-6 py-4 sm:space-x-3">
            <Button type="button" variant="outline" onClick={() => setAddEmployeeOpen(false)}>Cancel</Button>
            <Button type="submit"><UserPlus />Add employee</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
