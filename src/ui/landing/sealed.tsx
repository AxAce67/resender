import { useEffect, useState } from "react";
import { sealEmail } from "../../../functions/src/parts";
import { createKeyPair } from "../../../functions/src/seal";
import { formatShortDateTime } from "../../lib/format";
import { t } from "../../lib/i18n";
import { Phrases } from "./phrases";

const text = t.landing.sealed;
const received = formatShortDateTime(new Date().toISOString());

let pair: ReturnType<typeof createKeyPair> | null = null;

/** What the app itself would store for this email, made with a key pair that is thrown away with the page */
async function seal(subject: string, body: string) {
  const { publicKey } = await (pair ??= createKeyPair());
  const row = await sealEmail({ id: "sample", publicKey }, "sample", "sample", { subject, text: body, html: "" });
  return { subject: row.sealed_head, body: row.sealed_words };
}

const label = "text-xs leading-6";
const input = "block w-full rounded-md bg-black/5 px-2.5 text-base sm:text-sm outline-offset-0 hover:bg-black/8";

export function Sealed() {
  const [subject, setSubject] = useState(text.subject);
  const [body, setBody] = useState(text.body);
  const [stored, setStored] = useState({ subject: "", body: "" });
  useEffect(() => {
    let isCurrent = true;
    seal(subject, body).then(
      (row) => isCurrent && setStored(row),
      () => undefined
    );
    return () => {
      isCurrent = false;
    };
  }, [subject, body]);

  return (
    <>
      <div className="grid gap-x-12 gap-y-3 md:grid-cols-2">
        <h2 className="text-2xl leading-[1.45] font-bold sm:text-[1.75rem]">
          <Phrases text={text.title} />
        </h2>
        <p className="text-[0.9375rem] leading-7 text-pretty text-white/75">{text.lead}</p>
      </div>
      <div className="mt-8 grid overflow-hidden rounded-xl text-sm leading-6 md:grid-cols-2">
        <div className="on-light bg-white px-5 py-5 text-ink sm:px-7 sm:py-6">
          <h3 className="font-bold">{text.yours}</h3>
          <dl className="mt-4 grid grid-cols-[4rem_minmax(0,1fr)] gap-y-3">
            <dt className={`${label} text-black/65`}>{text.from}</dt>
            <dd className="px-2.5">sato@example.com</dd>
            <dt className={`${label} text-black/65`}>{text.date}</dt>
            <dd className="px-2.5">{received}</dd>
            <dt className={`${label} pt-1 text-black/65`}>{text.subjectLabel}</dt>
            <dd>
              <input
                aria-label={text.subjectLabel}
                value={subject}
                maxLength={40}
                onChange={(event) => setSubject(event.target.value)}
                className={`${input} h-8 font-bold`}
              />
            </dd>
            <dt className={`${label} pt-1 text-black/65`}>{text.bodyLabel}</dt>
            <dd>
              <textarea
                aria-label={text.bodyLabel}
                value={body}
                maxLength={120}
                onChange={(event) => setBody(event.target.value)}
                className={`${input} h-32 resize-none sm:h-27 py-1.5`}
              />
            </dd>
          </dl>
        </div>
        <div className="bg-[#1a1a1a] px-5 py-5 sm:px-7 sm:py-6">
          <h3 className="font-bold">{text.server}</h3>
          <dl className="mt-4 grid grid-cols-[4rem_minmax(0,1fr)] gap-y-3">
            <dt className={`${label} text-white/70`}>{text.from}</dt>
            <dd>sato@example.com</dd>
            <dt className={`${label} text-white/70`}>{text.date}</dt>
            <dd>{received}</dd>
            <dt className={`${label} pt-1 text-white/70`}>{text.subjectLabel}</dt>
            <dd className="h-8 truncate pt-1 font-mono text-[0.8125rem] text-white/70">{stored.subject}</dd>
            <dt className={`${label} pt-1 text-white/70`}>{text.bodyLabel}</dt>
            <dd className="line-clamp-5 h-32 pt-1 font-mono sm:line-clamp-4 sm:h-27 text-[0.8125rem] break-all text-white/70">
              {stored.body}
            </dd>
          </dl>
        </div>
      </div>
      <p className="mt-4 max-w-3xl text-sm leading-7 text-pretty text-white/70">
        {text.tryIt}
        <span className="block">{text.limits}</span>
      </p>
    </>
  );
}
