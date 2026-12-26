import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { downloadFile, loadPreview, previewKind } from "../../lib/files";
import { formatSize } from "../../lib/format";
import { t } from "../../lib/i18n";
import type { Attachment } from "../../lib/mail";
import { notify } from "../../lib/notify";

function Content({ file }: { file: Attachment }) {
  const kind = previewKind(file)!;
  const { data, error } = useQuery({
    queryKey: ["file-preview", file.file_id],
    queryFn: () => loadPreview(file.file_id!, kind),
    staleTime: Infinity,
    gcTime: 0
  });
  const [isBroken, setIsBroken] = useState(false);
  const show = useCallback(
    (element: HTMLIFrameElement | HTMLImageElement | null) => {
      if (!element || !(data instanceof Blob)) return;
      const url = URL.createObjectURL(data);
      element.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [data]
  );

  if (error || isBroken) {
    return (
      <p role="alert" className="m-auto p-6 text-center text-sm text-danger">
        {error ? toErrorMessage(error) : t.files.cannotShow}
      </p>
    );
  }
  if (typeof data === "string") {
    return (
      <pre
        tabIndex={0}
        className="size-full overflow-auto bg-surface p-5 font-mono text-xs leading-6 wrap-anywhere whitespace-pre-wrap"
      >
        {data}
      </pre>
    );
  }
  if (!data) {
    return (
      <p role="status" className="m-auto text-sm text-muted">
        {t.common.loading}
      </p>
    );
  }
  return kind === "pdf" ? (
    <iframe ref={show} title={file.filename} className="size-full bg-surface" />
  ) : (
    <img
      ref={show}
      alt={file.filename}
      onError={() => setIsBroken(true)}
      className="m-auto max-h-full max-w-full object-contain"
    />
  );
}

type FilePreviewProps = { files: Attachment[]; start: Attachment; onClose: () => void };

export function FilePreview({ files, start, onClose }: FilePreviewProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(() => files.indexOf(start));
  const [isSaving, setIsSaving] = useState(false);
  const file = files[index];

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function move(step: number) {
    setIndex((current) => Math.min(files.length - 1, Math.max(0, current + step)));
  }
  function onKeyDown(event: KeyboardEvent) {
    // The arrow keys scroll a text file sideways
    if ((event.target as Element).closest("pre")) return;
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  }
  async function onDownload() {
    setIsSaving(true);
    await downloadFile(file.file_id!, file.filename).catch((error) => notify(toErrorMessage(error)));
    setIsSaving(false);
  }

  return (
    <dialog
      ref={dialog}
      aria-label={t.files.preview(file.filename)}
      onClose={onClose}
      onKeyDown={onKeyDown}
      className="m-auto h-dvh max-h-none w-full max-w-none bg-surface text-ink backdrop:bg-black/60 sm:h-[calc(100dvh-3rem)] sm:w-[min(68rem,calc(100%-3rem))] sm:rounded-xl sm:border sm:border-line sm:shadow-2xl"
    >
      <div className="flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line pr-2 pl-5">
          <h2 className="min-w-0 truncate text-sm font-semibold">{file.filename}</h2>
          <span className="mr-auto ml-2 shrink-0 text-xs text-muted">{formatSize(file.size)}</span>
          {files.length > 1 && (
            <>
              <button
                onClick={() => move(-1)}
                disabled={index === 0}
                aria-label={t.files.previous}
                title={t.files.previous}
                className="icon-btn"
              >
                <ChevronLeft size={19} />
              </button>
              <span className="text-xs whitespace-nowrap text-muted tabular-nums">
                {index + 1} / {files.length}
              </span>
              <button
                onClick={() => move(1)}
                disabled={index === files.length - 1}
                aria-label={t.files.next}
                title={t.files.next}
                className="icon-btn"
              >
                <ChevronRight size={19} />
              </button>
            </>
          )}
          <button
            onClick={() => void onDownload()}
            disabled={isSaving}
            aria-label={t.emailContent.download}
            title={t.emailContent.download}
            className="icon-btn"
          >
            <Download size={18} />
          </button>
          <button onClick={onClose} aria-label={t.common.close} title={t.common.close} className="icon-btn">
            <X size={19} />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 bg-canvas">
          <Content key={file.$id} file={file} />
        </div>
      </div>
    </dialog>
  );
}
