import type { Mailbox } from "./mailboxes";

const laterKey = (userId: string) => `setup-later:${userId}`;

export const isSetupPostponed = (userId: string) => localStorage.getItem(laterKey(userId)) !== null;
export const postponeSetup = (userId: string) => localStorage.setItem(laterKey(userId), "on");

export const resumePath = (domain: string, mailboxes: Mailbox[]) => {
  const mailbox = mailboxes.find((item) => item.domain === domain);
  return `/mailboxes/new?${new URLSearchParams({ step: "dns", domain, ...(mailbox && { box: mailbox.id }) })}`;
};

let lastPage = "/inbox";
export const rememberPage = (path: string) => {
  lastPage = path;
};
export const getLastPage = () => lastPage;

export type AddressDraft = {
  typed: string;
  picked: string | null;
  isNew: boolean;
  newDomain: string;
  takesRest: boolean;
};

export const emptyDraft: AddressDraft = { typed: "", picked: null, isNew: false, newDomain: "", takesRest: false };
