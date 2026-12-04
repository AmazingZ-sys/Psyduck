"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Code,
  Code2,
  Heading2,
  Heading3,
  Heading4,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@psyduck/ui/components/button";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { MediaPickerDialog } from "./MediaPickerDialog";

const MediaImageNode = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      mediaId: {
        default: null,
      },
      alt: {
        default: "",
      },
      title: {
        default: "",
      },
    };
  },

  parseHTML() {
    return [{ tag: "img[data-media-id]" }];
  },

  renderHTML({ HTMLAttributes }) {
    const mediaId = String(HTMLAttributes.mediaId ?? "");
    return [
      "figure",
      { class: "my-4 rounded-md border border-border bg-muted/40 p-2" },
      [
        "img",
        mergeAttributes({
          "data-media-id": mediaId,
          src: mediaId ? `/api/v1/admin/media/${mediaId}/file?variant=display` : "",
          alt: String(HTMLAttributes.alt ?? ""),
          title: String(HTMLAttributes.title ?? ""),
          class: "max-h-80 w-auto rounded object-contain",
        }),
      ],
    ];
  },
});

const ALLOWED_NODE_TYPES = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "bulletList",
  "orderedList",
  "listItem",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
  "image",
]);

const ALLOWED_SIMPLE_MARKS = new Set(["bold", "italic", "strike", "code", "underline"]);

type RawNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: RawNode[];
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  text?: string;
};

/**
 * Strips extra TipTap runtime attributes so emitted JSON strictly matches
 * @psyduck/contracts inspectBody() schema.
 */
export function normalizeTipTapDocument(
  raw: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!raw || raw.type !== "doc") return null;

  function cleanNode(node: RawNode, inCodeBlock = false): Record<string, unknown> | null {
    if (!node.type || !ALLOWED_NODE_TYPES.has(node.type)) return null;

    if (node.type === "text") {
      if (typeof node.text !== "string" || node.text.length === 0) return null;
      const out: Record<string, unknown> = { type: "text", text: node.text };
      if (!inCodeBlock && Array.isArray(node.marks) && node.marks.length > 0) {
        const cleanedMarks: Array<Record<string, unknown>> = [];
        for (const mark of node.marks) {
          if (mark.type && ALLOWED_SIMPLE_MARKS.has(mark.type)) {
            cleanedMarks.push({ type: mark.type });
          } else if (
            mark.type === "link" &&
            typeof mark.attrs?.href === "string" &&
            mark.attrs.href.trim()
          ) {
            cleanedMarks.push({
              type: "link",
              attrs: { href: mark.attrs.href.trim() },
            });
          }
        }
        if (cleanedMarks.length > 0) {
          out.marks = cleanedMarks.slice(0, 6);
        }
      }
      return out;
    }

    const out: Record<string, unknown> = { type: node.type };

    if (node.type === "heading") {
      const rawLevel = Number(node.attrs?.level ?? 2);
      out.attrs = { level: Math.min(6, Math.max(2, Number.isFinite(rawLevel) ? rawLevel : 2)) };
    } else if (node.type === "orderedList") {
      const start = Number(node.attrs?.start);
      if (Number.isInteger(start) && start >= 1 && start <= 9_999) {
        out.attrs = { start };
      }
    } else if (node.type === "codeBlock") {
      const lang = typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
      if (lang && /^[a-zA-Z0-9_+-]{1,40}$/.test(lang)) {
        out.attrs = { language: lang };
      }
    } else if (node.type === "image") {
      const mediaId = typeof node.attrs?.mediaId === "string" ? node.attrs.mediaId : "";
      if (!mediaId) return null;
      const attrs: Record<string, unknown> = { mediaId };
      if (typeof node.attrs?.alt === "string" && node.attrs.alt.trim()) {
        attrs.alt = node.attrs.alt.trim().slice(0, 240);
      }
      if (typeof node.attrs?.title === "string" && node.attrs.title.trim()) {
        attrs.title = node.attrs.title.trim().slice(0, 160);
      }
      out.attrs = attrs;
    }

    if (Array.isArray(node.content)) {
      const children = node.content
        .map((child) => cleanNode(child, node.type === "codeBlock"))
        .filter((child): child is Record<string, unknown> => child !== null);
      if (children.length > 0) {
        out.content = children;
      }
    }

    return out;
  }

  const cleaned = cleanNode(raw as RawNode);
  if (!cleaned) return null;
  const content = cleaned.content as Record<string, unknown>[] | undefined;
  if (!content || content.length === 0) {
    return null;
  }
  return cleaned;
}

