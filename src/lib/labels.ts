import { Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { useAuth } from "./auth-context";

export type Label = Models.Row & { name: string; color: string };
export type Filter = Models.Row & {
  from_text: string | null;
  to_text: string | null;
  subject_text: string | null;
  label_id: string | null;
  archive: boolean;
  mark_read: boolean;
};
export type FilterInput = {
  id?: string;
  from: string;
  to: string;
  subject: string;
  labelId: string;
  archive: boolean;
  markRead: boolean;
};

export const labelColors = [
  ["#b4472f", "朱"],
  ["#8a5a12", "茶"],
  ["#3f7040", "緑"],
  ["#1f7276", "青緑"],
  ["#3b62a8", "青"],
  ["#7350a0", "紫"],
  ["#a0406f", "赤紫"],
  ["#5d6068", "灰"]
] as const;

async function listOwn<T extends Models.Row>(tableId: string, userId: string) {
  const { rows } = await db.listRows<T>({
    databaseId: "mail",
    tableId,
    queries: [Query.equal("user_id", userId), Query.limit(100)],
    total: false
  });
  return rows;
}

export function useLabels() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["labels", user?.id],
    enabled: Boolean(user),
    queryFn: async () => (await listOwn<Label>("labels", user!.id)).sort((a, b) => a.name.localeCompare(b.name, "ja")),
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
