"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { PublicMediaRef } from "@/lib/server/public-api";

export function ProjectGalleryLightbox({
  images,
  projectTitle,
}: {
  images: PublicMediaRef[];
  projectTitle: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveIndex(null);
      } else if (event.key === "ArrowRight") {
        setActiveIndex((idx) => (idx === null ? null : (idx + 1) % images.length));
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((idx) => (idx === null ? null : (idx - 1 + images.length) % images.length));
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [activeIndex, images.length]);

  if (images.length === 0) return null;

  const activeImage = activeIndex !== null ? images[activeIndex] : null;

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        {images.map((img, index) => (
          <figure key={img.id} className="studio-card group overflow-hidden rounded-3xl">
            <button
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`放大查看图集第 ${index + 1} 张：${img.altText || projectTitle}`}
              className="relative block w-full overflow-hidden bg-[var(--surface-elevated)] text-left"
            >
              <div className="aspect-[16/10] overflow-hidden">
                <img
                  src={img.url}
                  alt={img.altText || `${projectTitle} 界面截图 ${index + 1}`}
                  width={img.width ?? 1280}
                  height={img.height ?? 800}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <span
                aria-hidden="true"
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100"
              >
                <Expand className="h-4 w-4" />
              </span>
            </button>
            {img.altText ? (
              <figcaption className="border-t border-[var(--border-subtle)] px-5 py-3 text-xs text-muted-foreground">
                {img.altText}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {activeImage && activeIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="项目图集预览"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-lg sm:p-8"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-6xl flex-col items-center gap-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between text-xs text-white/75">
              <span className="font-mono">
                {activeIndex + 1} / {images.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="关闭图集预览"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center">
              {images.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex - 1 + images.length) % images.length)}
                  aria-label="上一张图片"
                  className="mr-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              ) : null}

              <img
                src={activeImage.url}
                alt={activeImage.altText || `${projectTitle} 展示图`}
                className="max-h-[75vh] w-auto max-w-full rounded-2xl border border-white/15 object-contain shadow-2xl"
              />

              {images.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex + 1) % images.length)}
                  aria-label="下一张图片"
                  className="ml-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              ) : null}
            </div>

            {activeImage.altText ? (
              <p className="max-w-2xl text-center text-sm text-white/80">{activeImage.altText}</p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
