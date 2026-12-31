import { DOMSerializer, Fragment, Slice } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { MailImage, TextColor } from "./editor-marks";
import { imageTypes } from "./files";
import { cleanHtml, docToText, isRichDoc, textToDoc } from "./rich-text";
import { t } from "./i18n";

export type Body = { body: string; bodyHtml: string };

const extensions = [
  TextColor,
  MailImage,
  StarterKit.configure({
    heading: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    trailingNode: false,
    link: {
      autolink: false,
      openOnClick: false,
      defaultProtocol: "https",
      HTMLAttributes: { target: "_blank", rel: null }
    }
  })
];

const imagesIn = (data: DataTransfer | null) =>
  Array.from(data?.files ?? []).filter(({ type }) => imageTypes.includes(type));

function toHtml({ schema, state }: Editor) {
  const document = window.document.implementation.createHTMLDocument();
  const root = document.createElement("div");
  DOMSerializer.fromSchema(schema).serializeFragment(state.doc.content, { document }, root);
  root.querySelectorAll<HTMLElement>("img[data-file-id]").forEach((image) => {
    image.setAttribute("src", `cid:${image.dataset.fileId}`);
    image.removeAttribute("data-file-id");
  });
  return root.innerHTML;
}

export function useBodyEditor(
  initial: Body,
  autoFocus: boolean,
  onChange: (body: Body) => void,
  onImages?: (files: File[]) => void
) {
  function takeImages(event: Event, data: DataTransfer | null) {
    const files = imagesIn(data);
    // Spreadsheets also put a picture of the cells on the clipboard. Prefer the text
    if (!onImages || !files.length || data?.types.includes("text/html")) return false;
    event.preventDefault();
    onImages(files);
    return true;
  }
  return useEditor({
    extensions,
    content: initial.bodyHtml ? cleanHtml(initial.bodyHtml) : textToDoc(initial.body),
    parseOptions: { preserveWhitespace: "full" },
    autofocus: autoFocus && "start",
    enableInputRules: false,
    enablePasteRules: false,
    coreExtensionOptions: { clipboardTextSerializer: { blockSeparator: "\n" } },
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": t.editor.body, class: "mail-editor" },
      // ⌘Enter sends the email. Without stopping it here, it would also insert a line break
      handleKeyDown: (_view, event) => event.key === "Enter" && (event.metaKey || event.ctrlKey),
      handlePaste: (_view, event) => takeImages(event, event.clipboardData),
      handleDrop: (view, event, _slice, isMoved) => {
        if (isMoved || !imagesIn(event.dataTransfer).length) return false;
        const place = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (place) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(place.pos))));
        return takeImages(event, event.dataTransfer);
      },
      // Blank lines are dropped by default, so make each line a paragraph
      clipboardTextParser: (text, _context, _plain, view) =>
        new Slice(Fragment.from(textToDoc(text).content!.map((node) => view.state.schema.nodeFromJSON(node))), 1, 1)
    },
    onUpdate: ({ editor }) => {
      const doc = editor.getJSON();
      onChange({ body: docToText(doc), bodyHtml: isRichDoc(doc) ? toHtml(editor) : "" });
    }
  });
}

export async function insertImage(editor: Editor, file: File, fileId: string) {
  const width = await createImageBitmap(file).then(
    (image) => Math.min(image.width, 600),
    () => null
  );
  editor
    .chain()
    .focus()
    .insertContent({ type: "mailImage", attrs: { fileId, alt: file.name, width } })
    .run();
}

export function insertBody(editor: Editor, { body, bodyHtml }: Body) {
  editor
    .chain()
    .focus()
    .insertContent(bodyHtml ? cleanHtml(bodyHtml) : textToDoc(body).content!, {
      parseOptions: { preserveWhitespace: "full" }
    })
    .run();
}

export function replaceSignature(editor: Editor, before: string, after: string) {
  if (before === after) return;
  const blocks: Array<{ text: string | null; from: number; to: number }> = [];
  editor.state.doc.forEach((node, offset) =>
    blocks.push({
      text: node.type.name === "paragraph" ? node.textContent : null,
      from: offset,
      to: offset + node.nodeSize
    })
  );
  const added = after ? textToDoc(after).content! : [];
  if (before) {
    const lines = before.split("\n");
    const start = blocks.findIndex((_, index) => lines.every((line, row) => blocks[index + row]?.text === line));
    if (start < 0) return;
    const range = { from: blocks[start].from, to: blocks[start + lines.length - 1].to };
    if (added.length) editor.commands.insertContentAt(range, added, { updateSelection: false });
    else editor.commands.deleteRange(range);
    return;
  }
  const quote = blocks.findIndex(({ text }) => text?.startsWith(t.editor.quoteStart));
  const position = quote > 0 ? blocks[quote - 1].from : editor.state.doc.content.size;
  editor.commands.insertContentAt(position, [{ type: "paragraph" }, ...added], { updateSelection: false });
}
