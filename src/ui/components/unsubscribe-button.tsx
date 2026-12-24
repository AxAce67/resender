import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { parseAddress } from "../../lib/format";
import type { Email } from "../../lib/mail";
import { useMailboxes } from "../../lib/mailboxes";
import { notify } from "../../lib/notify";
import { unsubscribeAtOnce, unsubscribeByMail, unsubscribeWay } from "../../lib/unsubscribe";
import { Dialog } from "./dialog";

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
      notify("配信停止を頼みました。止まるまで数日かかることがあります");
    }
  });
  if (!way || (way.kind === "mail" && !mailbox)) return null;
  const linkClass =
    "inline-flex items-center gap-1 py-1.5 text-xs text-muted underline underline-offset-4 hover:text-ink";
  if (way.kind === "page") {
    return (
      <a href={way.url} target="_blank" rel="noreferrer noopener" className={linkClass}>
        配信停止のページを開く
        <ExternalLink size={12} aria-hidden />
      </a>
    );
  }
  return (
    <>
      <button onClick={() => setIsAsking(true)} className={linkClass}>
        配信を停止する
      </button>
      {isAsking && (
        <Dialog title="配信を停止しますか？" onClose={() => setIsAsking(false)}>
          <p className="mt-3 text-sm leading-6 wrap-anywhere text-muted">
            {way.kind === "mail"
              ? `${mailbox.local || mailbox.senderLocal || "noreply"}@${mailbox.domain} から ${way.to} に、停止を頼むメールを送ります。`
              : `${parseAddress(email.from_address).name} に、配信の停止を頼みます。届いているメールは消えません。`}
          </p>
          {stop.error && <p className="alert mt-4 text-danger">{toErrorMessage(stop.error)}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setIsAsking(false)} className="btn">
              やめる
            </button>
            <button disabled={stop.isPending} onClick={() => stop.mutate()} className="btn btn-primary">
              {stop.isPending ? "依頼中..." : "停止する"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
