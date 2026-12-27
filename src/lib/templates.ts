import { ID, Query, type Models } from "appwrite";
import { useQuery } from "@tanstack/react-query";
import { callApi, db } from "./appwrite";
import { openContent, saveContent } from "./open-rows";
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
        queries: [Query.equal("user_id", user!.id), Query.limit(200)],
        total: false
      });
      const templates = await Promise.all(
        rows.map(async (row): Promise<Template | null> => {
          const content = await openContent<TemplateInput>("templates", row);
          // It appears once the older key is open
          if (content === "locked") return null;
          return { ...row, ...content };
        })
      );
      return templates.filter((template) => template !== null).sort((a, b) => a.name.localeCompare(b.name));
    }
  });
}

export const saveTemplate = (id: string | undefined, input: TemplateInput) => {
  const files = [...(input.body_html ?? "").matchAll(/(?:cid:|data-file-id=")([\w.-]+)/g)].map(([, fileId]) => fileId);
  return saveContent("templates", id ?? ID.unique(), input, files);
};

export const deleteTemplate = (id: string) => callApi("POST", "/templates/delete", { id });
