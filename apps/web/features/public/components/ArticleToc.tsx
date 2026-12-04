"use client";

import { useEffect, useState } from "react";
import { List } from "lucide-react";

export interface TocHeading {
  id: string;
  level: number;
  text: string;
}

export function ArticleToc({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id ?? "");

  useEffect(() => {
    if (headings.length === 0) return;

    const elements = headings
      .map((heading) => document.getElementById(heading.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-88px 0px -65% 0px", threshold: 0 },
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [headings]);

  if (headings.length === 0) return null;

  return (
    <nav aria-label="文章目录" className="studio-card rounded-3xl p-5">
      <div className="mb-3.5 flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
        <List className="h-3.5 w-3.5 text-primary" />
        <span>目录导航</span>
      </div>

      <ul className="space-y-1.5 border-l border-[var(--border-subtle)] pl-3 text-xs">
        {headings.map((heading) => {
          const isActive = heading.id === activeId;
          const indentClass = heading.level >= 4 ? "pl-5" : heading.level === 3 ? "pl-3" : "";
          return (
            <li key={heading.id} className={indentClass}>
              <a
                href={`#${heading.id}`}
                aria-current={isActive ? "location" : undefined}
                className={
                  isActive
                    ? "block rounded-lg bg-primary/10 px-2.5 py-1.5 font-medium text-primary transition-colors"
                    : "block rounded-lg px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-[var(--surface-subtle)] hover:text-foreground"
                }
              >
                {heading.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