export function TipTapEditor({
  value,
  onChange,
  disabled,
}: {
  value: Record<string, unknown> | null;
  onChange: (next: Record<string, unknown> | null) => void;
  disabled?: boolean;
}) {
  const [mediaOpen, setMediaOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4, 5, 6] },
        link: {
          openOnClick: false,
          autolink: false,
          HTMLAttributes: { class: "text-primary underline underline-offset-4" },
        },
      }),
      MediaImageNode,
    ],
    content: value ?? { type: "doc", content: [{ type: "paragraph" }] },
    editorProps: {
      attributes: {
        class:
          "prose prose-invert min-h-72 max-w-none px-4 py-3 text-sm leading-relaxed focus:outline-none [&_h2]:mt-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:mt-3 [&_h4]:text-base [&_h4]:font-semibold [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/60 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-background [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono",
      },
    },
    onUpdate({ editor: currentEditor }) {
      const json = currentEditor.getJSON() as Record<string, unknown>;
      onChange(normalizeTipTapDocument(json));
    },
  });

  // Sync external document reloads (e.g. switching records) without clobbering active typing
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  function openLinkDialog() {
    if (!editor) return;
    const currentHref = String(editor.getAttributes("link").href ?? "");
    setLinkHref(currentHref);
    setLinkError(null);
    setLinkOpen(true);
  }

  function applyLink() {
    if (!editor) return;
    const trimmed = linkHref.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const validSitePath = trimmed.startsWith("/") && !trimmed.startsWith("//");
    const validHttps = trimmed.startsWith("https://") && URL.canParse(trimmed);
    if (!validSitePath && !validHttps) {
      setLinkError("仅允许 https:// 外链或站内相对路径（以 / 开头）。");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
    setLinkOpen(false);
  }

  if (!editor) {
    return (
      <div className="min-h-72 rounded-md border border-input bg-background p-4 text-xs text-muted-foreground">
        正在初始化 TipTap 富文本编辑器…
      </div>
    );
  }

  const toolbarButtons = [
    {
      label: "标题 2",
      icon: Heading2,
      active: editor.isActive("heading", { level: 2 }),
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "标题 3",
      icon: Heading3,
      active: editor.isActive("heading", { level: 3 }),
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "标题 4",
      icon: Heading4,
      active: editor.isActive("heading", { level: 4 }),
      action: () => editor.chain().focus().toggleHeading({ level: 4 }).run(),
    },
    {
      label: "加粗",
      icon: Bold,
      active: editor.isActive("bold"),
      action: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "斜体",
      icon: Italic,
      active: editor.isActive("italic"),
      action: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "下划线",
      icon: Underline,
      active: editor.isActive("underline"),
      action: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: "删除线",
      icon: Strikethrough,
      active: editor.isActive("strike"),
      action: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: "行内代码",
      icon: Code,
      active: editor.isActive("code"),
      action: () => editor.chain().focus().toggleCode().run(),
    },
    {
      label: "无序列表",
      icon: List,
      active: editor.isActive("bulletList"),
      action: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "有序列表",
      icon: ListOrdered,
      active: editor.isActive("orderedList"),
      action: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "引用",
      icon: Quote,
      active: editor.isActive("blockquote"),
      action: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "代码块",
      icon: Code2,
      active: editor.isActive("codeBlock"),
      action: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "分割线",
      icon: Minus,
      active: false,
      action: () => editor.chain().focus().setHorizontalRule().run(),
    },
  ];

  return (
    <div className="overflow-hidden rounded-md border border-input bg-background">
      <div
        role="toolbar"
        aria-label="富文本格式工具栏"
        className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/60 px-2.5 py-2"
      >
        {toolbarButtons.map((btn) => {
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              type="button"
              title={btn.label}
              aria-label={btn.label}
              aria-pressed={btn.active}
              disabled={disabled}
              onClick={btn.action}
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border text-xs transition-colors ${
                btn.active
                  ? "border-primary/60 bg-primary/20 text-primary"
                  : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        <span className="mx-1 h-5 w-px bg-border" />

        <button
          type="button"
          title="插入/编辑链接"
          aria-label="插入链接"
          disabled={disabled}
          onClick={openLinkDialog}
          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border text-xs ${
            editor.isActive("link")
              ? "border-primary/60 bg-primary/20 text-primary"
              : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          <LinkIcon className="h-4 w-4" />
        </button>

        {editor.isActive("link") ? (
          <button
            type="button"
            title="移除链接"
            aria-label="移除链接"
            disabled={disabled}
            onClick={() => editor.chain().focus().unsetLink().run()}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Unlink className="h-4 w-4" />
          </button>
        ) : null}

        <button
          type="button"
          title="从媒体库插入图片"
          aria-label="插入图片"
          disabled={disabled}
          onClick={() => setMediaOpen(true)}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ImageIcon className="h-4 w-4" />
          <span>插图</span>
        </button>

        <span className="mx-1 h-5 w-px bg-border" />

        <button
          type="button"
          title="撤销"
          aria-label="撤销"
          disabled={disabled || !editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="重做"
          aria-label="重做"
          disabled={disabled || !editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>

      <EditorContent editor={editor} />

      <MediaPickerDialog
        open={mediaOpen}
        onOpenChange={setMediaOpen}
        kind="image"
        title="插入正文图片"
        onSelect={(asset) => {
          editor
            .chain()
            .focus()
            .insertContent({
              type: "image",
              attrs: {
                mediaId: asset.id,
                alt: asset.altText ?? "",
                title: asset.altText ?? "",
              },
            })
            .run();
        }}
      />

      <Dialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        title="设置安全链接"
        description="仅支持 HTTPS 绝对地址或以 / 开头的站内相对路径。"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setLinkOpen(false)}>
              取消
            </Button>
            <Button size="sm" onClick={applyLink}>
              应用链接
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          <Label htmlFor="tiptap-link-url">链接地址</Label>
          <Input
            id="tiptap-link-url"
            value={linkHref}
            onChange={(event) => {
              setLinkHref(event.target.value);
              setLinkError(null);
            }}
            placeholder="https://example.com 或 /projects/demo"
          />
          {linkError ? <p className="text-xs text-red-300">{linkError}</p> : null}
        </div>
      </Dialog>
    </div>
  );
}
