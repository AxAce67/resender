// The mbox format: emails one after another, each starting with a line like "From sender@example.com Mon Jan 1 …".

const NEWLINE = 10;
const PREFIX = 300;
const MAX_MAIL = 80 * 1024 * 1024;
const FROM = [70, 114, 111, 109, 32];

const isFrom = (bytes: Uint8Array, at: number) => FROM.every((code, index) => bytes[at + index] === code);

/** Tells a separator from a sentence that begins with "From" */
function isSeparator(bytes: Uint8Array, at: number, lineEnd: number) {
  if (!isFrom(bytes, at)) return false;
  const line = String.fromCharCode(...bytes.subarray(at, Math.min(lineEnd, at + PREFIX)));
  return /^From \S+\s+.*\d{1,2}:\d{2}/.test(line) || /^From (\S+@\S+|-|MAILER-DAEMON)\s*$/.test(line);
}

function join(pieces: Uint8Array[]) {
  if (pieces.length === 1) return pieces[0];
  const joined = new Uint8Array(pieces.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const piece of pieces) {
    joined.set(piece, at);
    at += piece.length;
  }
  return joined;
}

/** Reads piece by piece, because an exported mailbox can be larger than the memory. Yields null for one too large */
export async function* readMbox(file: Blob): AsyncGenerator<{ bytes: Uint8Array | null; read: number }> {
  const reader = file.stream().getReader();
  let rest: Uint8Array = new Uint8Array();
  let pieces: Uint8Array[] = [];
  let size = 0;
  let read = 0;
  let hasStarted = false;
  let isAfterBlank = true;
  let continuingLine = false;
  let skippingSeparator = false;

  const keep = (piece: Uint8Array) => {
    size += piece.length;
    if (size <= MAX_MAIL && piece.length) pieces.push(piece);
    else if (size > MAX_MAIL) pieces = [];
  };
  const finish = () => {
    const mail = { bytes: size > MAX_MAIL ? null : join(pieces), read };
    pieces = [];
    size = 0;
    return mail;
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      const bytes = value ? join([rest, value]) : rest;
      read += value?.length ?? 0;
      let start = 0;
      let lineStart = 0;
      for (;;) {
        const end = bytes.indexOf(NEWLINE, lineStart);
        const partial = end === -1;
        // Once the prefix is known, stream the rest of a long line without
        // repeatedly copying it (e.g. a single-line base64 attachment).
        if (partial && !done && bytes.length - lineStart < PREFIX) break;
        const lineEnd = partial ? bytes.length : end;
        const next = partial ? bytes.length : end + 1;
        if (!continuingLine && isAfterBlank && isSeparator(bytes, lineStart, lineEnd)) {
          keep(bytes.slice(start, lineStart));
          if (hasStarted && size) yield finish();
          else finish();
          hasStarted = true;
          skippingSeparator = true;
        }
        if (skippingSeparator) start = next;
        const length = lineEnd - lineStart;
        isAfterBlank = !continuingLine && (length === 0 || (length === 1 && bytes[lineStart] === 13));
        continuingLine = partial;
        if (!partial) skippingSeparator = false;
        lineStart = next;
        if (partial) break;
      }
      keep(bytes.slice(start, lineStart));
      rest = bytes.slice(lineStart);
      if (done) break;
    }
    if (hasStarted && size) yield finish();
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

/** Lines of an email that look like a separator are stored with a ">" in front */
export const unescapeFrom = (raw: string) => raw.replace(/^>(>*From )/gm, "$1");

/** What writeMail returns has no such lines, because every body in it is encoded */
export function toMbox(raw: string, date: string) {
  const [day, dayOfMonth, month, year, time] = new Date(date).toUTCString().replace(",", "").split(" ");
  return `From resender@localhost ${day} ${month} ${dayOfMonth} ${time} ${year}\r\n${raw}\r\n`;
}
