import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const surfaceVariants = cva("rounded-lg border text-card-foreground transition-colors", {
  variants: {
    variant: {
      default: "border-border bg-card shadow-xs",
      muted: "border-border bg-muted/50",
      forest: "border-forest bg-forest text-forest-foreground",
      interactive:
        "border-border bg-card shadow-xs hover:border-primary/50 focus-within:border-primary cursor-pointer",
      subtle: "border-border/70 bg-surface",
    },
    padding: {
      none: "p-0",
      sm: "p-4",
      md: "p-5 sm:p-6",
      lg: "p-6 sm:p-8",
    },
  },
  defaultVariants: {
    variant: "default",
    padding: "md",
  },
});

export interface SurfaceProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof surfaceVariants> {}

const Surface = React.forwardRef<HTMLDivElement, SurfaceProps>(
  ({ className, variant, padding, ...props }, ref) => (
    <div ref={ref} className={cn(surfaceVariants({ variant, padding }), className)} {...props} />
  ),
);
Surface.displayName = "Surface";

const containerWidths = {
  narrow: "max-w-3xl",
  focused: "max-w-5xl",
  wide: "max-w-7xl",
} as const;

export interface SectionContainerProps extends React.HTMLAttributes<HTMLElement> {
  size?: keyof typeof containerWidths;
  spacing?: "tight" | "default" | "spacious";
}

const sectionSpacing = {
  tight: "py-10 sm:py-12 lg:py-16",
  default: "py-12 sm:py-16 lg:py-20",
  spacious: "py-16 sm:py-20 lg:py-24",
} as const;

const SectionContainer = React.forwardRef<HTMLElement, SectionContainerProps>(
  ({ className, size = "wide", spacing = "default", children, ...props }, ref) => (
    <section ref={ref} className={cn(sectionSpacing[spacing], className)} {...props}>
      <div className={cn("mx-auto w-full px-4 sm:px-6 lg:px-8", containerWidths[size])}>
        {children}
      </div>
    </section>
  ),
);
SectionContainer.displayName = "SectionContainer";

export interface SectionHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  action?: React.ReactNode;
}

const SectionHeader = React.forwardRef<HTMLDivElement, SectionHeaderProps>(
  ({ className, eyebrow, title, description, align = "left", action, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "mb-6 sm:mb-8 lg:mb-10 flex flex-col gap-3",
        align === "center"
          ? "items-center text-center max-w-2xl mx-auto"
          : "sm:flex-row sm:items-end sm:justify-between text-left",
        className,
      )}
      {...props}
    >
      <div className="space-y-2">
        {eyebrow && (
          <p className="text-overline uppercase tracking-[0.08em] text-primary font-semibold">
            {eyebrow}
          </p>
        )}
        <h2 className="font-heading text-2xl sm:text-3xl lg:text-section-title font-bold text-foreground tracking-tight">
          {title}
        </h2>
        {description && (
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  ),
);
SectionHeader.displayName = "SectionHeader";

export { Surface, surfaceVariants, SectionContainer, SectionHeader };
