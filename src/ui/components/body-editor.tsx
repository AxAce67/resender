import { useEffect, useState, type KeyboardEvent } from "react";
import { type Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { EditorContent, useEditorState, type Editor } from "@tiptap/react";
import {
  Baseline,
  Bold,
  Ellipsis,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  RemoveFormatting,
  TextQuote,
  Underline
} from "lucide-react";
import { textColors } from "../../lib/editor-marks";
import { imageTypes } from "../../lib/files";
import { normalizeLink } from "../../lib/rich-text";
import { t } from "../../lib/i18n";

// In any language, because the draft may have been written before the language was changed
const quoteStart = /^---- .+ ----$/;

function findQuote(doc: Node) {
  let position: number | null = null;
  doc.forEach((node, offset) => {
    if (position === null && offset > 0 && quoteStart.test(node.textContent)) position = offset;
  });
  return position;
}

const quoteFold = new PluginKey<boolean>("quoteFold");

/** Hides the quoted message without removing it from the email */
const createQuoteFold = () =>
  new Plugin<boolean>({
    key: quoteFold,
    state: {
      init: () => true,
      apply(transaction, isFolded) {
        const chosen: boolean | undefined = transaction.getMeta(quoteFold);
        if (chosen !== undefined) return chosen;
        // Never let anyone type where they can't see it
        const position = isFolded ? findQuote(transaction.doc) : null;
        return isFolded && (position === null || transaction.selection.from <= position);
      }
    },
    props: {
      decorations(state) {
        const position = quoteFold.getState(state) ? findQuote(state.doc) : null;
        if (position === null) return null;
        const hidden: Decoration[] = [];
        state.doc.forEach((node, offset) => {
          if (offset < position) return;
          hidden.push(Decoration.node(offset, offset + node.nodeSize, { class: "hidden" }));
        });
        return DecorationSet.create(state.doc, hidden);
      }
    }
  });

type BodyEditorProps = { editor: Editor; isCompact?: boolean; foldsQuote?: boolean };

export function BodyEditor({ editor, isCompact = false, foldsQuote = false }: BodyEditorProps) {
  useEffect(() => {
    if (!foldsQuote) return;
    editor.registerPlugin(createQuoteFold());
    return () => void editor.unregisterPlugin(quoteFold);
  }, [editor, foldsQuote]);
  const isFolded = useEditorState({
    editor,
    selector: ({ editor }) => Boolean(quoteFold.getState(editor.state)) && findQuote(editor.state.doc) !== null
  });

  return (
    <>
      <EditorContent editor={editor} className={`flex w-full flex-1 flex-col ${isCompact ? "min-h-32" : "min-h-60"}`} />
      {isFolded && (
        <button
          type="button"
          onClick={() => editor.view.dispatch(editor.state.tr.setMeta(quoteFold, false))}
          className="mb-4 flex items-center gap-2 self-start rounded-md bg-hover px-2.5 py-1.5 text-left text-xs text-muted hover:text-ink"
        >
          <Ellipsis size={16} aria-hidden className="shrink-0" />
          {t.editor.showQuote}
        </button>
      )}
    </>
  );
}

const tools = [
  {
    name: "bold",
    label: t.editor.bold,
    icon: Bold,
    run: (editor: Editor) => editor.chain().focus().toggleBold().run()
  },
  {
    name: "italic",
    label: t.editor.italic,
    icon: Italic,
    run: (editor: Editor) => editor.chain().focus().toggleItalic().run()
  },
  {
    name: "underline",
    label: t.editor.underline,
    icon: Underline,
    run: (editor: Editor) => editor.chain().focus().toggleUnderline().run()
  },
  {
    name: "bulletList",
    label: t.editor.bulletList,
    icon: List,
    run: (editor: Editor) => editor.chain().focus().toggleBulletList().run()
  },
  {
    name: "orderedList",
    label: t.editor.numberedList,
    icon: ListOrdered,
    run: (editor: Editor) => editor.chain().focus().toggleOrderedList().run()
  },
  {
    name: "blockquote",
    label: t.editor.quote,
    icon: TextQuote,
    run: (editor: Editor) => editor.chain().focus().toggleBlockquote().run()
  }
];

export function EditorToolbar({ editor, onImages }: { editor: Editor; onImages?: (files: File[]) => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [isInvalid, setIsInvalid] = useState(false);
  const [isColoring, setIsColoring] = useState(false);
  const active = useEditorState({
    editor,
    selector: ({ editor }) =>
      Object.fromEntries([...tools.map(({ name }) => name), "link"].map((name) => [name, editor.isActive(name)]))
  });
  const color = useEditorState({
    editor,
    selector: ({ editor }) => editor.getAttributes("textColor").color as string | undefined
  });

  function setColor(next: string | null) {
    const chain = editor.chain().focus();
    if (next) chain.setMark("textColor", { color: next }).run();
    else chain.unsetMark("textColor").run();
    setIsColoring(false);
  }

  function applyLink() {
    const href = normalizeLink(link ?? "");
    if (!href) return setIsInvalid(true);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive("link")) {
      chain.insertContent({ type: "text", text: link!.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    } else chain.extendMarkRange("link").setLink({ href }).run();
    setLink(null);
  }

  function onLinkKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
    if (event.key === "Enter") applyLink();
    else if (event.key === "Escape") {
      setLink(null);
      editor.commands.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }

  const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault();
  const toolClass = "icon-btn max-sm:h-9 max-sm:w-auto max-sm:flex-1 aria-pressed:bg-selected aria-pressed:text-ink";

  return (
    <div className="mb-2">
      <div role="toolbar" aria-label={t.editor.toolbar} className="-ml-2 flex items-center">
        {tools.map(({ name, label, icon: Icon, run }) => (
          <button
            key={name}
            type="button"
            onMouseDown={keepSelection}
            onClick={() => run(editor)}
            aria-label={label}
            aria-pressed={active[name]}
            title={label}
            className={toolClass}
          >
            <Icon size={17} />
          </button>
        ))}
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            setLink(null);
            setIsColoring(!isColoring);
          }}
          aria-label={t.editor.textColor}
          aria-pressed={Boolean(color)}
          aria-expanded={isColoring}
          title={t.editor.textColor}
          className={toolClass}
        >
          <Baseline size={17} style={{ color }} />
        </button>
        {onImages && (
          <label
            title={t.editor.insertImage}
            className="icon-btn cursor-pointer focus-within:outline-2 max-sm:h-9 max-sm:w-auto max-sm:flex-1 focus-within:outline-ink"
          >
            <Image size={17} />
            <input
              type="file"
              multiple
              accept={imageTypes.join(",")}
              aria-label={t.editor.insertImage}
              onChange={(event) => {
                onImages(Array.from(event.target.files ?? []));
                event.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        )}
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            setIsInvalid(false);
            setIsColoring(false);
            setLink(link === null ? String(editor.getAttributes("link").href ?? "") : null);
          }}
          aria-label={t.editor.link}
          aria-pressed={active.link}
          aria-expanded={link !== null}
          title={t.editor.link}
          className={toolClass}
        >
          <Link size={17} />
        </button>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
          aria-label={t.editor.clear}
          title={t.editor.clear}
          className={toolClass}
        >
          <RemoveFormatting size={17} />
        </button>
      </div>
      {isColoring && (
        <div role="group" aria-label={t.editor.chooseColor} className="mt-1 flex flex-wrap items-center gap-2 py-1">
          {textColors.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onMouseDown={keepSelection}
              onClick={() => setColor(value)}
              aria-label={label}
              title={label}
              aria-pressed={value === color}
              style={{ backgroundColor: value }}
              className="size-7 rounded-full ring-ink ring-offset-2 ring-offset-surface aria-pressed:ring-2"
            />
          ))}
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={() => setColor(null)}
            className="btn ml-1 h-8 px-3 text-xs"
          >
            {t.editor.resetColor}
          </button>
        </div>
      )}
      {link !== null && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            autoFocus
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setIsInvalid(false);
            }}
            onKeyDown={onLinkKeyDown}
            aria-label={t.editor.linkTarget}
            aria-invalid={isInvalid}
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://example.com"
            className="field min-w-40 flex-1"
          />
          <button type="button" onClick={applyLink} className="btn">
            {t.editor.addLink}
          </button>
          {active.link && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                setLink(null);
              }}
              className="btn"
            >
              {t.common.remove}
            </button>
          )}
          {isInvalid && <p className="w-full text-xs text-danger">{t.editor.badLink}</p>}
        </div>
      )}
    </div>
  );
}
