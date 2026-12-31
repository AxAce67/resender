
export function header(headers, name) {
  const key = Object.keys(headers ?? {}).find((k) => k.toLowerCase() === name);
  const value = key ? headers[key] : "";
  return Array.isArray(value) ? value.join(" ") : String(value ?? "");
}

function decodeBytes(charset, bytes) {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function decodeWords(value) {
  const parts = [];
  // A character can be split across two encoded words, so join neighbors as bytes
  for (const [, plain, charset, type, text] of value.matchAll(
    /([\s\S]*?)(?:=\?([^?*\s]+)(?:\*[^?]*)?\?([BbQq])\?([^?]*)\?=|$)/g
  )) {
    const last = parts.at(-1);
    if (plain && !(charset && last?.charset && !plain.trim())) parts.push({ text: plain });
    if (!charset) continue;
    const bytes =
      type.toUpperCase() === "B"
        ? Buffer.from(text, "base64")
        : Buffer.from(
            text.replace(/_/g, " ").replace(/=([\dA-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))),
            "latin1"
          );
    const previous = parts.at(-1);
    if (previous?.charset === charset.toLowerCase()) previous.bytes.push(bytes);
    else parts.push({ charset: charset.toLowerCase(), bytes: [bytes] });
  }
  return parts.map(({ text, charset, bytes }) => text ?? decodeBytes(charset, Buffer.concat(bytes))).join("");
}

/**
 * Builds "Name <address>". Resend's "from" holds only the address; the name exists only in the header.
 * Uses the address that Resend parsed and never trusts one written in the name.
 */
export function senderOf(email) {
  const from = String(email.from ?? "").trim();
  const address = from.match(/<([^<>]*)>\s*$/)?.[1] ?? from;
  if (!address) return "(不明)";
  const raw = header(email.headers, "from") || from;
  const phrase = raw.match(/^([\s\S]*?)<[^<>]*>\s*$/)?.[1].trim() ?? "";
  const name = decodeWords(phrase.replace(/^"([\s\S]*)"$/, "$1").replace(/\\(.)/g, "$1"))
    // Angle brackets in a name could be read as an address. Bidi control characters are used to disguise text
    // eslint-disable-next-line no-control-regex -- Strip ASCII controls from the display name.
    .replace(/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150);
  return name && name !== address ? `${name} <${address}>` : address;
}
