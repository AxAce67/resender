import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Archive,
  ArrowLeft,
  Clock,
  Inbox,
  MailPlus,
  Reply,
  RotateCcw,
  Send,
  Star,
  type LucideIcon
} from "lucide-react";
import { t } from "../../lib/i18n";
import { Brand } from "../components/brand";

const text = t.landing.demo;

type Folder = "inbox" | "starred" | "snoozed" | "archive";
type Mail = {
  id: string;
  name: string;
  address: string;
  subject: string;
  body: readonly string[];
  time: string;
  folder: Exclude<Folder, "starred">;
  isRead?: boolean;
  isStarred?: boolean;
  reply?: string;
};
type Toast = { message: string; undo: () => void; ms: number };

const start: Mail[] = [
  { ...text.mails.meeting, id: "meeting", time: "10:24", folder: "inbox" },
  { ...text.mails.order, id: "order", time: "9:41", folder: "inbox" },
  { ...text.mails.feedback, id: "feedback", time: "8:15", folder: "inbox", isRead: true, isStarred: true },
  { ...text.mails.code, id: "code", time: "7:02", folder: "inbox", isRead: true }
];
const arriving: Mail = { ...text.mails.arriving, id: "arriving", time: "10:32", folder: "inbox" };

const folders: Array<[Folder, string, LucideIcon]> = [
  ["inbox", t.common.inbox, Inbox],
  ["starred", t.common.starred, Star],
  ["snoozed", t.common.snoozed, Clock],
  ["archive", t.common.archive, Archive]
];

const isIn = (mail: Mail, folder: Folder) => (folder === "starred" ? mail.isStarred : mail.folder === folder);

const Avatar = ({ name }: { name: string }) => (
  <span
    aria-hidden
    className="flex size-9 shrink-0 items-center justify-center rounded-full bg-selected text-sm font-semibold"
  >
    {name[0]}
  </span>
);

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="icon-btn size-10">
      {children}
    </button>
  );
}

