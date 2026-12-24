import type { FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { setupMailbox, type DomainChoices, type SetupResult } from "../../lib/connection";
import type { ResendConfig } from "../../lib/mail";
import type { Mailbox } from "../../lib/mailboxes";
import { resumePath } from "../../lib/setup";
import { ResendLink } from "../components/connection-parts";
import { FormField } from "../components/form-field";
import { StepBody } from "./step-body";

export type AddressDraft = {
  typed: string;
  picked: string | null;
  isNew: boolean;
  newDomain: string;
  takesRest: boolean;
};

export const emptyDraft: AddressDraft = { typed: "", picked: null, isNew: false, newDomain: "", takesRest: false };

type DomainOption = { name: string; note?: string };

function readDraft(draft: AddressDraft, options: DomainOption[]) {
  const [local = "", typedDomain] = draft.typed.trim().toLowerCase().split("@");
  const picked = draft.isNew || !options.length ? draft.newDomain.trim().toLowerCase() : (draft.picked ?? "");
  const domain = typedDomain ?? picked;
  const isListed = options.some(({ name }) => name === domain);
  return {
    local,
    domain,
    isNew: !options.length || (typedDomain === undefined ? draft.isNew : Boolean(typedDomain) && !isListed)
  };
}

type Conflict = NonNullable<SetupResult["conflict"]>;

function ConflictNotice({
  conflict,
  local,
  isPending,
  onUse,
  onForce,
  onBack
}: {
  conflict: Conflict;
  local: string;
  isPending: boolean;
  onUse: (address: string) => void;
  onForce: () => void;
  onBack: () => void;
}) {
  const safe = `${local}@${conflict.suggestion}`;
  return (
    <StepBody title={`${conflict.domain} は、すでに別のメールで使われています`}>
      <div className="flex gap-3 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-7">
        <TriangleAlert size={19} aria-hidden className="mt-1 shrink-0 text-danger" />
        <p className="wrap-anywhere">
          今は {conflict.servers.slice(0, 2).join("、")} で受信しています。このままResendに切り替えると、
          <strong>今のメールが届かなくなるおそれがあります。</strong>
        </p>
      </div>
      <p className="mt-5 text-sm leading-7 text-muted">
        サブドメインの <strong className="text-ink">{conflict.suggestion}</strong>{" "}
        を使えば、今のメールをそのまま残せます。まだ何も変更していません。
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button disabled={isPending} onClick={() => onUse(safe)} className="btn btn-primary max-w-full">
          <span className="truncate">{isPending ? "設定中..." : `${safe} を使う`}</span>
        </button>
        <button disabled={isPending} onClick={onBack} className="btn">
          アドレスを入れ直す
        </button>
      </div>
      <button
        disabled={isPending}
        onClick={onForce}
        className="mt-6 text-left text-sm text-muted underline underline-offset-4 hover:text-ink"
      >
        今のメールの受信をやめて、{conflict.domain} を使う
      </button>
    </StepBody>
  );
}

type Refusal = NonNullable<SetupResult["refusal"]>;

function RefusalNotice({ refusal, domains }: { refusal: Refusal; domains: string[] }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-7">
      {refusal.reason === "limit" ? (
        <>
          <p className="font-bold">Resendに追加できるドメインの数が、上限に達しています</p>
          <p className="mt-1 wrap-anywhere">
            {refusal.domain} は追加していません。無料プランで使えるのは3つまでです。次のどれかを選んでください。
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
            {domains.length > 0 && <li>上の一覧から、追加済みのドメインを選ぶ</li>}
            <li>
              <ResendLink path="domains">ResendのDomains</ResendLink>{" "}
              で使っていないドメインを消し、もう一度「次へ」を押す
            </li>
            <li>
              <ResendLink path="settings/billing">Resendのプラン</ResendLink> を変えて、上限を増やす
            </li>
          </ul>
        </>
      ) : (
        <>
          <p className="font-bold wrap-anywhere">{refusal.domain} は、すでにResendに登録されています</p>
          <p className="mt-1">別のResendアカウントに登録されているようです。次のどちらかを選んでください。</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
            <li>そのドメインを登録したアカウントのAPIキーに変える</li>
            <li>inbox.{refusal.domain} のような、別のサブドメインを使う</li>
          </ul>
        </>
      )}
    </div>
  );
}

