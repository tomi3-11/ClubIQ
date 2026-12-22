import { Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import type { DOMOutputSpec } from "@tiptap/pm/model";
import { fileDownload } from "@/components/ui/rich-document";
import { safeReportLink } from "./report-document";

const ReportImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { fileId: { default: null, rendered: false }, alt: { default: "", rendered: false }, title: { default: null, rendered: false } };
  },
  renderHTML({ node }): DOMOutputSpec {
    const { fileId, alt, title } = node.attrs;
    if (typeof fileId !== "string" || !/^[a-f0-9-]{36}$/i.test(fileId)) return ["p", {}, "Image unavailable"];
    const image: DOMOutputSpec = ["img", { src: fileDownload(fileId), alt: alt ?? "", loading: "lazy" }];
    return typeof title === "string" && title ? ["figure", {}, image, ["figcaption", {}, title]] : ["figure", {}, image];
  },
});

export const textExtensions = [
  StarterKit.configure({
    underline: false, horizontalRule: false, trailingNode: false,
    link: { autolink: false, linkOnPaste: false, openOnClick: false, isAllowedUri: safeReportLink, defaultProtocol: "https" },
  }),
];

export const reportExtensions = [...textExtensions, ReportImage];
