import * as React from "react";
import { cn } from "@/lib/utils";

interface StatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  trend?: {
    value: string;
    positive?: boolean;
  };
}

const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  ({ label, value, hint, icon: Icon, trend, className, onClick, ...props }, ref) => {
    const interactive = Boolean(onClick);
    return (
      <div
        ref={ref}
        onClick={onClick}
        role={interactive ? "button" : undefined}
        tabIndex={interactive ? 0 : undefined}
        onKeyDown={
          interactive
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onClick?.(e as unknown as React.MouseEvent<HTMLDivElement>);
                }
              }
            : undefined
        }
        className={cn(
          "rounded-lg border border-border bg-card p-4 sm:p-5 shadow-xs transition-colors",
          interactive &&
            "cursor-pointer hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="font-heading text-2xl sm:text-[1.75rem] font-bold tracking-tight text-foreground tabular-nums">
              {value}
            </p>
          </div>
          {Icon && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
        </div>
        {(hint || trend) && (
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            {hint && <span className="truncate text-muted-foreground">{hint}</span>}
            {trend && (
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  trend.positive ? "text-success" : "text-destructive",
                )}
              >
                {trend.value}
              </span>
            )}
          </div>
        )}
      </div>
    );
  },
);
StatCard.displayName = "StatCard";

export { StatCard };
