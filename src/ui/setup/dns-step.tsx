import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, CircleAlert, Download, ExternalLink, LoaderCircle, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { toErrorMessage } from "../../lib/appwrite";
import { useAuth } from "../../lib/auth-context";
import {
  enableReceiving,
  isDomainReady,
  useDomainStatus,
  verifyReceiving,
  type ConnectionStatus,
  type DnsRecord,
  type DomainStatus
} from "../../lib/connection";
import { dnsGuides, fieldsOf, guideFor, zoneFile, type DnsGuide } from "../../lib/dns-guides";
import { CopyValue, NumberedStep } from "../components/connection-parts";
import { StepBody } from "./step-body";

const recordNotes: Record<DnsRecord["status"], string> = {
  verified: "確認できました",
  pending: "確認中",
  failed: "見つかりません",
  new: "未確認"
};

function RecordRow({
  record,
  guide,
  group,
  isOpen
}: {
  record: DnsRecord;
  guide: DnsGuide;
  group: string;
  isOpen: boolean;
}) {
  const isDone = record.status === "verified";
  const state = (
    <span
      className={`ml-auto flex shrink-0 items-center gap-1.5 text-xs ${
        isDone ? "" : record.status === "failed" ? "font-semibold text-danger" : "text-muted"
      }`}
    >
      {isDone && <Check size={15} strokeWidth={3} aria-hidden />}
      {record.status === "pending" && <LoaderCircle size={14} aria-hidden className="motion-safe:animate-spin" />}
      {record.status === "failed" && <CircleAlert size={15} aria-hidden />}
      {recordNotes[record.status]}
    </span>
  );
  const title = (
    <>
      <strong className="w-13 shrink-0">{record.type}</strong>
      <span className="min-w-0 truncate font-mono text-xs text-muted">{record.name}</span>
      {state}
    </>
  );
  if (isDone) return <li className="flex items-center gap-2.5 border-line py-2 pr-4 pl-10 text-sm">{title}</li>;
  return (
    <li className="border-line">
      <details name={group} open={isOpen} className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 px-4 py-3 text-sm hover:bg-hover [&::-webkit-details-marker]:hidden">
          <ChevronRight size={16} aria-hidden className="-mr-0.5 shrink-0 text-muted group-open:rotate-90" />
          {title}
        </summary>
        <dl className="divide-y divide-line border-t border-line bg-canvas">
          {fieldsOf(guide, record).map(([label, value]) => (
            <CopyValue key={label} label={label} value={value} />
          ))}
        </dl>
        {guide.id === "cloudflare" && record.type === "CNAME" && (
          <p className="border-t border-line bg-canvas px-4 py-2.5 text-xs leading-5 text-muted">
            プロキシは「DNSのみ（DNS only）」にします。雲の印がオレンジだと、確認できません。
          </p>
        )}
      </details>
    </li>
  );
}

function Records({
  records,
  guide,
  opensFirst = false
}: {
  records: DnsRecord[];
  guide: DnsGuide;
  opensFirst?: boolean;
}) {
  const group = useId();
  return (
    <ul aria-label="登録するレコード" className="divide-y divide-line overflow-hidden rounded-xl border border-line">
      {records.map((record, index) => (
        <RecordRow
          key={`${record.type} ${record.name} ${record.value}`}
          record={record}
          guide={guide}
          group={group}
          isOpen={opensFirst && index === 0}
        />
      ))}
    </ul>
  );
}

const StepList = ({ steps }: { steps: string[] }) => (
  <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-6 wrap-anywhere text-muted">
    {steps.map((text) => (
      <li key={text}>{text}</li>
    ))}
  </ol>
);

const OpenService = ({ link }: { link: NonNullable<DnsGuide["link"]> }) => (
  <a href={link.href} target="_blank" rel="noreferrer" className="btn">
    {link.label}
    <ExternalLink size={15} aria-hidden />
    <span className="sr-only">（新しいタブで開く）</span>
  </a>
);

const quietButton = "text-sm text-muted underline underline-offset-4 hover:text-ink";

type VerifyProps = { onVerify: () => void; isVerifying: boolean; error: Error | null };

