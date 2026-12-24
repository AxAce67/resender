import type { Mailbox } from "./mailboxes";
import { t } from "./i18n";

export type SearchFilters = {
  text: string;
  from: string;
  to: string;
  after: string;
  before: string;
  hasFile: boolean;
  isUnread: boolean;
  mailboxId: string;
};

const isDate = (value: string) => /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value));

export function readSearch(params: URLSearchParams): SearchFilters {
  const get = (key: string) => (params.get(key) ?? "").trim().slice(0, 200);
  const date = (key: string) => (isDate(get(key)) ? get(key) : "");
  return {
    text: get("q"),
    from: get("from"),
    to: get("to_address"),
    after: date("after"),
    before: date("before"),
    hasFile: get("file") === "1",
    isUnread: get("unread") === "1",
    mailboxId: get("box")
  };
}

export function searchPath({ text, from, to, after, before, hasFile, isUnread, mailboxId }: SearchFilters) {
  const entries = Object.entries({
    q: text,
    from,
    // "to" already has another meaning when opening a reply
    to_address: to,
    after,
    before,
    file: hasFile && "1",
    unread: isUnread && "1",
    box: mailboxId
  }).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return `/search?${new URLSearchParams(entries)}`;
}

export const hasSearch = (filters: SearchFilters) => Object.values(filters).some(Boolean);

const formatDate = (value: string) => value.split("-").map(Number).join("/");

export function describeFilters(filters: SearchFilters, mailboxes: Mailbox[]) {
  const { from, to, after, before, hasFile, isUnread, mailboxId } = filters;
  const mailboxName = mailboxes.find(({ id }) => id === mailboxId)?.name ?? t.searchFilters.deletedMailbox;
  return [
    mailboxId && { label: t.searchFilters.mailbox(mailboxName), rest: { ...filters, mailboxId: "" } },
    from && { label: t.searchFilters.from(from), rest: { ...filters, from: "" } },
    to && { label: t.searchFilters.to(to), rest: { ...filters, to: "" } },
    (after || before) && {
      label: `${after && formatDate(after)}〜${before && formatDate(before)}`,
      rest: { ...filters, after: "", before: "" }
    },
    hasFile && { label: t.searchFilters.hasFile, rest: { ...filters, hasFile: false } },
    isUnread && { label: t.searchFilters.unread, rest: { ...filters, isUnread: false } }
  ].filter((item) => item !== false && item !== "");
}
