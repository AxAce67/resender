import { Fragment, lazy, Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  EllipsisVertical,
  Forward,
  Inbox,
  Mail,
  Printer,
  Reply,
  ReplyAll,
  ShieldAlert,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
  UserPlus
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { formatFullDate, formatListDate, formatShortDateTime, isAddress, parseAddress } from "../../lib/format";
import { useContacts, type Person } from "../../lib/contacts";
import { newDraftId } from "../../lib/drafts";
import { cancelScheduled, listThread, pendingSchedule, type Email, type EmailSummary } from "../../lib/mail";
import { isOwnAddress } from "../../lib/mailboxes";
import { notify } from "../../lib/notify";
import { printMails } from "../../lib/print";
import { useMailActions } from "../../lib/use-mail-actions";
import { useResendConfig } from "../../lib/use-resend-config";
import { useShortcuts } from "../../lib/use-shortcuts";
import { Avatar } from "./avatar";
import { ContactDialog } from "./contact-dialog";
import { DeleteForeverDialog } from "./delete-forever";
import { LabelChips, MailboxChips } from "./label-chips";
import { MailCaution } from "./mail-caution";
import { Menu } from "./menu";
import { UnsubscribeButton } from "./unsubscribe-button";
import { DeliveryStatus } from "./delivery-status";
import { EmailContent } from "./email-content";
import { t } from "../../lib/i18n";

const Composer = lazy(() => import("./composer").then(({ Composer }) => ({ default: Composer })));

const replyActions = [
  { mode: "reply", label: t.common.reply, icon: Reply },
  { mode: "replyAll", label: t.common.replyAll, icon: ReplyAll },
  { mode: "forward", label: t.common.forward, icon: Forward }
];

const toolClass = "icon-btn @min-[700px]:w-auto @min-[700px]:gap-1.5 @min-[700px]:px-2";

const ToolLabel = ({ children }: { children: string }) => (
  <span className="hidden text-xs font-medium whitespace-nowrap @min-[700px]:inline">{children}</span>
);

function ScheduledNotice({ email, until }: { email: Email; until: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const cancel = useMutation({
    mutationFn: () => cancelScheduled(email.$id),
    onSuccess: ({ draftId }) => {
      for (const key of ["emails", "thread", "drafts", "sidebar-counts"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      notify(t.reader.canceled);
      navigate(`/compose?${new URLSearchParams({ draft: draftId })}`);
    }
  });
  return (
    <div className="alert mb-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>{t.reader.sendsAt(formatShortDateTime(until))}</p>
        <button disabled={cancel.isPending} onClick={() => cancel.mutate()} className="btn">
          {cancel.isPending ? t.reader.canceling : t.reader.cancelSchedule}
        </button>
      </div>
      {cancel.error && <p className="mt-2 text-danger">{toErrorMessage(cancel.error)}</p>}
    </div>
  );
}

function AddContact({ name, address }: Person) {
  const { data } = useContacts();
  const [isAdding, setIsAdding] = useState(false);
  if (!data || !isAddress(address) || data.some((contact) => contact.address === address.toLowerCase())) return null;
  return (
    <>
      <button onClick={() => setIsAdding(true)} className="btn mt-2 h-9 text-xs">
        <UserPlus size={15} />
        {t.contacts.add}
      </button>
      {isAdding && <ContactDialog contact={{ name: name.slice(0, 100), address }} onClose={() => setIsAdding(false)} />}
    </>
  );
}

function Message({ email, startsOpen }: { email: Email; startsOpen: boolean }) {
  const [isOpen, setIsOpen] = useState(startsOpen || !email.is_read);
  const from = parseAddress(email.from_address);
  const scheduledFor = pendingSchedule(email);
  const people: Array<[string, string[]]> = [
    [t.common.from, [email.from_address]],
    [t.reader.replyTo, email.reply_to ?? []],
    [t.common.to, email.to_addresses],
    ["Cc", email.cc_addresses],
    ["Bcc", email.bcc_addresses ?? []]
  ];
  const names = (list: string[]) => list.map((item) => parseAddress(item).name).join(", ");

  return (
    <article className="border-t border-line first:border-t-0">
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-hover/50 sm:px-8"
      >
        <Avatar name={from.name} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-sm font-semibold">{from.name}</span>
            {isOpen && from.name !== from.address && (
              <span className="hidden truncate text-xs text-muted sm:inline">{from.address}</span>
            )}
            <time
              dateTime={email.date}
              title={formatFullDate(email.date)}
              className="ml-auto shrink-0 text-xs text-muted"
            >
              {formatListDate(email.date)}
            </time>
          </span>
          {isOpen && from.name !== from.address && (
            <span className="mt-0.5 block text-xs wrap-anywhere text-muted sm:hidden">{from.address}</span>
          )}
          <span className="mt-0.5 block truncate text-xs text-muted">
            {isOpen
              ? t.reader.recipients(
                  names(email.to_addresses),
                  email.cc_addresses.length ? ` / Cc: ${names(email.cc_addresses)}` : ""
                )
              : email.snippet}
          </span>
        </span>
      </button>
      {isOpen && (
        <div className="px-5 pb-6 sm:pr-8 sm:pl-20">
          <details className="-mt-2 mb-3 text-xs text-muted">
            <summary className="w-fit cursor-pointer py-1 hover:text-ink">{t.reader.details}</summary>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg bg-canvas p-3 leading-5">
              {people
                .filter(([, list]) => list.length > 0)
                .map(([label, list]) => (
                  <Fragment key={label}>
                    <dt>{label}</dt>
                    <dd className="wrap-anywhere text-ink">{list.join(", ")}</dd>
                  </Fragment>
                ))}
              <dt>{t.reader.date}</dt>
              <dd className="text-ink">{formatFullDate(email.date)}</dd>
            </dl>
            <AddContact name={from.name === from.address ? "" : from.name} address={from.address} />
          </details>
          <MailCaution email={email} />
          {scheduledFor && <ScheduledNotice email={email} until={scheduledFor} />}
          <DeliveryStatus email={email} />
          <div className="mb-3 empty:hidden">
            <UnsubscribeButton email={email} />
          </div>
          <EmailContent email={email} />
        </div>
      )}
    </article>
  );
}

type ReaderProps = {
  mails: EmailSummary[];
  expandMails: boolean;
  hasShortcuts: boolean;
  onSnooze: () => void;
  onLabel: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
};

export function Reader({
  mails,
  expandMails,
  hasShortcuts,
  onSnooze,
  onLabel,
  onPrevious,
  onNext,
  onClose
}: ReaderProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const actions = useMailActions();
  const domains = useResendConfig().config?.domains ?? [];
  const [searchParams, setSearchParams] = useSearchParams();
  const threadId = mails[0].thread_id;
  const {
    data: thread,
    isLoading,
    error
  } = useQuery({
    queryKey: ["thread", user?.id, threadId],
    enabled: Boolean(user),
    queryFn: () => listThread(user!.id, threadId)
  });
  // A forged reply in Spam must not look like part of the conversation, or receive the answer
  const isListed = (email: Email) => mails.some((mail) => mail.$id === email.$id);
  const visible = thread?.filter((email) => (email.folder !== "trash" && email.folder !== "spam") || isListed(email));
  const hiddenCount = (thread?.length ?? 0) - (visible?.length ?? 0);
  // Mail to oneself is stored as sent and as received. Show it once, preferring the copy in the open list
  const rank = (email: Email) => Number(isListed(email)) * 2 + Number(email.folder !== "sent");
  const data = visible?.filter(
    (email) =>
      !email.message_id || !visible.some((other) => other.message_id === email.message_id && rank(other) > rank(email))
  );
  const last = data?.at(-1);
  const everyone = last ? [...last.to_addresses, ...last.cc_addresses] : [];
  const hasOthers =
    everyone.length > 1 || !everyone.concat(last?.from_address ?? []).some((address) => isOwnAddress(domains, address));
  const [isDeleting, setIsDeleting] = useState(false);
  const isStarred = mails.some((mail) => mail.is_starred);
  const folder = mails[0].folder;
  const canSnooze = folder === "inbox" || folder === "archive" || folder === "snoozed";
  const isSpam = folder === "spam";
  const isPutAway = isSpam || folder === "archive" || folder === "trash" || folder === "snoozed";

  function closeAnd(action: Promise<unknown>) {
    onClose();
    void action;
  }
  const putAway = () =>
    closeAnd(isSpam ? actions.unmarkSpam(mails) : isPutAway ? actions.restore(mails) : actions.archive(mails));
  const markSpam = () => closeAnd(actions.markSpam(mails));
  const trash = () => closeAnd(actions.trash(mails));
  const markUnread = () => closeAnd(actions.update([mails[0]], { is_read: false }));
  const toggleStar = () =>
    void actions.update(isStarred ? mails.filter((mail) => mail.is_starred) : [mails[0]], {
      is_starred: !isStarred
    });
  const reply = {
    mode: searchParams.get("reply"),
    draftId: searchParams.get("draft"),
    emailId: searchParams.get("to")
  };

  function compose(mode: string) {
    if (!last || reply.mode) return;
    if (!window.matchMedia("(min-width: 64rem)").matches) {
      navigate(`/compose?${new URLSearchParams({ mode, email: last.$id })}`);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set("reply", mode);
    next.set("draft", newDraftId());
    next.set("to", last.$id);
    setSearchParams(next);
  }

  function closeReply() {
    const next = new URLSearchParams(window.location.search);
    for (const key of ["reply", "draft", "to"]) next.delete(key);
    setSearchParams(next, { replace: true });
  }

  useShortcuts(
    hasShortcuts
      ? {
          e: putAway,
          "#": folder !== "trash" && trash,
          "!": canSnooze && markSpam,
          b: canSnooze && onSnooze,
          l: onLabel,
          s: toggleStar,
          U: markUnread,
          r: () => compose("reply"),
          a: () => compose("replyAll"),
          f: () => compose("forward")
        }
      : {}
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="@container shrink-0 border-b border-line">
        <div className="flex h-13 items-center gap-0.5 px-2 *:min-w-0 *:shrink sm:px-4">
          <button onClick={onClose} aria-label={t.reader.back} title={t.reader.back} className="icon-btn lg:hidden">
            <ArrowLeft size={18} />
          </button>
          {isPutAway ? (
            <button
              onClick={putAway}
              aria-label={isSpam ? t.common.notSpam : t.common.restore}
              title={isSpam ? t.common.notSpam : t.common.restore}
              className={toolClass}
            >
              {isSpam ? <ShieldCheck size={18} /> : <Inbox size={18} />}
              <ToolLabel>{isSpam ? t.common.notSpam : t.reader.restoreShort}</ToolLabel>
            </button>
          ) : (
            <button onClick={putAway} aria-label={t.common.archive} title={t.common.archive} className={toolClass}>
              <Archive size={18} />
              <ToolLabel>{t.common.archive}</ToolLabel>
            </button>
          )}
          {folder !== "trash" && (
            <button onClick={trash} aria-label={t.common.toTrash} title={t.common.toTrash} className={toolClass}>
              <Trash2 size={18} />
              <ToolLabel>{t.common.trash}</ToolLabel>
            </button>
          )}
          {canSnooze && (
            <>
              <button onClick={markSpam} aria-label={t.common.toSpam} title={t.common.toSpam} className={toolClass}>
                <ShieldAlert size={18} />
                <ToolLabel>{t.common.spam}</ToolLabel>
              </button>
              <button onClick={onSnooze} aria-label={t.common.snooze} title={t.common.snooze} className={toolClass}>
                <Clock size={18} />
                <ToolLabel>{t.common.snooze}</ToolLabel>
              </button>
            </>
          )}
          <button onClick={onLabel} aria-label={t.common.labels} title={t.common.labels} className={toolClass}>
            <Tag size={18} />
            <ToolLabel>{t.common.labels}</ToolLabel>
          </button>
          <button
            onClick={markUnread}
            aria-label={t.common.markUnread}
            title={t.common.markUnread}
            className={toolClass}
          >
            <Mail size={18} />
            <ToolLabel>{t.common.unread}</ToolLabel>
          </button>
          <button
            onClick={toggleStar}
            aria-label={isStarred ? t.common.unstar : t.common.star}
            title={isStarred ? t.common.unstar : t.common.star}
            className="icon-btn ml-auto"
          >
            <Star size={18} className={isStarred ? "fill-ink text-ink" : ""} />
          </button>
          <Menu
            label={t.reader.moreActions}
            icon={<EllipsisVertical size={18} />}
            items={[
              {
                label: t.reader.print,
                icon: Printer,
                run: () => {
                  if (data) printMails(data).catch((reason) => notify(t.reader.printFailed(toErrorMessage(reason))));
                }
              },
              ...(folder === "trash" || isSpam
                ? [{ label: t.common.deleteForever, icon: Trash2, run: () => setIsDeleting(true) }]
                : [])
            ]}
          />
          <button
            onClick={onPrevious}
            disabled={!onPrevious}
            aria-label={t.reader.previous}
            title={t.reader.previousHint}
            className="icon-btn hidden lg:inline-flex"
          >
            <ChevronUp size={19} />
          </button>
          <button
            onClick={onNext}
            disabled={!onNext}
            aria-label={t.reader.next}
            title={t.reader.nextHint}
            className="icon-btn hidden lg:inline-flex"
          >
            <ChevronDown size={19} />
          </button>
        </div>
      </div>

      {isDeleting && (
        <DeleteForeverDialog
          mails={mails.filter((mail) => mail.folder === "trash" || mail.folder === "spam")}
          onClose={() => setIsDeleting(false)}
          onDone={onClose}
        />
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl">
          <h1 className="px-5 pt-6 pb-3 text-xl leading-snug font-bold wrap-anywhere sm:px-8 sm:text-2xl">
            {mails[0].subject || t.common.noSubject}
          </h1>
          <div className="flex flex-wrap gap-1.5 px-5 pb-3 empty:hidden sm:px-8">
            <MailboxChips mails={mails} />
            <LabelChips mails={mails} />
          </div>
          {isLoading && <p className="px-5 py-4 text-sm text-muted sm:px-8">{t.common.loading}</p>}
          {error && (
            <p className="alert mx-5 text-danger sm:mx-8">
              {t.reader.bodyFailed} {toErrorMessage(error)}
            </p>
          )}
          {hiddenCount > 0 && <p className="px-5 pb-3 text-xs text-muted sm:px-8">{t.reader.hidden(hiddenCount)}</p>}
          {data?.map((email) => (
            <Message
              key={email.$id}
              email={email}
              startsOpen={email === last || (expandMails && mails.some((mail) => mail.$id === email.$id))}
            />
          ))}
          {reply.mode && reply.draftId && (
            <div className="px-5 pt-2 pb-8 sm:px-8">
              <Suspense fallback={<p className="text-sm text-muted">{t.common.loading}</p>}>
                <Composer
                  draftId={reply.draftId}
                  emailId={reply.emailId}
                  mode={reply.mode}
                  isInline
                  onLeave={closeReply}
                />
              </Suspense>
            </div>
          )}
          {last && !reply.mode && (
            <div className="flex gap-2 px-5 pt-2 pb-8 sm:pr-8 sm:pl-20">
              {replyActions
                .filter(({ mode }) => mode !== "replyAll" || hasOthers)
                .map(({ mode, label, icon: Icon }) => (
                  <button
                    key={mode}
                    onClick={() => compose(mode)}
                    className="btn max-sm:flex-1 max-sm:gap-1.5 max-sm:px-2"
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
