import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isNotifySupported } from "../../lib/desktop-notify";
import { isInstalled, useInstall } from "../../lib/install";
import { notify } from "../../lib/notify";
import { useNotifySetup } from "../../lib/notify-setup";
import { needsHomeScreen, testPush } from "../../lib/push";
import { listBlockedSenders, setSenderRule } from "../../lib/senders";
import { applyTheme, getTheme, type Theme } from "../../lib/theme";
import { FormField } from "../components/form-field";
import { DeleteAccountDialog } from "../components/delete-account-dialog";
import { SignOutDialog } from "../components/sign-out-dialog";
import { EmptyNote, SettingsSection } from "./section";
import { changeLang, getLangSetting, languages, t, type LangSetting } from "../../lib/i18n";
import { flushOutbox } from "../../lib/outbox";
import { formatSize } from "../../lib/format";
import { useUsage } from "../../lib/usage";
import { RecoveryKeyRow } from "./recovery-key-row";
import { TwoStepRow } from "./two-step-row";

export function BlockedSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ["blocked-senders", user?.id],
    enabled: Boolean(user),
    queryFn: () => listBlockedSenders(user!.id)
  });
  const [typed, setTyped] = useState("");
  const block = useMutation({
    mutationFn: () => setSenderRule([typed.trim()], "blocked"),
    onSuccess: () => {
      setTyped("");
      notify(t.generalSettings.blocked);
      return queryClient.invalidateQueries({ queryKey: ["blocked-senders"] });
    }
  });
  const unblock = useMutation({
    mutationFn: (address: string) => setSenderRule([address], null),
    onSuccess: () => notify(t.generalSettings.unblocked),
    onError: (error) => notify(t.generalSettings.unblockFailed(toErrorMessage(error))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["blocked-senders"] })
  });
  return (
    <SettingsSection title={t.generalSettings.blockedTitle} description={t.generalSettings.blockedText}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          block.mutate();
        }}
        className="mb-6 flex items-start gap-2"
      >
        <div className="min-w-0 flex-1">
          <FormField
            label={t.generalSettings.addressOrDomain}
            required
            maxLength={320}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            placeholder="@example.com"
            hint={t.generalSettings.domainHint}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              block.reset();
            }}
          />
        </div>
        <button disabled={block.isPending} className="btn mt-6.5">
          {t.generalSettings.block}
        </button>
      </form>
      {block.error && <p className="alert mb-6 text-danger">{toErrorMessage(block.error)}</p>}
      {error && (
        <p className="alert text-danger">
          {t.common.listFailed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <EmptyNote>{t.generalSettings.noBlocked}</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map(({ $id, address }) => (
            <li key={$id} className="flex min-h-14 items-center gap-3 border-line pr-3 pl-4">
              <span className="min-w-0 flex-1 truncate text-sm">{address}</span>
              <button
                disabled={unblock.isPending}
                onClick={() => unblock.mutate(address)}
                aria-label={t.generalSettings.unblock(address)}
                className="btn h-9"
              >
                {t.generalSettings.unblockShort}
              </button>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}

const themes: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "auto", label: t.generalSettings.autoTheme, icon: Monitor },
  { value: "light", label: t.common.light, icon: Sun },
  { value: "dark", label: t.common.dark, icon: Moon }
];

function NotifySettings() {
  const { setup, isOn, isBusy, change, retry } = useNotifySetup();
  const test = useMutation({
    mutationFn: testPush,
    onSuccess: () => notify(t.generalSettings.testSent),
    onError: (error) => notify(toErrorMessage(error))
  });

  if (needsHomeScreen()) {
    return (
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6">
        <li>{t.generalSettings.iosStep1}</li>
        <li>{t.generalSettings.iosStep2}</li>
      </ol>
    );
  }
  if (!isNotifySupported()) return <p className="text-sm text-muted">{t.generalSettings.unsupported}</p>;
  const isLimited = isOn && !isBusy && setup?.state === "open-only";
  return (
    <>
      <label className="flex cursor-pointer items-center gap-4 rounded-xl border border-line p-4 text-sm leading-6">
        <span className="flex-1">
          <span className="font-medium">{t.generalSettings.notify}</span>
          <span className="block text-xs leading-5 text-muted">
            {isOn && isBusy
              ? t.generalSettings.settingUp
              : isLimited
                ? t.generalSettings.openOnly
                : t.generalSettings.whileClosed}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={isOn}
          disabled={!setup || isBusy}
          onChange={(event) => change.mutate(event.target.checked)}
          className="switch"
        />
      </label>
      {change.error && <p className="alert mt-3 text-danger">{toErrorMessage(change.error)}</p>}
      {isLimited && setup.problem && (
        <div className="alert mt-3 leading-6">
          <p className="font-medium">{t.generalSettings.closedFailed}</p>
          <p className="text-muted">{setup.problem}</p>
          <button onClick={() => void retry()} className="btn mt-3 h-9">
            {t.generalSettings.tryAgain}
          </button>
        </div>
      )}
      {isOn && !isBusy && setup?.state === "push" && (
        <button disabled={test.isPending} onClick={() => test.mutate()} className="btn mt-3">
          {t.generalSettings.test}
        </button>
      )}
    </>
  );
}

export function DisplaySettings() {
  const [theme, setTheme] = useState(getTheme);
  const [language, setLanguage] = useState(getLangSetting);
  async function onLanguage(next: LangSetting) {
    setLanguage(next);
    await flushOutbox();
    changeLang(next);
  }
  const install = useInstall();
  return (
    <>
      <SettingsSection title={t.generalSettings.notifyTitle} description={t.common.thisBrowser}>
        <NotifySettings />
      </SettingsSection>
      {install && !isInstalled() && (
        <SettingsSection
          title={t.generalSettings.installTitle}
          description={t.generalSettings.installText}
          action={
            <button onClick={install} className="btn">
              {t.generalSettings.install}
            </button>
          }
        />
      )}
      <SettingsSection title={t.generalSettings.language} description={t.common.thisBrowser}>
        <select
          aria-label={t.generalSettings.language}
          value={language}
          onChange={(event) => void onLanguage(event.target.value as LangSetting)}
          className="field max-w-xs"
        >
          <option value="auto">{t.generalSettings.autoLanguage}</option>
          {languages.map(([id, name]) => (
            <option key={id} value={id} lang={id}>
              {name}
            </option>
          ))}
        </select>
      </SettingsSection>
      <SettingsSection title={t.generalSettings.theme} description={t.common.thisBrowser}>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {themes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              aria-pressed={theme === value}
              onClick={() => {
                applyTheme(value);
                setTheme(value);
              }}
              className="flex flex-col items-center gap-2.5 rounded-xl border border-line px-2 py-5 text-xs hover:bg-hover aria-pressed:border-ink aria-pressed:bg-selected aria-pressed:font-semibold aria-pressed:text-ink sm:text-sm"
            >
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </SettingsSection>
    </>
  );
}

function StorageRow() {
  const { data, error, ratio, isNearlyFull } = useUsage();
  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
      <dt className="w-32 text-muted">{t.usage.title}</dt>
      <dd className="min-w-0 flex-1 basis-48">
        {error ? (
          toErrorMessage(error)
        ) : !data ? (
          t.common.loading
        ) : (
          <>
            <p>{t.usage.of(formatSize(data.used), formatSize(data.limit))}</p>
            <progress
              aria-label={t.usage.title}
              value={Math.min(ratio, 1)}
              className={`usage-bar mt-2 ${isNearlyFull ? "text-danger" : ""}`}
            />
          </>
        )}
      </dd>
    </div>
  );
}

export function AccountSettings() {
  const { user } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  return (
    <SettingsSection title={t.generalSettings.account} description={t.generalSettings.accountText}>
      <dl className="divide-y divide-line rounded-xl border border-line text-sm">
        <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
          <dt className="w-32 text-muted">{t.common.email}</dt>
          <dd className="min-w-0 flex-1 basis-48 truncate">{user?.email}</dd>
        </div>
        <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-line px-4 py-3">
          <dt className="w-32 text-muted">{t.common.password}</dt>
          <dd className="flex min-w-0 flex-1 items-center justify-end">
            <Link to="/reset-password" className="btn h-9">
              {t.generalSettings.changePassword}
            </Link>
          </dd>
        </div>
        <TwoStepRow />
        <RecoveryKeyRow />
        <StorageRow />
      </dl>
      <button onClick={() => setIsLeaving(true)} className="btn mt-6">
        <LogOut size={16} />
        {t.common.logOut}
      </button>
      {isLeaving && <SignOutDialog onClose={() => setIsLeaving(false)} />}
      <div className="mt-10 border-t border-line pt-6">
        <h3 className="text-sm font-semibold">{t.deleteAccount.heading}</h3>
        <p className="mt-1 text-sm leading-6 text-muted">{t.deleteAccount.summary}</p>
        <button onClick={() => setIsDeleting(true)} className="btn mt-4 text-danger">
          {t.deleteAccount.open}
        </button>
      </div>
      {isDeleting && <DeleteAccountDialog onClose={() => setIsDeleting(false)} />}
    </SettingsSection>
  );
}
