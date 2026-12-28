import { Fragment, useEffect, useRef, useState } from "react";
import {
  Archive,
  Clock,
  Command,
  FileText,
  Inbox,
  Keyboard,
  ShieldAlert,
  Menu,
  PenLine,
  Plus,
  Send,
  Settings,
  Star,
  Trash2,
  X
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth-context";
import { formatSize } from "../../lib/format";
import { useLabels } from "../../lib/labels";
import { countSidebar } from "../../lib/mail";
import { useMailboxes } from "../../lib/mailboxes";
import { rememberPage } from "../../lib/setup";
import { useLiveUpdates } from "../../lib/use-live-updates";
import { useShortcuts } from "../../lib/use-shortcuts";
import { AccountMenu } from "../components/account-menu";
import { Brand } from "../components/brand";
import { CommandPalette } from "../components/command-palette";
import { SearchForm } from "../components/search-form";
import { useUsage } from "../../lib/usage";
import { t } from "../../lib/i18n";

const folders = [
  { label: t.common.inbox, href: "/inbox", icon: Inbox },
  { label: t.common.starred, href: "/starred", icon: Star },
  { label: t.common.snoozed, href: "/snoozed", icon: Clock },
  { label: t.common.drafts, href: "/drafts", icon: FileText },
  { label: t.common.sent, href: "/sent", icon: Send },
  { label: t.common.archive, href: "/archive", icon: Archive },
  { label: t.common.spam, href: "/spam", icon: ShieldAlert },
  { label: t.common.trash, href: "/trash", icon: Trash2 }
];

const pageTitles: Record<string, string> = {
  ...Object.fromEntries(folders.map(({ href, label }) => [href, label])),
  "/compose": t.layout.compose,
  "/settings": t.common.settings,
  "/search": t.common.search
};

const shortcuts = [
  ["⌘ / Ctrl + K", t.common.findAction],
  ["/", t.common.runSearch],
  ["c", t.layout.keyCompose],
  ["⌘ / Ctrl + Enter", t.layout.keySend],
  ["j / k", t.layout.keyNextPrevious],
  ["e", t.layout.keyArchive],
  ["#", t.layout.keyTrash],
  ["!", t.layout.keySpam],
  ["b", t.layout.keySnooze],
  ["l", t.layout.keyLabel],
  ["s", t.layout.keyStar],
  ["Shift + U", t.layout.keyUnread],
  ["r / a / f", t.layout.replyKeys],
  ["x", t.layout.keySelect],
  ["Esc", t.layout.keyEscape],
  ["?", t.layout.keyHelp]
];

const Count = ({ value }: { value: number | undefined }) =>
  value ? <span className="ml-auto text-xs font-semibold tabular-nums">{value}</span> : null;

type SidebarProps = { counts: Record<string, number | undefined>; mailboxId: string; composePath: string };

function Sidebar({ counts, mailboxId, composePath }: SidebarProps) {
  const { data: labels = [] } = useLabels();
  const { mailboxes, hasMany } = useMailboxes();
  const { pathname } = useLocation();
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${
      isActive ? "bg-selected font-semibold" : "text-muted hover:bg-hover hover:text-ink"
    }`;

  return (
    <div className="flex h-full flex-col px-3 pb-3">
      <Link to="/inbox" className="flex h-16 items-center px-3">
        <Brand />
      </Link>
      <Link to={composePath} className="btn btn-primary mb-4">
        <PenLine size={17} /> {t.layout.compose}
      </Link>
      <nav className="-mx-1 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1 pb-3">
        {folders.map(({ label, href, icon: Icon }) => (
          <Fragment key={href}>
            <NavLink
              to={href}
              aria-current={href === "/inbox" && mailboxId ? "false" : "page"}
              className={({ isActive }) => linkClass({ isActive: isActive && !(href === "/inbox" && mailboxId) })}
            >
              <Icon size={18} />
              {label}
              <Count value={counts[href]} />
            </NavLink>
            {href === "/inbox" &&
              hasMany &&
              mailboxes.map(({ id, name }) => {
                const isActive = pathname === "/inbox" && mailboxId === id;
                return (
                  <Link
                    key={id}
                    to={`/inbox?box=${id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={`${linkClass({ isActive })} pl-10.5`}
                  >
                    <span className="truncate">{name}</span>
                    <Count value={counts[id]} />
                  </Link>
                );
              })}
            {href === "/inbox" && mailboxes.length > 0 && (
              <Link to="/mailboxes/new" className={`${linkClass({ isActive: false })} pl-10.5`}>
                <Plus size={15} className="-mr-1.5" />
                {t.common.addMailbox}
              </Link>
            )}
          </Fragment>
        ))}
        {labels.length > 0 && <p className="px-3 pt-4 pb-1 text-xs font-semibold text-muted">{t.common.labels}</p>}
        {labels.map(({ $id, name, color }) => (
          <NavLink key={$id} to={`/label/${$id}`} className={linkClass}>
            <span aria-hidden className="mx-[3px] size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            <span className="truncate">{name}</span>
          </NavLink>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-line pt-3">
        <StorageMeter />
        <NavLink to="/settings" className={linkClass}>
          <Settings size={18} /> {t.common.settings}
        </NavLink>
        <AccountMenu />
      </div>
    </div>
  );
}

function StorageMeter() {
  const { data, ratio, isNearlyFull } = useUsage();
  if (!data) return null;
  return (
    <Link to="/settings/account" className="block rounded-lg px-3 py-2 text-xs text-muted hover:bg-hover">
      <span className="flex justify-between gap-2">
        <span className={isNearlyFull ? "font-semibold text-danger" : ""}>
          {t.usage.left(formatSize(Math.max(0, data.limit - data.used)))}
        </span>
        <span>{t.usage.total(formatSize(data.limit))}</span>
      </span>
      <progress
        aria-label={t.usage.title}
        value={Math.min(ratio, 1)}
        className={`usage-bar mt-1.5 ${isNearlyFull ? "text-danger" : ""}`}
      />
    </Link>
  );
}

function StorageNotice() {
  const { isFull, isNearlyFull } = useUsage();
  if (!isNearlyFull) return null;
  return (
    <aside aria-label={t.usage.title} className="border-b border-line bg-canvas px-5 py-2.5 text-xs leading-relaxed">
      {isFull ? t.usage.full : t.usage.nearlyFull}{" "}
      <Link to="/settings/account" className="font-semibold underline underline-offset-2">
        {t.usage.check}
      </Link>
    </aside>
  );
}

export function MainLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const drawer = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const { data: counts } = useQuery({
    queryKey: ["sidebar-counts", user?.id],
    enabled: Boolean(user),
    queryFn: () => countSidebar(user!.id),
    refetchInterval: 60_000
  });
  const unread = counts?.unreadInbox ?? 0;
  const { data: labels } = useLabels();
  const pageTitle =
    pageTitles[pathname.startsWith("/settings") ? "/settings" : pathname] ??
    labels?.find(({ $id }) => pathname === `/label/${$id}`)?.name ??
    t.layout.mail;
  const mailboxId = new URLSearchParams(search).get("box") ?? "";
  const composePath = mailboxId ? `/compose?box=${mailboxId}` : "/compose";
  const sidebarCounts = { ...counts?.byMailbox, "/inbox": unread, "/drafts": counts?.drafts, "/sent": counts?.failed };
  const isMailOpen = new URLSearchParams(search).has("open");

  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ""}${pageTitle} - Resender`;
  }, [pageTitle, unread]);

  useEffect(() => rememberPage(pathname + search), [pathname, search]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) setIsPaletteOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useLiveUpdates();
  useShortcuts({
    "/": () => document.querySelector<HTMLInputElement>("[data-mail-search]")?.focus(),
    c: () => navigate(composePath),
    "?": () => help.current?.showModal()
  });

  return (
    <div className="grid h-dvh min-h-0 grid-rows-[minmax(0,1fr)] grid-cols-[minmax(0,1fr)] lg:grid-cols-[224px_minmax(0,1fr)]">
      <aside className="hidden min-h-0 border-r border-line lg:block">
        <Sidebar counts={sidebarCounts} mailboxId={mailboxId} composePath={composePath} />
      </aside>

      <dialog
        ref={drawer}
        aria-label={t.layout.menu}
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).closest("a")) {
            event.currentTarget.close();
          }
        }}
        className="m-0 h-dvh max-h-none w-72 bg-canvas text-ink backdrop:bg-black/40 lg:hidden"
      >
        <Sidebar counts={sidebarCounts} mailboxId={mailboxId} composePath={composePath} />
      </dialog>

      <div className="flex min-h-0 min-w-0 flex-col">
        <header
          className={`h-16 shrink-0 items-center gap-1.5 border-line bg-surface px-3 lg:flex lg:border-b lg:px-4 ${
            isMailOpen ? "hidden" : "flex"
          }`}
        >
          <button onClick={() => drawer.current?.showModal()} aria-label={t.layout.menu} className="icon-btn lg:hidden">
            <Menu size={20} />
          </button>
          <SearchForm />
          <button
            onClick={() => setIsPaletteOpen(true)}
            title={t.layout.paletteHint}
            className="btn ml-auto hidden h-9 px-3 text-xs text-muted lg:inline-flex"
          >
            <Command size={14} />
            {t.common.goTo}
          </button>
          <button
            onClick={() => help.current?.showModal()}
            aria-label={t.layout.shortcuts}
            title={t.layout.shortcuts}
            className="icon-btn hidden lg:inline-flex"
          >
            <Keyboard size={19} />
          </button>
        </header>
        <StorageNotice />
        <main className="min-h-0 flex-1 overflow-hidden bg-surface">
          <Outlet />
        </main>
      </div>

      {pathname !== "/compose" && !pathname.startsWith("/settings") && !isMailOpen && (
        <nav aria-label={t.layout.composing}>
          <Link
            to={composePath}
            aria-label={t.layout.composeMail}
            className="btn btn-primary fixed right-4 bottom-5 z-20 h-13 rounded-2xl px-5 shadow-lg lg:hidden"
          >
            <PenLine size={18} /> {t.layout.compose}
          </Link>
        </nav>
      )}

      {isPaletteOpen && <CommandPalette folders={folders} onClose={() => setIsPaletteOpen(false)} />}

      <dialog
        ref={help}
        aria-labelledby="shortcut-title"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl border border-line bg-surface text-ink shadow-xl backdrop:bg-black/40"
      >
        <div className="p-5">
          <div className="flex items-center justify-between">
            <h2 id="shortcut-title" className="text-base font-bold">
              {t.layout.shortcuts}
            </h2>
            <button onClick={() => help.current?.close()} aria-label={t.common.close} className="icon-btn">
              <X size={18} />
            </button>
          </div>
          <dl className="mt-3 max-h-[70dvh] overflow-y-auto divide-y divide-line text-sm">
            {shortcuts.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between border-line py-2.5">
                <dt>{label}</dt>
                <dd>
                  <kbd className="rounded border border-line bg-canvas px-2 py-0.5 font-sans text-xs">{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </dialog>
    </div>
  );
}
