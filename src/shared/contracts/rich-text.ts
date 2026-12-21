export type RichMark = { type: "bold" | "italic" | "strike" | "code" } | { type: "link"; attrs: { href: string } };
export type RichNode = {
  type: "text" | "hardBreak" | "paragraph" | "heading" | "bulletList" | "orderedList" |
    "listItem" | "blockquote" | "codeBlock" | "image";
  attrs?: { level?: number; start?: number; language?: string | null; fileId?: string; alt?: string; title?: string };
  text?: string;
  marks?: RichMark[];
  content?: RichNode[];
};
export type RichDocument = { type: "doc"; content: RichNode[] };
