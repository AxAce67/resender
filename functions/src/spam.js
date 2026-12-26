// Scores how likely an email is spam: 2 points for strong signs, 1 for weak ones. 2 or more goes to spam.
// An email with 1 point stays in the inbox with a warning.
import { Query } from "node-appwrite";
import { DB, bareAddress } from "./lib.js";
import { header } from "./headers.js";

const domainOf = (address) => bareAddress(address).split("@")[1] ?? "";

function siteOf(host) {
  const parts = host.toLowerCase().replace(/\.$/, "").split(".");
  const hasSecondLevel =
    parts.at(-1)?.length === 2 && /^(co|ne|or|ac|go|gr|ed|lg|ad|com|net|org|gov|edu)$/.test(parts.at(-2) ?? "");
  return parts.slice(hasSecondLevel ? -3 : -2).join(".");
}

const brands = [
  [/^(amazon|アマゾン)/i, /^amazon\.|^amazonaws\.com$|^primevideo\.com$|^audible\./],
  [/^(楽天|rakuten)/i, /rakuten/],
  [/^三井住友|^smbc/i, /^smbc|^vpass\.ne\.jp$|^smbc-card\.com$/],
  [/^三菱ufj|^mufg/i, /mufg|^cr\.mufg\.jp$/],
  [/^みずほ/, /mizuho/],
  [/^ゆうちょ/, /^japanpost\.jp$|jp-bank/],
  [/^(jcb|ジェーシービー)/i, /jcb/],
  [/^(イオン|aeon)/i, /aeon/],
  [/^セゾン|^クレディセゾン/, /saison/],
  [/^(paypay|ペイペイ)/i, /^paypay/],
  [/^(メルカリ|mercari)/i, /mercari|^merpay\.com$/],
  [/^えきねっと/, /^eki-net\.com$|^jreast\.co\.jp$/],
  [/^etc利用/i, /^etc-meisai\.jp$/],
  [/^ヤマト運輸|^クロネコ/, /yamato|^kuronekoyamato\.co\.jp$/],
  [/^佐川急便/, /sagawa/],
  [/^日本郵便|^郵便局/, /^japanpost\.jp$/],
  [/^国税庁|^e-tax/i, /^nta\.go\.jp$/],
  [/^(apple|icloud)(\.com|\s*(id|store|support|pay|サポート|ストア))?$/i, /^apple\.com$|^icloud\.com$/],
  [/^paypal/i, /^paypal\./],
  [/^netflix/i, /^netflix\.com$/]
];

const programFile = /\.(exe|scr|com|bat|cmd|pif|js|jse|vbs|vbe|wsf|hta|msi|lnk|iso|img|jar|ps1|reg)$/i;

function hasDisguisedLink(html) {
  for (const [, href, label] of html
    .slice(0, 500_000)
    .matchAll(/<a\b[^>]*?\bhref\s*=\s*["']?(https?:\/\/[^"'\s>]+)[^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const shown = label
      .replace(/<[^>]*>/g, "")
      .trim()
      .match(/^(?:https?:\/\/)?((?:[a-z\d-]+\.)+[a-z]{2,})(?:[/?#]\S*)?$/i)?.[1];
    if (shown && URL.canParse(href) && siteOf(shown) !== siteOf(new URL(href).hostname)) return true;
  }
  return false;
}

export function inspect(email, from) {
  const { spf, dkim, dmarc } = email.authentication ?? {};
  const site = siteOf(domainOf(from));
  const name = from.match(/^(.*?)\s*<[^<>]*>$/)?.[1] ?? "";
  // Mailing lists put an address in the name, as in "yamada@example.com via Example List"
  const isList = Boolean(header(email.headers, "list-id"));
  const named = name.match(/[^\s@<>"'()]+@((?:[a-z\d-]+\.)+[a-z]{2,})/i)?.[1];
  const brand = brands.find(([pattern]) => pattern.test(name));
  const files = (email.attachments ?? []).map(({ filename }) => filename ?? "");
  const isUnsigned = Boolean(email.authentication) && dmarc !== "pass" && spf !== "pass" && dkim !== "pass";
  return [
    dmarc === "fail" && ["spoofed", 2],
    files.some((file) => programFile.test(file)) && ["program", 2],
    named && !isList && siteOf(named) !== site && ["name", 2],
    brand && !brand[1].test(site) && ["brand", 1],
    hasDisguisedLink(email.html ?? "") && ["link", 1],
    isUnsigned && ["unsigned", 1]
  ].filter(Boolean);
}

export async function isKnown(db, userId, address) {
  const { rows } = await db.listRows({
    databaseId: DB,
    tableId: "emails",
    queries: [
      Query.equal("user_id", userId),
      Query.equal("folder", ["sent", "archive"]),
      Query.contains("recipients", address),
      Query.select(["$id"]),
      Query.limit(1)
    ],
    total: false
  });
  return rows.length > 0;
}

export async function judge(db, userId, email, from) {
  const clues = inspect(email, from);
  if (!clues.length) return { isSpam: false, reason: null };
  const [[reason]] = clues;
  // Suspect spoofing and dangerous files even when the name is a known contact
  if (reason !== "spoofed" && reason !== "program" && (await isKnown(db, userId, bareAddress(from)))) {
    return { isSpam: false, reason: null };
  }
  const isSpam = clues.reduce((sum, [, points]) => sum + points, 0) >= 2;
  if (!isSpam && (reason === "link" || reason === "unsigned")) return { isSpam, reason: null };
  return { isSpam, reason };
}