/** A small copy of the inbox to try before signing up. Everything stays in this component; nothing is sent */
export function Demo() {
  const [mails, setMails] = useState(start);
  const [folder, setFolder] = useState<Folder>("inbox");
  const [openId, setOpenId] = useState<string | null>("meeting");
  // Phones show one pane at a time, starting with the list
  const [isReading, setIsReading] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pane = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.ms);
    return () => clearTimeout(timer);
  }, [toast]);
  const isWriting = draft !== null;
  useEffect(() => {
    if (!isWriting) return;
    input.current?.focus({ preventScroll: true });
    // Scroll only inside the demo, not the page
    pane.current?.scrollTo({ top: pane.current.scrollHeight });
  }, [isWriting]);

  const shown = mails.filter((mail) => isIn(mail, folder));
  const open = shown.find((mail) => mail.id === openId);
  const unread = mails.filter((mail) => mail.folder === "inbox" && !mail.isRead).length;

  const change = (id: string, changes: Partial<Mail>) =>
    setMails((all) => all.map((mail) => (mail.id === id ? { ...mail, ...changes } : mail)));

  function read(id: string) {
    change(id, { isRead: true });
    setOpenId(id);
    setIsReading(true);
    setDraft(null);
  }
  function show(next: Folder) {
    setFolder(next);
    setOpenId(null);
    setIsReading(false);
    setDraft(null);
  }
  function move(mail: Mail, to: Mail["folder"], message: string) {
    change(mail.id, { folder: to });
    setIsReading(false);
    setDraft(null);
    setToast({ message, ms: 6000, undo: () => change(mail.id, { folder: mail.folder }) });
  }
  function send(mail: Mail, body: string) {
    change(mail.id, { reply: body });
    setDraft(null);
    setToast({
      message: text.sent,
      ms: 6000,
      undo: () => {
        change(mail.id, { reply: undefined });
        setFolder(folder);
        setOpenId(mail.id);
        setIsReading(true);
        setDraft(body);
      }
    });
  }
  function reset() {
    setMails(start);
    setFolder("inbox");
    setOpenId("meeting");
    setIsReading(false);
    setDraft(null);
    setToast(null);
  }
  function receive() {
    setMails((all) => [arriving, ...all]);
    setFolder("inbox");
    setIsReading(false);
  }
  const hasArrived = mails.some((mail) => mail.id === arriving.id);

  return (
    <section aria-label={text.label}>
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 text-white">
        <h2 className="mr-auto text-2xl leading-snug font-bold sm:text-3xl lg:text-4xl">{text.lead}</h2>
        <button
          type="button"
          onClick={receive}
          disabled={hasArrived}
          className="btn border-white/35 bg-transparent text-white hover:bg-white/10"
        >
          <MailPlus size={17} aria-hidden />
          {text.receive}
        </button>
        <button
          type="button"
          onClick={reset}
          className="btn border-transparent bg-transparent px-2 text-white/80 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={16} aria-hidden />
          {text.reset}
        </button>
      </div>

      <div className="on-light relative grid h-[30rem] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl md:grid-cols-[17rem_minmax(0,1fr)] lg:h-[33rem] lg:grid-cols-[12.5rem_20rem_minmax(0,1fr)]">
        <div className="hidden border-r border-line bg-canvas p-3 lg:block">
          <div className="px-2 pt-1 pb-5">
            <Brand />
          </div>
          <ul className="space-y-0.5">
            {folders.map(([name, label, Icon]) => (
              <li key={name}>
                <button
                  type="button"
                  aria-pressed={folder === name}
                  onClick={() => show(name)}
                  className={`flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm ${
                    folder === name ? "bg-selected font-semibold" : "text-muted hover:bg-hover"
                  }`}
                >
                  <Icon size={17} aria-hidden />
                  {label}
                  {name === "inbox" && unread > 0 && <span className="ml-auto text-xs">{unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={`${isReading ? "hidden md:flex" : "flex"} min-h-0 min-w-0 flex-col border-line md:border-r`}>
          <div className="flex h-14 shrink-0 items-center border-b border-line px-4">
            <h3 className="hidden font-bold lg:block">{folders.find(([name]) => name === folder)![1]}</h3>
            <div className="flex w-full justify-between lg:hidden">
              {folders.map(([name, label, Icon]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={folder === name}
                  aria-label={label}
                  title={label}
                  onClick={() => show(name)}
                  className={`flex h-10 items-center gap-2 rounded-lg px-3 text-sm ${
                    folder === name ? "bg-selected font-semibold" : "text-muted"
                  }`}
                >
                  <Icon size={18} aria-hidden />
                  {folder === name && <span className="md:sr-only">{label}</span>}
                </button>
              ))}
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-2">
            {shown.map((mail) => (
              <li key={mail.id} className={mail.id === arriving.id ? "mail-arrives" : undefined}>
                <button
                  type="button"
                  aria-current={open?.id === mail.id || undefined}
                  onClick={() => read(mail.id)}
                  className={`flex w-full gap-3 rounded-xl p-3 text-left ${
                    open?.id === mail.id ? "md:bg-selected" : ""
                  } hover:bg-hover`}
                >
                  <Avatar name={mail.name} />
                  <span className="min-w-0 flex-1">
                    <span className={`flex items-baseline gap-2 text-sm ${mail.isRead ? "" : "font-bold"}`}>
                      <span className="truncate">{mail.name}</span>
                      <span className="ml-auto shrink-0 text-xs">{mail.time}</span>
                    </span>
                    <span className={`block truncate text-sm ${mail.isRead ? "text-muted" : "font-bold"}`}>
                      {mail.subject}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-muted">
                      <span className="truncate">{mail.body.join(" ")}</span>
                      {mail.isStarred && <Star size={14} aria-hidden className="ml-auto shrink-0 fill-ink text-ink" />}
                      {!mail.isRead && (
                        <span className="ml-auto size-2 shrink-0 rounded-full bg-ink">
                          <span className="sr-only">{t.common.unread}</span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-4 py-16 text-center text-sm text-muted">{text.empty}</li>}
          </ul>
        </div>

        <div className={`${isReading ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col`}>
          {open ? (
            <>
              <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-3">
                <span className="md:hidden">
                  <Tool label={text.back} onClick={() => setIsReading(false)}>
                    <ArrowLeft size={19} />
                  </Tool>
                </span>
                {open.folder === "inbox" ? (
                  <>
                    <Tool label={t.common.archive} onClick={() => move(open, "archive", text.archived)}>
                      <Archive size={19} />
                    </Tool>
                    <Tool label={t.common.snooze} onClick={() => move(open, "snoozed", text.snoozed)}>
                      <Clock size={19} />
                    </Tool>
                  </>
                ) : (
                  <Tool label={text.toInbox} onClick={() => move(open, "inbox", text.movedBack)}>
                    <Inbox size={19} />
                  </Tool>
                )}
                <span className="ml-auto">
                  <Tool
                    label={open.isStarred ? t.common.unstar : t.common.star}
                    onClick={() => change(open.id, { isStarred: !open.isStarred })}
                  >
                    <Star size={19} className={open.isStarred ? "fill-ink text-ink" : ""} />
                  </Tool>
                </span>
              </div>
              <div ref={pane} className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-7">
                <h3 className="text-xl leading-snug font-bold sm:text-2xl">{open.subject}</h3>
                <div className="mt-6 flex items-center gap-3">
                  <Avatar name={open.name} />
                  <p className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold">{open.name}</span>
                    <span className="block truncate text-xs text-muted">{open.address}</span>
                  </p>
                  <span className="text-xs text-muted">{open.time}</span>
                </div>
                <div className="mt-5 space-y-3 text-[0.9375rem] leading-7 sm:pl-12">
                  {open.body.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
                {open.reply !== undefined && (
                  <div className="mt-7 border-t border-line pt-6">
                    <div className="flex items-center gap-3">
                      <Avatar name={text.you} />
                      <p className="text-sm">
                        <span className="block font-semibold">{text.you}</span>
                        <span className="block text-xs text-muted">you@example.com</span>
                      </p>
                    </div>
                    <p className="mt-4 text-[0.9375rem] leading-7 wrap-anywhere whitespace-pre-wrap sm:pl-12">
                      {open.reply}
                    </p>
                  </div>
                )}
                {isWriting ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (draft.trim()) send(open, draft.trim());
                    }}
                    className="mt-7 rounded-xl border border-ink p-4"
                  >
                    <p className="text-xs text-muted">{text.replyFrom}</p>
                    <textarea
                      ref={input}
                      aria-label={text.replyBody}
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      rows={3}
                      className="mt-2 w-full resize-none bg-transparent text-base leading-7 outline-hidden sm:text-[0.9375rem]"
                    />
                    <button className="btn btn-primary mt-2" disabled={!draft.trim()}>
                      <Send size={16} aria-hidden />
                      {text.send}
                    </button>
                  </form>
                ) : (
                  open.reply === undefined && (
                    <button type="button" onClick={() => setDraft(text.replyText)} className="btn mt-7 sm:ml-12">
                      <Reply size={17} aria-hidden />
                      {t.common.reply}
                    </button>
                  )
                )}
              </div>
            </>
          ) : (
            <p className="m-auto px-6 text-center text-sm text-muted">{text.choose}</p>
          )}
        </div>

        <div role="status" className="pointer-events-none absolute inset-x-4 bottom-4 flex justify-center">
          {toast && (
            <p className="pointer-events-auto flex items-center gap-4 rounded-xl bg-ink py-2 pr-2 pl-4 text-sm text-surface shadow-lg">
              {toast.message}
              <button
                type="button"
                onClick={() => {
                  toast.undo();
                  setToast(null);
                }}
                className="h-9 rounded-lg px-3 font-bold hover:bg-surface/15 focus-visible:outline-surface"
              >
                {t.landing.small.undo}
              </button>
            </p>
          )}
        </div>
      </div>
      <p className="mt-3 text-sm text-white/75">{text.note}</p>
    </section>
  );
}
