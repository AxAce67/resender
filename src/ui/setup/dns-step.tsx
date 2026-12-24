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
import { joinList } from "../../lib/format";
import { t } from "../../lib/i18n";

const recordNotes: Record<DnsRecord["status"], string> = {
  verified: t.dnsStep.verified,
  pending: t.dnsStep.pending,
  failed: t.dnsStep.failed,
  new: t.dnsStep.notStarted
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
            {t.dnsStep.proxyNote}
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
    <ul aria-label={t.dnsStep.records} className="divide-y divide-line overflow-hidden rounded-xl border border-line">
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
    <span className="sr-only">{t.common.newTab}</span>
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
    <StepBody title={t.dnsStep.title} lead={t.dnsStep.lead(domain.name, left.length)}>
      {domain.otherServers.length > 0 && (
        <div className="mb-6 flex gap-3 rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm leading-6">
          <TriangleAlert size={19} aria-hidden className="mt-0.5 shrink-0 text-danger" />
          <p className="wrap-anywhere">
            {t.dnsStep.conflict(domain.name, joinList(domain.otherServers.slice(0, 2)))}
            <strong>{t.common.mayStopMail}</strong>
          </p>
        </div>
      )}
      {isChoosing && (
        <div className="mb-7">
          <label className="mb-1.5 block text-sm font-medium" htmlFor="dns-service">
            {t.dnsStep.service}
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
            <NumberedStep number={1} title={t.dnsStep.saveFile}>
              <a href={file} download={`${domain.name}-dns.txt`} className="btn">
                <Download size={16} aria-hidden />
                {t.dnsStep.download}
              </a>
            </NumberedStep>
            <NumberedStep number={2} title={t.dnsStep.importFile(guide.name)}>
              <p className="mb-2.5 leading-6 text-muted">{t.dnsStep.importNote(zone)}</p>
              {guide.link && <OpenService link={guide.link} />}
            </NumberedStep>
          </>
        ) : (
          <>
            <NumberedStep number={1} title={t.dnsStep.openDns}>
              <StepList steps={guide.steps(zone)} />
              {guide.link && (
                <div className="mt-3">
                  <OpenService link={guide.link} />
                </div>
              )}
            </NumberedStep>
            <NumberedStep number={2} title={t.dnsStep.addRecords}>
              <Records key={guide.id} records={domain.records} guide={guide} opensFirst />
              {guide.id === "other" && (
                <p className="mt-2 text-xs leading-5 text-muted">{t.dnsStep.fullNameNote(zone)}</p>
              )}
            </NumberedStep>
          </>
        )}
        <NumberedStep number={3} title={t.dnsStep.check}>
          <button disabled={isVerifying} onClick={onVerify} className="btn btn-primary">
            {isVerifying ? t.common.checking : t.dnsStep.added}
          </button>
          {error && <p className="alert mt-3 text-danger">{toErrorMessage(error)}</p>}
        </NumberedStep>
      </ol>
      <div className="mt-9 space-y-3 border-t border-line pt-5">
        {guide.canImport && (
          <details>
            <summary className="cursor-pointer text-sm text-muted hover:text-ink">{t.dnsStep.manual}</summary>
            <div className="mt-3 mb-5 space-y-4">
              <StepList steps={guide.steps(zone)} />
              <Records records={domain.records} guide={guide} />
            </div>
          </details>
        )}
        {!isChoosing && (
          <button onClick={() => setIsChoosing(true)} className={quietButton}>
            {t.dnsStep.otherService(guide.name)}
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
    <StepBody title={t.dnsStep.waitingTitle} lead={t.dnsStep.waitingLead}>
      <div role="status" className="flex items-center gap-2.5 text-sm font-medium">
        <LoaderCircle size={17} aria-hidden className="shrink-0 motion-safe:animate-spin" />
        {t.dnsStep.progress(done, total)}
      </div>
      <div aria-hidden className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-ink" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      {error && <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>}
      <div className="mt-7 flex flex-wrap gap-2">
        <button onClick={onNext} className="btn btn-primary">
          {t.dnsStep.setSender}
        </button>
        <button disabled={isVerifying} onClick={onVerify} className="btn">
          {isVerifying ? t.common.checking : t.dnsStep.checkNow}
        </button>
      </div>
      <div className="mt-9 space-y-3 border-t border-line pt-5">
        <details>
          <summary className="cursor-pointer text-sm text-muted hover:text-ink">{t.dnsStep.status}</summary>
          <div className="mt-3 mb-5">
            <Records records={domain.records} guide={guide} />
          </div>
        </details>
        <button onClick={onShowGuide} className={quietButton}>
          {t.dnsStep.backToSteps}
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
      title={t.dnsStep.failedTitle(failed.length)}
      lead={t.dnsStep.failedLead(guide.id === "other" ? "DNS" : guide.name)}
    >
      <Records records={failed} guide={guide} opensFirst />
      {error && <p className="alert mt-4 text-danger">{toErrorMessage(error)}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button disabled={isVerifying} onClick={onVerify} className="btn btn-primary">
          {isVerifying ? t.common.checking : t.dnsStep.checkAgain}
        </button>
        {guide.link && <OpenService link={guide.link} />}
      </div>
      <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-line pt-5">
        <button onClick={onShowGuide} className={quietButton}>
          {t.dnsStep.backToSteps}
        </button>
        <button onClick={onNext} className={quietButton}>
          {t.dnsStep.setSenderFirst}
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
      <StepBody title={t.dnsStep.doneTitle} lead={t.dnsStep.doneLead(domain.name)}>
        <button onClick={onNext} className="btn btn-primary px-6">
          {t.common.next}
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

  if (isLoading) return <p className="mt-9 text-sm text-muted">{t.common.checkingResend}</p>;
  const domain = status?.key === "ok" ? status.domains[0] : undefined;
  if (error || !status || status.key !== "ok" || !domain) {
    return (
      <StepBody title={t.dnsStep.statusFailed}>
        <p className="alert text-danger">{error ? toErrorMessage(error) : t.dnsStep.statusFailedLead}</p>
        <Link to="/settings/connection" className="btn mt-5">
          {t.dnsStep.openConnection}
        </Link>
      </StepBody>
    );
  }
  if (!status.webhook || !domain.receiving) {
    return (
      <StepBody title={t.dnsStep.enableTitle(name)} lead={t.dnsStep.enableLead}>
        {receive.error && <p className="alert mb-5 text-danger">{toErrorMessage(receive.error)}</p>}
        <button disabled={receive.isPending} onClick={() => receive.mutate()} className="btn btn-primary">
          {receive.isPending ? t.common.settingUp : t.dnsStep.enable}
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
