// Reads and writes email in the standard text format (RFC 5322 and MIME). While being read, an email is a "binary
// string" with one character per byte, because each part of it can have its own character encoding.

export type MailFile = { filename: string; type: string; contentId: string | null; data: Uint8Array<ArrayBuffer> };

export type ParsedMail = {
  messageId: string;
  inReplyTo: string;
  references: string[];
  from: string;
  to: string[];
  cc: string[];
  bcc: string[];
  replyTo: string[];
  subject: string;
  date: string;
  /** Gmail writes its labels, which include the folder, in a header of its own */
  gmailLabels: string[] | null;
  text: string;
  html: string;
  files: MailFile[];
};

type Headers = Map<string, string>;
type Part = { headers: Headers; body: string };

const MAX_DEPTH = 20;

export function toBinary(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return text;
}

const toBytes = (binary: string) => Uint8Array.from(binary, (char) => char.charCodeAt(0));

// Names that email uses and browsers don't know
const aliases: Record<string, string> = {
  cp932: "shift_jis",
  "iso-2022-jp-ms": "iso-2022-jp",
  cp50220: "iso-2022-jp",
  cp50221: "iso-2022-jp",
  utf8mb4: "utf-8"
};

function decodeBytes(binary: string, charset: string) {
  const bytes = toBytes(binary);
  const name = charset.toLowerCase();
  if (name && !/^(us-)?ascii$/.test(name)) {
    try {
      return new TextDecoder(aliases[name] ?? name).decode(bytes);
    } catch {
      // An unknown name, so guess as below
    }
  }
  // Old software often says nothing, or "ASCII", about text that isn't
  for (const guess of ["utf-8", "shift_jis"]) {
    try {
      return new TextDecoder(guess, { fatal: true }).decode(bytes);
    } catch {
      // Try the next one
    }
  }
  return new TextDecoder().decode(bytes);
}

function decodeBase64(value: string) {
  const clean = value.replace(/[^A-Za-z0-9+/]/g, "");
  // One character left over holds no whole byte
  return atob(clean.length % 4 === 1 ? clean.slice(0, -1) : clean);
}

const decodeEscapes = (value: string, mark: RegExp) =>
  value.replace(mark, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

const decodeQuoted = (value: string) =>
  decodeEscapes(value.replace(/[ \t]+$/gm, "").replace(/=\r?\n/g, ""), /=([\dA-Fa-f]{2})/g);

export function decodeHeader(value: string) {
  const parts: Array<{ charset: string | null; data: string }> = [];
  const words = /([\s\S]*?)(?:=\?([^?*\s]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=|$)/g;
  for (const [, plain, charset, type, data] of value.matchAll(words)) {
    const isBetweenWords = charset && parts.at(-1)?.charset && !plain.trim();
    if (plain && !isBetweenWords) parts.push({ charset: null, data: plain });
    if (!charset) continue;
    const decoded =
      type.toUpperCase() === "B" ? decodeBase64(data) : decodeEscapes(data.replace(/_/g, " "), /=([\dA-Fa-f]{2})/g);
    const last = parts.at(-1);
    // A character can be split across two words, so join them before decoding
    if (last?.charset === charset.toLowerCase()) last.data += decoded;
    else parts.push({ charset: charset.toLowerCase(), data: decoded });
  }
  return parts.map(({ charset, data }) => decodeBytes(data, charset ?? "")).join("");
}

function readPart(raw: string): Part {
  const start = /^\r?\n/.exec(raw);
  const end = start ? null : /\r?\n\r?\n/.exec(raw);
  const head = start ? "" : raw.slice(0, end?.index ?? raw.length);
  const body = start ? raw.slice(start[0].length) : end ? raw.slice(end.index + end[0].length) : "";
  const headers: Headers = new Map();
  for (const line of head.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    const [, name, value] = /^([!-9;-~]+)[ \t]*:([\s\S]*)$/.exec(line) ?? [];
    if (name && !headers.has(name.toLowerCase())) headers.set(name.toLowerCase(), value.trim());
  }
  return { headers, body };
}

/** Splits at a separator that is not inside quotes */
function splitOutside(value: string, separator: string) {
  const items = [""];
  let isQuoted = false;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === "\\" && isQuoted) {
      items[items.length - 1] += char + (value[++i] ?? "");
      continue;
    }
    if (char === '"') isQuoted = !isQuoted;
    if (char === separator && !isQuoted) items.push("");
    else items[items.length - 1] += char;
  }
  return items.map((item) => item.trim()).filter(Boolean);
}

