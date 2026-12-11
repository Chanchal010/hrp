import { useState } from "react";
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/context/session-context";
import { hrmsApi } from "@/services/hrms-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ParsedRow {
  rowNum: number;
  name: string;
  email: string;
  mobile: string;
  designation: string;
  employmentType: "Permanent" | "FixedTerm";
  doj: string;
  pan: string;
  ifsc: string;
  monthlyCtc: number;
  error: string | null;
}

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const SAMPLE_IMPORT_ROWS: Omit<ParsedRow, "error">[] = [
  {
    rowNum: 1,
    name: "Debasis Mukherjee",
    email: "debasis@servicedial.in",
    mobile: "+919830119901",
    designation: "Line Supervisor",
    employmentType: "Permanent",
    doj: "2026-12-01",
    pan: "ABCDE3311K",
    ifsc: "SBIN0001829",
    monthlyCtc: 32000,
  },
  {
    rowNum: 2,
    name: "Rituparna Ghosh",
    email: "rituparna@servicedial.in",
    mobile: "+919830119902",
    designation: "Retail Cashier",
    employmentType: "FixedTerm",
    doj: "2026-12-05",
    pan: "BCDEF4422M",
    ifsc: "HDFC0000104",
    monthlyCtc: 18500,
  },
  {
    rowNum: 3,
    name: "Invalid PAN Row",
    email: "badpan@servicedial.in",
    mobile: "+919830119903",
    designation: "Associate",
    employmentType: "Permanent",
    doj: "2026-12-05",
    pan: "BADPAN12",
    ifsc: "HDFC0000104",
    monthlyCtc: 25000,
  },
  {
    rowNum: 4,
    name: "Invalid IFSC Row",
    email: "badifsc@servicedial.in",
    mobile: "+919830119904",
    designation: "Associate",
    employmentType: "Permanent",
    doj: "2026-12-05",
    pan: "CDEFG5533N",
    ifsc: "1234",
    monthlyCtc: 25000,
  },
];

export function BulkImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { activeTenantId, snapshot, currentUser, invalidateTenant } = useSession();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [committing, setCommitting] = useState(false);

  function validateRows(raw: Omit<ParsedRow, "error">[]): ParsedRow[] {
    const existingEmails = new Set((snapshot?.employees ?? []).map((e) => e.email.toLowerCase()));
    return raw.map((r) => {
      let error: string | null = null;
      if (!r.name || !r.email.includes("@")) error = "Invalid name or email";
      else if (existingEmails.has(r.email.toLowerCase())) error = "Email already exists";
      else if (!PAN_RE.test(r.pan.toUpperCase())) error = "Invalid PAN format";
      else if (!IFSC_RE.test(r.ifsc.toUpperCase())) error = "Invalid IFSC code";
      else if (r.monthlyCtc < 5000) error = "CTC below ₹5,000";
      return { ...r, error };
    });
  }

  function loadDemoBatch() {
    setRows(validateRows(SAMPLE_IMPORT_ROWS));
  }

  function handleCsvFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const lines = text.split(/\r?\n/).filter(Boolean).slice(1);
      const parsed: Omit<ParsedRow, "error">[] = lines.map((line, i) => {
        const cols = line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
        return {
          rowNum: i + 1,
          name: cols[0] ?? "",
          email: cols[1] ?? "",
          mobile: cols[2] ?? "+919830000000",
          designation: cols[3] ?? "Staff",
          employmentType: cols[4] === "FixedTerm" ? "FixedTerm" : "Permanent",
          doj: cols[5] ?? "2026-12-01",
          pan: (cols[6] ?? "").toUpperCase(),
          ifsc: (cols[7] ?? "").toUpperCase(),
          monthlyCtc: Number(cols[8] ?? 25000),
        };
      });
      setRows(validateRows(parsed));
    };
    reader.readAsText(file);
  }

  function downloadTemplate() {
    const csv = [
      "name,email,mobile,designation,employmentType,doj,pan,ifsc,monthlyCtc",
      "Amitava Bose,amitava@servicedial.in,+919830112288,Store Lead,Permanent,2026-12-01,ABCDE4321F,HDFC0000104,34000",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "servicedial-bulk-onboarding-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const validRows = rows.filter((r) => r.error === null);
  const errorRows = rows.filter((r) => r.error !== null);

  async function commitValid() {
    if (!snapshot || !currentUser || validRows.length === 0) return;
    setCommitting(true);
    try {
      for (const r of validRows) {
        await hrmsApi.onboardEmployee(activeTenantId, currentUser, {
          name: r.name,
          email: r.email,
          mobile: r.mobile,
          designation: r.designation,
          departmentId: snapshot.departments[0]!.id,
          locationId: snapshot.locations[0]!.id,
          employmentType: r.employmentType,
          dateOfJoining: r.doj,
          reportsToId: null,
          pan: r.pan,
          bankAccount: "300011223344",
          bankIfsc: r.ifsc,
          uan: "",
          esicNumber: "",
          capEpfAt15k: true,
          shiftId: snapshot.shifts[0]!.id,
          salaryStructureId: snapshot.salaryStructures[0]!.id,
          monthlyCtc: r.monthlyCtc,
          taxRegime: "New",
          prevEmployerTaxableIncome: 0,
          prevEmployerTdsPaid: 0,
          biometricEnrollId: "",
          createLoginAccount: true,
          loginRole: "Employee",
          loginScope: "SELF",
          tempPassword: "demo1234",
          requireMfa: false,
        });
      }
      await invalidateTenant();
      toast.success(`Imported ${validRows.length} employees + auto-created Login IDs`);
      setRows([]);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk import error");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Bulk Employee Onboarding &amp; Account Provisioning
          </DialogTitle>
          <DialogDescription>
            Validates PAN, IFSC, email uniqueness, and auto-creates login accounts
            (`python-calamine` backend ready).
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
            Download CSV Template
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={loadDemoBatch}>
            Load Sample Batch (4 Rows)
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
            <Upload className="h-3.5 w-3.5" />
            Upload CSV File
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => handleCsvFile(e.target.files?.[0])}
            />
          </label>
        </div>

        {rows.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs">
              <Badge variant="success">{validRows.length} Valid</Badge>
              <Badge variant={errorRows.length ? "destructive" : "secondary"}>
                {errorRows.length} Errors
              </Badge>
            </div>
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  <TableHead>#</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>PAN / IFSC</TableHead>
                  <TableHead>Validation</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.rowNum}>
                    <TableCell>{r.rowNum}</TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-xs">{r.email}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {r.pan} / {r.ifsc}
                    </TableCell>
                    <TableCell>
                      {r.error ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                          <AlertCircle className="h-3.5 w-3.5" />
                          {r.error}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ready (+Login)
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
            Upload a `.csv` file or click &ldquo;Load Sample Batch&rdquo; to preview validation.
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            disabled={validRows.length === 0 || committing}
            onClick={() => void commitValid()}
          >
            {committing ? "Importing..." : `Import ${validRows.length} Valid Employees`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
