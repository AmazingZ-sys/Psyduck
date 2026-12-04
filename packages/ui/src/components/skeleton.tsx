import type { ComponentProps } from "react";
import { cn } from "../lib/utils.js";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("animate-pulse rounded-md bg-muted/80", className)} {...props} />;
}
