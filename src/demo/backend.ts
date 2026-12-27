import type { Account, Models, Realtime, Storage, TablesDB } from "appwrite";
import { replaceBackend, UserError } from "../lib/appwrite";
import type { DraftAttachment } from "../lib/drafts";
import { lang } from "../lib/i18n";
import type { FilterInput } from "../lib/labels";
import type { Attachment, Email, EmailChanges, ResendConfig } from "../lib/mail";
import type { Mailbox, MailboxInput } from "../lib/mailboxes";
import { applyTheme } from "../lib/theme";
import type { ContactInput } from "../lib/contacts";
import type { Vacation } from "../lib/vacation";
import { createArriving, createMailboxes, createTables, domains, snippetOf, userId, type Samples } from "./samples";

type Row = Models.Row & Record<string, unknown>;
type LabelChange = { id: string; on: boolean };
type Condition = { method: string; attribute: string; values: unknown[] };

const loadSamples = async (): Promise<Samples> =>
  lang === "ja" ? (await import("./ja")).ja : (await import("./en")).en;

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const includes = (value: unknown, part: unknown) =>
  Array.isArray(value)
    ? value.includes(part)
    : String(value ?? "")
        .toLowerCase()
        .includes(String(part).toLowerCase());

function matches(row: Row, { method, attribute, values }: Condition): boolean {
  const value =
    attribute === "recipients" ? [row.to_addresses, row.cc_addresses].flat().join(", ") : (row[attribute] ?? null);
  switch (method) {
    case "equal":
      return values.includes(value);
    case "notEqual":
      return !values.includes(value);
    case "contains":
      return values.some((part) => includes(value, part));
    case "greaterThanEqual":
      return String(value) >= String(values[0]);
    case "lessThan":
      return String(value) < String(values[0]);
    case "or":
      return (values as Condition[]).some((condition) => matches(row, condition));
    default:
      return true;
  }
}

function select(rows: Row[], queries: string[]) {
  const conditions = queries.map((query) => JSON.parse(query) as Condition);
  const found = rows.filter((row) => conditions.every((condition) => matches(row, condition)));
  const orders = conditions.filter(({ method }) => method.startsWith("order"));
  found.sort((a, b) => {
    for (const { method, attribute } of orders) {
      const difference = String(a[attribute]).localeCompare(String(b[attribute]));
      if (difference) return method === "orderDesc" ? -difference : difference;
    }
    return 0;
  });
  const cursor = conditions.find(({ method }) => method === "cursorAfter")?.values[0];
  if (cursor) found.splice(0, found.findIndex((row) => row.$id === cursor) + 1);
  const limit = Number(conditions.find(({ method }) => method === "limit")?.values[0] ?? 25);
  return { total: found.length, rows: structuredClone(found.slice(0, limit)) };
}

