// Creates accounts for the sign-up page. Sign-up through Appwrite itself stays closed,
// so the bot check and the limit on the number of accounts cannot be skipped.
import { AppwriteException, ID, Query } from "node-appwrite";
import { HttpError, SIGNUP_LABEL, services } from "./lib.js";
import { say, toLang } from "./i18n.js";

const HOUR = 60 * 60 * 1000;
const MAX_PER_HOUR = 30;
const recent = [];

function checkInput({ email, password }) {
  if (typeof email !== "string" || email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email)) {
    throw new HttpError(400, "badEmail");
  }
  // The browser sends a value made from the password, never the password itself. See readPassword in seal.js
  if (typeof password !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(password)) throw new HttpError(400, "badRequest");
}

async function checkHuman(token) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return;
  if (typeof token !== "string" || !token || token.length > 2048) throw new HttpError(400, "notVerified");
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ secret, response: token })
  }).catch(() => null);
  if (!response?.ok) throw new HttpError(503, "verifyUnavailable");
  const { success, action, hostname } = await response.json();
  if (!success || action !== "signup" || hostname !== new URL(process.env.WEBHOOK_URL).hostname) {
    throw new HttpError(400, "notVerified");
  }
}

function checkPace(now = Date.now()) {
  while (recent.length && now - recent[0] >= HOUR) recent.shift();
  if (recent.length >= MAX_PER_HOUR) throw new HttpError(429, "signUpBusy");
  recent.push(now);
}

export default async ({ req, res, error }) => {
  const lang = toLang(req.headers["x-resender-lang"]);
  try {
    if (req.method !== "POST") throw new HttpError(404, "unknownRoute");
    if (process.env.SIGNUP_OPEN !== "true") throw new HttpError(403, "signUpClosed");
    let body;
    try {
      body = JSON.parse(req.bodyText) ?? {};
    } catch {
      throw new HttpError(400, "badRequest");
    }
    checkInput(body);
    await checkHuman(body.token);

    const { users } = services(req);
    const { total } = await users.list({ queries: [Query.limit(1)] });
    if (total >= (Number(process.env.MAX_USERS) || 100)) throw new HttpError(403, "signUpFull");
    checkPace();
    try {
      const { $id: userId } = await users.create({ userId: ID.unique(), email: body.email, password: body.password });
      await users
        .updateLabels({ userId, labels: [SIGNUP_LABEL] })
        .catch((e) => error(`Could not mark the account: ${e.message}`));
    } catch (e) {
      if (e instanceof AppwriteException && (e.code === 409 || e.code === 400))
        throw new HttpError(400, "cannotRegister");
      throw e;
    }
    return res.json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) return res.json({ error: say(lang, e.message, ...e.args) }, e.status);
    error(e.stack ?? String(e));
    return res.json({ error: say(lang, "serverError") }, 500);
  }
};
