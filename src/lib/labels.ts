import { Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { useAuth } from "./auth-context";
import { locale, t } from "./i18n";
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
export async function applyFilter(id: string) {
  let cursor: string | null = null;
  let changed = 0;
  do {
    const result: { cursor: string | null; changed: number } = await callApi("POST", "/filters/apply", { id, cursor });
    cursor = result.cursor;
    changed += result.changed;
  } while (cursor);
  return changed;
}
export const deleteFilter = (id: string) => callApi("POST", "/filters/delete", { id });
