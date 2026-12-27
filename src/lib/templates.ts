import { Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { useAuth } from "./auth-context";
import { databaseId } from "./place";

export type TemplateInput = { name: string; subject: string; body: string; body_html: string | null };
export type Template = Models.Row & TemplateInput;

const table = { databaseId, tableId: "templates" };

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

export const saveTemplate = (id: string | undefined, input: TemplateInput) =>
  callApi("PUT", "/templates", { id, ...input });

export const deleteTemplate = (id: string) => callApi("POST", "/templates/delete", { id });
