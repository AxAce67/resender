import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { isDemo } from "../../lib/demo-mode";
import { t } from "../../lib/i18n";
import { openOldKey, readRecoveryState, replaceRecoveryKey } from "../../lib/keys";
import { notify } from "../../lib/notify";
import { Dialog } from "../components/dialog";
import { FormField } from "../components/form-field";
import { SaveCodes } from "../components/save-codes";

export function RecoveryKeyRow() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<"replace" | "old" | null>(null);
  const [value, setValue] = useState("");
  const { data: state } = useQuery({
    queryKey: ["recovery-key", user?.id],
    queryFn: readRecoveryState,
    enabled: Boolean(user) && !isDemo
  });
  const isMissing = state?.hasCode === false;
  const replace = useMutation({
    mutationFn: (password: string) => replaceRecoveryKey(user!.email, password)
  });
  const openOld = useMutation({
    mutationFn: (code: string) => openOldKey(user!.id, code),
    onSuccess: async () => {
      close();
      notify(t.keys.opened);
      await queryClient.invalidateQueries();
    }
  });
  const action = open === "old" ? openOld : replace;

  function close() {
    if (replace.data) void queryClient.invalidateQueries({ queryKey: ["recovery-key"] });
    setOpen(null);
    setValue("");
    replace.reset();
    openOld.reset();
  }

  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-line px-4 py-3">
      <dt className="w-32 text-muted">{t.keys.title}</dt>
      <dd className="flex min-w-0 flex-1 basis-48 flex-wrap items-center justify-end gap-2">
        <span className="mr-auto min-w-0 flex-1 basis-40 leading-6">
          {state?.hasOld ? t.keys.closed : isMissing ? t.keys.missing : t.keys.summary}
        </span>
        {state?.hasOld && (
          <button onClick={() => setOpen("old")} className="btn h-9">
            {t.keys.openOld}
          </button>
        )}
        <button onClick={() => setOpen("replace")} className="btn h-9">
          {isMissing ? t.keys.make : t.keys.replace}
        </button>
      </dd>
      {open && (
        <Dialog
          title={replace.data ? t.keys.saveTitle : open === "old" ? t.keys.openOld : t.keys.title}
          onClose={() => !action.isPending && close()}
        >
          {replace.data ? (
            <SaveCodes
              codes={[replace.data]}
              text={t.keys.saveText}
              fileTitle={t.keys.fileTitle}
              fileName="resender-recovery-key.txt"
              onDone={close}
            />
          ) : (
            <form
              className="mt-3 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                action.mutate(value);
              }}
            >
              <p className="text-sm leading-6">
                {open === "old" ? t.keys.closedText : isMissing ? t.keys.makeText : t.keys.replaceText}
              </p>
              <FormField
                key={open}
                label={open === "old" ? t.keys.code : t.common.password}
                type={open === "old" ? "text" : "password"}
                autoComplete={open === "old" ? "off" : "current-password"}
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
              {action.error && (
                <p role="alert" className="alert text-danger">
                  {toErrorMessage(action.error)}
                </p>
              )}
              <button disabled={action.isPending || !value} className="btn btn-primary w-full">
                {action.isPending
                  ? t.keys.opening
                  : open === "old"
                    ? t.keys.open
                    : isMissing
                      ? t.keys.make
                      : t.keys.replace}
              </button>
            </form>
          )}
        </Dialog>
      )}
    </div>
  );
}
