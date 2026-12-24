import { useQuery } from "@tanstack/react-query";
import { callApi } from "./appwrite";
import { useAuth } from "./auth-context";
import type { ResendConfig } from "./mail";

export type DomainStatus = {
  name: string;
  state: "ready" | "unverified" | "missing";
  receiving: boolean;
  mx: { name: string; value: string; priority: number; isVerified: boolean } | null;
  otherServers: string[];
  records: DnsRecord[];
  dns?: { zone: string; server: string } | null;
};

export type DnsRecord = {
  purpose: "send" | "receive";
  type: string;
  name: string;
  value: string;
  priority: number | null;
  status: "verified" | "pending" | "failed" | "new";
};

export type SetupResult =
  | { conflict: { domain: string; servers: string[]; suggestion: string }; refusal?: undefined }
  | { conflict?: undefined; refusal: { reason: "limit" | "registered"; domain: string } }
  | { conflict?: undefined; refusal?: undefined; config: ResendConfig; mailboxId: string; isNewDomain: boolean };

export type ConnectionStatus =
  | { key: "missing" | "restricted" | "invalid" | "unreachable" }
  | {
      key: "ok";
      webhook: boolean;
      deliveries: boolean;
      domains: DomainStatus[];
    };

export type DomainChoices = { restricted: boolean; domains: Array<{ name: string; isReady: boolean }> };

export function useConnection(isNeeded = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["connection", user?.id],
    enabled: Boolean(user) && isNeeded,
    queryFn: () => callApi<ConnectionStatus>("GET", "/connect/status")
  });
}

export function useDomainStatus(domain: string, isWatched = false) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["connection", user?.id, domain],
    enabled: Boolean(user && domain),
    queryFn: () => callApi<ConnectionStatus>("POST", "/connect/status", { domain }),
    refetchInterval: ({ state: { data } }) =>
      data?.key === "ok" &&
      data.domains[0] &&
      !isDomainReady(data.domains[0]) &&
      (isWatched || data.domains[0].records.some(({ status }) => status === "pending"))
        ? 15_000
        : false
  });
}

export const isDomainReady = (domain: DomainStatus) => domain.state === "ready" && isDomainReceiving(domain);
const isDomainReceiving = (domain: DomainStatus) => domain.receiving && Boolean(domain.mx?.isVerified);
export const unfinishedDomains = (status: ConnectionStatus | undefined) =>
  status?.key === "ok"
    ? status.domains.filter((domain) => !status.webhook || !isDomainReady(domain)).map(({ name }) => name)
    : [];
export const isReceiving = (status: ConnectionStatus) =>
  status.key === "ok" && status.webhook && status.domains.every(isDomainReady);

export function useDomainChoices(isNeeded: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["domain-choices", user?.id],
    enabled: Boolean(user) && isNeeded,
    queryFn: () => callApi<DomainChoices>("POST", "/connect/domains", {})
  });
}

export const saveKey = (apiKey: string) => callApi<ResendConfig>("PUT", "/connect/key", { apiKey });
export const setupMailbox = (values: { address: string; takesRest: boolean; confirmed: boolean; replaces?: string }) =>
  callApi<SetupResult>("POST", "/mailboxes/setup", values);
export const enableReceiving = (domain: string) => callApi<ConnectionStatus>("POST", "/connect/receiving", { domain });
export const verifyReceiving = (domain: string) => callApi<ConnectionStatus>("POST", "/connect/verify", { domain });
export const removeDomain = (domain: string) => callApi<ResendConfig>("POST", "/connect/remove", { domain });
export const saveWebhookSecret = (webhookSecret: string) => callApi<ResendConfig>("PUT", "/config", { webhookSecret });
