import type { JSONContent } from "@tiptap/core";
import type { RichDocument, RichMark, RichNode } from "@/shared/contracts/rich-text";

export function safeReportLink(value: string) {
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password && value.length <= 1024;
}

function marksFor(node: JSONContent) {
  const marks: RichMark[] = [];
  for (const mark of node.marks ?? []) {
    if (mark.type === "bold" || mark.type === "italic" || mark.type === "strike" || mark.type === "code") {
      marks.push({ type: mark.type });
    } else if (mark.type === "link" && typeof mark.attrs?.href === "string" && safeReportLink(mark.attrs.href)) {
      marks.push({ type: "link", attrs: { href: mark.attrs.href } });
    }
  }
  return marks;
}

function normalize(node: JSONContent): RichNode[] {
  const content = node.content?.flatMap(normalize);
  switch (node.type) {
    case "text": {
      if (!node.text) return [];
      const marks = marksFor(node);
      return [{ type: "text", text: node.text, ...(marks.length ? { marks } : {}) }];
    }
    case "hardBreak": return [{ type: "hardBreak" }];
    case "heading":
      return content?.length ? [{ type: "heading", attrs: { level: node.attrs?.level ?? 2 }, content }] : [{ type: "paragraph" }];
    case "orderedList":
      return [{ type: "orderedList", attrs: { start: node.attrs?.start ?? 1 }, content }];
    case "codeBlock":
      return [{ type: "codeBlock", attrs: { language: node.attrs?.language ?? null }, content }];
    case "image": {
      const { fileId, alt, title } = node.attrs ?? {};
      return typeof fileId === "string" ? [{
        type: "image", attrs: { fileId, ...(typeof alt === "string" ? { alt } : {}), ...(typeof title === "string" ? { title } : {}) },
      }] : [];
    }
    case "paragraph": case "bulletList": case "listItem": case "blockquote":
      return [{ type: node.type, ...(content?.length ? { content } : {}) }];
    default: return content ?? [];
  }
}

export function reportDocument(json: JSONContent): RichDocument {
  const content = json.content?.flatMap(normalize) ?? [];
  const blank = content.length === 1 && content[0].type === "paragraph" && !content[0].content?.length;
  return { type: "doc", content: blank ? [] : content };
}

export function reportImageIds(document: RichDocument) {
  const ids = new Set<string>();
  const pending = [...document.content];
  while (pending.length) {
    const node = pending.pop()!;
    if (node.type === "image" && node.attrs?.fileId) ids.add(node.attrs.fileId);
    if (node.content) for (const child of node.content) pending.push(child);
  }
  return [...ids];
}

export function reportHasContent(document: RichDocument): boolean {
  const meaningful = (node: RichNode): boolean =>
    !!(node.text?.trim() || (node.type === "image" && node.attrs?.fileId) || node.content?.some(meaningful));
  return document.content.some(meaningful);
}
