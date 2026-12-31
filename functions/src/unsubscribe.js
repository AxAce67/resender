// Unsubscribes from newsletters. The server opens a URL found in an email, so the destination is checked strictly.
import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";
import { HttpError, getRowOrNull } from "./lib.js";
import { header } from "./headers.js";

export function readUnsubscribe(headers) {
  const targets = [...header(headers, "list-unsubscribe").matchAll(/<([^<>]+)>/g)].map(([, value]) =>
    value.replace(/\s/g, "")
  );
  const url = targets.find((value) => /^https:\/\//i.test(value) && URL.canParse(value) && value.length <= 2000);
  const mailto = targets.find((value) => /^mailto:[^@?]+@[^@?]+/i.test(value) && value.length <= 2000);
  if (!url && !mailto) return null;
  const oneClick = Boolean(url) && /^list-unsubscribe\s*=\s*one-click$/i.test(header(headers, "list-unsubscribe-post").trim());
  return { url: url ?? null, mailto: mailto ?? null, oneClick };
}

const internal = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3]
])
  internal.addSubnet(address, prefix, "ipv4");

/** Allows only public internet addresses. For IPv6, only the global unicast range (2000::/3) */
export function isPublicAddress(address) {
  if (isIP(address) === 4) return !internal.check(address, "ipv4");
  // 2002::/16 and 2001::/32 can embed an IPv4 address
  return /^[23][\da-f]{3}:/i.test(address) && !/^(2002:|2001:0{0,4}:)/i.test(address);
}

/** Checks the resolved address and connects to that same address, so it can't be swapped after the check */
function safeLookup(hostname, options, callback) {
  lookup(hostname, { ...options, all: true }, (error, found) => {
    if (error) return callback(error);
    if (!found.length || !found.every(({ address }) => isPublicAddress(address))) {
      return callback(new Error("Not a public address"));
    }
    if (options.all) callback(null, found);
    else callback(null, found[0].address, found[0].family);
  });
}

export const transport = {
  post: (url) =>
    new Promise((resolve, reject) => {
      const body = "List-Unsubscribe=One-Click";
      const { hostname } = new URL(url);
      if (isIP(hostname.replace(/^\[|\]$/g, ""))) return reject(new Error("IP address"));
      const req = request(
        url,
        {
          method: "POST",
          lookup: safeLookup,
          timeout: 8000,
          headers: { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(body) }
        },
        (response) => {
          // Don't follow redirects, since their target is unchecked. The response body is not used either
          response.destroy();
          resolve(response.statusCode);
        }
      );
      req.on("timeout", () => req.destroy(new Error("Timeout")));
      req.on("error", reject);
      req.end(body);
    })
};

export async function unsubscribe({ db, userId, body }) {
  const email = await getRowOrNull(db, "emails", String(body.id ?? ""));
  if (email?.user_id !== userId) throw new HttpError(404, "emailNotFound");
  const { url, oneClick } = JSON.parse(email.unsubscribe || "{}");
  const target = typeof url === "string" && URL.canParse(url) ? new URL(url) : null;
  if (
    email.spam_reason || email.folder === "spam" || email.auth_result === "fail" ||
    oneClick !== true || target?.protocol !== "https:" || target.port || target.username || target.password
  ) {
    throw new HttpError(400, "cannotUnsubscribe");
  }
  const status = await transport.post(url).catch(() => 0);
  if (status < 200 || status >= 400) {
    throw new HttpError(502, "unsubscribeRefused");
  }
  return { ok: true };
}
