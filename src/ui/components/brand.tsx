export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-ink">
      <svg viewBox="0 0 32 32" aria-hidden className="size-7">
        <rect width="32" height="32" rx="8" className="fill-ink" />
        <path
          d="M7 11.5h18v11H7zM7.5 12l8.5 6.5L24.5 12"
          strokeWidth={2.2}
          strokeLinejoin="round"
          className="fill-none stroke-surface"
        />
      </svg>
      Resender
    </span>
  );
}
