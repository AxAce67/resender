import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import {
  enableReceiving,
  isDomainReady,
  isReceiving,
  removeDomain,
  saveWebhookSecret,
  useConnection,
  type ConnectionStatus,
  type DomainStatus
} from "../../lib/connection";
import type { ResendConfig } from "../../lib/mail";
import { reassignMails } from "../../lib/mailboxes";
import { notify } from "../../lib/notify";
import { resumePath } from "../../lib/setup";
import { useResendConfig } from "../../lib/use-resend-config";
import { CopyValue, KeyForm, ResendLink } from "../components/connection-parts";
import { Dialog } from "../components/dialog";
import { FormField } from "../components/form-field";
import { EmptyNote, SettingsSection } from "./section";

const keyProblems: Partial<Record<ConnectionStatus["key"], string>> = {
  invalid: "保存してあるAPIキーが使えなくなっています。新しいキーを登録してください。",
  restricted: "このキーは送信専用です。メールを受け取るには、「Full access」のキーに変えてください。",
  unreachable: "Resendに接続できず、状態を確かめられませんでした。時間をおいて開き直してください。"
};

function ManualWebhook({ config, onSaved }: { config: ResendConfig; onSaved: (saved: ResendConfig) => void }) {
  const [secret, setSecret] = useState("");
  const save = useMutation({
    mutationFn: () => saveWebhookSecret(secret),
    onSuccess: (saved) => {
      setSecret("");
      notify("Webhookシークレットを保存しました");
      onSaved(saved);
    }
  });
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-1 text-muted hover:text-ink">Webhookを自分で登録する</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="mt-3 space-y-4"
      >
        <p className="leading-6 text-muted">
          <ResendLink path="webhooks">ResendのWebhooks</ResendLink>{" "}
          に下のURLを登録し、イベントは「email.received」を選びます。表示された「Signing Secret」を貼り付けてください。
        </p>
        <dl className="rounded-xl border border-line">
          <CopyValue label="URL" value={config.webhookUrl} />
        </dl>
        <FormField
          label="Webhookシークレット"
          type="password"
          required
          autoComplete="off"
          placeholder="whsec_..."
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          error={save.error ? toErrorMessage(save.error) : undefined}
        />
        <button disabled={save.isPending} className="btn">
          シークレットを保存
        </button>
      </form>
    </details>
  );
}

