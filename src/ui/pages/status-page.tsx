import { useEffect } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { locale, t } from "../../lib/i18n";
import { CONTACT } from "../../lib/links";
import { failedShare, useStatus } from "../../lib/status";
import { DocumentHeader } from "../components/document-header";

const percent = (share: number) => `${Math.floor(share * 10_000) / 100}%`;
const dayOf = (ts: number) => new Date(ts * 1000).toLocaleDateString(locale, { month: "short", day: "numeric" });

const legend = [
  ["bg-up", t.status.states.UP],
  ["bg-down", t.status.wasDown],
  ["bg-selected", t.status.noData]
];

export function StatusPage() {
  const { data, error, dataUpdatedAt } = useStatus();
  const isDown = data?.some(({ currentStatus }) => currentStatus === "DOWN");

  useEffect(() => {
    document.title = `${t.status.title} - Resender`;
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-dvh bg-surface">
      <DocumentHeader />
      <main className="mx-auto max-w-3xl px-5 pt-8 pb-20 text-sm leading-6 sm:px-8">
        <h1 className="text-3xl leading-tight font-bold">{t.status.title}</h1>
        <p className="mt-3 text-muted">{t.status.lead}</p>
        <div
          role="status"
          className={`mt-8 flex items-center gap-3 rounded-xl border px-4 py-3.5 ${isDown || error ? "border-danger/50 bg-danger/8 text-danger" : data ? "border-up/40 bg-up/8" : "border-line"}`}
        >
          {isDown || error ? <CircleAlert size={18} /> : data && <CircleCheck size={18} className="text-up" />}
          <span className="font-bold">
            {error ? t.status.unavailable : !data ? t.common.loading : isDown ? t.status.someDown : t.status.allUp}
          </span>
          {data && !error && (
            <time className="ml-auto shrink-0 text-xs text-muted">
              {t.status.asOf(new Date(dataUpdatedAt).toLocaleTimeString(locale, { timeStyle: "short" }))}
            </time>
          )}
        </div>
        {data && (
          <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
            {data.map(({ tag, name, currentStatus, uptime, uptimeData }) => {
              const known = t.status.monitors[tag as keyof typeof t.status.monitors] ?? { name, text: "" };
              const hasFailed = currentStatus === "DOWN";
              const rate = uptimeData.some((day) => failedShare(day) !== null) ? percent(Number(uptime) / 100) : null;
              return (
                <li key={tag} className="p-4 sm:p-5">
                  <div className="flex items-baseline gap-3">
                    <h2 className="font-bold">{known.name}</h2>
                    <p
                      className={`ml-auto shrink-0 text-xs ${hasFailed ? "font-bold text-danger" : currentStatus === "UP" ? "font-bold text-up" : "text-muted"}`}
                    >
                      {rate && <span className="font-normal text-muted">{t.status.uptime(rate)} · </span>}
                      {t.status.states[currentStatus as keyof typeof t.status.states] ?? t.status.noData}
                    </p>
                  </div>
                  <p className="text-xs leading-5 text-muted">{known.text}</p>
                  <div aria-hidden className="mt-4 flex h-8 gap-px sm:gap-0.5">
                    {uptimeData.map((day) => {
                      const failed = failedShare(day);
                      return (
                        <span
                          key={day.ts}
                          title={`${dayOf(day.ts)}: ${failed === null ? t.status.noData : t.status.uptime(percent(1 - failed))}`}
                          className={`flex min-w-0 flex-1 flex-col justify-end overflow-hidden rounded-[1px] ${failed === null ? "bg-selected" : "bg-up"}`}
                        >
                          {/* A few minutes would be too thin to see */}
                          {!!failed && (
                            <span className="bg-down" style={{ height: `${Math.max(20, failed * 100)}%` }} />
                          )}
                        </span>
                      );
                    })}
                  </div>
                  <div aria-hidden className="mt-1.5 flex justify-between text-xs text-muted">
                    <span>{t.status.daysAgo(uptimeData.length)}</span>
                    <span>{t.status.today}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {data && (
          <ul aria-label={t.status.legend} className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
            {legend.map(([color, label]) => (
              <li key={label} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-2.5 rounded-[2px] ${color}`} />
                {label}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-6 text-xs leading-6 text-muted">
          {t.status.resend}{" "}
          <a href="https://resend-status.com" target="_blank" rel="noreferrer" className="underline underline-offset-4">
            resend-status.com
          </a>
        </p>
        <p className="text-xs leading-6 text-muted">
          {t.status.contact}{" "}
          <a href={`mailto:${CONTACT}`} className="underline underline-offset-4">
            {CONTACT}
          </a>
        </p>
      </main>
    </div>
  );
}
