export function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-selected text-sm font-semibold text-ink"
    >
      {Array.from(name)[0]?.toUpperCase() ?? "?"}
    </span>
  );
}
