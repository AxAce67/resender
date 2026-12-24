import { useState } from "react";
import { formatShortDateTime } from "../../lib/format";
import { Dialog } from "./dialog";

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
    ...(now.getHours() < 17 ? [{ label: "今日の夕方", date: at(0, 18) }] : []),
    { label: "明日の朝", date: at(1, 8) },
    ...(untilMonday > 1 ? [{ label: "来週の月曜の朝", date: at(untilMonday, 8) }] : [])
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
    <Dialog title="いつ受信トレイに戻しますか？" onClose={onClose}>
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
          日時を選ぶ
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
          <button className="btn btn-primary">決定</button>
        </div>
        {error && <p className="mt-2 text-xs text-danger">これからの日時を選んでください。</p>}
      </form>
    </Dialog>
  );
}
