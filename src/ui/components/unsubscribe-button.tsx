import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { parseAddress } from "../../lib/format";
import type { Email } from "../../lib/mail";
import { useMailboxes, type Mailbox } from "../../lib/mailboxes";
import { notify } from "../../lib/notify";
import { unsubscribeAtOnce, unsubscribeByMail, unsubscribeWay } from "../../lib/unsubscribe";
import { Dialog } from "./dialog";
import { t } from "../../lib/i18n";

const sendingAddress = ({ local, senderLocal, domain }: Mailbox) => `${local || senderLocal || "noreply"}@${domain}`;

export function UnsubscribeButton({ email }: { email: Email }) {
  const { mailboxes } = useMailboxes();
  const [isAsking, setIsAsking] = useState(false);
  const way = unsubscribeWay(email);
  const mailbox = mailboxes.find(({ id }) => email.mailboxes?.includes(id)) ?? mailboxes[0];
  const stop = useMutation({
    mutationFn: async () => {
      if (way?.kind === "one-click") await unsubscribeAtOnce(email.$id);
      else if (way?.kind === "mail") await unsubscribeByMail(email, way, mailbox.id);
    },
    onSuccess: () => {
      setIsAsking(false);
      notify(t.unsubscribe.requested);
    }
  });
  if (!way || (way.kind === "mail" && !mailbox)) return null;
  const linkClass =
    "inline-flex items-center gap-1 py-1.5 text-xs text-muted underline underline-offset-4 hover:text-ink";
  if (way.kind === "page") {
    return (
      <a href={way.url} target="_blank" rel="noreferrer noopener" className={linkClass}>
        {t.unsubscribe.openPage}
        <ExternalLink size={12} aria-hidden />
      </a>
    );
  }
  return (
    <>
      <button onClick={() => setIsAsking(true)} className={linkClass}>
        {t.unsubscribe.action}
      </button>
      {isAsking && (
        <Dialog title={t.unsubscribe.title} onClose={() => setIsAsking(false)}>
          <p className="mt-3 text-sm leading-6 wrap-anywhere text-muted">
            {way.kind === "mail"
              ? t.unsubscribe.byMail(sendingAddress(mailbox), way.to)
              : t.unsubscribe.byServer(parseAddress(email.from_address).name)}
          </p>
          {stop.error && <p className="alert mt-4 text-danger">{toErrorMessage(stop.error)}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setIsAsking(false)} className="btn">
              {t.common.cancel}
            </button>
            <button disabled={stop.isPending} onClick={() => stop.mutate()} className="btn btn-primary">
              {stop.isPending ? t.unsubscribe.pending : t.unsubscribe.confirm}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
