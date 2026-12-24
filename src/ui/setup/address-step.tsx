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
import { joinList } from "../../lib/format";
import { t } from "../../lib/i18n";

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
    <StepBody title={t.addressStep.conflictTitle(conflict.domain)}>
      <div className="flex gap-3 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-7">
        <TriangleAlert size={19} aria-hidden className="mt-1 shrink-0 text-danger" />
        <p className="wrap-anywhere">
          {t.addressStep.conflictText(joinList(conflict.servers.slice(0, 2)))}
          <strong>{t.common.mayStopMail}</strong>
        </p>
      </div>
      <p className="mt-5 text-sm leading-7 text-muted">
        {t.addressStep.subdomainBefore}
        <strong className="text-ink">{conflict.suggestion}</strong>
        {t.addressStep.subdomainAfter}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <button disabled={isPending} onClick={() => onUse(safe)} className="btn btn-primary max-w-full">
          <span className="truncate">{isPending ? t.common.settingUp : t.addressStep.useSafe(safe)}</span>
        </button>
        <button disabled={isPending} onClick={onBack} className="btn">
          {t.addressStep.reenter}
        </button>
      </div>
      <button
        disabled={isPending}
        onClick={onForce}
        className="mt-6 text-left text-sm text-muted underline underline-offset-4 hover:text-ink"
      >
        {t.addressStep.useAnyway(conflict.domain)}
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
          <p className="font-bold">{t.addressStep.limitTitle}</p>
          <p className="mt-1 wrap-anywhere">{t.addressStep.limitText(refusal.domain)}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
            {domains.length > 0 && <li>{t.addressStep.limitPick}</li>}
            <li>
              <ResendLink path="domains">{t.addressStep.limitLink}</ResendLink> {t.addressStep.limitDelete}
            </li>
            <li>
              <ResendLink path="settings/billing">{t.addressStep.planLink}</ResendLink> {t.addressStep.planText}
            </li>
          </ul>
        </>
      ) : (
        <>
          <p className="font-bold wrap-anywhere">{t.addressStep.registeredTitle(refusal.domain)}</p>
          <p className="mt-1">{t.addressStep.registeredText}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 wrap-anywhere">
            <li>{t.addressStep.registeredKey}</li>
            <li>{t.addressStep.registeredSubdomain(refusal.domain)}</li>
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
    <summary className="cursor-pointer text-muted hover:text-ink">{t.addressStep.guideTitle}</summary>
    <div className="mt-2 space-y-2 text-muted">
      <p>
        {t.addressStep.guideBefore}
        <strong className="text-ink">inbox.example.com</strong>
        {t.addressStep.guideAfter}
      </p>
      <p>{t.addressStep.guideBuy}</p>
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
        note: isReady ? undefined : t.addressStep.dnsUnfinished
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
      title={editing ? t.addressStep.changeTitle : t.addressStep.title}
      lead={editing ? t.addressStep.changeLead : t.addressStep.lead}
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
            <legend className="mb-1.5 text-sm font-medium">{t.addressStep.domain}</legend>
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
                title={t.addressStep.addDomain}
              />
            </div>
          </fieldset>
        )}
        {isNew && (
          <div className="space-y-3">
            <FormField
              label={t.addressStep.newDomain}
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
              <p className="rounded-xl bg-canvas px-4 py-3 text-sm leading-6">{t.addressStep.sendOnly}</p>
            ) : (
              <NewDomainGuide />
            )}
          </div>
        )}
        <FormField
          label={t.addressStep.address}
          required
          autoFocus={!options.length || Boolean(domain)}
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="shop"
          value={draft.typed}
          onChange={(event) => change({ typed: event.target.value })}
          error={isTaken ? t.addressStep.taken : undefined}
          hint={
            local && domain.includes(".") ? (
              <>
                {t.addressStep.using} <strong className="text-ink">{address}</strong>
              </>
            ) : (
              t.addressStep.localPart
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
            <span className="wrap-anywhere">{t.addressStep.takesRest(domain)}</span>
          </label>
        )}
        {isLeavingDomain && (
          <p className="alert leading-6 wrap-anywhere">
            {t.addressStep.leaving(editing.domain)}
            <ResendLink path="domains">{t.addressStep.leavingLink}</ResendLink>
            {t.addressStep.leavingAfter}
          </p>
        )}
        {setup.data?.refusal && (
          <RefusalNotice refusal={setup.data.refusal} domains={options.map(({ name }) => name)} />
        )}
        {setup.error && <p className="alert text-danger">{toErrorMessage(setup.error)}</p>}
        <button disabled={setup.isPending || isTaken || !domain} className="btn btn-primary px-6">
          {setup.isPending ? t.common.settingUp : t.common.next}
        </button>
      </form>
      {!editing && unfinished.length > 0 && (
        <div className="mt-10 border-t border-line pt-6 text-sm">
          <h2 className="font-bold">{t.addressStep.unfinished}</h2>
          <ul className="mt-2 space-y-2">
            {unfinished.map((name) => (
              <li key={name} className="flex items-center gap-3">
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <Link
                  to={resumePath(name, config.mailboxes)}
                  aria-label={t.common.continueSetupFor(name)}
                  className="btn h-8"
                >
                  {t.common.continue}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </StepBody>
  );
}
