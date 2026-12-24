import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, LoaderCircle, LogOut, X } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { callApi, toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import {
  isDomainReady,
  unfinishedDomains,
  useConnection,
  useDomainChoices,
  useDomainStatus,
  type SetupResult
} from "../../lib/connection";
import { hasReceived } from "../../lib/mail";
import { describeMailbox, reassignMails, senderAddress, type Mailbox } from "../../lib/mailboxes";
import { getLastPage, postponeSetup } from "../../lib/setup";
import { useResendConfig } from "../../lib/use-resend-config";
import { Brand } from "../components/brand";
import { KeyForm, ResendLink } from "../components/connection-parts";
import { MailboxForm, type MailboxValues } from "../components/mailbox-form";
import { SignOutDialog } from "../components/sign-out-dialog";
import { AddressStep, emptyDraft, type AddressDraft } from "../setup/address-step";
import { DnsStep } from "../setup/dns-step";
import { StepBody } from "../setup/step-body";

type StepId = "welcome" | "key" | "address" | "dns" | "sender" | "done";

const stepLabels: Record<StepId, string> = {
  welcome: "はじめに",
  key: "APIキー",
  address: "アドレス",
  dns: "DNS",
  sender: "差出人",
  done: "確認"
};

function Progress({ steps, current }: { steps: StepId[]; current: StepId }) {
  const position = steps.indexOf(current);
  return (
    <ol aria-label="手順" className="flex gap-1.5">
      {steps.map((id, index) => (
        <li
          key={id}
          aria-current={index === position ? "step" : undefined}
          className={`flex-1 border-t-3 pt-2 text-xs ${
            index <= position ? "border-ink" : "border-line text-muted"
          } ${index === position ? "font-bold" : ""}`}
        >
          {stepLabels[id]}
          {index < position && <span className="sr-only">（完了）</span>}
        </li>
      ))}
    </ol>
  );
}

const TEST_LIMIT_MS = 3 * 60_000;

function MailTest({ mailbox, address }: { mailbox: Mailbox; address: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isLate, setIsLate] = useState(false);
  const send = useMutation({
    mutationFn: async () => {
      const subject = `Resenderのテスト ${new Date().toLocaleString("ja-JP")}`;
      await callApi("POST", "/send", {
        to: [address],
        subject,
        text: "このメールが届いたら、送信も受信も使えます。",
        mailboxId: mailbox.id,
        fromLocal: address.split("@")[0],
        requestId: crypto.randomUUID()
      });
      return subject;
    },
    onMutate: () => setIsLate(false)
  });
  const subject = send.data;
  const { data: hasArrived } = useQuery({
    queryKey: ["mail-test", user?.id, subject],
    enabled: Boolean(user && subject),
    queryFn: () => hasReceived(user!.id, subject!),
    refetchInterval: ({ state }) => (state.data || isLate ? false : 4000)
  });
  useEffect(() => {
    if (!subject || hasArrived) return;
    const timer = window.setTimeout(() => setIsLate(true), TEST_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, [subject, hasArrived]);
  useEffect(() => {
    if (hasArrived)
      for (const key of ["emails", "sidebar-counts"]) void queryClient.invalidateQueries({ queryKey: [key] });
  }, [hasArrived, queryClient]);

  return (
    <div className="rounded-xl border border-line p-5">
      <h2 className="font-bold">テストメールで確かめる</h2>
      <p className="mt-1.5 text-sm leading-6 wrap-anywhere text-muted">
        {address} から同じアドレスに1通送り、届くまでを確かめます。
      </p>
      {subject && (
        <ul role="status" className="mt-4 space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <Check size={17} strokeWidth={3} aria-hidden /> 送信しました
          </li>
          <li className="flex items-center gap-2">
            {hasArrived ? (
              <>
                <Check size={17} strokeWidth={3} aria-hidden /> 届きました。送信も受信も使えます
              </>
            ) : isLate ? (
              <>
                <CircleAlert size={17} aria-hidden className="shrink-0 text-danger" />
                まだ届いていません。少し待ってから受信トレイを確認するか、もう一度送ってください
              </>
            ) : (
              <>
                <LoaderCircle size={17} aria-hidden className="motion-safe:animate-spin" /> 届くのを待っています...
              </>
            )}
          </li>
        </ul>
      )}
      {send.error && <p className="alert mt-4 text-danger">{toErrorMessage(send.error)}</p>}
      {(!subject || isLate) && !hasArrived && (
        <button disabled={send.isPending} onClick={() => send.mutate()} className="btn mt-4">
          {send.isPending ? "送信中..." : isLate ? "もう一度送る" : "テストメールを送る"}
        </button>
      )}
    </div>
  );
}

function DoneStep({ mailbox, dnsPath }: { mailbox: Mailbox; dnsPath: string }) {
  const { user } = useAuth();
  const { data: status, isLoading } = useDomainStatus(mailbox.domain);
  const address = senderAddress(mailbox, "", user?.email.split("@")[0] || "noreply");
  if (isLoading) return <p className="mt-9 text-sm text-muted">Resendの状態を確かめています...</p>;
  const domain = status?.key === "ok" ? status.domains[0] : undefined;
  const isReady = Boolean(status?.key === "ok" && status.webhook && domain && isDomainReady(domain));

  return (
    <StepBody
      title={isReady || !domain ? `「${mailbox.name}」ができました` : "あとは、DNSの確認を待つだけです"}
      lead={
        isReady
          ? `${describeMailbox(mailbox)} 宛てのメールが、この受信箱に届きます。`
          : domain
            ? `受信箱「${mailbox.name}」はできています。DNSの確認が終わると、メールを送受信できます。`
            : "送信専用のキーなので、送信だけができます。"
      }
    >
      {isReady ? (
        <MailTest mailbox={mailbox} address={address} />
      ) : (
        domain && (
          <Link to={dnsPath} className="btn">
            DNSレコードを見る
          </Link>
        )
      )}
      <div className="mt-7 flex flex-wrap gap-2">
        <Link to={`/inbox?box=${mailbox.id}`} className="btn btn-primary">
          受信箱を開く
        </Link>
        <Link to="/mailboxes/new" className="btn">
          別の受信箱を追加
        </Link>
      </div>
    </StepBody>
  );
}

const needs = [
  ["Resendのアカウント", "メールの配送に使います。APIキーを1つ作って、次の画面に貼り付けます。"],
  [
    "自分のドメイン",
    "DNSを変更できるものが必要です。今のメールで使用中なら、サブドメインを使えます。持っていないときの買い方も、途中で案内します。"
  ]
];

function Welcome({ onStart, onLater }: { onStart: () => void; onLater: () => void }) {
  return (
    <section>
      <h1 className="text-3xl leading-tight font-bold">自分のドメインで、メールを始める</h1>
      <p className="mt-4 text-sm leading-7 text-muted">
        shop@example.com
        のようなアドレスで、メールの受信、返信、送信ができるようになります。設定は、画面の案内どおりに1つずつ進めます。
      </p>
      <h2 className="mt-10 text-sm font-bold">用意するもの</h2>
      <dl className="mt-3 divide-y divide-line border-y border-line">
        {needs.map(([name, text]) => (
          <div key={name} className="gap-6 border-line py-4 text-sm leading-6 sm:grid sm:grid-cols-[10rem_1fr]">
            <dt className="font-medium">{name}</dt>
            <dd className="text-muted">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-7 text-muted">
        DNSの反映には、数分から数時間かかることがあります。途中で閉じても、続きから再開できます。
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        <button onClick={onStart} className="btn btn-primary px-8">
          はじめる
        </button>
        <button onClick={onLater} className="btn border-transparent">
          あとで設定する
        </button>
      </div>
    </section>
  );
}

function SetupFrame({ onLater, isFirst, children }: { onLater?: () => void; isFirst: boolean; children: ReactNode }) {
  const [isLeaving, setIsLeaving] = useState(false);
  return (
    <div className="flex h-dvh flex-col bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-1 px-4 sm:px-6">
        <Brand />
        <div className="ml-auto flex items-center gap-1">
          {onLater && (
            <button onClick={onLater} className="btn border-transparent px-3 text-muted">
              あとで設定する
            </button>
          )}
          {isFirst ? (
            <button onClick={() => setIsLeaving(true)} aria-label="ログアウト" title="ログアウト" className="icon-btn">
              <LogOut size={17} />
            </button>
          ) : (
            <Link to={getLastPage()} className="btn border-transparent px-3 text-muted">
              <X size={17} />
              閉じる
            </Link>
          )}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      {isLeaving && <SignOutDialog onClose={() => setIsLeaving(false)} />}
    </div>
  );
}

function KeyStep({ hasKey, onNext }: { hasKey: boolean; onNext: () => void }) {
  const [isChanging, setIsChanging] = useState(false);
  if (hasKey && !isChanging) {
    return (
      <StepBody
        title="Resendとつながっています"
        lead="APIキーは、使えることを確かめて保存してあります。安全のため、画面には表示しません。"
      >
        <div className="flex flex-wrap gap-2">
          <button onClick={onNext} className="btn btn-primary px-6">
            次へ
          </button>
          <button onClick={() => setIsChanging(true)} className="btn">
            別のキーに変える
          </button>
        </div>
      </StepBody>
    );
  }
  return (
    <StepBody title="Resendとつなぐ" lead="メールの配送には、あなたのResendアカウントを使います。">
      <KeyForm onSaved={onNext} onCancel={hasKey ? () => setIsChanging(false) : undefined} />
      <p className="mt-8 text-sm text-muted">
        アカウントがないときは、<ResendLink path="signup">Resendに登録</ResendLink> してください。
      </p>
    </StepBody>
  );
}

const draftOf = (mailbox: Mailbox, fallback: string): AddressDraft => ({
  ...emptyDraft,
  typed: mailbox.local || mailbox.senderLocal || fallback,
  picked: mailbox.domain,
  takesRest: !mailbox.local
});

export function NewMailboxPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { config, isLoading, error } = useResendConfig();
  const { data: connection } = useConnection();
  const [addressDraft, setAddressDraft] = useState<{ box: string; draft: AddressDraft } | null>(null);
  const [senderDraft, setSenderDraft] = useState<Partial<MailboxValues> | null>(null);
  const [startedEmpty, setStartedEmpty] = useState<boolean | null>(null);
  if (config && startedEmpty === null) setStartedEmpty(!config.mailboxes.length);
  const unfinished = unfinishedDomains(connection);
  const isFirst =
    !config?.mailboxes.length || (config.mailboxes.length === 1 && (startedEmpty || unfinished.length > 0));

  const mailbox = config?.mailboxes.find(({ id }) => id === params.get("box"));
  const domain = mailbox?.domain ?? config?.domains.find((name) => name === params.get("domain"));
  const asked = params.get("step");
  let step: StepId = "address";
  if (asked === "welcome" && isFirst) step = "welcome";
  else if (config && !config.hasApiKey) step = asked === null ? "welcome" : "key";
  else if (asked === "key" && isFirst) step = "key";
  else if (asked === "dns" && domain) step = "dns";
  else if (asked === "sender" && mailbox) step = "sender";
  else if (asked === "done" && mailbox) step = "done";
  const choices = useDomainChoices(Boolean(config?.hasApiKey) && step === "address");

  useEffect(() => {
    document.title = `${isFirst ? "Resendとつなぐ" : "受信箱を追加"} - Resender`;
  }, [isFirst]);

  if (isLoading) return <p className="p-6 text-sm text-muted">読み込み中...</p>;
  if (error || !config) {
    return <p className="alert m-6 text-danger">設定を取得できませんでした: {toErrorMessage(error)}</p>;
  }

  const isSendOnly = choices.data?.restricted || connection?.key === "restricted";
  const steps = (["key", "address", "dns", "sender", "done"] as const).filter(
    (id) => !(id === "key" && !isFirst) && !(id === "dns" && isSendOnly)
  );
  const pathTo = (next: StepId, box = mailbox?.id) =>
    `?${new URLSearchParams({ step: next, ...(box && { box }), ...(!box && domain && { domain }) })}`;
  const go = (next: StepId, box?: string) => setParams(pathTo(next, box));

  const hasDns = Boolean(domain && !isSendOnly && (startedEmpty || unfinished.includes(domain)));
  const previous: Record<StepId, StepId | null> = {
    welcome: null,
    key: "welcome",
    address: isFirst ? "key" : null,
    dns: mailbox ? "address" : null,
    sender: hasDns ? "dns" : "address",
    done: "sender"
  };
  const back = previous[step];

  const fallback = user?.email.split("@")[0] || "noreply";
  const box = mailbox?.id ?? "";
  const draft = addressDraft?.box === box ? addressDraft.draft : mailbox ? draftOf(mailbox, fallback) : emptyDraft;

  function onAddress(result?: Extract<SetupResult, { mailboxId: string }>) {
    setAddressDraft(null);
    if (!result) return go(hasDns ? "dns" : "sender");
    queryClient.setQueryData(["resend-config", user?.id], result.config);
    for (const key of ["connection", "domain-choices"]) {
      void queryClient.invalidateQueries({ queryKey: [key, user?.id] });
    }
    if (result.config.mailboxes.length > 1 || mailbox) void reassignMails(queryClient);
    if (mailbox && senderDraft?.name === mailbox.name) setSenderDraft({ ...senderDraft, name: undefined });
    // Lets the browser's back button edit this inbox instead of creating a second one
    setParams(pathTo("address", result.mailboxId), { replace: true });
    go(result.isNewDomain && result.config.hasWebhookSecret && !isSendOnly ? "dns" : "sender", result.mailboxId);
  }
  function onLater() {
    postponeSetup(user!.id);
    void navigate("/inbox");
  }

  return (
    <SetupFrame
      key={step}
      isFirst={isFirst}
      onLater={isFirst && step !== "welcome" && step !== "done" ? onLater : undefined}
    >
      <div className="mx-auto max-w-xl px-5 pt-4 pb-20 sm:px-8 lg:pt-8">
        {back && (
          <button onClick={() => go(back)} className="btn mb-3 -ml-3 h-9 border-transparent px-3 text-muted">
            <ArrowLeft size={16} />
            戻る
          </button>
        )}
        {step === "welcome" ? (
          <Welcome onStart={() => go("key")} onLater={onLater} />
        ) : (
          <Progress steps={steps} current={step} />
        )}
        {step === "key" && <KeyStep hasKey={config.hasApiKey} onNext={() => go("address")} />}
        {step === "address" && choices.isLoading && (
          <p className="mt-9 text-sm text-muted">使えるドメインを調べています...</p>
        )}
        {step === "address" && !choices.isLoading && (
          <>
            {choices.data?.restricted && !config.mailboxes.length && (
              <div className="alert mt-9 text-sm leading-6">
                <p>
                  このキーは送信専用なので、メールを受け取れません。受信もするなら「Full
                  access」のキーを使ってください。
                </p>
                <button onClick={() => go("key")} className="btn mt-3">
                  別のキーに変える
                </button>
              </div>
            )}
            {choices.error && (
              <p className="alert mt-9 leading-6 text-danger">
                Resendのドメインを読み込めませんでした: {toErrorMessage(choices.error)}
              </p>
            )}
            <AddressStep
              config={config}
              choices={choices.data}
              editing={mailbox}
              draft={draft}
              onDraft={(next) => setAddressDraft({ box, draft: next })}
              unfinished={unfinished}
              onDone={onAddress}
            />
          </>
        )}
        {step === "dns" && domain && (
          <DnsStep key={domain} name={domain} onNext={() => go(mailbox ? "sender" : "address")} />
        )}
        {step === "sender" && mailbox && (
          <StepBody title="差出人の名前を決める" lead="相手に表示される名前です。あとから設定で変えられます。">
            <MailboxForm
              key={mailbox.id}
              config={config}
              mailbox={mailbox}
              draft={senderDraft ?? undefined}
              onDraft={setSenderDraft}
              isShort
              submitLabel="次へ"
              onSaved={() => {
                setSenderDraft(null);
                go("done");
              }}
            />
          </StepBody>
        )}
        {step === "done" && mailbox && <DoneStep mailbox={mailbox} dnsPath={pathTo("dns")} />}
      </div>
    </SetupFrame>
  );
}
