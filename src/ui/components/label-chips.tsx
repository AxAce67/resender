import { Inbox } from "lucide-react";
import { useLabels } from "../../lib/labels";
import type { EmailSummary } from "../../lib/mail";
import { useMailboxes } from "../../lib/mailboxes";
import { t } from "../../lib/i18n";

export function LabelChips({ mails }: { mails: EmailSummary[] }) {
  const { data = [] } = useLabels();
  const labels = data.filter(({ $id }) => mails.some((mail) => mail.labels?.includes($id)));
  return labels.map(({ $id, name, color }) => (
    <span
      key={$id}
      className="inline-flex max-w-28 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-2 text-[0.6875rem] leading-5 font-medium"
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="truncate">{name}</span>
    </span>
  ));
}

export function MailboxChips({ mails }: { mails: EmailSummary[] }) {
  const { mailboxes, hasMany } = useMailboxes();
  if (!hasMany) return null;
  return mailboxes
    .filter(({ id }) => mails.some((mail) => mail.mailboxes?.includes(id)))
    .map(({ id, name }) => (
      <span
        key={id}
        className="inline-flex max-w-28 shrink-0 items-center gap-1 rounded-full bg-selected px-2 text-[0.6875rem] leading-5 font-medium"
      >
        <Inbox size={11} aria-label={t.common.mailbox} className="shrink-0" />
        <span className="truncate">{name}</span>
      </span>
    ));
}
