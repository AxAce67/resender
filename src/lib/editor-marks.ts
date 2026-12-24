import { Mark, Node } from "@tiptap/react";
import { loadImage } from "./files";

export const textColors = [
  ["#c0392b", "赤"],
  ["#b3591c", "橙"],
  ["#2e7d4f", "緑"],
  ["#2f6fc4", "青"],
  ["#8450b5", "紫"],
  ["#767676", "灰"]
] as const;

function toHex(value: string) {
  const parts = value.match(/^rgb\((\d+), ?(\d+), ?(\d+)\)$/)?.slice(1);
  return (parts ? `#${parts.map((part) => Number(part).toString(16).padStart(2, "0")).join("")}` : value).toLowerCase();
}

export const TextColor = Mark.create({
  name: "textColor",
  addAttributes: () => ({ color: { default: null, parseHTML: (element) => toHex(element.style.color) } }),
  parseHTML: () => [
    {
      tag: "span[style]",
      getAttrs: (element) => (textColors.some(([color]) => color === toHex(element.style.color)) ? null : false)
    }
  ],
  renderHTML: ({ HTMLAttributes }) => ["span", { style: `color:${HTMLAttributes.color as string}` }, 0]
});

export const MailImage = Node.create({
  name: "mailImage",
  group: "inline",
  inline: true,
  draggable: true,
  addAttributes: () => ({
    fileId: { default: null, parseHTML: (element) => element.dataset.fileId ?? element.getAttribute("src")!.slice(4) },
    alt: { default: "" },
    width: { default: null }
  }),
  parseHTML: () => [{ tag: 'img[src^="cid:"], img[data-file-id]' }],
  // With cid: in src, the browser would try to load it as soon as it is shown. It is set only when building the HTML to save
  renderHTML: ({ HTMLAttributes: { fileId, alt, width } }) => [
    "img",
    { "data-file-id": fileId as string, alt: alt as string, width: width as string }
  ],
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("img");
      dom.alt = node.attrs.alt as string;
      if (node.attrs.width) dom.width = Number(node.attrs.width);
      loadImage(node.attrs.fileId as string).then(
        (url) => (dom.src = url),
        () => (dom.alt = "画像を表示できませんでした")
      );
      return { dom };
    };
  }
});