/** A one-page PDF, so that downloading an attachment gives a file that opens */
const createPdf = (text: string) => {
  const stream = `BT /F1 20 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += `${index + 1} 0 obj${object}endobj\n`;
    return offset;
  });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  file += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return new Blob([file], { type: "application/pdf" });
};

/**
 * This frame shares its origin with the real app. Keep settings in memory, except for the language,
 * and turn off everything that would act on the page around it or on the visitor's real subscription.
 */
function isolate() {
  const real = window.localStorage;
  const memory = new Map<string, string>();
  const isShared = (key: string) => key === "resender.lang";
  const storage: Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem"> = {
    getItem: (key) => (isShared(key) ? real.getItem(key) : (memory.get(key) ?? null)),
    setItem: (key, value) => void (isShared(key) ? real.setItem(key, value) : memory.set(key, value)),
    removeItem: (key) => void (isShared(key) ? real.removeItem(key) : memory.delete(key))
  };
  Object.defineProperty(window, "localStorage", { value: storage });
  Reflect.deleteProperty(window, "Notification");
  // The browser's back button should leave the landing page, not step back through the sample
  window.history.pushState = (state: object, title, url) =>
    window.history.replaceState({ ...state, idx: 0 }, title, url);
  window.addEventListener("beforeunload", (event) => event.stopImmediatePropagation());
}

export async function connectDemo() {
  const samples = await loadSamples();
  isolate();
  applyTheme("light");

  let mailboxes = createMailboxes(samples);
  const tables = createTables(samples, mailboxes) as unknown as Record<string, Row[]>;
  const arriving = createArriving(samples, mailboxes);
  const files = new Map<string, Blob>();
  const uploads = new Map<string, Uint8Array<ArrayBuffer>[]>();
  const listeners = new Map<string, Set<(message: unknown) => void>>();

  const refuse = () => {
    throw new UserError(samples.unavailable);
  };
  const find = (table: string, id: unknown) => tables[table].find((row) => row.$id === id);
  const remove = (table: string, isGone: (row: Row) => boolean) => {
    tables[table] = tables[table].filter((row) => !isGone(row));
  };
  function save(table: string, id: string | undefined, data: Record<string, unknown>) {
    const saved = id ? find(table, id) : undefined;
    if (saved) Object.assign(saved, data, { $updatedAt: now() });
    else {
      const date = now();
      tables[table].push({
        $id: id ?? newId(),
        $sequence: "0",
        $tableId: table,
        $databaseId: "mail",
        $createdAt: date,
        $updatedAt: date,
        $permissions: [],
        user_id: userId,
        ...data
      });
    }
    return { id: (saved ?? tables[table].at(-1)!).$id };
  }
  const emails = (ids: string[]) => tables.emails.filter((row) => ids.includes(row.$id));
  const config = (): ResendConfig => ({
    domains,
    mailboxes: structuredClone(mailboxes),
    hasApiKey: true,
    hasWebhookSecret: true,
    webhookUrl: "https://resender.aki.sh/webhooks/resend"
  });
  const domainStatus = (name: string) => ({
    name,
    state: "ready",
    receiving: true,
    mx: { name, value: "inbound-smtp.us-east-1.amazonaws.com", priority: 10, isVerified: true },
    otherServers: [],
    records: []
  });

  function send(body: {
    to: string[];
    cc?: string[];
    bcc?: string[];
    subject: string;
    text: string;
    html?: string;
    mailboxId: string;
    fromLocal?: string;
    replyToId?: string | null;
    fileIds?: string[];
    scheduledAt?: string;
  }) {
    const mailbox = mailboxes.find(({ id }) => id === body.mailboxId) ?? mailboxes[0];
    const address = `${mailbox.local || body.fromLocal || mailbox.senderLocal || "you"}@${mailbox.domain}`;
    const id = newId();
    const date = now();
    save("emails", id, {
      thread_id: String(find("emails", body.replyToId)?.thread_id ?? id),
      from_address: mailbox.senderName ? `${mailbox.senderName} <${address}>` : address,
      to_addresses: body.to,
      cc_addresses: body.cc ?? [],
      bcc_addresses: body.bcc ?? [],
      reply_to: [],
      delivered_to: null,
      subject: body.subject,
      snippet: snippetOf(body.text),
      text_body: body.text,
      html_body: body.html || null,
      message_id: `<${id}@example.com>`,
      in_reply_to: null,
      folder: "sent",
      is_read: true,
      is_starred: false,
      has_attachments: Boolean(body.fileIds?.length),
      date,
      sorted_at: date,
      snoozed_until: null,
      scheduled_at: body.scheduledAt ?? null,
      labels: [],
      mailboxes: [mailbox.id],
      delivery: body.scheduledAt ? null : "delivered",
      auth_result: null,
      spam_reason: null,
      unsubscribe: null
    } satisfies Omit<Email, keyof Models.Row | "user_id">);
    for (const fileId of body.fileIds ?? []) {
      const known = tables.attachments.find((row) => row.file_id === fileId);
      save("attachments", undefined, {
        filename: known?.filename,
        mime_type: known?.mime_type,
        size: known?.size,
        content_id: null,
        email_id: id,
        file_id: fileId
      } satisfies Partial<Record<keyof Attachment, unknown>>);
    }
    return { saved: true };
  }

  function upload(body: { id?: string; name: string; type: string; size: number; data: string }) {
    const id = body.id ?? newId();
    const pieces = [...(uploads.get(id) ?? []), Uint8Array.from(atob(body.data), (char) => char.charCodeAt(0))];
    uploads.set(id, pieces);
    const isDone = pieces.reduce((sum, { length }) => sum + length, 0) >= body.size;
    if (isDone) {
      uploads.delete(id);
      files.set(id, new Blob(pieces, { type: body.type }));
      save("attachments", undefined, {
        email_id: null,
        file_id: id,
        filename: body.name,
        mime_type: body.type,
        size: body.size,
        content_id: null
      });
    }
    return { id, isDone };
  }

  function changeEmails({ ids, changes }: { ids: string[]; changes: EmailChanges & { label?: LabelChange } }) {
    const { label, ...values } = changes;
    for (const row of emails(ids)) {
      Object.assign(row, values);
      if (!label) continue;
      const others = ((row.labels as string[] | null) ?? []).filter((id) => id !== label.id);
      row.labels = label.on ? [...others, label.id] : others;
    }
  }

  function applyFilter(id: string) {
    const filter = find("filters", id);
    if (!filter) return 0;
    const found = tables.emails.filter(
      (row) =>
        row.folder === "inbox" &&
        includes(row.from_address, filter.from_text ?? "") &&
        includes((row.to_addresses as string[]).join(), filter.to_text ?? "") &&
        includes(row.subject, filter.subject_text ?? "") &&
        includes(row.text_body, filter.body_text ?? "") &&
        (!filter.mailbox_id || includes(row.mailboxes, filter.mailbox_id)) &&
        (!filter.has_file || row.has_attachments) &&
        !(
          filter.except_text &&
          [row.from_address, row.subject, row.text_body].some((v) => includes(v, filter.except_text))
        )
    );
    for (const row of found) {
      if (filter.label_id) row.labels = [...new Set([...((row.labels as string[]) ?? []), filter.label_id])];
      if (filter.star) row.is_starred = true;
      if (filter.archive) row.folder = "archive";
      if (filter.trash) row.folder = "trash";
      if (filter.mark_read) row.is_read = true;
    }
    return found.length;
  }

  function setup({ address, takesRest }: { address: string; takesRest: boolean }) {
    const [local, domain] = address.toLowerCase().split("@");
    if (!domains.includes(domain)) return refuse();
    const known = mailboxes.find((mailbox) => mailbox.domain === domain && mailbox.local === local);
    const mailbox: Mailbox = known ?? {
      id: newId(),
      name: address,
      domain,
      local: takesRest ? "" : local,
      senderLocal: takesRest ? local : "",
      senderName: "",
      signature: ""
    };
    if (!known) mailboxes.push(mailbox);
    return { config: config(), mailboxId: mailbox.id, isNewDomain: false };
  }

  function saveMailbox({ isDefault, ...input }: MailboxInput) {
    const known = mailboxes.find(({ id }) => id === input.id);
    if (!known) return refuse();
    Object.assign(known, input);
    if (isDefault) mailboxes = [known, ...mailboxes.filter((mailbox) => mailbox !== known)];
    return config();
  }

  function cancel({ id }: { id: string }) {
    const row = find("emails", id)!;
    remove("emails", (item) => item === row);
    const { id: draftId } = save("drafts", newId(), {
      kind: "new",
      reply_to_id: null,
      to: (row.to_addresses as string[]).join(", "),
      cc: "",
      bcc: "",
      subject: row.subject,
      body: row.text_body,
      body_html: row.html_body,
      scheduled_at: "",
      mailbox_id: (row.mailboxes as string[])[0],
      from_local: null,
      attachments: "[]"
    });
    return { draftId };
  }

  let vacation: Partial<Vacation> = {};
  const done = { cursor: null, changed: 0 };
  const routes: Record<string, (body: never) => unknown> = {
    "GET /config": config,
    "GET /usage": () => ({ used: 23_400_000, limit: 104_857_600 }),
    "PATCH /emails": changeEmails,
    "POST /emails/delete": ({ ids, folder }: { ids?: string[]; folder?: string }) => {
      remove("emails", (row) => (ids ? ids.includes(row.$id) : row.folder === folder));
      return { isDone: true };
    },
    "POST /send": send,
    "POST /cancel": cancel,
    "PUT /drafts": ({ id, attachments, ...draft }: { id: string; attachments: DraftAttachment[] }) =>
      save("drafts", id, { ...draft, attachments: JSON.stringify(attachments) }),
    "POST /drafts/delete": ({ id }: { id: string }) => remove("drafts", (row) => row.$id === id),
    "POST /files": upload,
    "POST /files/delete": () => undefined,
    "PUT /labels": ({ id, ...label }: { id?: string }) => save("labels", id, label),
    "POST /labels/delete": ({ id }: { id: string }) => {
      remove("labels", (row) => row.$id === id);
      changeEmails({ ids: tables.emails.map((row) => row.$id), changes: { label: { id, on: false } } });
    },
    "PUT /filters": (input: FilterInput) =>
      save("filters", input.id, {
        from_text: input.from || null,
        to_text: input.to || null,
        subject_text: input.subject || null,
        body_text: input.body || null,
        except_text: input.except || null,
        mailbox_id: input.mailboxId || null,
        has_file: input.hasFile,
        label_id: input.labelId || null,
        star: input.star,
        archive: input.archive && !input.trash,
        trash: input.trash,
        mark_read: input.markRead
      }),
    "POST /filters/apply": ({ id }: { id: string }) => ({ cursor: null, changed: applyFilter(id) }),
    "POST /filters/delete": ({ id }: { id: string }) => remove("filters", (row) => row.$id === id),
    "PUT /templates": ({ id, ...template }: { id?: string }) => save("templates", id, template),
    "POST /templates/delete": ({ id }: { id: string }) => remove("templates", (row) => row.$id === id),
    "GET /vacation": () => vacation,
    "PUT /vacation": (input: Vacation) => (vacation = input),
    "PUT /contacts": ({ id, ...contact }: ContactInput) => save("contacts", id, contact),
    "POST /contacts/delete": ({ id }: { id: string }) => remove("contacts", (row) => row.$id === id),
    "PUT /senders": ({ addresses, rule }: { addresses: string[]; rule: string | null }) => {
      remove("senders", (row) => addresses.includes(String(row.address)));
      if (rule) for (const address of addresses) save("senders", undefined, { address, rule });
    },
    "POST /unsubscribe": () => undefined,
    "PUT /mailboxes": saveMailbox,
    "POST /mailboxes/setup": setup,
    "POST /mailboxes/assign": () => done,
    "POST /mailboxes/delete": ({ id }: { id: string }) => {
      mailboxes = mailboxes.filter((mailbox) => mailbox.id !== id);
      return config();
    },
    "GET /connect/status": () => ({
      key: "ok",
      webhook: true,
      deliveries: true,
      domains: domains.map(domainStatus)
    }),
    "POST /connect/status": ({ domain }: { domain: string }) => ({
      key: "ok",
      webhook: true,
      deliveries: true,
      domains: [domainStatus(domain)]
    }),
    "POST /connect/domains": () => ({
      restricted: false,
      domains: domains.map((name) => ({ name, isReady: true }))
    })
  };

  const account = {
    get: async () => ({ $id: userId, email: samples.email, emailVerification: true }),
    createJWT: async () => ({ jwt: "" }),
    // Logging out starts the sample over
    deleteSession: () => {
      window.location.replace("/demo/inbox");
      return new Promise(() => undefined);
    }
  };

  replaceBackend({
    account: new Proxy(account, {
      get: (target, name) => target[name as keyof typeof target] ?? (async () => refuse())
    }) as unknown as Account,
    db: {
      listRows: async ({ tableId, queries }: { tableId: string; queries: string[] }) =>
        select(tables[tableId], queries),
      getRow: async ({ tableId, rowId }: { tableId: string; rowId: string }) =>
        structuredClone(find(tableId, rowId)) ?? refuse()
    } as unknown as TablesDB,
    storage: {
      getFileDownload: ({ fileId }: { fileId: string }) =>
        URL.createObjectURL(files.get(fileId) ?? createPdf(samples.file))
    } as unknown as Storage,
    createRealtime: () => {
      const own: Array<() => void> = [];
      return {
        subscribe: async (channel: string, listener: (message: unknown) => void) => {
          const group = listeners.get(channel) ?? new Set();
          listeners.set(channel, group.add(listener));
          own.push(() => group.delete(listener));
        },
        disconnect: async () => own.forEach((stop) => stop())
      } as unknown as Realtime;
    },
    runFunction: async (_, method, path, body) => {
      const route = routes[`${method} ${path}`] ?? refuse;
      return structuredClone(route(structuredClone(body) as never)) ?? { ok: true };
    }
  });

  const report = () => window.parent.postMessage({ demo: { left: arriving.length } }, window.location.origin);
  window.addEventListener("message", ({ source, data }: MessageEvent<unknown>) => {
    if (source !== window.parent || data !== "demo-receive") return;
    const mail = arriving.shift()?.();
    if (!mail) return;
    tables.emails.push(mail as unknown as Row);
    for (const listener of listeners.get("databases.mail.tables.emails.rows") ?? []) {
      listener({ events: ["databases.mail.tables.emails.rows.create"], payload: mail });
    }
    report();
  });
  return report;
}
