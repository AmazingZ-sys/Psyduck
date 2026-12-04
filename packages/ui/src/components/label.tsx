import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn("block text-xs font-medium text-foreground/90", className)}
      {...props}
    />
  );
}
