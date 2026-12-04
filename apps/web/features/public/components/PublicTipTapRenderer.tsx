import { Fragment, type ReactNode } from "react";
import { inspectBody } from "@psyduck/contracts";
import { HighlightedCode } from "./CodeSyntaxHighlighter";
import { CopyTextButton } from "./MotionPrimitives";

type DocNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
};

function isSafeHref(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  if (href.startsWith("https://") && URL.canParse(href)) {
    const parsed = new URL(href);
    return !parsed.username && !parsed.password;
  }
  return false;
}

function extractPlainText(node: DocNode): string {
  if (node.type === "text" && typeof node.text === "string") {
    return node.text;
  }
  if (!Array.isArray(node.content)) return "";
  return node.content.map(extractPlainText).join("");
}

function renderMarks(text: string, marks?: DocNode["marks"]): ReactNode {
  if (!marks || marks.length === 0) return text;
  return marks.reduce<ReactNode>((acc, mark, index) => {
    const key = `${mark.type}-${index}`;
    switch (mark.type) {
      case "bold":
        return (
          <strong key={key} className="font-semibold text-foreground">
            {acc}
          </strong>
        );
      case "italic":
        return <em key={key}>{acc}</em>;
      case "underline":
        return (
          <u key={key} className="underline-offset-4">
            {acc}
          </u>
        );
      case "strike":
        return <s key={key}>{acc}</s>;
      case "code":
        return (
          <code
            key={key}
            className="rounded-md border border-[var(--border-subtle)] bg-muted/80 px-1.5 py-0.5 font-mono text-[0.875em] text-foreground"
          >
            {acc}
          </code>
        );
      case "link": {
        const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
        if (!isSafeHref(href)) return acc;
        const isExternal = href.startsWith("https://");
        return (
          <a
            key={key}
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
          >
            {acc}
          </a>
        );
      }
      default:
        return acc;
    }
  }, text);
}

export function PublicTipTapRenderer({
  body,
  emptyFallback = "暂无详细正文内容。",
}: {
  body: Record<string, unknown> | null;
  emptyFallback?: string;
}) {
  if (!body) {
    return <p className="text-sm text-muted-foreground">{emptyFallback}</p>;
  }

  const inspected = inspectBody(body);
  if (!inspected) {
    return <p className="text-sm text-muted-foreground">正文格式未能通过安全渲染校验。</p>;
  }

  let headingIndex = 0;

  function renderNode(node: DocNode, key: string): ReactNode {
    const children = (node.content ?? []).map((child, idx) => renderNode(child, `${key}-${idx}`));

    switch (node.type) {
      case "doc":
        return <div className="editorial-prose space-y-5">{children}</div>;
      case "paragraph":
        return (
          <p key={key} className="leading-[1.82] text-foreground/90">
            {children.length > 0 ? children : <br />}
          </p>
        );
      case "heading": {
        const level = Number(node.attrs?.level ?? 2);
        const headingMeta = inspected?.headings[headingIndex++];
        const id = headingMeta?.id;
        if (level === 2) {
          return (
            <h2
              key={key}
              id={id}
              className="mt-12 scroll-mt-24 border-b border-[var(--border-subtle)] pb-3 text-2xl font-semibold tracking-tight text-foreground sm:text-[1.65rem]"
            >
              {children}
            </h2>
          );
        }
        if (level === 3) {
          return (
            <h3
              key={key}
              id={id}
              className="mt-9 scroll-mt-24 text-xl font-semibold tracking-tight text-foreground"
            >
              {children}
            </h3>
          );
        }
        if (level === 4) {
          return (
            <h4
              key={key}
              id={id}
              className="mt-7 scroll-mt-24 text-lg font-semibold text-foreground"
            >
              {children}
            </h4>
          );
        }
        return (
          <h5
            key={key}
            id={id}
            className="mt-6 scroll-mt-24 text-base font-semibold text-foreground"
          >
            {children}
          </h5>
        );
      }
      case "text":
        return <Fragment key={key}>{renderMarks(node.text ?? "", node.marks)}</Fragment>;
      case "hardBreak":
        return <br key={key} />;
      case "horizontalRule":
        return <hr key={key} className="my-10 border-[var(--border-subtle)]" />;
      case "bulletList":
        return (
          <ul
            key={key}
            className="list-disc space-y-2.5 pl-6 text-foreground/90 marker:text-primary"
          >
            {children}
          </ul>
        );
      case "orderedList":
        return (
          <ol
            key={key}
            start={typeof node.attrs?.start === "number" ? node.attrs.start : undefined}
            className="list-decimal space-y-2.5 pl-6 text-foreground/90 marker:font-mono marker:text-primary"
          >
            {children}
          </ol>
        );
      case "listItem":
        return (
          <li key={key} className="leading-[1.78]">
            {children}
          </li>
        );
      case "blockquote":
        return (
          <blockquote
            key={key}
            className="my-7 rounded-r-2xl border-l-2 border-primary bg-[var(--surface-subtle)] py-4 pl-5 pr-5 text-muted-foreground italic"
          >
            {children}
          </blockquote>
        );
      case "codeBlock": {
        const language = typeof node.attrs?.language === "string" ? node.attrs.language : "";
        const rawCode = extractPlainText(node);
        return (
          <div
            key={key}
            className="my-7 overflow-hidden rounded-2xl border border-white/10 bg-[var(--code-bg)] text-[var(--code-ink)] shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-white/10 bg-[var(--code-header)] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-1 font-mono text-[11px] tracking-wider text-white/60 uppercase">
                  {language || "plain text"}
                </span>
              </div>
              <CopyTextButton
                value={rawCode}
                label="复制代码"
                copiedLabel="已复制"
                className="border-white/15 bg-white/5 text-white/75 hover:border-white/30 hover:text-white"
              />
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 sm:p-5">
              <code>
                <HighlightedCode code={rawCode} language={language} />
              </code>
            </pre>
          </div>
        );
      }
      case "image": {
        const mediaId = typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId : "";
        const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
        if (!mediaId) return null;
        return (
          <figure key={key} className="my-8 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              <img
                src={`/api/v1/public/media/${mediaId}/display`}
                alt={alt || "文章配图"}
                loading="lazy"
                decoding="async"
                className="max-h-[36rem] w-full object-contain"
              />
            </div>
            {alt ? (
              <figcaption className="text-center text-xs text-muted-foreground">{alt}</figcaption>
            ) : null}
          </figure>
        );
      }
      default:
        return null;
    }
  }

  return <>{renderNode(body as DocNode, "root")}</>;
}
