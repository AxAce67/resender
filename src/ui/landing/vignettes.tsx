import type { ReactNode } from "react";
import { Bell, CircleAlert, Clock, Inbox, ShieldAlert, Undo2 } from "lucide-react";
import { t } from "../../lib/i18n";
import { Mark } from "../components/brand";

const text = t.landing.small;
const sheet = "w-full max-w-72 rounded-xl border border-line bg-surface shadow-md";

const Boxes = () => (
  <ul className={`${sheet} p-2 text-sm`}>
    {[
      ["hello@example.com", 2],
      ["shop@example.com", 5],
      ["billing@example.com", 0]
    ].map(([address, unread], index) => (
      <li
        key={address}
        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 ${index === 1 ? "bg-selected font-semibold" : ""}`}
      >
        <Inbox size={16} className="shrink-0 text-muted" />
        <span className="flex-1 truncate">{address}</span>
        {unread ? <span className="text-xs">{unread}</span> : null}
      </li>
    ))}
  </ul>
);

const Snooze = () => (
  <ul className={`${sheet} p-2 text-sm`}>
    {[text.evening, text.tomorrow, text.monday].map(([day, time], index) => (
      <li key={day} className={`flex items-center gap-2.5 rounded-lg px-3 py-2 ${index === 1 ? "bg-selected" : ""}`}>
        <Clock size={16} className="shrink-0 text-muted" />
        <span className="flex-1">{day}</span>
        <span className="text-xs text-muted">{time}</span>
      </li>
    ))}
  </ul>
);

const Rule = () => (
  <div className={`${sheet} space-y-3 p-4 text-sm`}>
    <p className="flex items-center gap-2">
      <span className="text-xs text-muted">{text.ruleFrom}</span>
      <span className="rounded-md bg-hover px-2 py-1 font-mono text-xs">@github.com</span>
    </p>
    <p className="flex items-center gap-2 border-t border-line pt-3">
      <span className="text-xs text-muted">{text.ruleThen}</span>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-0.5 text-xs font-medium">
        <span className="size-2 rounded-full bg-[#3b62a8]" />
        {text.ruleLabel}
      </span>
    </p>
  </div>
);

const Bounce = () => (
  <div className={`${sheet} p-4 text-sm`}>
    <p className="flex items-center gap-2 font-semibold text-danger">
      <CircleAlert size={16} className="shrink-0" />
      {text.bounced}
    </p>
    <p className="mt-1 pl-6 text-xs text-muted">sam@example.con</p>
    <p className="mt-3 ml-6 inline-block rounded-lg border border-line px-3 py-1.5 text-xs font-medium">
      {text.sendAgain}
    </p>
  </div>
);

const Spam = () => (
  <p className={`${sheet} flex gap-2 p-4 text-sm leading-6 text-danger`}>
    <ShieldAlert size={17} className="mt-1 shrink-0" />
    {text.spamReason}
  </p>
);

const Notice = () => (
  <div className={`${sheet} flex items-start gap-3 p-4 text-sm`}>
    <Mark className="size-9" />
    <div className="min-w-0 flex-1">
      <p className="flex justify-between gap-2 font-semibold">
        {text.noticeFrom}
        <Bell size={14} className="mt-0.5 shrink-0 text-muted" />
      </p>
      <p className="truncate text-muted">{text.noticeSubject}</p>
    </div>
  </div>
);

const items: Array<{ picture: ReactNode; title: string; text: string }> = [
  { picture: <Boxes />, title: text.boxesTitle, text: text.boxesText },
  { picture: <Snooze />, title: text.snoozeTitle, text: text.snoozeText },
  { picture: <Rule />, title: text.rulesTitle, text: text.rulesText },
  { picture: <Bounce />, title: text.bounceTitle, text: text.bounceText },
  { picture: <Spam />, title: text.spamTitle, text: text.spamText },
  { picture: <Notice />, title: text.noticeTitle, text: text.noticeText }
];

export function Vignettes() {
  return (
    <ul className="mt-24 grid gap-x-6 gap-y-12 sm:mt-32 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ picture, title, text }) => (
        <li key={title}>
          <div aria-hidden className="flex h-44 items-center justify-center rounded-2xl bg-hover px-5 sm:h-52">
            {picture}
          </div>
          <h3 className="mt-5 text-lg font-bold">{title}</h3>
          <p className="mt-2 text-sm leading-7 text-muted">{text}</p>
        </li>
      ))}
    </ul>
  );
}

export const UndoToast = () => (
  <p
    aria-hidden
    className="absolute right-4 -bottom-5 flex items-center gap-4 rounded-xl bg-ink px-4 py-3 text-sm text-surface shadow-lg sm:right-8"
  >
    {t.landing.small.sending}
    <span className="flex items-center gap-1.5 font-bold">
      <Undo2 size={15} />
      {t.landing.small.undo}
    </span>
  </p>
);
