import type { JSONContent } from "@tiptap/react";
import { t } from "./i18n";

export const textToDoc = (text: string): JSONContent => ({
  type: "doc",
  content: text
    .split(/\r\n?|\n/)
    .map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" }))
});

const linkOf = (node?: JSONContent) =>
  node?.marks?.find(({ type }) => type === "link")?.attrs?.href as string | undefined;

function inlineText(nodes: JSONContent[] = []) {
  let label = "";
  return nodes
    .map((node, index) => {
      if (node.type === "hardBreak") return "\n";
      if (node.type === "mailImage") return t.richText.image;
      const text = node.text ?? "";
      const href = linkOf(node);
      if (!href) return text;
      label += text;
      if (linkOf(nodes[index + 1]) === href) return text;
      const isShown = [href, href.replace(/^(mailto:|https?:\/\/)/, "")].includes(label);
      label = "";
      return isShown ? text : `${text} (${href})`;
    })
    .join("");
}

function toLines(node: JSONContent): string[] {
  const children = node.content ?? [];
  if (node.type === "paragraph") return inlineText(children).split("\n");
  if (node.type === "bulletList" || node.type === "orderedList") {
    const start = Number(node.attrs?.start ?? 1);
    return children.flatMap((item, index) => {
      const mark = node.type === "bulletList" ? "- " : `${start + index}. `;
      return toLines(item).map((line, row) => (row ? " ".repeat(mark.length) : mark) + line);
    });
  }
  const lines = children.flatMap(toLines);
  return node.type === "blockquote" ? lines.map((line) => `> ${line}`) : lines;
}

export const docToText = (doc: JSONContent) => toLines(doc).join("\n");

export const isRichDoc = (doc: JSONContent) =>
  /"type":"(?:bulletList|orderedList|blockquote|mailImage)"|"marks":/.test(JSON.stringify(doc));

export const cleanHtml = (html: string) => html.replace(/<br\s*\/?><\/p>/g, "</p>");

const styles: Record<string, string> = {
  p: "margin:0",
  "ul, ol": "margin:0;padding-left:24px",
  img: "max-width:100%;height:auto",
  blockquote: "margin:0;padding-left:12px;border-left:3px solid #c8c8cc"
};

export function toEmailHtml(html: string) {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const [selector, style] of Object.entries(styles)) {
    body.querySelectorAll(selector).forEach((node) => node.setAttribute("style", style));
  }
  body.querySelectorAll("p").forEach((node) => {
    if (!node.childNodes.length) node.append(node.ownerDocument.createElement("br"));
  });
  return `<div style="font-family:Helvetica,Arial,'Hiragino Sans','Noto Sans JP',sans-serif;font-size:14px;line-height:1.7;white-space:pre-wrap">${body.innerHTML}</div>`;
}

export function normalizeLink(input: string) {
  const value = input.trim();
  if (!value || /\s/.test(value)) return null;
  const hasScheme = /^(https?:\/\/|mailto:|tel:)/i.test(value);
  if (!hasScheme && /^[a-z][a-z\d+.-]*:(?!\d)/i.test(value)) return null;
  const href = hasScheme ? value : /^[^/@]+@[^/@]+$/.test(value) ? `mailto:${value}` : `https://${value}`;
  return URL.canParse(href) ? href : null;
}
