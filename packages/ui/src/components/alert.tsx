import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";

export const alertVariants = cva("rounded-lg border px-4 py-3 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-muted/60 text-foreground",
      destructive: "border-destructive/50 bg-destructive/15 text-red-200",
      success: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
      warning: "border-amber-500/40 bg-amber-500/15 text-amber-200",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type AlertProps = ComponentProps<"div"> & VariantProps<typeof alertVariants>;

export function Alert({ className, variant, ...props }: AlertProps) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}
