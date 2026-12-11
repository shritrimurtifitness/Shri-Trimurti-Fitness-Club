import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface AdminPageHeaderProps {
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function AdminPageHeader({
  title,
  description,
  badge,
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border",
        className
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-xs sm:text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>
      )}
    </div>
  );
}

interface AdminKpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  to?: string;
  tone?: "default" | "success" | "warning" | "destructive" | "info";
}

const TONE_MAP = {
  default: "text-primary bg-primary/10",
  success: "text-success bg-success/12",
  warning: "text-warning bg-warning/15",
  destructive: "text-destructive bg-destructive/12",
  info: "text-info bg-info/12",
} as const;

export function AdminKpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  to,
  tone = "default",
}: AdminKpiCardProps) {
  const inner = (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-4 transition-colors h-full flex flex-col justify-between gap-3",
        to && "hover:border-primary/40 cursor-pointer group"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span
          className={cn(
            "inline-flex h-7 w-7 items-center justify-center rounded-lg shrink-0",
            TONE_MAP[tone]
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-heading text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {value}
          </p>
          {to && (
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
          )}
        </div>
        {sublabel && (
          <p className="text-[11px] text-muted-foreground mt-1 truncate">{sublabel}</p>
        )}
      </div>
    </div>
  );

  return to ? (
    <Link to={to} className="block">
      {inner}
    </Link>
  ) : (
    inner
  );
}

interface AdminEmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: AdminEmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/60 py-12 px-6 text-center space-y-3">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <p className="font-heading text-sm font-semibold text-foreground">{title}</p>
        {description && (
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">{description}</p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function AdminStatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = String(status || "").toLowerCase();
  const styles =
    s === "confirmed" || s === "completed" || s === "paid" || s === "active" || s === "delivered" || s === "approved"
      ? "border-success/25 bg-success/10 text-success"
      : s === "pending_verification" || s === "pending" || s === "warning" || s === "pay_at_turf"
        ? "border-warning/30 bg-warning/12 text-warning"
        : s === "cancelled" || s === "rejected" || s === "failed" || s === "disabled"
          ? "border-destructive/25 bg-destructive/10 text-destructive"
          : s === "read" || s === "online" || s === "sent"
            ? "border-info/25 bg-info/10 text-info"
            : "border-border bg-muted text-muted-foreground";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap capitalize",
        styles
      )}
    >
      {label || s.replace(/_/g, " ")}
    </span>
  );
}
