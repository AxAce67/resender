import { Copy, Download } from "lucide-react";
import { t } from "../../lib/i18n";
import { notify } from "../../lib/notify";

export const copyText = (text: string) =>
  navigator.clipboard.writeText(text).then(
    () => notify(t.twoStep.copied),
    () => notify(t.twoStep.copyFailed)
  );

type SaveCodesProps = {
  codes: string[];
  text: string;
  fileTitle: string;
  fileName: string;
  isBusy?: boolean;
  onDone: () => void;
  later?: { text: string; run: () => void };
};

/** Codes that are shown only once */
export function SaveCodes({ codes, text, fileTitle, fileName, isBusy, onDone, later }: SaveCodesProps) {
  const all = codes.join("\n");
  function onSave() {
    const url = URL.createObjectURL(new Blob([`${fileTitle}\n\n${all}\n`], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return (
    <div className="mt-3 text-sm leading-6">
      <p>{text}</p>
      <ul
        className={`mt-4 grid gap-x-4 gap-y-1.5 rounded-lg bg-canvas py-4 font-mono text-sm ${codes.length > 1 ? "grid-cols-2 px-4" : "px-1 text-center text-[13px]"}`}
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => void copyText(all)} className="btn h-9 px-3 text-xs">
          <Copy size={14} />
          {t.twoStep.copy}
        </button>
        <button type="button" onClick={onSave} className="btn h-9 px-3 text-xs">
          <Download size={14} />
          {t.twoStep.saveFile}
        </button>
      </div>
      <button type="button" disabled={isBusy} onClick={onDone} className="btn btn-primary mt-6 w-full">
        {isBusy ? t.keys.saving : t.twoStep.saved}
      </button>
      {later && (
        <>
          <button type="button" disabled={isBusy} onClick={later.run} className="btn mt-2 w-full">
            {t.keys.later}
          </button>
          <p className="mt-2 text-xs leading-5 text-muted">{later.text}</p>
        </>
      )}
    </div>
  );
}
