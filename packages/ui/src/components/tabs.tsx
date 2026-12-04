"use client";

import type { ReactNode } from "react";
import { cn } from "../lib/utils.js";

export type TabItem = {
  value: string;
  label: string;
  badge?: string | number;
};

export function Tabs({
  value,
  onValueChange,
  items,
  children,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  items: TabItem[];
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div
        role="tablist"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/60 p-1"
      >
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onValueChange(item.value)}
              className={cn(
                "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div>{children}</div>
    </div>
  );
}
