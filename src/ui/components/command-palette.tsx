import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Inbox, Moon, PenLine, Plus, Search, Sun, Tag, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useLabels } from "../../lib/labels";
import { useMailboxes } from "../../lib/mailboxes";
import { applyTheme } from "../../lib/theme";
import { settingsSections } from "../settings/sections";

type Command = { label: string; hint?: string; icon: LucideIcon; run: () => void };

type CommandPaletteProps = {
  folders: ReadonlyArray<{ label: string; href: string; icon: LucideIcon }>;
  onClose: () => void;
};

export function CommandPalette({ folders, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { data: labels = [] } = useLabels();
  const { mailboxes, hasMany } = useMailboxes();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const word = text.trim();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const go = (path: string) => () => void navigate(path);
  const commands: Command[] = [
    { label: "メールを作成", icon: PenLine, run: go("/compose") },
    ...folders.map(({ label, href, icon }) => ({ label, icon, run: go(href) })),
    ...(hasMany ? mailboxes : []).map(({ id, name }) => ({
      label: name,
      hint: "受信箱",
      icon: Inbox,
      run: go(`/inbox?box=${id}`)
    })),
    ...labels.map(({ $id, name }) => ({ label: name, hint: "ラベル", icon: Tag, run: go(`/label/${$id}`) })),
    ...settingsSections.map(({ id, label, icon }) => ({ label, hint: "設定", icon, run: go(`/settings/${id}`) })),
    { label: "受信箱を追加", icon: Plus, run: go("/mailboxes/new") },
    { label: "画面を明るくする", hint: "ライト", icon: Sun, run: () => applyTheme("light") },
    { label: "画面を暗くする", hint: "ダーク", icon: Moon, run: () => applyTheme("dark") }
  ];
  const matches = commands.filter(({ label, hint = "" }) =>
    word
      .toLowerCase()
      .split(/\s+/)
      .every((part) => `${label} ${hint}`.toLowerCase().includes(part))
  );
  if (word) {
    matches.push({
      label: `「${word}」をメールから探す`,
      icon: Search,
      run: go(`/search?${new URLSearchParams({ q: word })}`)
    });
  }

  function pick(command: Command) {
    onClose();
    command.run();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") pick(matches[index]);
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const next = (index + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
      setIndex(next);
      document.getElementById(`command-${next}`)?.scrollIntoView({ block: "nearest" });
    } else return;
    event.preventDefault();
  }

  return (
    <dialog
      ref={dialog}
      aria-label="移動と操作"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="mx-auto mt-[12dvh] mb-0 w-[min(36rem,calc(100%-2rem))] rounded-xl border border-line bg-surface text-ink shadow-2xl backdrop:bg-black/40"
    >
      <input
        autoFocus
        role="combobox"
        aria-expanded
        aria-controls="command-list"
        aria-activedescendant={`command-${index}`}
        aria-label="移動先や操作を探す"
        autoComplete="off"
        maxLength={200}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIndex(0);
        }}
        onKeyDown={onKeyDown}
        placeholder="移動先や操作を探す"
        className="h-14 w-full border-b border-line bg-transparent px-5 text-base outline-hidden placeholder:text-muted"
      />
      <ul id="command-list" role="listbox" aria-label="候補" className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
        {matches.map((command, position) => {
          const { label, hint, icon: Icon } = command;
          return (
            <li
              key={`${hint ?? ""}${label}${position}`}
              id={`command-${position}`}
              role="option"
              aria-selected={position === index}
              onPointerMove={() => setIndex(position)}
              onClick={() => pick(command)}
              className="flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm aria-selected:bg-selected"
            >
              <Icon size={17} className="shrink-0 text-muted" />
              <span className="truncate">{label}</span>
              {hint && <span className="ml-auto shrink-0 text-xs text-muted">{hint}</span>}
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
