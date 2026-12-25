import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { parseAddress } from "../../lib/format";
import type { Email } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { setSenderRule } from "../../lib/senders";
import { ConfirmDialog } from "./confirm-dialog";
import { lang, t } from "../../lib/i18n";

const cautions: Record<string, string> = {
  spoofed: t.mailCaution.spoofed,
  program: t.mailCaution.program,
  name: t.mailCaution.name,
  brand: t.mailCaution.brand,
  link: t.mailCaution.link,
  unsigned: t.mailCaution.unsigned
};

export function MailCaution({ email }: { email: Email }) {
  const queryClient = useQueryClient();
  const [isBlocking, setIsBlocking] = useState(false);
  const reason = email.auth_result === "fail" ? "spoofed" : email.spam_reason;
  const domain = parseAddress(email.from_address).address.split("@")[1]?.toLowerCase();
  const isSpam = email.folder === "spam";
  if (!reason && !isSpam) return null;
  return (
    <div className={`alert mb-5 leading-6 ${isSpam ? "" : "text-danger"}`}>
      <p className="flex gap-2">
        <ShieldAlert size={17} aria-hidden className="mt-1 shrink-0" />
        <span>
          {[
            reason ? cautions[reason] : t.mailCaution.blocked,
            t.mailCaution.dontOpen,
            !isSpam && t.mailCaution.checkSender
          ]
            .filter(Boolean)
            .join(lang === "ja" ? "" : " ")}
        </span>
      </p>
      {isSpam && domain && (
        <button
          onClick={() => setIsBlocking(true)}
          className="mt-1 ml-6 py-1.5 text-left text-xs wrap-anywhere text-muted underline underline-offset-4 hover:text-ink"
        >
          {t.mailCaution.blockAll(domain)}
        </button>
      )}
      {isBlocking && (
        <ConfirmDialog
          title={t.mailCaution.blockTitle(domain)}
          action={t.mailCaution.block}
          busyLabel={t.mailCaution.blocking}
          onClose={() => setIsBlocking(false)}
          onConfirm={async () => {
            await setSenderRule([`@${domain}`], "blocked");
            void queryClient.invalidateQueries({ queryKey: ["blocked-senders"] });
            notify(t.mailCaution.blockedDomain(domain));
          }}
        >
          <p>{t.mailCaution.blockText}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
