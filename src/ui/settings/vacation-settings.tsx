import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "../../lib/appwrite";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";
import { useResendConfig } from "../../lib/use-resend-config";
import { fromDay, saveVacation, toDay, useVacation, type Vacation } from "../../lib/vacation";
import { FormField } from "../components/form-field";
import { SetupNotice } from "../components/setup-notice";
import { SettingsSection } from "./section";

function VacationForm({ saved }: { saved: Partial<Vacation> }) {
  const queryClient = useQueryClient();
  const textId = useId();
  const [isOn, setIsOn] = useState(saved.isOn ?? false);
  const [subject, setSubject] = useState(saved.subject ?? t.vacation.defaultSubject);
  const [text, setText] = useState(saved.text ?? "");
  const [from, setFrom] = useState(toDay(saved.from));
  const [until, setUntil] = useState(toDay(saved.until, true));
  const [onlyKnown, setOnlyKnown] = useState(saved.onlyKnown ?? false);
  const save = useMutation({
    mutationFn: () =>
      saveVacation({ isOn, subject, text, from: fromDay(from), until: fromDay(until, true), onlyKnown }),
    onSuccess: (vacation) => {
      queryClient.setQueriesData({ queryKey: ["vacation"] }, vacation);
      notify(vacation.isOn ? t.vacation.savedOn : t.vacation.savedOff);
    }
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
      onChange={() => save.isError && save.reset()}
      className="space-y-5"
    >
      <label className="flex cursor-pointer items-center gap-4 rounded-xl border border-line p-4 text-sm leading-6">
        <span className="flex-1 font-medium">{t.vacation.switch}</span>
        <input
          type="checkbox"
          role="switch"
          checked={isOn}
          onChange={(event) => setIsOn(event.target.checked)}
          className="switch"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          type="date"
          label={t.vacation.from}
          hint={t.vacation.fromHint}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
        <FormField
          type="date"
          label={t.vacation.until}
          hint={t.vacation.untilHint}
          min={from || undefined}
          value={until}
          onChange={(event) => setUntil(event.target.value)}
        />
      </div>
      <FormField
        label={t.vacation.subject}
        required={isOn}
        maxLength={200}
        value={subject}
        onChange={(event) => setSubject(event.target.value)}
      />
      <div>
        <label htmlFor={textId} className="mb-1.5 block text-sm font-medium">
          {t.vacation.body}
        </label>
        <textarea
          id={textId}
          required={isOn}
          rows={7}
          maxLength={5000}
          placeholder={t.vacation.placeholder}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="field h-auto py-3 leading-6"
        />
      </div>
      <label className="flex items-start gap-2.5 text-sm leading-6">
        <input
          type="checkbox"
          checked={onlyKnown}
          onChange={(event) => setOnlyKnown(event.target.checked)}
          className="mt-1 size-4 shrink-0"
        />
        {t.vacation.onlyKnown}
      </label>
      <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-muted">
        {t.vacation.notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      {save.error && <p className="alert text-danger">{toErrorMessage(save.error)}</p>}
      <button disabled={save.isPending} className="btn btn-primary px-6">
        {save.isPending ? t.common.saving : t.vacation.save}
      </button>
    </form>
  );
}

export function VacationSettings() {
  const { canReceive, isLoading } = useResendConfig();
  const { data, error } = useVacation();
  if (!isLoading && !canReceive) {
    return <SetupNotice title={t.vacation.connectTitle} description={t.vacation.connectText} />;
  }
  return (
    <SettingsSection title={t.settingsSections.vacation} description={t.vacation.text}>
      {error ? (
        <p className="alert text-danger">{toErrorMessage(error)}</p>
      ) : data ? (
        <VacationForm saved={data} />
      ) : (
        <p className="text-sm text-muted">{t.common.loading}</p>
      )}
    </SettingsSection>
  );
}
