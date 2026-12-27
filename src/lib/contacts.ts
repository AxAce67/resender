import { Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { useAuth } from "./auth-context";
import { locale } from "./i18n";
import { listRecentPeople } from "./mail";
import { databaseId } from "./place";

export type ContactInput = { id?: string; name: string; address: string; note: string };
export type Contact = Models.Row & { address: string; name: string | null; note: string | null };
export type Person = { name: string; address: string };

export async function listContacts(userId: string) {
  const { rows } = await db.listRows<Contact>({
    databaseId,
    tableId: "contacts",
    queries: [Query.equal("user_id", userId), Query.limit(2000)],
    total: false
  });
  return rows.sort((a, b) => (a.name || a.address).localeCompare(b.name || b.address, locale));
}

export function useContacts() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["contacts", user?.id],
    enabled: Boolean(user),
    queryFn: () => listContacts(user!.id),
    staleTime: 5 * 60_000
  });
}

/** Saved contacts first, then people from recent emails */
export function usePeople(): Person[] {
  const { user } = useAuth();
  const { data: contacts = [] } = useContacts();
  const { data: recent = [] } = useQuery({
    queryKey: ["recent-people", user?.id],
    enabled: Boolean(user),
    queryFn: () => listRecentPeople(user!.id),
    staleTime: 5 * 60_000
  });
  const known = new Set(contacts.map(({ address }) => address));
  return [
    ...contacts.map(({ name, address }) => ({ name: name || address, address })),
    ...recent.filter(({ address }) => !known.has(address))
  ];
}

export const saveContact = (contact: ContactInput) => callApi<{ id: string }>("PUT", "/contacts", contact);
export const deleteContact = (id: string) => callApi("POST", "/contacts/delete", { id });
