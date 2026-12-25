import { locale, t } from "./i18n";

export function formatListDate(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString(locale, {
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
    month: "numeric",
    day: "numeric"
  });
}

export function formatPeriod(value: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(value);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (days < 0) return t.dates.upcoming;
  if (days === 0) return t.dates.today;
  if (days === 1) return t.dates.yesterday;
  if (days < 7) return t.dates.last7Days;
  if (days < 30) return t.dates.last30Days;
  return t.dates.older;
}

export function formatShortDateTime(value: string | Date) {
  return new Date(value).toLocaleString(locale, {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatFullDate(value: string) {
  return new Date(value).toLocaleString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export const splitAddresses = (value: string) => value.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);

// Stored by functions/src/headers.js when an email has no sender
const UNKNOWN = "(不明)";

export function parseAddress(value: string) {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const address = (match?.[2] ?? value).trim();
  const name = match?.[1].replace(/^"(.*)"$/, "$1").trim();
  return { name: address === UNKNOWN ? t.common.unknownSender : name || address, address };
}

export const isAddress = (value: string) => /^[^\s@<>",]+@[^\s@<>",]+\.[^\s@<>",]+$/.test(parseAddress(value).address);

/** Marks the last address as finished, so that it is shown like the others */
export const closeAddresses = (value: string) => (/[^\s,]\s*$/.test(value) ? `${value.trim()}, ` : value);

export const joinList = (items: Array<string | null | false | undefined>) =>
  items.filter(Boolean).join(t.dates.listSeparator);

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))}KB`
    : `${Number((bytes / 1024 / 1024).toFixed(1))}MB`;
}
