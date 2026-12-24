import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Inbox, Moon, PenLine, Plus, Search, Sun, Tag, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useLabels } from "../../lib/labels";
import { useMailboxes } from "../../lib/mailboxes";
import { applyTheme } from "../../lib/theme";
import { settingsSections } from "../settings/sections";
import { t } from "../../lib/i18n";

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
    { label: t.commandPalette.compose, icon: PenLine, run: go("/compose") },
    ...folders.map(({ label, href, icon }) => ({ label, icon, run: go(href) })),
    ...(hasMany ? mailboxes : []).map(({ id, name }) => ({
      label: name,
      hint: t.commandPalette.mailbox,
      icon: Inbox,
      run: go(`/inbox?box=${id}`)
    })),
    ...labels.map(({ $id, name }) => ({
      label: name,
      hint: t.commandPalette.label,
      icon: Tag,
      run: go(`/label/${$id}`)
    })),
    ...settingsSections.map(({ id, label, icon }) => ({
      label,
      hint: t.common.settings,
      icon,
      run: go(`/settings/${id}`)
    })),
    { label: t.common.addMailbox, icon: Plus, run: go("/mailboxes/new") },
    { label: t.commandPalette.useLight, hint: t.common.light, icon: Sun, run: () => applyTheme("light") },
    { label: t.commandPalette.useDark, hint: t.common.dark, icon: Moon, run: () => applyTheme("dark") }
  ];
  const matches = commands.filter(({ label, hint = "" }) =>
    word
      .toLowerCase()
      .split(/\s+/)
      .every((part) => `${label} ${hint}`.toLowerCase().includes(part))
  );
  if (word) {
    matches.push({
      label: t.commandPalette.search(word),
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
      aria-label={t.common.goTo}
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
        aria-label={t.common.findAction}
        autoComplete="off"
        maxLength={200}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIndex(0);
        }}
        onKeyDown={onKeyDown}
        placeholder={t.common.findAction}
        className="h-14 w-full border-b border-line bg-transparent px-5 text-base outline-hidden placeholder:text-muted"
      />
      <ul
        id="command-list"
        role="listbox"
        aria-label={t.commandPalette.results}
        className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2"
      >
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
