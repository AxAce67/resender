import { useState } from "react";
import { formatShortDateTime } from "../../lib/format";
import { Dialog } from "./dialog";
import { t } from "../../lib/i18n";

function at(days: number, hour: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

function choices() {
  const now = new Date();
  const untilMonday = (8 - now.getDay()) % 7 || 7;
  return [
    ...(now.getHours() < 17 ? [{ label: t.snoozeDialog.thisEvening, date: at(0, 18) }] : []),
    { label: t.snoozeDialog.tomorrow, date: at(1, 8) },
    ...(untilMonday > 1 ? [{ label: t.snoozeDialog.nextMonday, date: at(untilMonday, 8) }] : [])
  ];
}

const isFuture = (date: Date) => date.getTime() > Date.now();

type SnoozeDialogProps = { onPick: (until: string) => void; onClose: () => void };

export function SnoozeDialog({ onPick, onClose }: SnoozeDialogProps) {
  const [custom, setCustom] = useState("");
  const [error, setError] = useState(false);

  function pick(date: Date) {
    if (!isFuture(date)) {
      setError(true);
      return;
    }
    onPick(date.toISOString());
  }

  return (
    <Dialog title={t.snoozeDialog.title} onClose={onClose}>
      <div className="mt-3 space-y-1">
        {choices().map(({ label, date }) => (
          <button
            key={label}
            onClick={() => pick(date)}
            className="flex h-11 w-full items-center justify-between rounded-lg px-3 text-sm hover:bg-hover"
          >
            {label}
            <span className="text-xs text-muted">{formatShortDateTime(date)}</span>
          </button>
        ))}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          pick(new Date(custom));
        }}
        className="mt-3 border-t border-line pt-4"
      >
        <label htmlFor="snooze-until" className="mb-1.5 block text-sm font-medium">
          {t.snoozeDialog.choose}
        </label>
        <div className="flex gap-2">
          <input
            id="snooze-until"
            type="datetime-local"
            required
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setError(false);
            }}
            className="field min-w-0 flex-1"
          />
          <button className="btn btn-primary">{t.snoozeDialog.confirm}</button>
        </div>
        {error && <p className="mt-2 text-xs text-danger">{t.snoozeDialog.pastTime}</p>}
      </form>
    </Dialog>
  );
}
