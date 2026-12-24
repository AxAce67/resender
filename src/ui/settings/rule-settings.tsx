import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toErrorMessage } from "../../lib/appwrite";
import {
  applyFilter,
  deleteFilter,
  deleteLabel,
  labelColors,
  saveFilter,
  saveLabel,
  useFilters,
  useLabels,
  type Filter,
  type FilterInput,
  type Label
} from "../../lib/labels";
import { refreshMails } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { Dialog } from "../components/dialog";
import { FormField } from "../components/form-field";
import { EmptyNote, SettingsSection } from "./section";

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="btn btn-primary">
      <Plus size={17} />
      {children}
    </button>
  );
}

function LabelForm({ label, count, onClose }: { label: Label | null; count: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(label?.name ?? "");
  const [color, setColor] = useState<string>(label?.color ?? labelColors[count % labelColors.length][0]);
  const save = useMutation({
    mutationFn: () => saveLabel({ id: label?.$id, name, color }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["labels"] });
      onClose();
    }
  });
  return (
    <Dialog title={label ? "ラベルを編集" : "ラベルを作成"} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="mt-4 space-y-5"
      >
        <FormField
          label="ラベル名"
          required
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={save.error ? toErrorMessage(save.error) : undefined}
        />
        <div role="group" aria-label="色" className="flex flex-wrap gap-1.5">
          {labelColors.map(([value, title]) => (
            <button
              key={value}
              type="button"
              aria-label={title}
              title={title}
              aria-pressed={value === color}
              onClick={() => setColor(value)}
              style={{ backgroundColor: value }}
              className="size-8 rounded-full ring-ink ring-offset-2 ring-offset-surface aria-pressed:ring-2"
            />
          ))}
        </div>
        <button disabled={save.isPending} className="btn btn-primary w-full">
          {label ? "変更を保存" : "作成する"}
        </button>
      </form>
    </Dialog>
  );
}

