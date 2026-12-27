import { Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { useAuth } from "./auth-context";
import { locale, t } from "./i18n";
import { matchesFilter } from "../../functions/src/matching";
import { labelEmails, updateEmails, type EmailChanges } from "./mail";
import { readAllStored, toSearchable } from "./mail-store";
import { databaseId } from "./place";

export type Label = Models.Row & { name: string; color: string };
export type Filter = Models.Row & {
  from_text: string | null;
  to_text: string | null;
  subject_text: string | null;
  body_text: string | null;
  except_text: string | null;
  mailbox_id: string | null;
  has_file: boolean | null;
  label_id: string | null;
  star: boolean | null;
  archive: boolean;
  trash: boolean | null;
  mark_read: boolean;
};
export type FilterInput = {
  id?: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  except: string;
  mailboxId: string;
  hasFile: boolean;
  labelId: string;
  star: boolean;
  archive: boolean;
  trash: boolean;
  markRead: boolean;
};

export const labelColors = [
  ["#b4472f", t.labelColors.vermilion],
  ["#8a5a12", t.labelColors.brown],
  ["#3f7040", t.labelColors.green],
  ["#1f7276", t.labelColors.teal],
  ["#3b62a8", t.labelColors.blue],
  ["#7350a0", t.labelColors.purple],
  ["#a0406f", t.labelColors.magenta],
  ["#5d6068", t.labelColors.gray]
] as const;

async function listOwn<T extends Models.Row>(tableId: string, userId: string) {
  const { rows } = await db.listRows<T>({
    databaseId,
    tableId,
    queries: [Query.equal("user_id", userId), Query.limit(100)],
    total: false
  });
  return rows;
}

export const listLabels = async (userId: string) =>
  (await listOwn<Label>("labels", userId)).sort((a, b) => a.name.localeCompare(b.name, locale));

export function useLabels() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["labels", user?.id],
    enabled: Boolean(user),
    queryFn: () => listLabels(user!.id),
    staleTime: 60_000
  });
}

export function useFilters() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["filters", user?.id],
    enabled: Boolean(user),
    queryFn: () => listOwn<Filter>("filters", user!.id)
  });
}

export const saveLabel = (label: { id?: string; name: string; color: string }) =>
  callApi<{ id: string }>("PUT", "/labels", label);
export const deleteLabel = (id: string) => callApi("POST", "/labels/delete", { id });
export const saveFilter = (filter: FilterInput) => callApi<{ id: string }>("PUT", "/filters", filter);
/** Runs in the browser, because the server can't read stored mail */
export async function applyFilter(userId: string, id: string) {
  const filter = (await listOwn<Filter>("filters", userId)).find(({ $id }) => $id === id);
  if (!filter) return 0;
  const { body_text, except_text } = filter;
  const mails = (await readAllStored(userId)).filter(
    (mail) =>
      ["inbox", "archive"].includes(mail.folder) &&
      !mail.isLocked &&
      matchesFilter(
        { ...filter, body_text: body_text && toSearchable(body_text) },
        {
          from: mail.from_address,
          to: mail.to_addresses,
          cc: mail.cc_addresses,
          subject: mail.subject,
          body: mail.words,
          mailboxes: mail.mailboxes,
          hasFile: mail.has_attachments
        }
      ) &&
      !(except_text && mail.words.includes(toSearchable(except_text)))
  );
  const folder = filter.trash ? "trash" : filter.archive ? "archive" : null;
  const changes: EmailChanges = {
    ...(folder && { folder }),
    ...(filter.mark_read && { is_read: true }),
    ...(filter.star && { is_starred: true })
  };
  const changing = mails.filter((mail) =>
    Object.entries(changes).some(([name, value]) => mail[name as keyof EmailChanges] !== value)
  );
  const labeling = mails.filter((mail) => filter.label_id && !mail.labels?.includes(filter.label_id));
  const idsOf = (list: typeof mails) => list.map(({ $id }) => $id);
  if (changing.length) await updateEmails(idsOf(changing), changes);
  if (labeling.length) await labelEmails(idsOf(labeling), filter.label_id!, true);
  return new Set([...changing, ...labeling]).size;
}
export const deleteFilter = (id: string) => callApi("POST", "/filters/delete", { id });
