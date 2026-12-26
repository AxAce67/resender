import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Copy, Download } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";
import { createQr } from "../../lib/qr";
import { finishTwoStep, readCode, replaceRecoveryCodes, startTwoStep, turnTwoStepOff } from "../../lib/two-step";
import { CodeField } from "../components/code-field";
import { Dialog } from "../components/dialog";

const copy = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => notify(t.twoStep.copied),
    () => notify(t.twoStep.copyFailed)
  );

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const rows = createQr(text);
    const squares = rows.flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")));
    return { size: rows.length, path: squares.join("") };
  }, [text]);
  return (
    // Dark on white in both themes, because not every app reads inverted codes
    <svg
      role="img"
      aria-label={t.twoStep.qr}
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      shapeRendering="crispEdges"
      className="mx-auto block w-48 rounded-lg bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = codes.join("\n");
  function onSave() {
    const url = URL.createObjectURL(new Blob([`${t.twoStep.fileTitle}\n\n${text}\n`], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "resender-recovery-codes.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return (
    <div className="mt-3 text-sm leading-6">
      <p>{t.twoStep.codesText}</p>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-canvas p-4 font-mono text-sm">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void copy(text)} className="btn h-9 px-3 text-xs">
          <Copy size={14} />
          {t.twoStep.copy}
        </button>
        <button type="button" onClick={onSave} className="btn h-9 px-3 text-xs">
          <Download size={14} />
          {t.twoStep.saveFile}
        </button>
      </div>
      <button type="button" onClick={onDone} className="btn btn-primary mt-6 w-full">
        {t.twoStep.saved}
      </button>
    </div>
  );
}

type CodeFormProps = {
  submit: string;
  allowsRecovery: boolean;
  onSubmit: (values: { code: string; isRecovery: boolean }) => Promise<unknown>;
};

function CodeForm({ submit, allowsRecovery, onSubmit }: CodeFormProps) {
  const send = useMutation({ mutationFn: onSubmit });
  return (
    <form
      className="mt-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate(readCode(event.currentTarget));
      }}
    >
      <CodeField allowsRecovery={allowsRecovery} />
      {send.error && (
        <p role="alert" className="alert text-danger">
          {toErrorMessage(send.error)}
        </p>
      )}
      <button disabled={send.isPending} className="btn btn-primary w-full">
        {send.isPending ? t.twoStep.checking : submit}
      </button>
    </form>
  );
}

function Setup({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const { data, error } = useQuery({
    queryKey: ["two-step-setup"],
    queryFn: startTwoStep,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnReconnect: false
  });
  if (error) return <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>;
  if (!data) return <p className="mt-4 text-sm text-muted">{t.common.loading}</p>;
  return (
    <div className="mt-3 text-sm leading-6">
      <p>{t.twoStep.scan}</p>
      <div className="mt-4">
        <QrCode text={data.uri} />
      </div>
      <details className="mt-4 text-xs">
        <summary className="cursor-pointer text-muted hover:text-ink">{t.twoStep.cannotScan}</summary>
        <p className="mt-2 text-muted">{t.twoStep.typeKey}</p>
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-canvas p-3">
          <code className="min-w-0 flex-1 font-mono break-all">{data.secret}</code>
          <button
            type="button"
            onClick={() => void copy(data.secret)}
            aria-label={t.twoStep.copy}
            title={t.twoStep.copy}
            className="icon-btn -m-1.5"
          >
            <Copy size={15} />
          </button>
        </div>
      </details>
      <CodeForm
        submit={t.twoStep.turnOn}
        allowsRecovery={false}
        onSubmit={async ({ code }) => onCodes(await finishTwoStep(code))}
      />
    </div>
  );
}

export function TwoStepRow() {
  const { user, refreshUser } = useAuth();
  const [open, setOpen] = useState<"setup" | "codes" | "off" | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const isOn = Boolean(user?.hasTwoStep);

  function close() {
    setOpen(null);
    setCodes(null);
    void refreshUser().catch(() => undefined);
  }

  let title: string = t.twoStep.title;
  let content: ReactNode = null;
  if (codes) {
    title = t.twoStep.codesTitle;
    content = <RecoveryCodes codes={codes} onDone={close} />;
  } else if (open === "setup") {
    content = <Setup onCodes={setCodes} />;
  } else if (open === "codes") {
    title = t.twoStep.newCodes;
    content = (
      <>
        <p className="mt-3 text-sm leading-6">{t.twoStep.newCodesText}</p>
        <CodeForm
          submit={t.twoStep.newCodes}
          allowsRecovery={false}
          onSubmit={async ({ code }) => setCodes(await replaceRecoveryCodes(code))}
        />
      </>
    );
  } else if (open === "off") {
    title = t.twoStep.offTitle;
    content = (
      <>
        <p className="mt-3 text-sm leading-6">{t.twoStep.offText}</p>
        <CodeForm
          submit={t.twoStep.turnOff}
          allowsRecovery
          onSubmit={async ({ code, isRecovery }) => {
            await turnTwoStepOff(code, isRecovery);
            notify(t.twoStep.isOff);
            close();
          }}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-line px-4 py-3">
      <dt className="w-32 text-muted">{t.twoStep.title}</dt>
      <dd className="flex min-w-0 flex-1 basis-48 flex-wrap items-center justify-end gap-2">
        <span className="mr-auto">{isOn ? t.twoStep.on : t.twoStep.off}</span>
        {isOn ? (
          <>
            <button onClick={() => setOpen("codes")} className="btn h-9">
              {t.twoStep.newCodes}
            </button>
            <button onClick={() => setOpen("off")} className="btn h-9">
              {t.twoStep.turnOff}
            </button>
          </>
        ) : (
          <button onClick={() => setOpen("setup")} className="btn h-9">
            {t.twoStep.setUp}
          </button>
        )}
        {content && (
          <Dialog title={title} onClose={close}>
            {content}
          </Dialog>
        )}
      </dd>
    </div>
  );
}
