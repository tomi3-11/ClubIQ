import { Fragment, type ReactNode } from "react";
import type { RichDocument, RichNode } from "@/shared/contracts/rich-text";

export type DocumentFile = { id: string; name: string; alt: string | null; mimeType: string };

export function fileDownload(id: string) {
  return `/api/v1/files/${encodeURIComponent(id)}/download`;
}

function renderNode(node: RichNode, files: ReadonlyMap<string, DocumentFile>): ReactNode {
  if (node.type === "text") {
    let text: ReactNode = node.text;
    for (const mark of node.marks ?? []) {
      if (mark.type === "bold") text = <strong>{text}</strong>;
      if (mark.type === "italic") text = <em>{text}</em>;
      if (mark.type === "strike") text = <s>{text}</s>;
      if (mark.type === "code") text = <code className="rounded bg-sage px-1">{text}</code>;
    }
    const link = node.marks?.find((mark) => mark.type === "link");
    return link && /^https:\/\//i.test(link.attrs.href)
      ? <a href={link.attrs.href} rel="external noreferrer" className="underline">{text}</a>
      : text;
  }
  const children = node.content?.map((child, index) => <Fragment key={index}>{renderNode(child, files)}</Fragment>);
  switch (node.type) {
    case "paragraph": return <p>{children}</p>;
    case "hardBreak": return <br />;
    case "heading": {
      const headings = ["h2", "h3", "h4", "h5", "h6", "h6"] as const;
      const Heading = headings[(node.attrs?.level ?? 1) - 1] ?? "h2";
      return <Heading className="mt-3">{children}</Heading>;
    }
    case "bulletList": return <ul className="list-disc pl-6">{children}</ul>;
    case "orderedList": return <ol className="list-decimal pl-6" start={node.attrs?.start}>{children}</ol>;
    case "listItem": return <li>{children}</li>;
    case "blockquote": return <blockquote className="border-l-4 border-border pl-4">{children}</blockquote>;
    case "codeBlock": return <pre className="overflow-x-auto rounded-lg bg-sage p-4"><code>{children}</code></pre>;
    case "image": {
      const file = node.attrs?.fileId ? files.get(node.attrs.fileId) : undefined;
      if (!file?.mimeType.startsWith("image/")) return null;
      return (
        <figure className="m-0 grid gap-2">
          {/* Authenticated downloads use the browser session directly. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileDownload(file.id)} alt={node.attrs?.alt ?? file.alt ?? node.attrs?.title ?? file.name}
            loading="lazy" className="max-w-full rounded-lg" />
          {node.attrs?.title && <figcaption className="text-sm text-muted">{node.attrs.title}</figcaption>}
        </figure>
      );
    }
  }
}

export function RichDocumentView({ document, files = [] }: { document: RichDocument; files?: DocumentFile[] }) {
  const available = new Map(files.map((file) => [file.id, file]));
  return (
    <div className="grid min-w-0 gap-4 break-words">
      {document.content.map((node, index) => <Fragment key={index}>{renderNode(node, available)}</Fragment>)}
    </div>
  );
}
