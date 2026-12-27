import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Archive,
  Clock,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  Trash2
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { formatListDate, formatPeriod, formatShortDateTime, parseAddress } from "../../lib/format";
import { pendingSchedule, type EmailSummary } from "../../lib/mail";
import { useMailActions } from "../../lib/use-mail-actions";
import { useShortcuts } from "../../lib/use-shortcuts";
import { Avatar } from "./avatar";
import { DeleteForeverDialog } from "./delete-forever";
import { DeliveryBadge } from "./delivery-status";
import { LabelChips, MailboxChips } from "./label-chips";
import { LabelDialog } from "./label-dialog";
import { Reader } from "./reader";
import { SnoozeDialog } from "./snooze-dialog";
import { t } from "../../lib/i18n";

type MailWorkspaceProps = {
  title: string;
  scope?: ReactNode;
  mails: EmailSummary[];
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  onRefresh: () => void;
  /** Set while there may be older emails to load */
  onMore?: () => void;
  isLoadingMore?: boolean;
  empty: ReactNode;
  note?: ReactNode;
  expandMails?: boolean;
};

const hints = [
  ["j / k", t.mailList.hintNextPrevious],
  ["c", t.mailList.hintCompose],
  ["/", t.common.runSearch],
  ["⌘K", t.common.findAction]
];

type Conversation = { id: string; mails: EmailSummary[]; isUnread: boolean; isStarred: boolean };

