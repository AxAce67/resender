import type { ReactNode } from "react";
import { Bell, CircleAlert, Clock, Inbox, Paperclip, Search as SearchIcon, ShieldAlert, Undo2 } from "lucide-react";
import { t } from "../../lib/i18n";
import { Mark } from "../components/brand";

const text = t.landing.small;
const tiles = t.landing.tiles;
const sheet = "w-full max-w-sm rounded-xl border border-line bg-surface shadow-md";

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

const Undo = () => (
  <div className="relative w-full max-w-xl pb-6">
    <div className="rounded-xl border border-line bg-surface p-5 text-sm shadow-md sm:p-6">
      <p className="flex items-center gap-3 border-b border-line pb-3">
        <span className="text-muted">{t.common.to}</span>
        <span className="rounded-full border border-line px-3 py-1">{tiles.undoTo}</span>
      </p>
      <p className="border-b border-line py-3 text-base font-semibold">{tiles.undoSubject}</p>
      <p className="pt-4 pb-5 leading-7">{tiles.undoBody}</p>
      <p className="inline-flex items-center gap-2 rounded-lg bg-hover px-3 py-2 text-xs">
        <Paperclip size={14} />
        {tiles.undoFile}
      </p>
    </div>
    <p className="absolute right-3 bottom-0 flex items-center gap-5 rounded-xl bg-white px-5 py-3.5 text-sm text-black sm:right-6 sm:text-base">
      {text.sending}
      <span className="flex items-center gap-1.5 font-bold">
        <Undo2 size={17} />
        {text.undo}
      </span>
    </p>
  </div>
);

const Search = () => (
  <div className="w-full max-w-xl">
    <p className="flex h-12 items-center gap-3 rounded-xl border-2 border-ink bg-surface px-4 text-base">
      <SearchIcon size={18} className="text-muted" />
      {tiles.searchWord}
      <span className="-ml-2.5 h-5 w-0.5 bg-ink" />
    </p>
    <ul className="mt-3 rounded-xl border border-line bg-surface p-2 text-sm shadow-md">
      {tiles.searchFound.map(([name, before, after, count], index) => (
        <li key={name} className={`flex items-center gap-3 rounded-lg px-3 py-3 ${index ? "" : "bg-selected"}`}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-hover font-semibold">
            {name[0]}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold">
              {name} <span className="font-normal text-muted">{count}</span>
            </span>
            <span className="block truncate">
              {before}
              <mark className="rounded-xs bg-ink px-0.5 text-surface">{tiles.searchWord}</mark>
              {after}
            </span>
          </span>
        </li>
      ))}
    </ul>
  </div>
);

const shortcuts = [
  ["j k", t.landing.keys.nextPrevious],
  ["e", t.landing.keys.archive],
  ["r", t.common.reply],
  ["c", t.landing.keys.compose],
  ["b", t.landing.keys.snooze],
  ["/", t.landing.keys.search]
];
const Keys = () => (
  <ul className="grid w-full max-w-md grid-cols-2 gap-x-6 gap-y-3 text-sm">
    {shortcuts.map(([key, label]) => (
      <li key={key} className="flex items-center gap-3">
        <kbd className="flex h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-b-3 border-line bg-surface px-2.5 font-mono text-base">
          {key}
        </kbd>
        {label}
      </li>
    ))}
  </ul>
);

const items: Array<{ picture: ReactNode; title: string; text?: string; className: string; isBlack?: boolean }> = [
  {
    picture: <Undo />,
    title: tiles.undoTitle,
    text: tiles.undoText,
    className: "sm:col-span-2 lg:col-span-4",
    isBlack: true
  },
  { picture: <Boxes />, title: text.boxesTitle, text: text.boxesText, className: "lg:col-span-2" },
  { picture: <Snooze />, title: text.snoozeTitle, text: text.snoozeText, className: "lg:col-span-2" },
  {
    picture: <Search />,
    title: tiles.searchTitle,
    text: tiles.searchText,
    className: "sm:col-span-2 lg:col-span-4"
  },
  { picture: <Rule />, title: text.rulesTitle, text: text.rulesText, className: "lg:col-span-2" },
  { picture: <Bounce />, title: text.bounceTitle, text: text.bounceText, className: "lg:col-span-2" },
  { picture: <Spam />, title: text.spamTitle, text: text.spamText, className: "lg:col-span-2" },
  { picture: <Notice />, title: text.noticeTitle, text: text.noticeText, className: "lg:col-span-3" },
  { picture: <Keys />, title: t.landing.keys.title, className: "hidden sm:flex sm:col-span-2 lg:col-span-3" }
];

export function Vignettes() {
  return (
    <ul className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-6">
      {items.map(({ picture, title, text, className, isBlack }) => (
        <li
          key={title}
          className={`flex flex-col rounded-3xl border p-5 sm:p-8 ${isBlack ? "on-dark border-white/15 bg-black text-ink" : "border-line bg-surface"} ${className}`}
        >
          <h3 className="text-xl leading-snug font-bold sm:text-2xl sm:leading-snug">{title}</h3>
          {text && <p className="mt-2 max-w-xl text-base leading-7 text-muted">{text}</p>}
          <div aria-hidden className="flex flex-1 items-center justify-center pt-7">
            {picture}
          </div>
        </li>
      ))}
    </ul>
  );
}
