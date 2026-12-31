import { useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";
import { refreshMails } from "../../lib/mail";
import { exportMail, importMail } from "../../lib/transfer";
import { stopTransfer, useTransfer, type Transfer } from "../../lib/transfer-state";
import { useResendConfig } from "../../lib/use-resend-config";
import { SettingsSection } from "./section";

function Status({ transfer }: { transfer: Transfer }) {
  const { kind, isRunning, progress, done, skipped, failed, error, isCanceled } = transfer;
  const words = t.transfer[kind];
  return (
    <div role="status" className="mt-5 rounded-xl border border-line p-4 text-sm leading-6">
      <p className="font-medium">
        {isRunning
          ? words.running(done)
          : error
            ? words.stopped(done)
            : isCanceled && kind === "export"
              ? t.transfer.canceled
              : words.done(done)}
      </p>
      {skipped > 0 && <p className="text-muted">{kind === "export" ? t.transfer.locked(skipped) : t.transfer.skipped(skipped)}</p>}
      {failed > 0 && <p className="text-muted">{words.failed(failed)}</p>}
      {error && <p className="mt-1 text-danger">{error}</p>}
      {!isRunning && kind === "import" && (error || isCanceled) && (
        <p className="mt-1 text-muted">{t.transfer.again}</p>
      )}
      {isRunning && (
        <>
          <progress aria-label={words.title} value={progress} className="usage-bar mt-3" />
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-xs leading-5 text-muted">{t.transfer.keepOpen}</p>
            <button onClick={stopTransfer} className="btn h-9 shrink-0">
              {t.transfer.stop}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function TransferSettings() {
  const { user } = useAuth();
  const { config } = useResendConfig();
  const queryClient = useQueryClient();
  const transfer = useTransfer();
  const input = useRef<HTMLInputElement>(null);
  const isRunning = transfer?.isRunning ?? false;

  function refresh() {
    refreshMails(queryClient);
    for (const key of ["labels", "usage", "recent-people"]) void queryClient.invalidateQueries({ queryKey: [key] });
  }

  return (
    <>
      <SettingsSection
        title={t.transfer.import.title}
        description={t.transfer.import.text}
        action={
          <button
            disabled={isRunning || !user || !config}
            onClick={() => input.current?.click()}
            className="btn btn-primary"
          >
            <Upload size={17} />
            {t.transfer.import.action}
          </button>
        }
      >
        <input
          ref={input}
          type="file"
          multiple
          accept=".mbox,.eml,.mbx,application/mbox,message/rfc822"
          aria-label={t.transfer.import.action}
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void importMail(user!.id, config!.domains, files, refresh);
          }}
        />
        <details className="text-sm leading-6">
          <summary className="w-fit cursor-pointer text-muted hover:text-ink">{t.transfer.gmailTitle}</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {t.transfer.gmailSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </details>
        {transfer?.kind === "import" && <Status transfer={transfer} />}
      </SettingsSection>
      <SettingsSection
        title={t.transfer.export.title}
        description={t.transfer.export.text}
        action={
          <button disabled={isRunning || !user} onClick={() => void exportMail(user!.id)} className="btn">
            <Download size={17} />
            {t.transfer.export.action}
          </button>
        }
      >
        {transfer?.kind === "export" && <Status transfer={transfer} />}
      </SettingsSection>
    </>
  );
}
