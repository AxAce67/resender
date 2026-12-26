import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toErrorMessage } from "../../lib/appwrite";
import { saveContact, type ContactInput } from "../../lib/contacts";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";
import { Dialog } from "./dialog";
import { FormField } from "./form-field";

type ContactDialogProps = { contact: Partial<ContactInput>; onClose: () => void };

export function ContactDialog({ contact, onClose }: ContactDialogProps) {
  const queryClient = useQueryClient();
  const { register, handleSubmit } = useForm<ContactInput>({
    defaultValues: { name: contact.name ?? "", address: contact.address ?? "", note: contact.note ?? "" }
  });
  const save = useMutation({
    mutationFn: (values: ContactInput) => saveContact({ ...values, id: contact.id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      notify(t.contacts.saved);
      onClose();
    }
  });
  return (
    <Dialog title={contact.id ? t.contacts.editTitle : t.contacts.createTitle} onClose={onClose}>
      <form
        onSubmit={handleSubmit((values) => save.mutate(values))}
        onChange={() => save.isError && save.reset()}
        className="mt-4 space-y-4"
      >
        <FormField {...register("name")} label={t.contacts.name} maxLength={100} autoComplete="off" />
        <FormField
          {...register("address")}
          label={t.common.email}
          type="email"
          required
          maxLength={320}
          autoComplete="off"
        />
        <FormField {...register("note")} label={t.contacts.note} maxLength={500} autoComplete="off" />
        {save.error && <p className="alert text-danger">{toErrorMessage(save.error)}</p>}
        <button disabled={save.isPending} className="btn btn-primary w-full">
          {save.isPending ? t.common.saving : t.contacts.save}
        </button>
      </form>
    </Dialog>
  );
}