export function MailWorkspace({
  title,
  scope,
  mails,
  isLoading,
  isFetching,
  error,
  onRefresh,
  onMore,
  isLoadingMore = false,
  empty,
  note,
  expandMails = false
}: MailWorkspaceProps) {
  const actions = useMailActions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [showUnreadOnly, setShowUnreadOnly] = useState(false);
  const [snoozing, setSnoozing] = useState<EmailSummary[] | null>(null);
  const [deleting, setDeleting] = useState<EmailSummary[] | null>(null);
  const [labeling, setLabeling] = useState<EmailSummary[] | null>(null);
  const [cursor, setCursor] = useState(0);
  const openId = searchParams.get("open");

  const conversations = useMemo<Conversation[]>(
    () =>
      Array.from(
        Map.groupBy(mails, (mail) => mail.thread_id),
        ([id, items]) => ({
          id,
          mails: items,
          isUnread: items.some((mail) => !mail.is_read),
          isStarred: items.some((mail) => mail.is_starred)
        })
      ),
    [mails]
  );
  const opened = conversations.find((item) => item.id === openId);
  // Opening a thread marks it as read, but it should not suddenly vanish from the unread list
  const visible = showUnreadOnly ? conversations.filter((item) => item.isUnread || item === opened) : conversations;
  const openIndex = opened ? visible.indexOf(opened) : -1;
  const groups = Array.from(
    Map.groupBy(visible, ({ mails: [latest] }) => (latest.folder === "snoozed" ? "" : formatPeriod(latest.sorted_at)))
  );
  // Sent mail is marked as unread when it couldn't be delivered
  const unreadCount = conversations.filter(({ mails }) =>
    mails.some((mail) => !mail.is_read && mail.folder !== "sent")
  ).length;
  const picked = visible.filter((item) => selected.has(item.id));
  const pickedMails = picked.flatMap((item) => item.mails);
  const canRestore = pickedMails.every((mail) => ["archive", "trash", "snoozed"].includes(mail.folder));

  const canDelete = pickedMails.length > 0 && pickedMails.every((mail) => ["trash", "spam"].includes(mail.folder));
  const isSpam = pickedMails.length > 0 && pickedMails.every((mail) => mail.folder === "spam");
  const canSnooze = pickedMails.every((mail) => !["sent", "trash", "spam"].includes(mail.folder));
  const putAway = isSpam ? actions.unmarkSpam : canRestore ? actions.restore : actions.archive;

  function setOpen(id: string | null) {
    const next = new URLSearchParams(searchParams);
    if (id) next.set("open", id);
    else next.delete("open");
    for (const key of ["reply", "draft", "to"]) next.delete(key);
    setSearchParams(next);
  }

  function open(item: Conversation) {
    setOpen(item.id);
    setCursor(visible.indexOf(item));
  }

  const openedId = opened?.id;
  const openedMails = opened?.mails.map((mail) => mail.$id).join();
  // Each email is marked only once, so that "mark as unread" on the open conversation stays
  const seen = useRef(new Set<string>());
  const markRead = useEffectEvent(() => {
    if (document.visibilityState !== "visible") return;
    const fresh = opened?.mails.filter((mail) => !seen.current.has(mail.$id)) ?? [];
    fresh.forEach((mail) => seen.current.add(mail.$id));
    const unread = fresh.filter((mail) => !mail.is_read);
    if (unread.length) void actions.update(unread, { is_read: true });
  });
  useEffect(() => seen.current.clear(), [openedId]);
  // Also for a reply that arrives while the conversation is open
  useEffect(() => {
    if (!openedId) return;
    const read = () => markRead();
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [openedId, openedMails]);

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  function runBulk(action: (mails: EmailSummary[]) => unknown) {
    setSelected(new Set());
    if (opened && picked.includes(opened)) setOpen(null);
    void action(pickedMails);
  }

  function step(offset: 1 | -1) {
    const index = opened ? visible.indexOf(opened) + offset : offset === 1 ? cursor : cursor - 1;
    const item = visible[Math.min(Math.max(index, 0), visible.length - 1)];
    if (!item || item === opened) return;
    open(item);
    document.querySelector(`[data-thread="${CSS.escape(item.id)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  useShortcuts({
    j: () => step(1),
    k: () => step(-1),
    x: opened && (() => toggle(opened.id)),
    Escape: () => (picked.length ? setSelected(new Set()) : setOpen(null)),
    ...(picked.length > 0 && {
      e: () => runBulk(putAway),
      l: () => setLabeling(pickedMails),
      "#": () => (canDelete ? setDeleting(pickedMails) : runBulk(actions.trash)),
      "!": canSnooze && (() => runBulk(actions.markSpam)),
      b: canSnooze && (() => setSnoozing(pickedMails))
    })
  });

  function rowActions(item: Conversation) {
    const run = (action: (mails: EmailSummary[]) => unknown) => () => {
      if (item === opened) setOpen(null);
      void action(item.mails);
    };
    const { folder } = item.mails[0];
    return [
      ...(folder === "inbox"
        ? [
            { label: t.mailList.hintArchive, icon: Archive, run: run(actions.archive) },
            { label: t.mailList.hintSnooze, icon: Clock, run: () => setSnoozing(item.mails) }
          ]
        : []),
      item.isUnread
        ? { label: t.common.markRead, icon: MailOpen, run: () => void actions.update(item.mails, { is_read: true }) }
        : {
            label: t.mailList.backToUnread,
            icon: Mail,
            run: run((mails) => actions.update([mails[0]], { is_read: false }))
          },
      ...(folder === "trash" ? [] : [{ label: t.mailList.moveToTrash, icon: Trash2, run: run(actions.trash) }])
    ];
  }

  const bulkActions = [
    isSpam
      ? { label: t.common.notSpam, icon: ShieldCheck, run: putAway }
      : canRestore
        ? { label: t.common.restore, icon: Inbox, run: putAway }
        : { label: t.common.archive, icon: Archive, run: putAway },
    canDelete
      ? { label: t.common.deleteForever, icon: Trash2, run: setDeleting, keepsSelection: true }
      : { label: t.common.toTrash, icon: Trash2, run: actions.trash },
    ...(canSnooze
      ? [
          { label: t.common.toSpam, icon: ShieldAlert, run: actions.markSpam },
          { label: t.common.snooze, icon: Clock, run: (items: EmailSummary[]) => Promise.resolve(setSnoozing(items)) }
        ]
      : []),
    { label: t.common.labels, icon: Tag, run: setLabeling, keepsSelection: true },
    {
      label: t.common.markRead,
      icon: MailOpen,
      run: (items: EmailSummary[]) => actions.update(items, { is_read: true })
    },
    {
      label: t.common.markUnread,
      icon: Mail,
      run: (items: EmailSummary[]) => actions.update(items, { is_read: false })
    }
  ];

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)]">
      <section
        aria-label={title}
        className={`min-h-0 flex-col border-line lg:flex lg:border-r ${opened ? "hidden" : "flex"}`}
      >
        <div className="flex h-13 shrink-0 items-center gap-1 border-b border-line pr-2 pl-5">
          <label className="-ml-2 flex size-9 shrink-0 items-center justify-center">
            <input
              type="checkbox"
              aria-label={t.mailList.selectAll}
              checked={visible.length > 0 && picked.length === visible.length}
              disabled={!visible.length}
              onChange={() =>
                setSelected(new Set(picked.length === visible.length ? [] : visible.map((item) => item.id)))
              }
              className="size-4"
            />
          </label>
          {picked.length ? (
            <>
              <h1 className="sr-only">{title}</h1>
              <p className="mr-auto text-sm font-medium whitespace-nowrap">{t.mailList.selected(picked.length)}</p>
              {bulkActions.map(({ label, icon: Icon, run, ...rest }) => (
                <button
                  key={label}
                  onClick={() => ("keepsSelection" in rest ? void run(pickedMails) : runBulk(run))}
                  aria-label={label}
                  title={label}
                  className="icon-btn max-sm:size-8"
                >
                  <Icon size={18} />
                </button>
              ))}
            </>
          ) : (
            <>
              <h1 className="mr-auto min-w-20 shrink truncate text-base font-bold">{title}</h1>
              {scope}
              {(unreadCount > 0 || showUnreadOnly) && (
                <button
                  onClick={() => setShowUnreadOnly(!showUnreadOnly)}
                  aria-pressed={showUnreadOnly}
                  className="h-8 rounded-full px-3 text-xs font-medium text-muted hover:bg-hover aria-pressed:bg-ink aria-pressed:text-surface"
                >
                  {t.common.unreadOnly}
                </button>
              )}
              <button
                onClick={onRefresh}
                aria-label={t.mailList.refresh}
                title={t.mailList.refresh}
                className="icon-btn"
              >
                <RefreshCw size={17} className={isFetching ? "animate-spin" : ""} />
              </button>
            </>
          )}
        </div>

        {note}
        <div className="min-h-0 flex-1 overflow-y-auto pb-24 lg:pb-0">
          {isLoading &&
            Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex animate-pulse gap-3 border-b border-line px-5 py-4">
                <span className="size-9 rounded-full bg-hover" />
                <span className="flex-1 space-y-2.5 pt-1">
                  <span className="block h-3 w-1/3 rounded bg-hover" />
                  <span className="block h-3 w-4/5 rounded bg-hover" />
                </span>
              </div>
            ))}
          {Boolean(error) && (
            <p className="alert m-4 text-danger">
              {t.mailList.failed} {toErrorMessage(error)}
            </p>
          )}
          {!isLoading && !error && !visible.length && (
            <div className="px-6 py-20 text-center text-sm leading-relaxed text-muted">
              {showUnreadOnly ? t.mailList.noUnread : empty}
            </div>
          )}
          {groups.map(([period, items]) => (
            <section key={period} aria-label={period || undefined}>
              {period && (
                <h2 className="sticky top-0 z-10 bg-surface/95 px-5 pt-4 pb-1.5 text-xs font-semibold text-muted">
                  {period}
                </h2>
              )}
              <ul>
                {items.map((item) => {
                  const latest = item.mails[0];
                  const isSent = latest.folder === "sent";
                  const name = isSent
                    ? latest.to_addresses.map((address) => parseAddress(address).name).join(", ")
                    : parseAddress(latest.from_address).name;
                  const isSelected = selected.has(item.id);
                  const subject = latest.subject || t.common.noSubject;
                  return (
                    <li
                      key={item.id}
                      data-thread={item.id}
                      className={`group relative mx-2 flex gap-3 rounded-lg px-3 py-3 ${
                        item === opened || isSelected ? "bg-selected" : "hover:bg-hover"
                      }`}
                    >
                      {item.isUnread && (
                        <span className="absolute top-6.5 left-0.5 size-1.5 rounded-full bg-ink" aria-hidden />
                      )}
                      <button
                        onClick={() => open(item)}
                        aria-label={`${item.isUnread ? t.mailList.unreadPrefix : ""}${name} ${subject}`}
                        className="absolute inset-0 focus-visible:-outline-offset-2"
                      />
                      <label className="relative size-9 shrink-0 cursor-pointer">
                        <Avatar name={name} />
                        <span
                          className={`absolute inset-0 flex items-center justify-center rounded-full bg-surface ring-1 ring-line group-hover:opacity-100 focus-within:opacity-100 ${
                            isSelected ? "opacity-100" : "opacity-0"
                          }`}
                        >
                          <input
                            type="checkbox"
                            aria-label={t.mailList.select(subject)}
                            checked={isSelected}
                            onChange={() => toggle(item.id)}
                            className="size-4"
                          />
                        </span>
                      </label>
                      <div className="pointer-events-none min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <p className={`truncate text-sm ${item.isUnread ? "font-bold" : "font-medium"}`}>
                            {isSent && <span className="text-muted">{t.mailList.toPrefix} </span>}
                            {name}
                          </p>
                          {item.mails.length > 1 && (
                            <span className="shrink-0 text-xs text-muted">{item.mails.length}</span>
                          )}
                          <time
                            dateTime={latest.date}
                            className={`ml-auto shrink-0 text-xs group-hover:invisible ${
                              item.isUnread ? "font-semibold text-ink" : "text-muted"
                            }`}
                          >
                            {latest.snoozed_until
                              ? t.mailList.returnsAt(formatShortDateTime(latest.snoozed_until))
                              : pendingSchedule(latest)
                                ? t.mailList.sendsAt(formatShortDateTime(latest.scheduled_at!))
                                : formatListDate(latest.date)}
                          </time>
                        </div>
                        <p className={`mt-0.5 truncate text-sm ${item.isUnread ? "font-semibold" : "text-muted"}`}>
                          {subject}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2">
                          {!searchParams.get("box") && <MailboxChips mails={item.mails} />}
                          <LabelChips mails={item.mails} />
                          <DeliveryBadge mails={item.mails} />
                          <p className="min-w-0 flex-1 truncate text-xs leading-5 text-muted">
                            {latest.snippet || t.mailList.noText}
                          </p>
                          {item.mails.some((mail) => mail.has_attachments) && (
                            <Paperclip size={14} aria-label={t.common.hasAttachment} className="shrink-0 text-muted" />
                          )}
                          <button
                            onClick={() =>
                              void actions.update(
                                item.isStarred ? item.mails.filter((mail) => mail.is_starred) : [latest],
                                { is_starred: !item.isStarred }
                              )
                            }
                            aria-label={item.isStarred ? t.common.unstar : t.common.star}
                            aria-pressed={item.isStarred}
                            className="pointer-events-auto relative -m-1.5 shrink-0 p-1.5 text-muted hover:text-ink"
                          >
                            <Star size={16} className={item.isStarred ? "fill-ink text-ink" : ""} />
                          </button>
                        </div>
                      </div>
                      <div className="absolute top-1.5 right-1.5 hidden rounded-lg border border-line bg-surface group-hover:flex group-has-focus-visible:flex">
                        {rowActions(item).map(({ label, icon: Icon, run }) => (
                          <button
                            key={label}
                            onClick={run}
                            aria-label={t.mailList.rowAction(subject, label)}
                            title={label}
                            className="icon-btn size-7.5"
                          >
                            <Icon size={16} />
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {onMore && (
            <div className="px-5 py-4 text-center">
              <button onClick={onMore} disabled={isLoadingMore} className="btn">
                {isLoadingMore ? t.common.loading : t.mailList.showMore}
              </button>
            </div>
          )}
        </div>
      </section>

      <section aria-label={t.mailList.mail} className={`min-h-0 ${opened ? "" : "hidden lg:block"}`}>
        {opened ? (
          <Reader
            key={opened.id}
            mails={opened.mails}
            expandMails={expandMails}
            hasShortcuts={!picked.length}
            onPrevious={openIndex > 0 ? () => step(-1) : undefined}
            onNext={openIndex < visible.length - 1 ? () => step(1) : undefined}
            onSnooze={() => setSnoozing(opened.mails)}
            onLabel={() => setLabeling(opened.mails)}
            onClose={() => setOpen(null)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted">
            {conversations.length > 0 && (
              <>
                {unreadCount > 0 && (
                  <p className="text-2xl font-bold text-ink">{t.mailList.unreadCount(unreadCount)}</p>
                )}
                <p>{t.mailList.empty}</p>
                <dl className="mt-5 grid grid-cols-[auto_auto] items-center gap-x-4 gap-y-2.5 text-xs">
                  {hints.map(([key, label]) => (
                    <Fragment key={key}>
                      <dt className="justify-self-end">
                        <kbd className="rounded border border-line bg-canvas px-2 py-0.5 font-sans">{key}</kbd>
                      </dt>
                      <dd>{label}</dd>
                    </Fragment>
                  ))}
                </dl>
              </>
            )}
          </div>
        )}
      </section>

      {deleting && (
        <DeleteForeverDialog
          mails={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setSelected(new Set());
            if (opened && deleting.some((mail) => mail.thread_id === opened.id)) setOpen(null);
          }}
        />
      )}

      {labeling && <LabelDialog mails={labeling} onClose={() => setLabeling(null)} />}

      {snoozing && (
        <SnoozeDialog
          onClose={() => setSnoozing(null)}
          onPick={(until) => {
            setSnoozing(null);
            if (opened && snoozing.some((mail) => mail.thread_id === opened.id)) setOpen(null);
            void actions.snooze(snoozing, until);
          }}
        />
      )}
    </div>
  );
}