function DomainRadio({
  isChecked,
  onPick,
  title,
  note
}: {
  isChecked: boolean;
  onPick: () => void;
  title: string;
  note?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 border-line px-4 py-3 text-sm leading-6 hover:bg-hover has-checked:bg-selected">
      <input
        type="radio"
        name="domain"
        checked={isChecked}
        onChange={onPick}
        className="mt-1 size-4 shrink-0 accent-ink"
      />
      <span className="min-w-0">
        <span className="block font-medium wrap-anywhere">{title}</span>
        {note && <span className="block text-xs leading-5 text-muted">{note}</span>}
      </span>
    </label>
  );
}

const NewDomainGuide = () => (
  <details className="text-sm leading-6">
    <summary className="cursor-pointer text-muted hover:text-ink">ドメインの決め方と、持っていないとき</summary>
    <div className="mt-2 space-y-2 text-muted">
      <p>
        example.com を持っているなら、<strong className="text-ink">inbox.example.com</strong>{" "}
        のように、前に好きな言葉を付けたものがおすすめです。費用はかからず、今のメールやサイトもそのまま残ります。gmail.com
        のような、自分でDNSを変えられないドメインは使えません。
      </p>
      <p>
        持っていなければ、お名前.com、ムームードメイン、Cloudflareなどで買えます。料金は年ごとにかかります。ここまでの内容は保存してあるので、買ったあとに続きから始められます。
      </p>
    </div>
  </details>
);

