import { account, storage, UserError } from "./appwrite";
import { t } from "./i18n";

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
};

async function loadFile(fileId: string) {
  const response = await fetch(storage.getFileDownload({ bucketId: "attachments", fileId }), {
    headers: { "X-Appwrite-Project": import.meta.env.VITE_APPWRITE_PROJECT_ID, "X-Appwrite-JWT": await getJwt() }
  });
  if (!response.ok) throw new UserError(t.files.downloadFailed);
  return response.blob();
}

export async function downloadFile(fileId: string, filename: string) {
  const url = URL.createObjectURL(await loadFile(fileId));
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
