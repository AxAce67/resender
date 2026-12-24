import { useMailboxes } from "../../lib/mailboxes";

type MailboxSelectProps = {
  label: string;
  value: string;
  onChange: (id: string) => void;
  allLabel?: string;
};

export function MailboxSelect({ label, value, onChange, allLabel }: MailboxSelectProps) {
  const { mailboxes, hasMany } = useMailboxes();
  if (!hasMany) return null;
  return (
    <select
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-8 max-w-28 min-w-14 shrink cursor-pointer truncate rounded-full border border-line bg-surface px-2.5 text-xs font-medium hover:bg-hover"
    >
      {allLabel && <option value="">{allLabel}</option>}
      {mailboxes.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}