function DeleteLabel({ label, onClose }: { label: Label; onClose: () => void }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteLabel(label.$id),
    onSuccess: () => {
      notify("ラベルを削除しました");
      onClose();
    },
    onSettled: () => {
      for (const key of ["labels", "filters", "emails", "thread"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    }
  });
  return (
    <Dialog title={`「${label.name}」を削除しますか？`} onClose={onClose}>
      <p className="mt-3 text-sm leading-6 text-muted">
        メールからこのラベルが外れます。メールは消えません。このラベルを付けるだけの自動振り分けも削除します。
      </p>
      {remove.error && <p className="mt-3 text-sm text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          やめる
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          {remove.isPending ? "削除中..." : "削除する"}
        </button>
      </div>
    </Dialog>
  );
}

export function LabelSettings() {
  const { data, error } = useLabels();
  const [editing, setEditing] = useState<Label | "new" | null>(null);
  const [deleting, setDeleting] = useState<Label | null>(null);
  return (
    <SettingsSection
      title="ラベル"
      description="メールに色付きの名札を付けて、左のメニューからまとめて見られます。"
      action={<AddButton onClick={() => setEditing("new")}>ラベルを作成</AddButton>}
    >
      {error && <p className="alert text-danger">ラベルを取得できませんでした: {toErrorMessage(error)}</p>}
      {data?.length === 0 && <EmptyNote>ラベルはまだありません。「仕事」「買い物」などから始められます。</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((label) => (
            <li key={label.$id} className="flex min-h-14 items-center gap-1 border-line pr-2 pl-4">
              <span
                aria-hidden
                className="mr-2 size-3 shrink-0 rounded-full"
                style={{ backgroundColor: label.color }}
              />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{label.name}</span>
              <button
                onClick={() => setEditing(label)}
                aria-label={`ラベル「${label.name}」を編集`}
                title="編集"
                className="icon-btn"
              >
                <Pencil size={17} />
              </button>
              <button
                onClick={() => setDeleting(label)}
                aria-label={`ラベル「${label.name}」を削除`}
                title="削除"
                className="icon-btn"
              >
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <LabelForm
          label={editing === "new" ? null : editing}
          count={data?.length ?? 0}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && <DeleteLabel label={deleting} onClose={() => setDeleting(null)} />}
    </SettingsSection>
  );
}

function describe(filter: Filter, labels: Label[]) {
  const conditions = [
    filter.from_text && `差出人に「${filter.from_text}」`,
    filter.to_text && `宛先に「${filter.to_text}」`,
    filter.subject_text && `件名に「${filter.subject_text}」`
  ].filter(Boolean);
  const label = labels.find(({ $id }) => $id === filter.label_id);
  const results = [
    label && `「${label.name}」を付ける`,
    filter.archive && "アーカイブする",
    filter.mark_read && "既読にする"
  ].filter(Boolean);
  return { condition: `${conditions.join("、")}を含む`, results };
}

function FilterForm({ filter, onClose }: { filter: Filter | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: labels = [] } = useLabels();
  const [isForExisting, setIsForExisting] = useState(false);
  const { register, handleSubmit } = useForm<FilterInput>({
    defaultValues: {
      from: filter?.from_text ?? "",
      to: filter?.to_text ?? "",
      subject: filter?.subject_text ?? "",
      labelId: filter?.label_id ?? "",
      archive: filter?.archive ?? false,
      markRead: filter?.mark_read ?? false
    }
  });
  const save = useMutation({
    mutationFn: async (values: FilterInput) => {
      const { id } = await saveFilter({ ...values, id: filter?.$id });
      return isForExisting ? applyFilter(id) : null;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["filters"] }),
    onSuccess: (changed) => {
      if (changed !== null) refreshMails(queryClient);
      notify(changed === null ? "自動振り分けを保存しました" : `保存し、届いているメール${changed}通も振り分けました`);
      onClose();
    }
  });
  return (
    <Dialog title={filter ? "振り分けを編集" : "振り分けを作成"} onClose={onClose}>
      <form
        onSubmit={handleSubmit((values) => save.mutate(values))}
        onChange={() => save.isError && save.reset()}
        className="mt-4"
      >
        <fieldset className="space-y-3">
          <legend className="mb-3 text-sm font-bold">届いたメールが、次のすべてに合うとき</legend>
          <FormField {...register("from")} label="差出人に含む文字" maxLength={200} placeholder="@github.com" />
          <FormField {...register("to")} label="宛先に含む文字" maxLength={200} placeholder="shop@" />
          <FormField {...register("subject")} label="件名に含む文字" maxLength={200} placeholder="請求書" />
        </fieldset>
        <fieldset className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
          <legend className="float-left mb-3 w-full font-bold">次のことをする</legend>
          <label className="clear-both flex items-center gap-3">
            <span className="shrink-0">付けるラベル</span>
            <select {...register("labelId")} className="field min-w-0 flex-1">
              <option value="">なし</option>
              {labels.map(({ $id, name }) => (
                <option key={$id} value={$id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input type="checkbox" {...register("archive")} className="size-4" />
            受信トレイに入れずアーカイブする
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input type="checkbox" {...register("markRead")} className="size-4" />
            既読にする
          </label>
        </fieldset>
        <label className="mt-5 flex items-start gap-2.5 border-t border-line pt-4 text-sm leading-6">
          <input
            type="checkbox"
            checked={isForExisting}
            onChange={(event) => setIsForExisting(event.target.checked)}
            className="mt-1 size-4 shrink-0"
          />
          受信トレイとアーカイブに届いているメールにも使う
        </label>
        {save.error && <p className="alert mt-4 text-danger">{toErrorMessage(save.error)}</p>}
        <button disabled={save.isPending} className="btn btn-primary mt-5 w-full">
          {save.isPending ? "保存中..." : filter ? "変更を保存" : "作成する"}
        </button>
      </form>
    </Dialog>
  );
}

export function FilterSettings() {
  const queryClient = useQueryClient();
  const { data: labels = [] } = useLabels();
  const { data, error } = useFilters();
  const [editing, setEditing] = useState<Filter | "new" | null>(null);
  const remove = useMutation({
    mutationFn: deleteFilter,
    onSuccess: () => notify("自動振り分けを削除しました"),
    onError: (error) => notify(`削除できませんでした: ${toErrorMessage(error)}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["filters"] })
  });
  return (
    <SettingsSection
      title="自動振り分け"
      description="条件に合うメールに、自動でラベルを付けたりアーカイブしたりします。"
      action={<AddButton onClick={() => setEditing("new")}>振り分けを作成</AddButton>}
    >
      {error && <p className="alert text-danger">一覧を取得できませんでした: {toErrorMessage(error)}</p>}
      {data?.length === 0 && (
        <EmptyNote>
          振り分けはまだありません。お知らせメールを受信トレイに入れない、といった使い方ができます。
        </EmptyNote>
      )}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((filter) => {
            const { condition, results } = describe(filter, labels);
            return (
              <li key={filter.$id} className="flex items-center gap-1 border-line py-3 pr-2 pl-4 text-sm">
                <div className="min-w-0 flex-1 leading-6 wrap-anywhere">
                  <p className="font-medium">{condition}</p>
                  <p className="text-muted">{results.join("、")}</p>
                </div>
                <button
                  onClick={() => setEditing(filter)}
                  aria-label={`振り分け「${condition}」を編集`}
                  title="編集"
                  className="icon-btn"
                >
                  <Pencil size={17} />
                </button>
                <button
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(filter.$id)}
                  aria-label={`振り分け「${condition}」を削除`}
                  title="削除"
                  className="icon-btn"
                >
                  <Trash2 size={17} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && <FilterForm filter={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}
