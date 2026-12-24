import { ID, Permission, Query, Role, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { db } from "./appwrite";
import { useAuth } from "./auth-context";

export type TemplateInput = { name: string; subject: string; body: string; body_html: string | null };
export type Template = Models.Row & TemplateInput;

const table = { databaseId: "mail", tableId: "templates" };

export function useTemplates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["templates", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { rows } = await db.listRows<Template>({
        ...table,
        queries: [Query.equal("user_id", user!.id), Query.orderAsc("name"), Query.limit(200)],
        total: false
      });
      return rows;
    }
  });
}

export async function saveTemplate(userId: string, id: string | undefined, input: TemplateInput) {
  const owner = Role.user(userId);
  await db.upsertRow({
    ...table,
    rowId: id ?? ID.unique(),
    data: { ...input, user_id: userId },
    permissions: [Permission.read(owner), Permission.update(owner), Permission.delete(owner)]
  });
}

export const deleteTemplate = (id: string) => db.deleteRow({ ...table, rowId: id });
