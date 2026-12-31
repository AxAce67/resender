export type Way =
  { kind: "one-click" } | { kind: "page"; url: string } | { kind: "mail"; to: string; subject: string; body: string };

/** Treat saved newsletter headers as untrusted, including rows saved by older versions. */
export function unsubscribeTarget(raw: string): Way | null {
  try {
    const { url, mailto, oneClick } = JSON.parse(raw);
    const page = typeof url === "string" && URL.canParse(url) ? new URL(url) : null;
    const safePage = page?.protocol === "https:" && !page.username && !page.password;
    if (safePage && !page.port && oneClick === true) return { kind: "one-click" };
    if (typeof mailto === "string" && /^mailto:/i.test(mailto)) {
      const { pathname, searchParams } = new URL(mailto);
      const to = decodeURIComponent(pathname);
      const subject = searchParams.get("subject") || "unsubscribe";
      if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(to) || /[\r\n]/.test(subject)) return null;
      return { kind: "mail", to, subject, body: searchParams.get("body") || "unsubscribe" };
    }
    return safePage ? { kind: "page", url: page.href } : null;
  } catch {
    return null;
  }
}