function RegisterView({
  domain,
  guide,
  onSelect,
  onVerify,
  isVerifying,
  error
}: VerifyProps & { domain: DomainStatus; guide: DnsGuide; onSelect: (id: string) => void }) {
  const [isChoosing, setIsChoosing] = useState(guide.id === "other");
  const zone = domain.dns?.zone ?? domain.name;
  const left = domain.records.filter(({ status }) => status !== "verified");
  const file = `data:text/plain;charset=utf-8,${encodeURIComponent(zoneFile(domain.name, domain.records))}`;
  return (
    <StepBody
      title="DNSを登録する"
      lead={`${domain.name} でメールを使えるように、レコードを${left.length}件登録します。`}
    >
      {domain.otherServers.length > 0 && (
        <div className="mb-6 flex gap-3 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-6">
          <TriangleAlert size={19} aria-hidden className="mt-0.5 shrink-0 text-danger" />
          <p className="wrap-anywhere">
            {domain.name} は、今 {domain.otherServers.slice(0, 2).join("、")} で受信しています。受信用のMXを登録すると、
            <strong>今のメールが届かなくなるおそれがあります。</strong>
          </p>
        </div>
      )}
      {isChoosing && (
        <div className="mb-7">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="dns-service">
            DNSを管理しているサービス
          </label>
          <select
            id="dns-service"
            value={guide.id}
            onChange={(event) => onSelect(event.target.value)}
            className="field"
          >
            {dnsGuides.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      <ol className="space-y-7">
        {guide.canImport ? (
          <>
            <NumberedStep number={1} title="レコードの入ったファイルを保存する">
              <a href={file} download={`${domain.name}-dns.txt`} className="btn">
                <Download size={16} aria-hidden />
                ファイルをダウンロード
              </a>
            </NumberedStep>
            <NumberedStep number={2} title={`${guide.name}の「インポート」で、そのファイルを選ぶ`}>
              <p className="mb-2.5 leading-6 text-muted">
                {zone} を選び、プロキシのチェックがあれば外してください。今あるレコードは消えません。
              </p>
              {guide.link && <OpenService link={guide.link} />}
            </NumberedStep>
          </>
        ) : (
          <>
            <NumberedStep number={1} title="DNSの画面を開く">
              <StepList steps={guide.steps(zone)} />
              {guide.link && (
                <div className="mt-3">
                  <OpenService link={guide.link} />
                </div>
              )}
            </NumberedStep>
            <NumberedStep number={2} title="次の内容を登録する">
              <Records key={guide.id} records={domain.records} guide={guide} opensFirst />
              {guide.id === "other" && (
                <p className="mt-2 text-xs leading-5 text-muted">
                  名前に {zone} まで必要なサービスでは、後ろに「.{zone}」を付けてください。
                </p>
              )}
            </NumberedStep>
          </>
        )}
        <NumberedStep number={3} title="登録できたか確かめる">
          <button disabled={isVerifying} onClick={onVerify} className="btn btn-primary">
            {isVerifying ? "確認中..." : "登録したので確認する"}
          </button>
          {error && <p className="alert mt-3 text-danger">{toErrorMessage(error)}</p>}
        </NumberedStep>
      </ol>
      <div className="mt-9 space-y-3 border-t border-line pt-5">
        {guide.canImport && (
          <details>
            <summary className="cursor-pointer text-sm text-muted hover:text-ink">手動で登録する</summary>
            <div className="mt-3 mb-5 space-y-4">
              <StepList steps={guide.steps(zone)} />
              <Records records={domain.records} guide={guide} />
            </div>
          </details>
        )}
        {!isChoosing && (
          <button onClick={() => setIsChoosing(true)} className={quietButton}>
            {guide.name}以外で登録する
          </button>
        )}
      </div>
    </StepBody>
  );
}

function WaitingView({
  domain,
  guide,
  onNext,
  onShowGuide,
  onVerify,
  isVerifying,
  error
}: VerifyProps & { domain: DomainStatus; guide: DnsGuide; onNext: () => void; onShowGuide: () => void }) {
  const total = domain.records.length;
  const done = domain.records.filter(({ status }) => status === "verified").length;
  return (
    <StepBody
      title="DNSを確認しています"
      lead="数分で終わることが多く、長いと数時間かかります。この画面を閉じても確認は続きます。"
    >
      <div role="status" className="flex items-center gap-2.5 text-sm font-medium">
        <LoaderCircle size={17} aria-hidden className="shrink-0 motion-safe:animate-spin" />
        {total}件中 {done}件 が終わりました
      </div>
      <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-ink" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      {error && <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>}
      <div className="mt-7 flex flex-wrap gap-2">
        <button onClick={onNext} className="btn btn-primary">
          待つ間に差出人を決める
        </button>
        <button disabled={isVerifying} onClick={onVerify} className="btn">
          {isVerifying ? "確認中..." : "今すぐ確認する"}
        </button>
      </div>
      <div className="mt-9 space-y-3 border-t border-line pt-5">
        <details>
          <summary className="cursor-pointer text-sm text-muted hover:text-ink">レコードごとの状態</summary>
          <div className="mt-3 mb-5">
            <Records records={domain.records} guide={guide} />
          </div>
        </details>
        <button onClick={onShowGuide} className={quietButton}>
          登録の手順に戻る
        </button>
      </div>
    </StepBody>
  );
}

function FailedView({
  domain,
  guide,
  onNext,
  onShowGuide,
  onVerify,
  isVerifying,
  error
}: VerifyProps & { domain: DomainStatus; guide: DnsGuide; onNext: () => void; onShowGuide: () => void }) {
  const failed = domain.records.filter(({ status }) => status === "failed");
  return (
    <StepBody
      title={`${failed.length}件のレコードが見つかりません`}
      lead={`${guide.id === "other" ? "DNS" : guide.name}に登録した内容が、次と同じか見直してください。登録した直後なら、少し待ってから確認すると見つかることもあります。`}
    >
      <Records records={failed} guide={guide} opensFirst />
      {error && <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button disabled={isVerifying} onClick={onVerify} className="btn btn-primary">
          {isVerifying ? "確認中..." : "もう一度確認する"}
        </button>
        {guide.link && <OpenService link={guide.link} />}
      </div>
      <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-line pt-5">
        <button onClick={onShowGuide} className={quietButton}>
          登録の手順に戻る
        </button>
        <button onClick={onNext} className={quietButton}>
          先に差出人を決める
        </button>
      </div>
    </StepBody>
  );
}

function DnsRecords({
  domain,
  hasAsked,
  onAsked,
  onStatus,
  onNext
}: {
  domain: DomainStatus;
  hasAsked: boolean;
  onAsked: () => void;
  onStatus: (status: ConnectionStatus) => void;
  onNext: () => void;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [isGuideShown, setIsGuideShown] = useState(false);
  const guide = dnsGuides.find(({ id }) => id === chosen) ?? guideFor(domain.dns?.server);
  const verify = useMutation({
    mutationFn: () => verifyReceiving(domain.name),
    onSuccess: (status) => {
      onStatus(status);
      onAsked();
      setIsGuideShown(false);
    }
  });
  if (isDomainReady(domain)) {
    return (
      <StepBody title="DNSの設定が終わりました" lead={`${domain.name} で、メールの送信と受信ができます。`}>
        <button onClick={onNext} className="btn btn-primary px-6">
          次へ
        </button>
      </StepBody>
    );
  }
  const has = (status: DnsRecord["status"]) => domain.records.some((record) => record.status === status);
  const shared = {
    domain,
    guide,
    onVerify: () => verify.mutate(),
    isVerifying: verify.isPending,
    error: verify.error
  };
  const onShowGuide = () => setIsGuideShown(true);
  if (!isGuideShown && has("failed")) return <FailedView {...shared} onNext={onNext} onShowGuide={onShowGuide} />;
  if (!isGuideShown && (has("pending") || hasAsked)) {
    return <WaitingView {...shared} onNext={onNext} onShowGuide={onShowGuide} />;
  }
  return <RegisterView {...shared} onSelect={setChosen} />;
}

export function DnsStep({ name, onNext }: { name: string; onNext: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [hasAsked, setHasAsked] = useState(false);
  const { data: status, error, isLoading } = useDomainStatus(name, hasAsked);
  const onStatus = (next: ConnectionStatus) => {
    queryClient.setQueryData(["connection", user?.id, name], next);
    void queryClient.invalidateQueries({ queryKey: ["connection", user?.id], exact: true });
    void queryClient.invalidateQueries({ queryKey: ["resend-config"] });
  };
  const receive = useMutation({ mutationFn: () => enableReceiving(name), onSuccess: onStatus });

  if (isLoading) return <p className="mt-9 text-sm text-muted">Resendの状態を確かめています...</p>;
  const domain = status?.key === "ok" ? status.domains[0] : undefined;
  if (error || !status || status.key !== "ok" || !domain) {
    return (
      <StepBody title="状態を確かめられませんでした">
        <p className="alert text-danger">
          {error ? toErrorMessage(error) : "APIキーと、追加したドメインを確認してください。"}
        </p>
        <Link to="/settings/connection" className="btn mt-5">
          Resendとの接続を開く
        </Link>
      </StepBody>
    );
  }
  if (!status.webhook || !domain.receiving) {
    return (
      <StepBody
        title={`${name} の受信を有効にする`}
        lead="Resendにこのドメインと通知先を登録し、受信をオンにします。DNSを変えるまでは、今届いているメールに影響しません。"
      >
        {receive.error && <p className="alert mb-5 text-danger">{toErrorMessage(receive.error)}</p>}
        <button disabled={receive.isPending} onClick={() => receive.mutate()} className="btn btn-primary">
          {receive.isPending ? "設定中..." : "受信を有効にする"}
        </button>
      </StepBody>
    );
  }
  return (
    <DnsRecords
      domain={domain}
      hasAsked={hasAsked}
      onAsked={() => setHasAsked(true)}
      onStatus={onStatus}
      onNext={onNext}
    />
  );
}
