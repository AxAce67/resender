// Decides whether a signed-in user may make a request at all: not too often, and only with a confirmed address.
import { DB, HttpError, getRowOrNull, isStatus, stableId } from "./lib.js";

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
  "PUT /keys": 10,
  "POST /keys/relock": 10,
  "PUT /vacation": 30,
  "POST /emails/import": 120,
  "POST /files": 120
};
const limitOf = (route) => LIMITS[route] ?? (/ \/connect\//.test(route) ? 60 : DEFAULT_LIMIT);

// Reject bursts locally before contacting the shared counters.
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

// All instances use the same minute boundary. Store no address, user ID or request body.
async function countShared(db, rowId, limit) {
  const target = { databaseId: DB, tableId: "rate_windows", rowId };
  const increment = () => db.incrementRowColumn({ ...target, column: "calls", value: 1 });
  let row;
  try {
    row = await increment();
  } catch (error) {
    if (!isStatus(error, 404)) throw error;
    try {
      await db.createRow({ ...target, data: { calls: 1 }, permissions: [] });
      return;
    } catch (conflict) {
      // Another instance may have created the counter since the first increment.
      if (!isStatus(conflict, 409)) throw conflict;
      row = await increment();
    }
  }
  if (!Number.isSafeInteger(row.calls)) throw new Error("Invalid request counter");
  if (row.calls > limit) throw new HttpError(429, "tooManyRequests");
}

export async function enforceSharedLimit({ db, userId }, route, now = Date.now()) {
  const minute = Math.floor(now / WINDOW);
  const limit = limitOf(route);
  const checks = [countShared(db, stableId(userId, minute), DEFAULT_LIMIT)];
  if (limit < DEFAULT_LIMIT) checks.push(countShared(db, stableId(userId, minute, route), limit));
  await Promise.all(checks);
}

// Someone who mistyped the address must still be able to leave
const OPEN = ["POST /account/delete", "POST /push/delete"];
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
