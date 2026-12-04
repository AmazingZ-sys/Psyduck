import { Fragment, type ReactNode } from "react";
import { inspectBody } from "@psyduck/contracts";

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

function renderMarks(text: string, marks?: DocNode["marks"]): ReactNode {
  if (!marks || marks.length === 0) return text;
  return marks.reduce<ReactNode>((acc, mark, index) => {
    const key = `${mark.type}-${index}`;
    switch (mark.type) {
      case "bold":
        return <strong key={key}>{acc}</strong>;
      case "italic":
        return <em key={key}>{acc}</em>;
      case "underline":
        return <u key={key}>{acc}</u>;
      case "strike":
        return <s key={key}>{acc}</s>;
      case "code":
        return (
          <code key={key} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.875em]">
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
            className="text-primary underline underline-offset-4 hover:opacity-85"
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

export function TipTapRenderer({
  body,
  mediaUrlMode = "admin",
}: {
  body: Record<string, unknown> | null;
  mediaUrlMode?: "admin" | "public";
}) {
  if (!body) {
    return <p className="text-sm text-muted-foreground">暂无正文内容。</p>;
  }

  const inspected = inspectBody(body);
  if (!inspected) {
    return <p className="text-sm text-red-300">正文内容未通过受控富文本校验。</p>;
  }

  let headingIndex = 0;

  function renderNode(node: DocNode, key: string): ReactNode {
    const children = (node.content ?? []).map((child, idx) => renderNode(child, `${key}-${idx}`));

    switch (node.type) {
      case "doc":
        return <div className="space-y-4 leading-7 text-foreground/95">{children}</div>;
      case "paragraph":
        return <p key={key}>{children.length > 0 ? children : <br />}</p>;
      case "heading": {
        const level = Number(node.attrs?.level ?? 2);
        const headingMeta = inspected?.headings[headingIndex++];
        const id = headingMeta?.id;
        if (level === 2) {
          return (
            <h2
              key={key}
              id={id}
              className="mt-8 scroll-mt-20 text-2xl font-semibold tracking-tight"
            >
              {children}
            </h2>
          );
        }
        if (level === 3) {
          return (
            <h3 key={key} id={id} className="mt-6 scroll-mt-20 text-xl font-semibold">
              {children}
            </h3>
          );
        }
        if (level === 4) {
          return (
            <h4 key={key} id={id} className="mt-5 scroll-mt-20 text-lg font-semibold">
              {children}
            </h4>
          );
        }
        return (
          <h5 key={key} id={id} className="mt-4 scroll-mt-20 text-base font-semibold">
            {children}
          </h5>
        );
      }
      case "text":
        return <Fragment key={key}>{renderMarks(node.text ?? "", node.marks)}</Fragment>;
      case "hardBreak":
        return <br key={key} />;
      case "horizontalRule":
        return <hr key={key} className="my-6 border-border" />;
      case "bulletList":
        return (
          <ul key={key} className="list-disc space-y-1.5 pl-6">
            {children}
          </ul>
        );
      case "orderedList":
        return (
          <ol
            key={key}
            start={typeof node.attrs?.start === "number" ? node.attrs.start : undefined}
            className="list-decimal space-y-1.5 pl-6"
          >
            {children}
          </ol>
        );
      case "listItem":
        return <li key={key}>{children}</li>;
      case "blockquote":
        return (
          <blockquote
            key={key}
            className="border-l-2 border-primary/70 bg-muted/30 py-2 pr-4 pl-4 text-muted-foreground italic"
          >
            {children}
          </blockquote>
        );
      case "codeBlock": {
        const language = typeof node.attrs?.language === "string" ? node.attrs.language : "";
        return (
          <div key={key} className="overflow-hidden rounded-lg border border-border bg-[#0b0f15]">
            {language ? (
              <div className="border-b border-border/70 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                {language}
              </div>
            ) : null}
            <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-foreground">
              <code>{children}</code>
            </pre>
          </div>
        );
      }
      case "image": {
        const mediaId = typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId : "";
        const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
        if (!mediaId) return null;
        const src =
          mediaUrlMode === "public"
            ? `/api/v1/public/media/${mediaId}/display`
            : `/api/v1/admin/media/${mediaId}/file?variant=display`;
        return (
          <figure key={key} className="my-6 space-y-2">
            <img
              src={src}
              alt={alt}
              className="max-h-[32rem] w-full rounded-lg border border-border bg-muted/30 object-contain"
            />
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
