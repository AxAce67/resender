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
      notify("定型文を保存しました");
      onClose();
    }
  });
  return (
    <SettingsSection title={template ? "定型文を編集" : "定型文を作成"}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="space-y-6"
      >
        <FormField
          label="名前"
          required
          pattern=".*\S.*"
          maxLength={60}
          autoFocus={!template}
          value={name}
          onChange={(event) => setName(event.target.value)}
          hint="選ぶときの目印です。相手には見えません。"
        />
        <FormField
          label="件名（なくてもよい）"
          maxLength={500}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
        <div>
          <p className="mb-1.5 text-sm font-medium">本文</p>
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
            保存
          </button>
          <button type="button" onClick={onClose} className="btn">
            やめる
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
      notify("定型文を削除しました", {
        label: "元に戻す",
        run: () =>
          void saveTemplate(user!.id, $id, { name, subject, body, body_html }).then(refresh, (error: unknown) =>
            notify(`元に戻せませんでした: ${toErrorMessage(error)}`)
          )
      }),
    onError: (error) => notify(`削除できませんでした: ${toErrorMessage(error)}`),
    onSettled: refresh
  });

  if (editing) return <TemplateForm template={editing === "new" ? null : editing} onClose={() => setEditing(null)} />;
  return (
    <SettingsSection
      title="定型文"
      description="よく送る文面を登録しておくと、メールの作成画面から差し込めます。"
      action={
        <button onClick={() => setEditing("new")} className="btn btn-primary">
          <Plus size={17} />
          定型文を作成
        </button>
      }
    >
      {error && <p className="alert text-danger">一覧を取得できませんでした: {toErrorMessage(error)}</p>}
      {data?.length === 0 && (
        <EmptyNote>定型文はまだありません。お礼や日程の連絡など、何度も書く文面に使えます。</EmptyNote>
      )}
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
                aria-label={`定型文「${template.name}」を編集`}
                title="編集"
                className="icon-btn"
              >
                <Pencil size={17} />
              </button>
              <button
                disabled={remove.isPending}
                onClick={() => remove.mutate(template)}
                aria-label={`定型文「${template.name}」を削除`}
                title="削除"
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
