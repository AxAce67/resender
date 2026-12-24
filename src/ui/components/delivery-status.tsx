import { useQuery } from "@tanstack/react-query";
import { Check, CircleAlert, Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { describeReason, listDeliveries } from "../../lib/deliveries";
import type { Email, EmailSummary } from "../../lib/mail";

export function DeliveryBadge({ mails }: { mails: EmailSummary[] }) {
  const hasFailed = mails.some(({ delivery }) => delivery === "failed");
  if (!hasFailed && !mails.some(({ delivery }) => delivery === "delayed")) return null;
  return (
    <span
      className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${hasFailed ? "text-danger" : "text-muted"}`}
    >
      {hasFailed ? <CircleAlert size={13} aria-hidden /> : <Clock size={13} aria-hidden />}
      {hasFailed ? "届きませんでした" : "遅れています"}
    </span>
  );
}

export function DeliveryStatus({ email }: { email: Email }) {
  const navigate = useNavigate();
  const { data = [] } = useQuery({
    queryKey: ["deliveries", email.$id],
    enabled: Boolean(email.delivery),
    queryFn: () => listDeliveries(email.$id)
  });
  if (!email.delivery) return null;
  const failed = data.filter(({ status }) => status === "bounced");
  const delayed = data.filter(({ status }) => status === "delayed");
  const complained = data.filter(({ status }) => status === "complained");

  return (
    <>
      {email.delivery === "delivered" && !complained.length && (
        <p className="mb-4 flex items-center gap-1.5 text-xs text-muted">
          <Check size={14} aria-hidden />
          相手のサーバーに届きました
        </p>
      )}
      {failed.length > 0 && (
        <div className="mb-5 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-6">
          <p className="flex items-center gap-2 font-bold text-danger">
            <CircleAlert size={18} aria-hidden className="shrink-0" />
            メールが届きませんでした
          </p>
          <ul className="mt-2 space-y-3">
            {failed.map(({ $id, address, reason, detail }) => (
              <li key={$id}>
                <p className="font-medium wrap-anywhere">{address}</p>
                <p className="text-muted">{describeReason(reason)}</p>
                {detail && (
                  <details className="mt-1 text-xs text-muted">
                    <summary className="cursor-pointer hover:text-ink">相手のサーバーの返事</summary>
                    <p className="mt-1 font-mono leading-5 wrap-anywhere whitespace-pre-wrap">{detail}</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
          <button
            onClick={() => navigate(`/compose?${new URLSearchParams({ mode: "resend", email: email.$id })}`)}
            className="btn mt-4"
          >
            宛先を直して送り直す
          </button>
        </div>
      )}
      {delayed.length > 0 && (
        <p className="alert mb-5 leading-6 wrap-anywhere">
          {delayed.map(({ address }) => address).join("、")} への配信が遅れています。Resendが自動で送り直しています。
        </p>
      )}
      {complained.length > 0 && (
        <p className="alert mb-5 leading-6 wrap-anywhere">
          {complained.map(({ address }) => address).join("、")} が、このメールを迷惑メールとして報告しました。
        </p>
      )}
    </>
  );
}
