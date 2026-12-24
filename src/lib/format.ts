export function formatListDate(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("ja-JP", {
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
  if (days < 0) return "これから";
  if (days === 0) return "今日";
  if (days === 1) return "昨日";
  if (days < 7) return "過去7日間";
  if (days < 30) return "過去30日間";
  return "それより前";
}

export function formatShortDateTime(value: string | Date) {
  return new Date(value).toLocaleString("ja-JP", {
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatFullDate(value: string) {
  return new Date(value).toLocaleString("ja-JP", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export const splitAddresses = (value: string) => value.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);

export function parseAddress(value: string) {
  const match = value.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const address = (match?.[2] ?? value).trim();
  const name = match?.[1].replace(/^"(.*)"$/, "$1").trim();
  return { name: name || address, address };
}
