import { useQuery } from "@tanstack/react-query";
import { t } from "./i18n";

/** Whether this server has a status page. It needs a Kener server that watches it */
export const hasStatusPage = import.meta.env.VITE_STATUS_PAGE === "true";

type Day = { ts: number; countOfUp: number; countOfDown: number; countOfDegraded: number; countOfMaintenance: number };
type Monitor = { name: string; currentStatus: string; uptime: string; uptimeData: Day[] };

/** The share of failed checks on a day, or null without any check */
export function failedShare({ countOfUp, countOfDown, countOfDegraded, countOfMaintenance }: Day) {
  const all = countOfUp + countOfDown + countOfDegraded + countOfMaintenance;
  return all ? countOfDown / all : null;
}

export function useStatus() {
  return useQuery({
    queryKey: ["status"],
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async () => {
      const response = await fetch("/status.json", { signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error(t.status.unavailable);
      const { data } = (await response.json()) as { data: Record<string, Monitor> };
      const monitors = Object.entries(data).map(([tag, monitor]) => ({ tag, ...monitor }));
      if (!monitors.length) throw new Error(t.status.unavailable);
      return monitors;
    }
  });
}
