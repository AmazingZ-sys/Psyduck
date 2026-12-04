"use client";

import { type ReactNode, useRef } from "react";
import { usePathname } from "next/navigation";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger, useGSAP);

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * GSAP Page Transition Wrapper (#10 页面过渡动画)
 * Runs a silky, non-blocking Apple-ease lift on client route navigation while keeping
 * SSR HTML 100% visible with JavaScript disabled or reduced motion enabled.
 */
export function GsapPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const el = wrapperRef.current;
      if (!el || prefersReducedMotion()) return;
      gsap.fromTo(
        el,
        { opacity: 0.9, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.34,
          ease: "power2.out",
          clearProps: "transform,opacity",
        },
      );
    },
    { dependencies: [pathname], scope: wrapperRef },
  );

  return (
    <div ref={wrapperRef} data-route-pathname={pathname}>
      {children}
    </div>
  );
}

/**
 * GSAP Hero Text Choreography (#9 文字入场动画)
 * Animates `[data-hero-item]` children with Apple keynote staggered timing on mount.
 */
export function GsapHeroEntrance({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const scopeRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const items = scopeRef.current?.querySelectorAll("[data-hero-item]");
      if (!items || items.length === 0) return;
      gsap.fromTo(
        items,
        { opacity: 0.45, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.36,
          stagger: 0.04,
          ease: "power3.out",
          clearProps: "transform,opacity",
        },
      );
    },
    { scope: scopeRef },
  );

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}

/**
 * GSAP ScrollTrigger Text & Section Header Entrance (#9 滚动文字入场)
 */
export function GsapScrollText({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const scopeRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const el = scopeRef.current;
      if (!el || prefersReducedMotion()) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.9) return;

      gsap.fromTo(
        el,
        { opacity: 0.15, y: 24 },
        {
          opacity: 1,
          y: 0,
          duration: 0.62,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 88%",
            once: true,
          },
        },
      );
    },
    { scope: scopeRef },
  );

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}

/**
 * GSAP ScrollTrigger Project & Bento Card Stagger (#8 项目卡片动画)
 * Animates every `[data-gsap-card]` descendant with synchronized staggered lift & subtle scale.
 */
export function GsapCardStagger({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const scopeRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const container = scopeRef.current;
      if (!container || prefersReducedMotion()) return;
      const cards = container.querySelectorAll("[data-gsap-card]");
      if (cards.length === 0) return;

      const rect = container.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.88) {
        gsap.fromTo(
          cards,
          { opacity: 0.25, y: 18, scale: 0.985 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.56,
            stagger: 0.08,
            ease: "power3.out",
            clearProps: "transform,opacity",
          },
        );
        return;
      }

      gsap.fromTo(
        cards,
        { opacity: 0.12, y: 30, scale: 0.975 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.66,
          stagger: 0.09,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: container,
            start: "top 86%",
            once: true,
          },
        },
      );
    },
    { scope: scopeRef },
  );

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}