export function AddressStep({
  config,
  choices,
  editing,
  draft,
  onDraft,
  unfinished,
  onDone
}: {
  config: ResendConfig;
  choices: DomainChoices | undefined;
  editing: Mailbox | undefined;
  draft: AddressDraft;
  onDraft: (draft: AddressDraft) => void;
  unfinished: string[];
  onDone: (result?: Extract<SetupResult, { mailboxId: string }>) => void;
}) {
  const setup = useMutation({
    mutationFn: (values: { address: string; confirmed: boolean }) =>
      setupMailbox({ ...values, takesRest: draft.takesRest && canTakeRest, replaces: editing?.id }),
    onSuccess: (result) => {
      if (!result.conflict && !result.refusal) onDone(result);
    }
  });
  const isSendOnly = Boolean(choices?.restricted);
  const options: DomainOption[] = [
    ...config.domains.map((name) => ({ name })),
    ...(choices?.domains ?? [])
      .filter(({ name }) => !config.domains.includes(name))
      .map(({ name, isReady }) => ({
        name,
        note: isReady ? undefined : "DNSの設定が残っています"
      }))
  ];
  const { local, domain, isNew } = readDraft(draft, options);
  const others = config.mailboxes.filter((mailbox) => mailbox.domain === domain && mailbox.id !== editing?.id);
  const isTaken = others.some((mailbox) => mailbox.local === local);
  const canTakeRest = domain.includes(".") && !others.some((mailbox) => !mailbox.local);
  const address = `${local}@${domain}`;
  const isSame =
    editing?.domain === domain &&
    (editing.local ? editing.local === local && !draft.takesRest : editing.senderLocal === local && draft.takesRest);
  const isLeavingDomain =
    editing &&
    domain.includes(".") &&
    editing.domain !== domain &&
    !config.mailboxes.some((mailbox) => mailbox.domain === editing.domain && mailbox.id !== editing.id);

  const change = (next: Partial<AddressDraft>) => {
    onDraft({ ...draft, ...next });
    if (setup.data || setup.error) setup.reset();
  };
  const submit = (next: string, confirmed: boolean) => setup.mutate({ address: next, confirmed });

  const conflict = setup.data?.conflict;
  if (conflict && !setup.error) {
    return (
      <ConflictNotice
        conflict={conflict}
        local={local}
        isPending={setup.isPending}
        onUse={(next) => {
          onDraft({ ...draft, typed: next });
          submit(next, false);
        }}
        onForce={() => submit(address, true)}
        onBack={() => setup.reset()}
      />
    );
  }

  return (
    <StepBody
      title={editing ? "アドレスを変える" : "どのアドレスを使いますか？"}
      lead={
        editing ? "受信箱は増えず、今作っている受信箱のアドレスが変わります。" : "アドレスごとに、受信箱が1つできます。"
      }
    >
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (isTaken) return;
          if (isSame) onDone();
          else submit(address, false);
        }}
        className="space-y-6"
      >
        {options.length > 0 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">ドメイン</legend>
            <div className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {options.map(({ name, note }) => (
                <DomainRadio
                  key={name}
                  isChecked={!isNew && domain === name}
                  onPick={() => change({ typed: local, picked: name, isNew: false })}
                  title={name}
                  note={note}
                />
              ))}
              <DomainRadio
                isChecked={isNew}
                onPick={() => change({ typed: local, isNew: true })}
                title="新しいドメインを追加する"
              />
            </div>
          </fieldset>
        )}
        {isNew && (
          <div className="space-y-3">
            <FormField
              label="追加するドメイン"
              required
              inputMode="url"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="inbox.example.com"
              value={domain}
              onChange={(event) =>
                change({
                  typed: event.target.value.includes("@") ? event.target.value : local,
                  isNew: true,
                  newDomain: event.target.value.split("@").at(-1)!
                })
              }
            />
            {isSendOnly ? (
              <p className="rounded-xl bg-canvas px-4 py-3 text-sm leading-6">
                送信専用のキーなので、メールの受信はできません。ドメインは、Resendで検証を済ませておいてください。
              </p>
            ) : (
              <NewDomainGuide />
            )}
          </div>
        )}
        <FormField
          label="アドレス"
          required
          autoFocus={!options.length || Boolean(domain)}
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="shop"
          value={draft.typed}
          onChange={(event) => change({ typed: event.target.value })}
          error={isTaken ? "このアドレスの受信箱は、もうあります。" : undefined}
          hint={
            local && domain.includes(".") ? (
              <>
                使うアドレス: <strong className="text-ink">{address}</strong>
              </>
            ) : (
              "@より前を入れてください。"
            )
          }
        />
        {canTakeRest && (
          <label className="flex items-start gap-2.5 text-sm leading-6">
            <input
              type="checkbox"
              checked={draft.takesRest}
              onChange={(event) => change({ takesRest: event.target.checked })}
              className="mt-1 size-4 shrink-0 accent-ink"
            />
            <span className="wrap-anywhere">{domain} のほかのアドレス宛ても、この受信箱に入れる</span>
          </label>
        )}
        {isLeavingDomain && (
          <p className="alert leading-6 wrap-anywhere">
            {editing.domain} はResenderから外れますが、Resendには残ります。使わないなら、
            <ResendLink path="domains">ResendのDomains</ResendLink> で消してください。
          </p>
        )}
        {setup.data?.refusal && (
          <RefusalNotice refusal={setup.data.refusal} domains={options.map(({ name }) => name)} />
        )}
        {setup.error && <p className="alert text-danger">{toErrorMessage(setup.error)}</p>}
        <button disabled={setup.isPending || isTaken || !domain} className="btn btn-primary px-6">
          {setup.isPending ? "設定中..." : "次へ"}
        </button>
      </form>
      {!editing && unfinished.length > 0 && (
        <div className="mt-10 border-t border-line pt-6 text-sm">
          <h2 className="font-bold">設定の途中です</h2>
          <ul className="mt-2 space-y-2">
            {unfinished.map((name) => (
              <li key={name} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <Link to={resumePath(name, config.mailboxes)} aria-label={`${name} の設定を続ける`} className="btn h-8">
                  続ける
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </StepBody>
  );
}
