import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { parseAddress } from "../../lib/format";
import type { Email } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { setSenderRule } from "../../lib/senders";
import { ConfirmDialog } from "./confirm-dialog";

const cautions: Record<string, string> = {
  spoofed: "差出人がなりすまされている可能性があります。",
  program: "開くと危険なことのある、プログラムのファイルが付いています。",
  name: "差出人の名前に、実際とは別のメールアドレスが書かれています。",
  brand: "有名な会社の名前ですが、その会社のものではないアドレスから届いています。",
  link: "書かれているURLと、実際に開く先が違うリンクがあります。",
  unsigned: "本当の差出人かどうかを確かめられませんでした。"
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
          {reason ? cautions[reason] : "ブロックした差出人か、迷惑メールに移したメールです。"}
          リンクや添付ファイルは開かないでください。
          {!isSpam && "心当たりがあるときは、別の方法で本人に確かめてください。"}
        </span>
      </p>
      {isSpam && domain && (
        <button
          onClick={() => setIsBlocking(true)}
          className="mt-1 ml-6 py-1.5 text-left text-xs wrap-anywhere text-muted underline underline-offset-4 hover:text-ink"
        >
          @{domain} をまとめてブロックする
        </button>
      )}
      {isBlocking && (
        <ConfirmDialog
          title={`@${domain} をブロックしますか？`}
          action="ブロックする"
          busyLabel="設定中..."
          onClose={() => setIsBlocking(false)}
          onConfirm={async () => {
            await setSenderRule([`@${domain}`], "blocked");
            void queryClient.invalidateQueries({ queryKey: ["blocked-senders"] });
            notify(`@${domain} をブロックしました`);
          }}
        >
          <p>このドメインから届くメールを、すべて迷惑メールに入れます。設定の「ブロック」で解除できます。</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
