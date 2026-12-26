import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { deleteContact, saveContact, useContacts, type Contact, type ContactInput } from "../../lib/contacts";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";
import { Avatar } from "../components/avatar";
import { ContactDialog } from "../components/contact-dialog";
import { EmptyNote, SettingsSection } from "./section";

const PAGE = 100;

const toInput = ({ $id, name, address, note }: Contact) => ({
  id: $id,
  name: name ?? "",
  address,
  note: note ?? ""
});

export function ContactSettings() {
  const queryClient = useQueryClient();
  const { data, error } = useContacts();
  const [editing, setEditing] = useState<Partial<ContactInput> | null>(null);
  const [word, setWord] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["contacts"] });
  const remove = useMutation({
    mutationFn: (contact: Contact) => deleteContact(contact.$id),
    onSuccess: (_, contact) =>
      notify(t.contacts.deleted, {
        label: t.common.undo,
        run: () =>
          void saveContact({ ...toInput(contact), id: undefined }).then(refresh, (error: unknown) =>
            notify(toErrorMessage(error))
          )
      }),
    onError: (error) => notify(t.common.deleteFailed(toErrorMessage(error))),
    onSettled: refresh
  });
  const typed = word.trim().toLowerCase();
  const found = data?.filter(({ name, address, note }) =>
    [name, address, note].some((value) => value?.toLowerCase().includes(typed))
  );
  return (
    <SettingsSection
      title={t.settingsSections.contacts}
      description={t.contacts.text}
      action={
        <button onClick={() => setEditing({})} className="btn btn-primary">
          <Plus size={17} />
          {t.contacts.createTitle}
        </button>
      }
    >
      {error && (
        <p className="alert text-danger">
          {t.common.listFailed} {toErrorMessage(error)}
        </p>
      )}
      {data?.length === 0 && <EmptyNote>{t.contacts.empty}</EmptyNote>}
      {data && data.length > 5 && (
        <div className="relative mb-4">
          <Search size={16} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={word}
            onChange={(event) => {
              setWord(event.target.value);
              setLimit(PAGE);
            }}
            aria-label={t.contacts.search}
            placeholder={t.contacts.search}
            className="field pl-10"
          />
        </div>
      )}
      {data && data.length > 0 && found?.length === 0 && <EmptyNote>{t.contacts.notFound}</EmptyNote>}
      {found && found.length > 0 && (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {found.slice(0, limit).map((contact) => {
            const title = contact.name || contact.address;
            return (
              <li key={contact.$id} className="flex items-center gap-1 border-line py-3 pr-2 pl-4 text-sm">
                <Avatar name={title} />
                <div className="ml-2 min-w-0 flex-1 leading-6">
                  <p className="truncate font-medium">{title}</p>
                  <p className="truncate text-xs text-muted">
                    {contact.address}
                    {contact.note && ` · ${contact.note}`}
                  </p>
                </div>
                <Link
                  to={`/compose?${new URLSearchParams({ to: contact.address })}`}
                  aria-label={t.contacts.write(title)}
                  title={t.contacts.write(title)}
                  className="icon-btn"
                >
                  <Mail size={17} />
                </Link>
                <button
                  onClick={() => setEditing(toInput(contact))}
                  aria-label={t.contacts.edit(title)}
                  title={t.common.edit}
                  className="icon-btn"
                >
                  <Pencil size={17} />
                </button>
                <button
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(contact)}
                  aria-label={t.contacts.delete(title)}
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
      {found && found.length > limit && (
        <button onClick={() => setLimit(limit + PAGE)} className="btn mt-4 w-full">
          {t.contacts.more}
        </button>
      )}
      {editing && <ContactDialog contact={editing} onClose={() => setEditing(null)} />}
    </SettingsSection>
  );
}
