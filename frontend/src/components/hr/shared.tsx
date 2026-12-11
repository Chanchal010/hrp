import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/hr-data";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

export function EmployeeAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const success = [
    "Active",
    "Present",
    "Verified",
    "Approved",
    "Connected",
    "Complete",
    "Paid",
  ].includes(status);
  const warning = ["Pending", "Late", "Review", "On leave", "In progress", "Attention"].includes(
    status,
  );
  const danger = ["Rejected", "Absent", "Inactive", "Failed", "Offline"].includes(status);
  const variant = success ? "success" : warning ? "warning" : danger ? "destructive" : "secondary";
  return (
    <Badge variant={variant} className="rounded-full px-2.5 py-1 text-[11px] font-semibold">
      {status}
    </Badge>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
  trend,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  trend?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="mt-3 font-display text-[28px] font-bold leading-none tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
          {icon}
        </span>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        {trend ? (
          <span className="inline-flex items-center gap-0.5 font-semibold text-success">
            {trend}
            <ArrowUpRight className="h-3 w-3" />
          </span>
        ) : null}
        <span>{detail}</span>
      </div>
    </Card>
  );
}

export function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="font-display text-base font-bold tracking-tight text-foreground">{title}</h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