const unquote = (value: string) => value.replace(/^"([\s\S]*)"$/, "$1").replace(/\\(.)/g, "$1");

function readParameters(header: string) {
  const [value = "", ...rest] = splitOutside(header, ";");
  const plain = new Map<string, string>();
  const pieces = new Map<string, Array<{ index: number; isEncoded: boolean; data: string }>>();
  for (const item of rest) {
    const [, name, number, star, data] = /^([^=*\s]+)(?:\*(\d+))?(\*)?\s*=\s*([\s\S]*)$/.exec(item) ?? [];
    if (!name) continue;
    const key = name.toLowerCase();
    if (!number && !star) plain.set(key, unquote(data));
    else {
      const piece = { index: Number(number ?? 0), isEncoded: Boolean(star), data: unquote(data) };
      pieces.set(key, [...(pieces.get(key) ?? []), piece]);
    }
  }
  const parameters = new Map([...plain].map(([key, data]) => [key, decodeHeader(data)]));
  for (const [key, list] of pieces) {
    list.sort((a, b) => a.index - b.index);
    const [, charset = "", first = list[0].data] = /^([^']*)'[^']*'([\s\S]*)$/.exec(list[0].data) ?? [];
    if (list[0].isEncoded) list[0].data = first;
    const binary = list
      .map(({ isEncoded, data }) => (isEncoded ? decodeEscapes(data, /%([\dA-Fa-f]{2})/g) : data))
      .join("");
    parameters.set(key, decodeBytes(binary, list[0].isEncoded ? charset : ""));
  }
  return { value: value.toLowerCase(), parameters };
}

// Brackets in a name could be read as an address. Control characters are used to disguise text
const cleanName = (name: string) =>
  name
    .replace(/[<>\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);

export function readAddresses(header: string) {
  // "Group: a@example.com, b@example.com;" is a list with a name
  const list = splitOutside(header, ";").flatMap((group) => splitOutside(group.replace(/^[^"<@,]*:/, ""), ","));
  return list.flatMap((item) => {
    const [, phrase = "", address = item] = /^([\s\S]*?)<([^<>]*)>[^<>]*$/.exec(item) ?? [];
    const bare = address.replace(/\([^)]*\)/g, "").trim();
    if (!/^[^\s@]+@[^\s@]+$/.test(bare)) return [];
    const name = cleanName(decodeHeader(unquote(phrase.trim())));
    if (!name || name === bare) return [bare];
    return [`${/[",;]/.test(name) ? `"${name.replaceAll('"', "'")}"` : name} <${bare}>`];
  });
}

const readIds = (header: string) => header.match(/<[^<>\s]+>/g) ?? [];

function splitBoundary(body: string, boundary: string) {
  const parts: string[] = [];
  const mark = `--${boundary}`;
  let start = -1;
  for (let at = body.indexOf(mark); at !== -1; at = body.indexOf(mark, at + mark.length)) {
    if (at > 0 && body[at - 1] !== "\n") continue;
    const after = body.slice(at + mark.length, at + mark.length + 2);
    // A longer boundary may begin with this one
    if (after && !/^(--|[ \t]|\r?\n)/.test(after)) continue;
    if (start !== -1) parts.push(body.slice(start, at).replace(/\r?\n$/, ""));
    if (after === "--") return parts;
    const lineEnd = body.indexOf("\n", at);
    if (lineEnd === -1) return parts;
    start = lineEnd + 1;
  }
  if (start !== -1) parts.push(body.slice(start));
  return parts;
}

function collect({ headers, body }: Part, mail: ParsedMail, depth: number) {
  const { value, parameters } = readParameters(headers.get("content-type") ?? "text/plain");
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(value) ? value : "text/plain";
  const boundary = parameters.get("boundary");
  if (type.startsWith("multipart/") && boundary && depth < MAX_DEPTH) {
    for (const part of splitBoundary(body, boundary)) collect(readPart(part), mail, depth + 1);
    return;
  }

  const disposition = readParameters(headers.get("content-disposition") ?? "");
  const filename = disposition.parameters.get("filename") ?? parameters.get("name");
  const encoding = (headers.get("content-transfer-encoding") ?? "").toLowerCase();
  const decoded =
    encoding === "base64" ? decodeBase64(body) : encoding === "quoted-printable" ? decodeQuoted(body) : body;
  const isBody = disposition.value !== "attachment" && !filename && (type === "text/plain" || type === "text/html");
  if (isBody) {
    const text = decodeBytes(decoded, parameters.get("charset") ?? "").replace(/\r\n/g, "\n");
    if (type === "text/html") mail.html += text;
    else mail.text += mail.text && text ? `\n\n${text}` : text;
    return;
  }
  if (!decoded) return;
  const extension = type === "message/rfc822" ? "eml" : type === "text/calendar" ? "ics" : "";
  const isInline = disposition.value !== "attachment" || type.startsWith("image/");
  mail.files.push({
    filename: filename
      ? filename.replace(/[\p{Cc}/\\]/gu, "_").slice(0, 200)
      : `attachment${extension && `.${extension}`}`,
    type,
    contentId: (isInline && readIds(headers.get("content-id") ?? "")[0]?.slice(1, -1)) || null,
    data: toBytes(decoded)
  });
}

export function parseMail(raw: string): ParsedMail {
  const part = readPart(raw);
  const header = (name: string) => part.headers.get(name) ?? "";
  const gmailLabels = part.headers.get("x-gmail-labels");
  const time = Date.parse(
    header("date")
      .replace(/\([^)]*\)/g, "")
      .trim()
  );
  const mail: ParsedMail = {
    messageId: readIds(header("message-id"))[0] ?? "",
    inReplyTo: readIds(header("in-reply-to"))[0] ?? "",
    references: readIds(header("references")),
    from: readAddresses(header("from"))[0] ?? "",
    to: readAddresses(header("to")),
    cc: readAddresses(header("cc")),
    bcc: readAddresses(header("bcc")),
    replyTo: readAddresses(header("reply-to")),
    subject: decodeHeader(header("subject")),
    date: Number.isNaN(time) ? "" : new Date(time).toISOString(),
    gmailLabels: gmailLabels === undefined ? null : splitOutside(decodeHeader(gmailLabels), ",").map(unquote),
    text: "",
    html: "",
    files: []
  };
  collect(part, mail, 0);
  // A picture that the HTML doesn't show would otherwise be hidden
  for (const file of mail.files) {
    if (file.contentId && !mail.html.includes(`cid:${file.contentId}`)) file.contentId = null;
  }
  return mail;
}

const encoder = new TextEncoder();
const toBase64 = (bytes: Uint8Array) => btoa(toBinary(bytes));
const base64Lines = (bytes: Uint8Array) => toBase64(bytes).replace(/.{76}/g, "$&\r\n");

export function encodeHeader(value: string) {
  const line = value.replace(/[\r\n]+/g, " ");
  if (/^[\x20-\x7e]*$/.test(line) && !line.includes("=?") && line.length < 900) return line;
  const words = [""];
  for (const char of line) {
    // A word can be 75 characters long, and a character must not be split
    if (encoder.encode(words.at(-1)! + char).length > 45) words.push(char);
    else words[words.length - 1] += char;
  }
  return words.map((word) => `=?UTF-8?B?${toBase64(encoder.encode(word))}?=`).join("\r\n ");
}

function encodeAddress(value: string) {
  value = value.replace(/[\r\n]+/g, " ");
  const [, name, address] = /^\s*"?([\s\S]*?)"?\s*<([^<>]+)>\s*$/.exec(value) ?? [];
  if (!address) return value;
  if (!name) return address;
  const isSimple = /^[\w !#$%&'*+/=?^`{|}~-]*$/.test(name) && !name.includes("=?");
  const isAscii = /^[\x20-\x7e]*$/.test(name) && !name.includes("=?");
  const phrase = isSimple ? name : isAscii ? `"${name.replace(/["\\]/g, "\\$&")}"` : encodeHeader(name);
  return `${phrase} <${address}>`;
}

const encodeName = (name: string) =>
  encodeURIComponent(name).replace(/['()*!]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

export type WrittenMail = Omit<ParsedMail, "gmailLabels" | "files"> & {
  gmailLabels: string[];
  files: Array<Omit<MailFile, "data"> & { data: Uint8Array }>;
};

export function writeMail(mail: WrittenMail) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, "0")).join(
    ""
  );
  const part = (headers: string[], body: string) => `${headers.join("\r\n")}\r\n\r\n${body}`;
  const textPart = (type: string, text: string) =>
    part(
      [`Content-Type: ${type}; charset=utf-8`, "Content-Transfer-Encoding: base64"],
      base64Lines(encoder.encode(text))
    );
  const group = (kind: string, parts: string[]) => {
    if (parts.length === 1) return parts[0];
    const boundary = `${kind}-${id}`;
    const body = parts.map((item) => `--${boundary}\r\n${item}\r\n`).join("");
    return part([`Content-Type: multipart/${kind}; boundary="${boundary}"`], `${body}--${boundary}--`);
  };
  const file = ({ filename, type, contentId, data }: WrittenMail["files"][number]) =>
    part(
      [
        `Content-Type: ${/^[\w.+-]+\/[\w.+-]+$/.test(type) ? type : "application/octet-stream"}`,
        "Content-Transfer-Encoding: base64",
        `Content-Disposition: ${contentId ? "inline" : "attachment"}; filename*=UTF-8''${encodeName(filename)}`,
        ...(contentId ? [`Content-ID: <${contentId.replace(/[<>\s]/g, "")}>`] : [])
      ],
      base64Lines(data)
    );

  const bodies = [
    ...(mail.text || !mail.html ? [textPart("text/plain", mail.text)] : []),
    ...(mail.html ? [textPart("text/html", mail.html)] : [])
  ];
  const inline = mail.files.filter(({ contentId }) => contentId);
  const attached = mail.files.filter(({ contentId }) => !contentId);
  const shown = group("related", [group("alternative", bodies), ...inline.map(file)]);
  const people = (list: string[]) => list.map(encodeAddress).join(",\r\n ");
  const headers: Array<[string, string]> = [
    ["From", encodeAddress(mail.from)],
    ["To", people(mail.to)],
    ["Cc", people(mail.cc)],
    ["Bcc", people(mail.bcc)],
    ["Reply-To", people(mail.replyTo)],
    ["Subject", encodeHeader(mail.subject)],
    ["Date", new Date(mail.date).toUTCString().replace("GMT", "+0000")],
    ["Message-ID", mail.messageId.replace(/[\r\n]+/g, " ")],
    ["In-Reply-To", mail.inReplyTo.replace(/[\r\n]+/g, " ")],
    ["References", mail.references.map((id) => id.replace(/[\r\n]+/g, " ")).join("\r\n ")],
    [
      "X-Gmail-Labels",
      encodeHeader(
        mail.gmailLabels.map((name) => (name.includes(",") ? `"${name.replaceAll('"', "'")}"` : name)).join(",")
      )
    ],
    ["MIME-Version", "1.0"]
  ];
  const head = headers.filter(([, value]) => value).map(([name, value]) => `${name}: ${value}\r\n`);
  return `${head.join("")}${group("mixed", [shown, ...attached.map(file)])}\r\n`;
}
