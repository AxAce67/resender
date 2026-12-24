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
import { joinList } from "../../lib/format";
import { t } from "../../lib/i18n";

const keyProblems: Partial<Record<ConnectionStatus["key"], string>> = {
  invalid: t.connectionSettings.invalidKey,
  restricted: t.connectionSettings.restrictedKey,
  unreachable: t.connectionSettings.unreachable
};

function ManualWebhook({ config, onSaved }: { config: ResendConfig; onSaved: (saved: ResendConfig) => void }) {
  const [secret, setSecret] = useState("");
  const save = useMutation({
    mutationFn: () => saveWebhookSecret(secret),
    onSuccess: (saved) => {
      setSecret("");
      notify(t.connectionSettings.secretSaved);
      onSaved(saved);
    }
  });
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-1 text-muted hover:text-ink">{t.connectionSettings.manualWebhook}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="mt-3 space-y-4"
      >
        <p className="leading-6 text-muted">
          <ResendLink path="webhooks">{t.connectionSettings.webhooksLink}</ResendLink>{" "}
          {t.connectionSettings.webhooksText}
        </p>
        <dl className="rounded-xl border border-line">
          <CopyValue label="URL" value={config.webhookUrl} />
        </dl>
        <FormField
          label={t.connectionSettings.secret}
          type="password"
          required
          autoComplete="off"
          placeholder="whsec_..."
          value={secret}
          onChange={(event) => setSecret(event.target.value)}
          error={save.error ? toErrorMessage(save.error) : undefined}
        />
        <button disabled={save.isPending} className="btn">
          {t.connectionSettings.saveSecret}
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
  const names = config.mailboxes
    .filter((mailbox) => mailbox.domain === domain)
    .map(({ name }) => t.connectionSettings.quoted(name));
  return (
    <Dialog title={t.connectionSettings.removeTitle(domain)} onClose={onClose}>
      <div className="mt-3 space-y-3 text-sm leading-6 text-muted">
        <p>
          {names.length > 0 && t.connectionSettings.removeMailboxes(joinList(names))}
          {t.connectionSettings.removeKeeps}
        </p>
        <p>{t.connectionSettings.removeNote}</p>
      </div>
      {remove.error && <p className="alert mt-4 text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          {t.common.cancel}
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          {t.connectionSettings.removeDomain}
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
      notify(t.connectionSettings.deliveriesOn);
      return queryClient.invalidateQueries({ queryKey: ["connection", user?.id] });
    }
  });
  return (
    <div className="mt-6 rounded-xl border border-line p-4 text-sm leading-6">
      <p className="font-medium">{t.connectionSettings.deliveriesTitle}</p>
      <p className="mt-1 text-muted">{t.connectionSettings.deliveriesText}</p>
      {turnOn.error && <p className="alert mt-3 text-danger">{toErrorMessage(turnOn.error)}</p>}
      <button disabled={turnOn.isPending} onClick={() => turnOn.mutate()} className="btn mt-3">
        {turnOn.isPending ? t.common.settingUp : t.common.turnOn}
      </button>
    </div>
  );
}

function describeDomain(domain: DomainStatus, hasWebhook: boolean) {
  if (domain.state === "missing") return t.connectionSettings.notInAccount;
  if (hasWebhook && isDomainReady(domain)) return t.common.bothReady;
  if (domain.state === "ready") return t.connectionSettings.sendingReady;
  return t.connectionSettings.dnsUnfinished;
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

  if (isLoading || isConfigLoading) return <p className="text-sm text-muted">{t.common.checkingResend}</p>;
  if (error || configError || !status || !config) {
    return (
      <p className="alert text-danger">
        {t.connectionSettings.statusFailed} {toErrorMessage(error ?? configError)}
      </p>
    );
  }
  if (!config.hasApiKey) {
    return (
      <SettingsSection title={t.connectionSettings.title} description={t.common.connectText}>
        <Link to="/mailboxes/new" className="btn btn-primary">
          {t.common.connect}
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
        title={t.connectionSettings.title}
        description={isReceiving(status) ? t.common.bothReady : undefined}
        action={
          !isKeyOpen && (
            <button onClick={() => setIsEditingKey(true)} className="btn">
              {t.connectionSettings.changeKey}
            </button>
          )
        }
      >
        <p className={`text-sm leading-6 ${problem ? "text-danger" : "text-muted"}`}>
          {problem ?? t.connectionSettings.keySet}
        </p>
        {isKeyOpen && (
          <div className="mt-4">
            <KeyForm
              submitLabel={t.connectionSettings.save}
              onSaved={() => {
                setIsEditingKey(false);
                notify(t.connectionSettings.keySaved);
              }}
              onCancel={isEditingKey ? () => setIsEditingKey(false) : undefined}
            />
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        title={t.connectionSettings.domains}
        action={
          <Link to="/mailboxes/new" className="btn">
            <Plus size={17} />
            {t.connectionSettings.addDomain}
          </Link>
        }
      >
        {!config.domains.length && <EmptyNote>{t.connectionSettings.noDomains}</EmptyNote>}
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
                    aria-label={t.common.continueSetupFor(name)}
                    className="btn h-8"
                  >
                    {t.common.continue}
                  </Link>
                )}
                {config.domains.length > 1 && (
                  <button
                    onClick={() => setRemoving(name)}
                    aria-label={t.connectionSettings.remove(name)}
                    title={t.common.remove}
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
