import type { DnsRecord } from "./connection";
import { t } from "./i18n";

export type DnsGuide = {
  id: string;
  name: string;
  servers: string[];
  link?: { href: string; label: string };
  steps: (zone: string) => string[];
  fields: { name: string; mx: string; txt: string; cname: string; priority: string };
  hasPriorityInValue?: boolean;
  canImport?: boolean;
  hasQuotedText?: boolean;
};

const other: DnsGuide = {
  id: "other",
  name: t.dnsGuides.other.name,
  servers: [],
  steps: (zone) => [t.dnsGuides.other.step1(zone), t.dnsGuides.other.step2, t.dnsGuides.other.step3],
  fields: {
    name: t.dnsGuides.other.nameField,
    mx: t.dnsGuides.other.valueField,
    txt: t.dnsGuides.other.valueField,
    cname: t.dnsGuides.other.valueField,
    priority: t.dnsGuides.other.priorityField
  }
};

export const dnsGuides: DnsGuide[] = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    servers: ["ns.cloudflare.com"],
    link: { href: "https://dash.cloudflare.com/?to=/:account/:zone/dns/records", label: t.dnsGuides.cloudflare.open },
    steps: (zone) => [t.dnsGuides.cloudflare.step1(zone), t.dnsGuides.cloudflare.step2, t.dnsGuides.cloudflare.step3],
    fields: { name: "Name", mx: "Mail server", txt: "Content", cname: "Target", priority: "Priority" },
    canImport: true
  },
  {
    id: "onamae",
    name: t.dnsGuides.onamae.name,
    servers: ["dnsv.jp", "onamae.com"],
    link: { href: "https://www.onamae.com/navi/login/", label: t.dnsGuides.onamae.open },
    steps: (zone) => [
      t.dnsGuides.onamae.step1,
      t.dnsGuides.onamae.step2(zone),
      t.dnsGuides.onamae.step3,
      t.dnsGuides.onamae.step4
    ],
    fields: {
      name: t.dnsGuides.onamae.nameField,
      mx: "VALUE",
      txt: "VALUE",
      cname: "VALUE",
      priority: t.dnsGuides.onamae.priorityField
    }
  },
  {
    id: "muumuu",
    name: t.dnsGuides.muumuu.name,
    servers: ["muumuu-domain.com"],
    link: { href: "https://muumuu-domain.com/", label: t.dnsGuides.muumuu.open },
    steps: (zone) => [
      t.dnsGuides.muumuu.step1,
      t.dnsGuides.muumuu.step2(zone),
      t.dnsGuides.muumuu.step3,
      t.dnsGuides.muumuu.step4
    ],
    fields: {
      name: t.dnsGuides.muumuu.nameField,
      mx: t.dnsGuides.muumuu.valueField,
      txt: t.dnsGuides.muumuu.valueField,
      cname: t.dnsGuides.muumuu.valueField,
      priority: t.dnsGuides.muumuu.priorityField
    }
  },
  {
    id: "xserver",
    name: t.dnsGuides.xserver.name,
    servers: ["xserver.jp"],
    link: { href: "https://secure.xserver.ne.jp/xapanel/login/xserver/server/", label: t.dnsGuides.xserver.open },
    steps: (zone) => [t.dnsGuides.xserver.step1(zone), t.dnsGuides.xserver.step2, t.dnsGuides.xserver.step3],
    fields: {
      name: t.dnsGuides.xserver.nameField,
      mx: t.dnsGuides.xserver.valueField,
      txt: t.dnsGuides.xserver.valueField,
      cname: t.dnsGuides.xserver.valueField,
      priority: t.dnsGuides.xserver.priorityField
    }
  },
  {
    id: "vercel",
    name: "Vercel",
    servers: ["vercel-dns.com"],
    link: { href: "https://vercel.com/dashboard/domains", label: t.dnsGuides.vercel.open },
    steps: (zone) => [t.dnsGuides.vercel.step1(zone), t.dnsGuides.vercel.step2, t.dnsGuides.vercel.step3],
    fields: { name: "Name", mx: "Value", txt: "Value", cname: "Value", priority: "Priority" }
  },
  {
    id: "route53",
    name: "AWS Route 53",
    servers: [],
    link: { href: "https://console.aws.amazon.com/route53/v2/hostedzones", label: t.dnsGuides.route53.open },
    steps: (zone) => [t.dnsGuides.route53.step1(zone), t.dnsGuides.route53.step2, t.dnsGuides.route53.step3],
    fields: { name: "Record name", mx: "Value", txt: "Value", cname: "Value", priority: "" },
    hasPriorityInValue: true,
    hasQuotedText: true
  },
  {
    id: "godaddy",
    name: "GoDaddy",
    servers: ["domaincontrol.com"],
    link: { href: "https://dcc.godaddy.com/control/portfolio", label: t.dnsGuides.godaddy.open },
    steps: (zone) => [t.dnsGuides.godaddy.step1(zone), t.dnsGuides.godaddy.step2, t.dnsGuides.godaddy.step3],
    fields: { name: "Name", mx: "Value", txt: "Value", cname: "Value", priority: "Priority" }
  },
  {
    id: "namecheap",
    name: "Namecheap",
    servers: ["registrar-servers.com"],
    link: { href: "https://ap.www.namecheap.com/domains/list/", label: t.dnsGuides.namecheap.open },
    steps: (zone) => [t.dnsGuides.namecheap.step1(zone), t.dnsGuides.namecheap.step2, t.dnsGuides.namecheap.step3],
    fields: { name: "Host", mx: "Value", txt: "Value", cname: "Value", priority: t.dnsGuides.namecheap.priorityField }
  },
  other
];

