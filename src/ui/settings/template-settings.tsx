import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { notify } from "../../lib/notify";
import { deleteTemplate, saveTemplate, useTemplates, type Template } from "../../lib/templates";
import { BodyEditor, EditorToolbar, useBodyEditor } from "../components/body-editor";
import { FormField } from "../components/form-field";
import { EmptyNote, SettingsSection } from "./section";
import { t } from "../../lib/i18n";

function TemplateForm({ template, onClose }: { template: Template | null; onClose: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(template?.name ?? "");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [content, setContent] = useState({ body: template?.body ?? "", bodyHtml: template?.body_html ?? "" });
  const editor = useBodyEditor(content, false, setContent);
  const save = useMutation({
    mutationFn: () =>
      saveTemplate(user!.id, template?.$id, {
        name: name.trim(),
        subject: subject.trim(),
        body: content.body,
        body_html: content.bodyHtml || null
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["templates"] });
      notify(t.templates.saved);
      onClose();
    }
  });
  return (
    <SettingsSection title={template ? t.templates.editTitle : t.templates.createTitle}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="space-y-6"
      >
        <FormField
          label={t.templates.name}
          required
          pattern=".*\S.*"
          maxLength={60}
          autoFocus={!template}
          value={name}
          onChange={(event) => setName(event.target.value)}
          hint={t.templates.nameHint}
        />
        <FormField
          label={t.templates.subject}
          maxLength={500}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
        <div>
          <p className="mb-1.5 text-sm font-medium">{t.templates.body}</p>
          <div className="rounded-xl border border-line px-4 focus-within:border-ink">
            <BodyEditor editor={editor} />
            <div className="border-t border-line pt-2">
              <EditorToolbar editor={editor} />
            </div>
          </div>
        </div>
        {save.error && <p className="alert text-danger">{toErrorMessage(save.error)}</p>}
        <div className="flex gap-2">
          <button disabled={save.isPending || !content.body.trim()} className="btn btn-primary px-6">
            {t.templates.save}
          </button>
          <button type="button" onClick={onClose} className="btn">
            {t.common.cancel}
          </button>
        </div>
      </form>
    </SettingsSection>
  );
}

export function TemplateSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, error } = useTemplates();
  const [editing, setEditing] = useState<Template | "new" | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["templates"] });
  const remove = useMutation({
    mutationFn: (template: Template) => deleteTemplate(template.$id),
    onSuccess: (_, { $id, name, subject, body, body_html }) =>
      notify(t.templates.deleted, {
        label: t.common.undo,
        run: () =>
          void saveTemplate(user!.id, $id, { name, subject, body, body_html }).then(refresh, (error: unknown) =>
            notify(t.templates.undoFailed(toErrorMessage(error)))
          )
      }),
    onError: (error) => notify(t.common.deleteFailed(toErrorMessage(error))),
    onSettled: refresh
  });

  if (editing) return <TemplateForm template={editing === "new" ? null : editing} onClose={() => setEditing(null)} />;
  return (
    <SettingsSection
      title={t.templates.title}
      description={t.templates.text}
      action={
        <button onClick={() => setEditing("new")} className="btn btn-primary">
          <Plus size={17} />
          {t.templates.createTitle}
        </button>
      }
    >
      {error && (
        <p className="alert text-danger">
          {t.common.listFailed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <EmptyNote>{t.templates.empty}</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((template) => (
            <li key={template.$id} className="flex items-center gap-1 border-line py-3 pr-2 pl-4 text-sm">
              <div className="min-w-0 flex-1 leading-6">
                <p className="truncate font-medium">{template.name}</p>
                <p className="truncate text-muted">{template.subject || template.body}</p>
              </div>
              <button
                onClick={() => setEditing(template)}
                aria-label={t.templates.edit(template.name)}
                title={t.common.edit}
                className="icon-btn"
              >
                <Pencil size={17} />
              </button>
              <button
                disabled={remove.isPending}
                onClick={() => remove.mutate(template)}
                aria-label={t.templates.delete(template.name)}
                title={t.common.delete}
                className="icon-btn"
              >
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}