function RemoveDomain({
  domain,
  config,
  onRemoved,
  onClose
}: {
  domain: string;
  config: ResendConfig;
  onRemoved: (saved: ResendConfig) => void;
  onClose: () => void;
}) {
  const remove = useMutation({
    mutationFn: () => removeDomain(domain),
    onSuccess: (saved) => {
      onRemoved(saved);
      onClose();
    }
  });
  const names = config.mailboxes.filter((mailbox) => mailbox.domain === domain).map(({ name }) => `「${name}」`);
  return (
    <Dialog title={`${domain} を外しますか？`} onClose={onClose}>
      <div className="mt-3 space-y-3 text-sm leading-6 text-muted">
        <p>
          {names.length > 0 && `受信箱${names.join("")}も消えます。`}届いたメールは消えず、「受信トレイ」で読めます。
        </p>
        <p>Resendの設定は変わりません。受信も止めるときは、Resendの画面でこのドメインの受信をオフにしてください。</p>
      </div>
      {remove.error && <p className="alert mt-4 text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          やめる
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          ドメインを外す
        </button>
      </div>
    </Dialog>
  );
}

function DeliveryNotice({ domain }: { domain: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const turnOn = useMutation({
    mutationFn: () => enableReceiving(domain),
    onSuccess: () => {
      notify("配信結果を受け取れるようになりました");
      return queryClient.invalidateQueries({ queryKey: ["connection", user?.id] });
    }
  });
  return (
    <div className="mt-6 rounded-xl border border-line p-4 text-sm leading-6">
      <p className="font-medium">送ったメールが届いたかを、確かめられるようにする</p>
      <p className="mt-1 text-muted">
        Resendに、配信結果も知らせてもらうように設定します。届かなかったときに気づけます。
      </p>
      {turnOn.error && <p className="alert mt-3 text-danger">{toErrorMessage(turnOn.error)}</p>}
      <button disabled={turnOn.isPending} onClick={() => turnOn.mutate()} className="btn mt-3">
        {turnOn.isPending ? "設定中..." : "オンにする"}
      </button>
    </div>
  );
}

function describeDomain(domain: DomainStatus, hasWebhook: boolean) {
  if (domain.state === "missing") return "今のResendアカウントに、このドメインがありません。";
  if (hasWebhook && isDomainReady(domain)) return "送信も受信も使えます。";
  if (domain.state === "ready") return "送信できます。受信の設定が残っています。";
  return "DNSの設定が残っています。";
}

export function ConnectionSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { config, isLoading: isConfigLoading, error: configError } = useResendConfig();
  const [isEditingKey, setIsEditingKey] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const { data: status, isLoading, error } = useConnection();

  function onSaved(saved: ResendConfig) {
    queryClient.setQueryData(["resend-config", user?.id], saved);
    return queryClient.invalidateQueries({ queryKey: ["connection", user?.id] });
  }

  if (isLoading || isConfigLoading) return <p className="text-sm text-muted">Resendの状態を確かめています...</p>;
  if (error || configError || !status || !config) {
    return <p className="alert text-danger">状態を取得できませんでした: {toErrorMessage(error ?? configError)}</p>;
  }
  if (!config.hasApiKey) {
    return (
      <SettingsSection
        title="Resendとの接続"
        description="ResendのAPIキーと、使いたいアドレスを用意してください。残りは画面の案内どおりに進めれば終わります。"
      >
        <Link to="/mailboxes/new" className="btn btn-primary">
          Resendとつなぐ
        </Link>
      </SettingsSection>
    );
  }

  const live = status.key === "ok" ? status : null;
  const problem = keyProblems[status.key];
  const isKeyOpen = isEditingKey || status.key === "invalid";

  return (
    <>
      <SettingsSection
        title="Resendとの接続"
        description={isReceiving(status) ? "送信も受信も使えます。" : undefined}
        action={
          !isKeyOpen && (
            <button onClick={() => setIsEditingKey(true)} className="btn">
              APIキーを変更
            </button>
          )
        }
      >
        <p className={`text-sm leading-6 ${problem ? "text-danger" : "text-muted"}`}>
          {problem ?? "APIキーは登録済みです。"}
        </p>
        {isKeyOpen && (
          <div className="mt-4">
            <KeyForm
              submitLabel="保存する"
              onSaved={() => {
                setIsEditingKey(false);
                notify("APIキーを保存しました");
              }}
              onCancel={isEditingKey ? () => setIsEditingKey(false) : undefined}
            />
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title="ドメイン"
        action={
          <Link to="/mailboxes/new" className="btn">
            <Plus size={17} />
            ドメインを追加
          </Link>
        }
      >
        {!config.domains.length && (
          <EmptyNote>まだありません。追加すると、メールを送受信できるようになります。</EmptyNote>
        )}
        <ul className="divide-y divide-line rounded-xl border border-line empty:hidden">
          {config.domains.map((name) => {
            const domain = live?.domains.find((item) => item.name === name);
            const isDone = !domain || (live!.webhook && isDomainReady(domain));
            return (
              <li key={name} className="flex min-h-16 items-center gap-2 border-line py-3 pr-2 pl-4 text-sm">
                <div className="min-w-0 flex-1 leading-6">
                  <p className="font-medium wrap-anywhere">{name}</p>
                  {domain && <p className="text-muted">{describeDomain(domain, live!.webhook)}</p>}
                </div>
                {!isDone && (
                  <Link
                    to={resumePath(name, config.mailboxes)}
                    aria-label={`${name} の設定を続ける`}
                    className="btn h-8"
                  >
                    続ける
                  </Link>
                )}
                {config.domains.length > 1 && (
                  <button
                    onClick={() => setRemoving(name)}
                    aria-label={`${name} を外す`}
                    title="外す"
                    className="icon-btn"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {live?.webhook && live.deliveries === false && config.domains.length > 0 && (
          <DeliveryNotice domain={config.domains[0]} />
        )}
        {live && !live.webhook && config.domains.length > 0 && (
          <div className="mt-6">
            <ManualWebhook config={config} onSaved={(saved) => void onSaved(saved)} />
          </div>
        )}
      </SettingsSection>
      {removing && (
        <RemoveDomain
          domain={removing}
          config={config}
          onRemoved={(saved) => {
            void onSaved(saved);
            void reassignMails(queryClient);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