export function guideFor(server: string | undefined) {
  if (!server) return other;
  // Route 53 name servers have varying endings, such as ns-1.awsdns-01.co.uk
  if (/\.awsdns-\d+\./.test(server)) return dnsGuides.find(({ id }) => id === "route53")!;
  return (
    dnsGuides.find(({ servers }) => servers.some((name) => server === name || server.endsWith(`.${name}`))) ?? other
  );
}

/** Resend returns names relative to the registrable domain (send.inbox for inbox.example.com). Fills in the missing part */
function fullName(domain: string, records: DnsRecord[], name: string) {
  const labels = domain.split(".");
  const isPrefix = (prefix: string) =>
    records.every((item) => item.name === prefix || item.name.endsWith(`.${prefix}`));
  let depth = labels.length - 2;
  while (depth > 0 && !isPrefix(labels.slice(0, depth).join("."))) depth -= 1;
  const base = labels.slice(depth).join(".");
  return name === "@" ? base : `${name}.${base}`;
}

export function zoneFile(domain: string, records: DnsRecord[]) {
  // A single TXT string holds up to 255 characters, so split long values
  const quoted = (value: string) =>
    (value.match(/.{1,255}/g) ?? []).map((part) => `"${part.replace(/["\\]/g, "\\$&")}"`).join(" ");
  const lines = records
    .filter(({ status }) => status !== "verified")
    .map(({ type, name, value, priority }) => {
      const host = `${value.replace(/\.$/, "")}.`;
      const content = type === "TXT" ? quoted(value) : type === "MX" ? `${priority ?? 10} ${host}` : host;
      return `${fullName(domain, records, name)}.\t1\tIN\t${type}\t${content}`;
    });
  return `${lines.join("\n")}\n`;
}

export function fieldsOf(guide: DnsGuide, record: DnsRecord): Array<[label: string, value: string]> {
  const { fields } = guide;
  let value = record.value;
  if (record.type === "MX" && guide.hasPriorityInValue) value = `${record.priority} ${value}`;
  if (record.type === "TXT" && guide.hasQuotedText) value = `"${value}"`;
  return [
    [guide.fields.name, record.name],
    [record.type === "MX" ? fields.mx : record.type === "TXT" ? fields.txt : fields.cname, value],
    ...(record.priority !== null && !guide.hasPriorityInValue
      ? [[guide.fields.priority, String(record.priority)] as [string, string]]
      : [])
  ];
}
