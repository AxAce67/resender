import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Paperclip } from "lucide-react";
import { toErrorMessage } from "../../lib/appwrite";
import { downloadFile, previewKind } from "../../lib/files";
import { fillImages, hasFiles, visibleAttachments } from "../../lib/mail-html";
import { listAttachments, type Attachment, type Email } from "../../lib/mail";
import { notify } from "../../lib/notify";
import { formatSize } from "../../lib/format";
import { t } from "../../lib/i18n";
import { FilePreview } from "./file-preview";

const REMOTE_IMAGE = /(?:src|srcset|background)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i;

const PENDING_IMAGE = /\bsrc\s*=\s*(["']?)cid:/gi;

function HtmlBody({ email, attachments }: { email: Email; attachments: Attachment[] }) {
  const original = email.html_body!;
  const embedded = attachments.some(({ content_id }) => content_id) && /\bcid:/i.test(original);
  const { data: html = original } = useQuery({
    queryKey: ["mail-html", email.$id],
    enabled: embedded,
    queryFn: () => fillImages(original, attachments),
    staleTime: Infinity,
    gcTime: 60_000
  });
  const [showImages, setShowImages] = useState(false);
  const [height, setHeight] = useState(160);
  const frame = useRef<HTMLIFrameElement>(null);

  /** The content height is never smaller than the frame, so shrink the frame before measuring */
  function measure() {
    const root = frame.current?.contentDocument?.documentElement;
    if (!root) return;
    frame.current!.style.height = "0";
    const next = Math.min(root.scrollHeight + 8, 20_000);
    frame.current!.style.height = `${next}px`;
    setHeight(next);
  }

  useEffect(() => {
    let width = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (width && width !== entry.contentRect.width) measure();
      width = entry.contentRect.width;
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  const hasRemoteImages = useMemo(() => REMOTE_IMAGE.test(html), [html]);

  // Never trust the sender's HTML. Scripts are blocked by both the sandbox and the CSP,
  // and external images, which can track opens, load only when the user chooses to.
  const document = useMemo(() => {
    const images = showImages ? "data: https: http:" : "data:";
    const hideBlocked = showImages ? "" : `img:not([src^="data:"]){display:none}`;
    return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src ${images}">
<meta name="referrer" content="no-referrer"><base target="_blank">
<style>body{margin:0;font:14px/1.7 "Helvetica Neue",Arial,"Hiragino Sans","Noto Sans JP",sans-serif;color:#0d0d0d;overflow-wrap:anywhere}img{max-width:100%;height:auto}${hideBlocked}img[data-cid]{display:none}</style>
</head><body>${html.replace(PENDING_IMAGE, "data-cid=$1")}</body></html>`;
  }, [html, showImages]);

  return (
    <>
      {hasRemoteImages && !showImages && (
        <button onClick={() => setShowImages(true)} className="btn mb-3 h-8 px-3 text-xs">
          {t.emailContent.showImages}
        </button>
      )}
      <div className="rounded-lg bg-white dark:p-4">
        <iframe
          ref={frame}
          title={t.emailContent.body}
          // allow-same-origin is needed to measure the height. Never combine it with allow-scripts
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          srcDoc={document}
          style={{ height }}
          className="block w-full scheme-light"
          onLoad={measure}
        />
      </div>
    </>
  );
}

function AttachmentButton({ attachment, onPreview }: { attachment: Attachment; onPreview?: () => void }) {
  const [isLoading, setIsLoading] = useState(false);
  const { file_id: fileId, filename, size } = attachment;

  async function onDownload() {
    if (!fileId) return;
    setIsLoading(true);
    try {
      await downloadFile(fileId, filename);
    } catch (error) {
      notify(toErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <span className="flex max-w-full">
      <button
        onClick={onPreview ?? (() => void onDownload())}
        disabled={!fileId || isLoading}
        title={onPreview ? t.emailContent.open : fileId ? t.emailContent.download : t.emailContent.tooLarge}
        className={`btn h-9 min-w-0 px-3 text-xs ${onPreview ? "rounded-r-none" : ""}`}
      >
        <Paperclip size={14} className="shrink-0" />
        <span className="truncate">{filename}</span>
        <span className="shrink-0 font-normal text-muted">{fileId ? formatSize(size) : t.emailContent.notSaved}</span>
      </button>
      {onPreview && (
        <button
          onClick={() => void onDownload()}
          disabled={isLoading}
          aria-label={t.emailContent.downloadFile(filename)}
          title={t.emailContent.download}
          className="btn -ml-px h-9 shrink-0 rounded-l-none px-2.5 text-muted"
        >
          <Download size={15} />
        </button>
      )}
    </span>
  );
}

export function EmailContent({ email }: { email: Email }) {
  const [previewing, setPreviewing] = useState<Attachment | null>(null);
  const attachmentsQuery = useQuery({
    queryKey: ["attachments", email.$id],
    enabled: hasFiles(email),
    queryFn: () => listAttachments([email.$id]),
    staleTime: Infinity
  });

  const listed = visibleAttachments(email, attachmentsQuery.data ?? []);

  return (
    <>
      {email.html_body ? (
        <HtmlBody key={email.$id} email={email} attachments={attachmentsQuery.data ?? []} />
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-7 wrap-anywhere">{email.text_body || t.common.noBody}</p>
      )}
      {listed.length ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {listed.map((attachment) => (
            <AttachmentButton
              key={attachment.$id}
              attachment={attachment}
              onPreview={previewKind(attachment) ? () => setPreviewing(attachment) : undefined}
            />
          ))}
        </div>
      ) : null}
      {previewing && (
        <FilePreview files={listed.filter(previewKind)} start={previewing} onClose={() => setPreviewing(null)} />
      )}
      {attachmentsQuery.error && <p className="mt-2 text-xs text-danger">{t.emailContent.attachmentsFailed}</p>}
    </>
  );
}
