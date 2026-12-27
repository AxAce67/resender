// Decides whether a signed-in user may make a request at all: not too often, and only with a confirmed address.
import { HttpError, getRowOrNull } from "./lib.js";

const WINDOW = 60_000;
const DEFAULT_LIMIT = 300;
// Stricter where a request reaches other servers or takes a lot of work
const LIMITS = {
  "POST /send": 30,
  "POST /cancel": 30,
  "POST /unsubscribe": 30,
  "POST /push/test": 10,
  "POST /account/delete": 10,
  "POST /account/recovery-codes": 10,
  "POST /account/two-step/reset": 10,
  "POST /mailboxes/setup": 30,
  "POST /mailboxes/assign": 30,
  "POST /filters/apply": 30,
  "PUT /keys": 10,
  "POST /keys/relock": 10,
  "PUT /vacation": 30,
  "POST /emails/import": 120,
  "POST /files": 120
};
const limitOf = (route) => LIMITS[route] ?? (/ \/connect\//.test(route) ? 60 : DEFAULT_LIMIT);

// Appwrite keeps one process per function, so memory is enough. It starts over when the function is restarted
const windows = new Map();

function count(key, limit, now) {
  const current = windows.get(key);
  if (!current || now - current.start >= WINDOW) {
    windows.set(key, { start: now, calls: 1 });
    return;
  }
  current.calls += 1;
  if (current.calls > limit) throw new HttpError(429, "tooManyRequests");
}

export function limitRate(userId, route, now = Date.now()) {
  if (windows.size > 5000) {
    for (const [key, { start }] of windows) if (now - start >= WINDOW) windows.delete(key);
  }
  count(userId, DEFAULT_LIMIT, now);
  if (limitOf(route) < DEFAULT_LIMIT) count(`${userId} ${route}`, limitOf(route), now);
}

// Someone who mistyped the address must still be able to leave. Keys are made before anything else
const OPEN = ["POST /account/delete", "POST /push/delete", "PUT /keys", "POST /keys/relock", "POST /keys/chain"];
const confirmed = new Set();

export async function requireConfirmed({ db, users, userId }, route) {
  if (route.startsWith("GET ") || OPEN.includes(route) || confirmed.has(userId)) return;
  const { emailVerification } = await users.get({ userId });
  // People who connected before this check existed keep access
  if (!emailVerification && !(await getRowOrNull(db, "resend_configs", userId))?.api_key) {
    throw new HttpError(403, "confirmEmail");
  }
  if (confirmed.size > 10_000) confirmed.clear();
  confirmed.add(userId);
}
