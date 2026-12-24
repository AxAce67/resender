import type { DnsRecord } from "./connection";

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
  name: "そのほか",
  servers: [],
  steps: (zone) => [
    `${zone} を買ったサイトなど、DNSを管理しているサービスにログインします。`,
    "「DNS」「DNSレコード」「ネームサーバー」などの名前の画面を開きます。",
    "下のレコードを1件ずつ追加し、保存します。TTLは最初の値のままで構いません。"
  ],
  fields: { name: "名前", mx: "値", txt: "値", cname: "値", priority: "優先度" }
};

export const dnsGuides: DnsGuide[] = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    servers: ["ns.cloudflare.com"],
    link: { href: "https://dash.cloudflare.com/?to=/:account/:zone/dns/records", label: "CloudflareのDNSを開く" },
    steps: (zone) => [
      `CloudflareのDNSを開き、${zone} を選びます。`,
      "「レコードを追加（Add record）」を押し、Typeを下のレコードの種類（MX、TXT、CNAME）に合わせます。",
      "下の内容を1件ずつ入れて保存します。TTLは「Auto」のままで構いません。CNAMEだけは、プロキシを「DNSのみ（DNS only）」にします。"
    ],
    fields: { name: "Name", mx: "Mail server", txt: "Content", cname: "Target", priority: "Priority" },
    canImport: true
  },
  {
    id: "onamae",
    name: "お名前.com",
    servers: ["dnsv.jp", "onamae.com"],
    link: { href: "https://www.onamae.com/navi/login/", label: "お名前.com Naviを開く" },
    steps: (zone) => [
      "「ネームサーバー/DNS」の「ドメインDNS設定」を開きます。",
      `${zone} を選び、「DNSレコード設定」の「レコード追加」を開きます。`,
      "TYPEを下のレコードの種類（MX、TXT、CNAME）に合わせ、下の内容を1件ずつ入れて「追加」を押します。",
      "すべて追加したら、確認の画面で「設定する」を押します。"
    ],
    fields: { name: "ホスト名", mx: "VALUE", txt: "VALUE", cname: "VALUE", priority: "優先" }
  },
  {
    id: "muumuu",
    name: "ムームードメイン",
    servers: ["muumuu-domain.com"],
    link: { href: "https://muumuu-domain.com/", label: "ムームードメインを開く" },
    steps: (zone) => [
      "「ドメイン管理」の「ドメイン操作」から「ムームーDNS」を開きます。",
      `${zone} の「変更」を押し、「カスタム設定」を開きます。`,
      "種別を下のレコードの種類（MX、TXT、CNAME）に合わせ、下の内容を1件ずつ入れます。",
      "最後に「セットアップ情報変更」を押します。"
    ],
    fields: { name: "サブドメイン", mx: "内容", txt: "内容", cname: "内容", priority: "優先度" }
  },
  {
    id: "xserver",
    name: "エックスサーバー",
    servers: ["xserver.jp"],
    link: { href: "https://secure.xserver.ne.jp/xapanel/login/xserver/server/", label: "サーバーパネルを開く" },
    steps: (zone) => [
      `サーバーパネルの「DNSレコード設定」を開き、${zone} を選びます。`,
      "「DNSレコード設定を追加」を押し、種別を下のレコードの種類（MX、TXT、CNAME）に合わせます。",
      "下の内容を1件ずつ入れて追加します。TTLは変えなくて構いません。"
    ],
    fields: { name: "ホスト名", mx: "内容", txt: "内容", cname: "内容", priority: "優先度" }
  },
  {
    id: "vercel",
    name: "Vercel",
    servers: ["vercel-dns.com"],
    link: { href: "https://vercel.com/dashboard/domains", label: "VercelのDomainsを開く" },
    steps: (zone) => [
      `「Domains」で ${zone} を開きます。`,
      "DNSレコードの追加欄で、Typeを下のレコードの種類（MX、TXT、CNAME）に合わせます。",
      "下の内容を1件ずつ入れて「Add」を押します。"
    ],
    fields: { name: "Name", mx: "Value", txt: "Value", cname: "Value", priority: "Priority" }
  },
  {
    id: "route53",
    name: "AWS Route 53",
    servers: [],
    link: { href: "https://console.aws.amazon.com/route53/v2/hostedzones", label: "Route 53を開く" },
    steps: (zone) => [
      `ホストゾーンの一覧で ${zone} を開き、「Create record」を押します。`,
      "Record typeを下のレコードの種類（MX、TXT、CNAME）に合わせます。",
      "下の内容を1件ずつ入れて保存します。MXのValueは、先頭に優先度の数字が付きます。"
    ],
    fields: { name: "Record name", mx: "Value", txt: "Value", cname: "Value", priority: "" },
    hasPriorityInValue: true,
    hasQuotedText: true
  },
  {
    id: "godaddy",
    name: "GoDaddy",
    servers: ["domaincontrol.com"],
    link: { href: "https://dcc.godaddy.com/control/portfolio", label: "GoDaddyを開く" },
    steps: (zone) => [
      `「DNS」から ${zone} を選び、DNSの管理画面を開きます。`,
      "「Add New Record」を押し、Typeを下のレコードの種類（MX、TXT、CNAME）に合わせます。",
      "下の内容を1件ずつ入れて「Save」を押します。"
    ],
    fields: { name: "Name", mx: "Value", txt: "Value", cname: "Value", priority: "Priority" }
  },
  {
    id: "namecheap",
    name: "Namecheap",
    servers: ["registrar-servers.com"],
    link: { href: "https://ap.www.namecheap.com/domains/list/", label: "Namecheapを開く" },
    steps: (zone) => [
      `${zone} の「Manage」を押し、「Advanced DNS」を開きます。`,
      "MXは「Mail Settings」を「Custom MX」に変えて追加します。Gmailなどで受信中のドメインでは、今のメールが届かなくなるので変えないでください。",
      "TXTとCNAMEは「Host Records」に追加します。MXの優先度は、Valueの右の欄に入れます。"
    ],
    fields: { name: "Host", mx: "Value", txt: "Value", cname: "Value", priority: "優先度" }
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
