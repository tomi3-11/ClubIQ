import "server-only";
import { z } from "zod";
import type { RichDocument, RichNode } from "@/shared/contracts/rich-text";

const limits = { bytes: 262_144, nodes: 5000, depth: 12 };
const inline = ["text", "hardBreak"];
const blocks = ["paragraph", "heading", "bulletList", "orderedList", "blockquote", "codeBlock", "image"];
const attrs = z.strictObject({
  level: z.number().int().min(1).max(6), start: z.number().int().min(1).max(1000),
  language: z.string().regex(/^[a-z0-9+-]{1,30}$/i).nullable(), fileId: z.uuid(),
  alt: z.string().max(400), title: z.string().max(200),
}).partial();
const link = z.url({ protocol: /^https$/ }).max(1024).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
});
const mark = z.union([
  z.strictObject({ type: z.enum(["bold", "italic", "strike", "code"]) }),
  z.strictObject({ type: z.literal("link"), attrs: z.strictObject({ href: link }) }),
]);
const generic = z.strictObject({
  type: z.string(), attrs: attrs.optional(), content: z.array(z.unknown()).max(limits.nodes).optional(),
  text: z.string().min(1).max(65_536).refine((text) => !text.includes("\0")).optional(),
  marks: z.array(mark).max(5).optional(),
});
const allowed = new Map<string, { children?: string[]; attrs?: string[]; required?: string; min?: number }>([
  ["doc", { children: blocks }],
  ["paragraph", { children: inline }],
  ["heading", { children: inline, attrs: ["level"], required: "level", min: 1 }],
  ["blockquote", { children: blocks, min: 1 }],
  ["bulletList", { children: ["listItem"], min: 1 }],
  ["orderedList", { children: ["listItem"], attrs: ["start"], min: 1 }],
  ["listItem", { children: blocks, min: 1 }],
  ["codeBlock", { children: ["text"], attrs: ["language"] }],
  ["image", { attrs: ["fileId", "alt", "title"], required: "fileId" }],
  ["hardBreak", {}],
  ["text", {}],
]);

function validDocument(value: unknown): value is RichDocument {
  const pending = [{ node: value, parent: ["doc"], depth: 0, code: false }];
  let visited = 0;
  while (pending.length) {
    const { node, parent, depth, code } = pending.pop()!;
    if (++visited > limits.nodes || depth > limits.depth) return false;
    const result = generic.safeParse(node);
    if (!result.success) return false;
    const item = result.data;
    const rule = allowed.get(item.type);
    if (!rule || !parent.includes(item.type)) return false;
    if (item.attrs && (!rule.attrs || Object.keys(item.attrs).some((key) => !rule.attrs!.includes(key)))) return false;
    if (rule.required && (!item.attrs || !Object.hasOwn(item.attrs, rule.required))) return false;
    if ((item.type === "text") !== Boolean(item.text) || (item.marks && (item.type !== "text" || code))) return false;
    if (item.type === "doc" && !item.content) return false;
    if (rule.min && (item.content?.length ?? 0) < rule.min) return false;
    if (item.content) {
      if (!rule.children) return false;
      for (const child of item.content) pending.push({ node: child, parent: rule.children, depth: depth + 1, code: item.type === "codeBlock" });
    }
  }
  return Buffer.byteLength(JSON.stringify(value), "utf8") <= limits.bytes;
}

export const richDocument = z.custom<RichDocument>(validDocument, "Invalid rich text document.");

export function documentFiles(document: RichDocument) {
  const images = new Map<string, string | null>();
  const visit = (node: RichNode) => {
    if (node.type === "image" && node.attrs?.fileId && !images.has(node.attrs.fileId)) {
      images.set(node.attrs.fileId, node.attrs.alt ?? node.attrs.title ?? null);
    }
    node.content?.forEach(visit);
  };
  document.content.forEach(visit);
  return images;
}
