import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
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
import { useMailboxes, type Mailbox } from "../../lib/mailboxes";
import { notify } from "../../lib/notify";
import { Dialog } from "../components/dialog";
import { FormField } from "../components/form-field";
import { EmptyNote, SettingsSection } from "./section";
import { joinList } from "../../lib/format";
import { t } from "../../lib/i18n";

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
    <Dialog title={label ? t.rules.label.editTitle : t.rules.label.createTitle} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
        className="mt-4 space-y-5"
      >
        <FormField
          label={t.rules.label.name}
          required
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={save.error ? toErrorMessage(save.error) : undefined}
        />
        <div role="group" aria-label={t.rules.label.color} className="flex flex-wrap gap-1.5">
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
          {label ? t.common.saveChanges : t.common.createAction}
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
      notify(t.rules.label.deleted);
      onClose();
    },
    onSettled: () => {
      for (const key of ["labels", "filters", "emails", "thread"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    }
  });
  return (
    <Dialog title={t.rules.label.deleteTitle(label.name)} onClose={onClose}>
      <p className="mt-3 text-sm leading-6 text-muted">{t.rules.label.deleteText}</p>
      {remove.error && <p className="mt-3 text-sm text-danger">{toErrorMessage(remove.error)}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className="btn">
          {t.common.cancel}
        </button>
        <button disabled={remove.isPending} onClick={() => remove.mutate()} className="btn btn-primary">
          {remove.isPending ? t.common.deleting : t.rules.label.deleteAction}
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
      title={t.common.labels}
      description={t.rules.label.text}
      action={<AddButton onClick={() => setEditing("new")}>{t.rules.label.createTitle}</AddButton>}
    >
      {error && (
        <p className="alert text-danger">
          {t.rules.label.failed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <EmptyNote>{t.rules.label.empty}</EmptyNote>}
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
                aria-label={t.rules.label.edit(label.name)}
                title={t.common.edit}
                className="icon-btn"
              >
                <Pencil size={17} />
              </button>
              <button
                onClick={() => setDeleting(label)}
                aria-label={t.rules.label.delete(label.name)}
                title={t.common.delete}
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

function describe(filter: Filter, labels: Label[], mailboxes: Mailbox[]) {
  const contents = [
    filter.from_text && t.rules.fromHas(filter.from_text),
    filter.to_text && t.rules.toHas(filter.to_text),
    filter.subject_text && t.rules.subjectHas(filter.subject_text),
    filter.body_text && t.rules.bodyHas(filter.body_text),
    filter.has_file && t.rules.file
  ];
  const mailbox = mailboxes.find(({ id }) => id === filter.mailbox_id)?.name ?? t.rules.deletedMailbox;
  const label = labels.find(({ $id }) => $id === filter.label_id);
  const results = [
    label && t.rules.addsLabel(label.name),
    filter.star && t.rules.stars,
    filter.archive && t.rules.archives,
    filter.trash && t.rules.trashes,
    filter.mark_read && t.common.markRead
  ].filter(Boolean);
  const condition = t.rules.when(joinList(contents), filter.mailbox_id ? mailbox : "", filter.except_text ?? "");
  return { condition, results };
}

function FilterForm({ filter, onClose }: { filter: Filter | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: labels = [] } = useLabels();
  const [isForExisting, setIsForExisting] = useState(false);
  const { mailboxes, hasMany } = useMailboxes();
  const { register, handleSubmit, setValue } = useForm<FilterInput>({
    defaultValues: {
      from: filter?.from_text ?? "",
      to: filter?.to_text ?? "",
      subject: filter?.subject_text ?? "",
      body: filter?.body_text ?? "",
      except: filter?.except_text ?? "",
      mailboxId: filter?.mailbox_id ?? "",
      hasFile: filter?.has_file ?? false,
      labelId: filter?.label_id ?? "",
      star: filter?.star ?? false,
      archive: filter?.archive ?? false,
      trash: filter?.trash ?? false,
      markRead: filter?.mark_read ?? false
    }
  });
  const { user } = useAuth();
  const save = useMutation({
    mutationFn: async (values: FilterInput) => {
      const { id } = await saveFilter({ ...values, id: filter?.$id });
      return isForExisting ? applyFilter(user!.id, id) : null;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["filters"] }),
    onSuccess: (changed) => {
      if (changed !== null) refreshMails(queryClient);
      notify(changed === null ? t.rules.saved : t.rules.savedAndApplied(changed));
      onClose();
    }
  });
  return (
    <Dialog title={filter ? t.rules.editTitle : t.rules.createTitle} onClose={onClose}>
      <form
        onSubmit={handleSubmit((values) => save.mutate(values))}
        onChange={() => save.isError && save.reset()}
        className="mt-4"
      >
        <fieldset className="space-y-3">
          <legend className="mb-3 text-sm font-bold">{t.rules.whenAll}</legend>
          <FormField {...register("from")} label={t.rules.fromText} maxLength={200} placeholder="@github.com" />
          <FormField {...register("to")} label={t.rules.toText} maxLength={200} placeholder="shop@" />
          <FormField
            {...register("subject")}
            label={t.rules.subjectText}
            maxLength={200}
            placeholder={t.rules.subjectPlaceholder}
          />
          <FormField {...register("body")} label={t.rules.bodyText} maxLength={200} />
          <FormField {...register("except")} label={t.rules.exceptText} hint={t.rules.exceptHint} maxLength={200} />
          {(hasMany || filter?.mailbox_id) && (
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">{t.rules.mailbox}</span>
              <select {...register("mailboxId")} className="field">
                <option value="">{t.rules.anyMailbox}</option>
                {mailboxes.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex min-h-8 items-center gap-2.5 text-sm">
            <input type="checkbox" {...register("hasFile")} className="size-4" />
            {t.rules.fileOption}
          </label>
        </fieldset>
        <fieldset className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
          <legend className="float-left mb-3 w-full font-bold">{t.rules.then}</legend>
          <label className="clear-both flex items-center gap-3">
            <span className="shrink-0">{t.rules.labelToAdd}</span>
            <select {...register("labelId")} className="field min-w-0 flex-1">
              <option value="">{t.rules.noLabel}</option>
              {labels.map(({ $id, name }) => (
                <option key={$id} value={$id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input type="checkbox" {...register("star")} className="size-4" />
            {t.rules.starOption}
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input
              type="checkbox"
              {...register("archive", { onChange: () => setValue("trash", false) })}
              className="size-4"
            />
            {t.rules.archiveOption}
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input
              type="checkbox"
              {...register("trash", { onChange: () => setValue("archive", false) })}
              className="size-4"
            />
            {t.rules.trashOption}
          </label>
          <label className="flex min-h-8 items-center gap-2.5">
            <input type="checkbox" {...register("markRead")} className="size-4" />
            {t.rules.markReadOption}
          </label>
        </fieldset>
        <label className="mt-5 flex items-start gap-2.5 border-t border-line pt-4 text-sm leading-6">
          <input
            type="checkbox"
            checked={isForExisting}
            onChange={(event) => setIsForExisting(event.target.checked)}
            className="mt-1 size-4 shrink-0"
          />
          {t.rules.applyExisting}
        </label>
        {save.error && <p className="alert mt-4 text-danger">{toErrorMessage(save.error)}</p>}
        <button disabled={save.isPending} className="btn btn-primary mt-5 w-full">
          {save.isPending ? t.common.saving : filter ? t.common.saveChanges : t.common.createAction}
        </button>
      </form>
    </Dialog>
  );
}

export function FilterSettings() {
  const queryClient = useQueryClient();
  const { data: labels = [] } = useLabels();
  const { mailboxes } = useMailboxes();
  const { data, error } = useFilters();
  const [editing, setEditing] = useState<Filter | "new" | null>(null);
  const remove = useMutation({
    mutationFn: deleteFilter,
    onSuccess: () => notify(t.rules.deleted),
    onError: (error) => notify(t.common.deleteFailed(toErrorMessage(error))),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["filters"] })
  });
  return (
    <SettingsSection
      title={t.rules.title}
      description={t.rules.text}
      action={<AddButton onClick={() => setEditing("new")}>{t.rules.createTitle}</AddButton>}
    >
      {error && (
        <p className="alert text-danger">
          {t.common.listFailed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <EmptyNote>{t.rules.empty}</EmptyNote>}
      {data && data.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((filter) => {
            const { condition, results } = describe(filter, labels, mailboxes);
            return (
              <li key={filter.$id} className="flex items-center gap-1 border-line py-3 pr-2 pl-4 text-sm">
                <div className="min-w-0 flex-1 leading-6 wrap-anywhere">
                  <p className="font-medium">{condition}</p>
                  <p className="text-muted">{joinList(results)}</p>
                </div>
                <button
                  onClick={() => setEditing(filter)}
                  aria-label={t.rules.edit(condition)}
                  title={t.common.edit}
                  className="icon-btn"
                >
                  <Pencil size={17} />
                </button>
                <button
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(filter.$id)}
                  aria-label={t.rules.delete(condition)}
                  title={t.common.delete}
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
