import { openFile } from "../../functions/src/seal";
import { account, storage, UserError } from "./appwrite";
import { t } from "./i18n";
import { bucketId } from "./place";

let ticket: { jwt: Promise<string>; expiresAt: number } | null = null;

function getJwt() {
  if (!ticket || ticket.expiresAt < Date.now()) {
    const jwt = account.createJWT().then((result) => result.jwt);
    ticket = { jwt, expiresAt: Date.now() + 10 * 60_000 };
    jwt.catch(() => (ticket = null));
  }
  return ticket.jwt;
}
/** Don't reuse the previous user's token after someone else signs in */
export const forgetFileAccess = () => {
  ticket = null;
  images.clear();
  known.clear();
};

type FileInfo = { /** null: stored before encryption */ key: string | null; type: string };
const known = new Map<string, FileInfo>();
export const rememberFile = (fileId: string, info: FileInfo) => void known.set(fileId, info);
export const fileInfo = (fileId: string) => known.get(fileId) ?? { key: null, type: "" };

export async function loadFile(fileId: string) {
  const response = await fetch(storage.getFileDownload({ bucketId, fileId }), {
    redirect: "error",
    headers: { "X-Appwrite-Project": import.meta.env.VITE_APPWRITE_PROJECT_ID, "X-Appwrite-JWT": await getJwt() }
  });
  if (!response.ok) throw new UserError(t.files.downloadFailed, { cause: response.status });
  const blob = await response.blob();
  const { key, type } = fileInfo(fileId);
  if (!key) return blob;
  return new Blob([await openFile(key, new Uint8Array(await blob.arrayBuffer()))], { type });
}

export async function downloadFile(fileId: string, filename: string) {
  saveBlob(await loadFile(fileId), filename);
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const imageTypes = ["image/png", "image/jpeg", "image/gif", "image/webp"];

const images = new Map<string, Promise<string>>();

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error!);
    reader.readAsDataURL(blob);
  });

/** Returns an embedded image as inline data, because the message frame has no network access */
export function loadImage(fileId: string) {
  let image = images.get(fileId);
  if (!image) {
    image = loadFile(fileId).then((blob) => {
      if (!imageTypes.includes(blob.type)) throw new UserError(t.files.unsupportedImage);
      return toDataUrl(blob);
    });
    images.set(fileId, image);
    image.catch(() => images.delete(fileId));
  }
  return image;
}

export const rememberImage = (fileId: string, file: File) => images.set(fileId, toDataUrl(file));

export type PreviewKind = "image" | "pdf" | "text";

const extensions: Record<string, PreviewKind> = {
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  pdf: "pdf",
  txt: "text",
  csv: "text",
  log: "text",
  md: "text",
  json: "text",
  ics: "text"
};

/** Android has no viewer, and iPhone and iPad show only the first page. Both open a downloaded PDF properly */
const canShowPdf = () =>
  navigator.pdfViewerEnabled && !(navigator.maxTouchPoints > 1 && /iPhone|iPad|Mac/.test(navigator.userAgent));

/** How an attachment can be shown safely, or null. HTML and SVG are left out because they can run scripts */
export function previewKind(file: { file_id: string | null; filename: string; mime_type: string }) {
  if (!file.file_id) return null;
  const type = file.mime_type.toLowerCase().split(";")[0].trim();
  const extension = file.filename.split(".").at(-1)!.toLowerCase();
  let kind: PreviewKind | null = extensions[extension] ?? null;
  if (imageTypes.includes(type)) kind = "image";
  else if (type === "application/pdf") kind = "pdf";
  else if (type === "text/plain" || type === "text/csv") kind = "text";
  return kind === "pdf" && !canShowPdf() ? null : kind;
}

const MAX_TEXT_BYTES = 1024 * 1024;

function decode(bytes: ArrayBuffer) {
  for (const encoding of ["utf-8", "shift_jis"]) {
    try {
      // The limit may cut a character in half, which "stream" accepts
      return new TextDecoder(encoding, { fatal: true }).decode(bytes, { stream: true });
    } catch {
      // Try the next one
    }
  }
  return new TextDecoder().decode(bytes);
}

/** Text as a string, and anything else as a file whose type we decide, not the sender */
export async function loadPreview(fileId: string, kind: PreviewKind): Promise<string | Blob> {
  const blob = await loadFile(fileId);
  if (kind === "image") return blob;
  if (kind === "pdf") return new Blob([blob], { type: "application/pdf" });
  const text = decode(await blob.slice(0, MAX_TEXT_BYTES).arrayBuffer());
  return blob.size > MAX_TEXT_BYTES ? `${text}\n\n${t.files.cut}` : text;
}
