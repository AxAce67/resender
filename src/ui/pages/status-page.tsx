import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, CircleX, Wrench } from "lucide-react";
import { locale, t } from "../../lib/i18n";
import { STATUS_SOURCE } from "../../lib/links";
import { SEGMENTS, useStatus, type Day } from "../../lib/status";
import { DocumentHeader } from "../components/document-header";

const ICONS = { up: CircleCheck, degraded: CircleAlert, down: CircleX, maintenance: Wrench, unknown: CircleHelp };
const DAY = 86_400;

const percent = (value: number) => `${Math.floor(value * 100) / 100}%`;

function DayDetail({ day, position }: { day: Day; position: number }) {
  const total = SEGMENTS.reduce((sum, state) => sum + day[state], 0);
  // Each bar covers the 24 hours that begin at ts, so the last one ends today
  const date = new Date((day.ts + DAY - 1) * 1000).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    weekday: "short"
  });
  return (
    <div
      role="status"
      className="pointer-events-none absolute bottom-full z-10 mb-2 min-w-52 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs whitespace-nowrap shadow-lg"
      style={{ left: `${position}%`, transform: `translateX(-${position}%)` }}
    >
      <p className="flex justify-between gap-6 font-semibold">
        {date}
        {total > 0 && (
          <span className="font-normal text-muted tabular-nums">
            {t.status.uptime(percent(((day.up + day.maintenance) / total) * 100))}
          </span>
        )}
      </p>
      {total > 0 ? (
        <ul className="mt-1.5 grid gap-0.5">
          {SEGMENTS.filter((state) => day[state]).map((state) => (
            <li key={state} data-state={state} className="status-key">
              {t.status.states[state]}
              <span className="ml-auto tabular-nums">
                {t.status.duration(Math.floor(day[state] / 60), day[state] % 60)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-muted">{t.status.noData}</p>
      )}
    </div>
  );
}

function Bars({ name, days }: { name: string; days: Day[] }) {
  const [selected, setSelected] = useState<number | null>(null);
  const last = days.length - 1;
  const select = (index: number) => setSelected(Math.min(last, Math.max(0, index)));
  const day = selected === null ? undefined : days[selected];
  return (
    <div className="relative mt-4">
      {day && <DayDetail day={day} position={((selected! + 0.5) / days.length) * 100} />}
      <div
        className="status-bars"
        role="group"
        tabIndex={0}
        aria-label={t.status.bars(name)}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          select(Math.floor(((e.clientX - box.left) / box.width) * days.length));
        }}
        onMouseLeave={() => setSelected(null)}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && select(last)}
        onBlur={() => setSelected(null)}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
          if (!step) return;
          e.preventDefault();
          select((selected ?? last) + step);
        }}
      >
        {days.map((d, index) => (
          <span key={d.ts} data-selected={index === selected || undefined}>
            {SEGMENTS.filter((state) => d[state]).map((state) => (
              <i key={state} data-state={state} style={{ flexGrow: d[state] }} />
            ))}
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>{t.status.daysAgo(days.length)}</span>
        <span>{t.status.today}</span>
      </div>
    </div>
  );
}

function Report({ data, updatedAt }: { data: NonNullable<ReturnType<typeof useStatus>["data"]>; updatedAt: number }) {
  const Overall = ICONS[data.overall];
  return (
    <>
      <div className="status-overall" data-state={data.overall}>
        <Overall size={20} className="shrink-0 text-(--state)" />
        <p className="font-bold">{t.status.overall[data.overall]}</p>
        <p className="ml-auto shrink-0 text-xs text-muted tabular-nums">
          {t.status.asOf(new Date(updatedAt).toLocaleTimeString(locale, { timeStyle: "short" }))}
        </p>
      </div>
      <ul className="mt-6 divide-y divide-line rounded-xl border border-line">
        {data.monitors.map(({ tag, name, state, uptime, days }) => {
          const known = t.status.monitors[tag as keyof typeof t.status.monitors] ?? { name, text: "" };
          const Icon = ICONS[state];
          return (
            <li key={tag} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <div>
                  <h2 className="font-bold">{known.name}</h2>
                  <p className="text-xs leading-5 text-muted">{known.text}</p>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  {uptime !== null && (
                    <span className="text-muted tabular-nums">{t.status.uptime(percent(uptime))}</span>
                  )}
                  <span data-state={state} className="flex items-center gap-1.5 font-semibold text-(--state)">
                    <Icon size={16} />
                    {t.status.states[state]}
                  </span>
                </div>
              </div>
              {days.length > 0 && <Bars name={known.name} days={days} />}
            </li>
          );
        })}
      </ul>
      <ul className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
        {SEGMENTS.map((state) => (
          <li key={state} data-state={state} className="status-key">
            {t.status.states[state]}
          </li>
        ))}
        <li data-state="none" className="status-key">
          {t.status.noData}
        </li>
      </ul>
    </>
  );
}

export function StatusPage() {
  const { data, error, dataUpdatedAt } = useStatus();

  useEffect(() => {
    document.title = `${t.status.title} - Resender`;
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-dvh bg-surface">
      <DocumentHeader />
      <main className="status mx-auto max-w-3xl px-5 pt-8 pb-20 text-sm leading-6 sm:px-8">
        <h1 className="text-3xl leading-tight font-bold">{t.status.title}</h1>
        <p className="mt-3 text-muted">{t.status.lead}</p>
        <div className="mt-8 min-h-60">
          {error ? (
            <p role="alert" className="rounded-xl border border-line p-5">
              {t.status.unavailable}
            </p>
          ) : data ? (
            <Report data={data} updatedAt={dataUpdatedAt} />
          ) : (
            <p className="text-muted">{t.common.loading}</p>
          )}
        </div>
        <div className="mt-6 text-xs leading-6 text-muted [&_a]:underline [&_a]:underline-offset-4">
          <p>
            {t.status.source} <a href={STATUS_SOURCE}>{new URL(STATUS_SOURCE).host}</a>
          </p>
          <p>
            {t.status.resend} <a href="https://resend-status.com">resend-status.com</a>
          </p>
        </div>
      </main>
    </div>
  );
}
