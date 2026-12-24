import { useQuery, type QueryClient } from "@tanstack/react-query";
import { callApi, toErrorMessage } from "./appwrite";
import { useAuth } from "./auth-context";
import { parseAddress } from "./format";
import { getConfig, type ResendConfig } from "./mail";
import { notify } from "./notify";
import { t } from "./i18n";

export type Mailbox = {
  id: string;
  name: string;
  domain: string;
  local: string;
  senderLocal: string;
  senderName: string;
  signature: string;
};

export type MailboxInput = Partial<Mailbox> & { isDefault?: boolean };

export function useMailboxes() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["resend-config", user?.id],
    enabled: Boolean(user),
    queryFn: getConfig,
    staleTime: 5 * 60_000
  });
  const mailboxes = data?.mailboxes ?? [];
  return { mailboxes, hasMany: mailboxes.length > 1 };
}

const splitAddress = (value: string) => {
  const address = parseAddress(value).address.toLowerCase();
  const at = address.lastIndexOf("@");
  return { local: address.slice(0, at), domain: address.slice(at + 1) };
};

export const isOwnAddress = (domains: string[], value: string) => domains.includes(splitAddress(value).domain);

export function findMailbox(mailboxes: Mailbox[], value: string) {
  const { local, domain } = splitAddress(value);
  const inDomain = mailboxes.filter((mailbox) => mailbox.domain === domain);
  return (
    inDomain.find((mailbox) => mailbox.local === local) ??
    inDomain.find((mailbox) => mailbox.local && mailbox.local === local.split("+")[0]) ??
    inDomain.find((mailbox) => !mailbox.local)
  );
}

export const senderAddress = (mailbox: Mailbox, fromLocal: string, fallback: string) =>
  `${mailbox.local || fromLocal || mailbox.senderLocal || fallback}@${mailbox.domain}`;

export const describeMailbox = ({ local, domain }: Mailbox) =>
  local ? `${local}@${domain}` : t.mailboxes.allOthers(domain);

export const saveMailbox = (mailbox: MailboxInput) => callApi<ResendConfig>("PUT", "/mailboxes", mailbox);
export const deleteMailbox = (id: string) => callApi<ResendConfig>("POST", "/mailboxes/delete", { id });

export async function reassignMails(queryClient: QueryClient) {
  let cursor: string | null = null;
  let changed = 0;
  try {
    do {
      const result: { cursor: string | null; changed: number } = await callApi("POST", "/mailboxes/assign", { cursor });
      cursor = result.cursor;
      changed += result.changed;
    } while (cursor);
    if (changed) notify(t.mailboxes.reassigned(changed));
  } catch (error) {
    notify(t.mailboxes.reassignFailed(toErrorMessage(error)), {
      label: t.mailboxes.retry,
      run: () => void reassignMails(queryClient)
    });
  } finally {
    for (const key of ["emails", "sidebar-counts"]) void queryClient.invalidateQueries({ queryKey: [key] });
  }
  return changed;
}
