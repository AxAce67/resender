import { useQuery } from "@tanstack/react-query";
import { t } from "./i18n";

/** Whether this server has a status page. It needs a Kener server that watches it */
export const hasStatusPage = import.meta.env.VITE_STATUS_PAGE === "true";

// From the least to the most serious
const SEVERITY = ["up", "maintenance", "unknown", "degraded", "down"] as const;
export type State = (typeof SEVERITY)[number];
export const SEGMENTS = ["up", "maintenance", "degraded", "down"] as const;

type Bar = {
  name: string;
  currentStatus?: string;
  uptime?: string;
  uptimeData: {
    ts: number;
    countOfUp: number;
    countOfDown: number;
    countOfDegraded: number;
    countOfMaintenance: number;
  }[];
};
/** Minutes in each state */
export type Day = { ts: number } & Record<(typeof SEGMENTS)[number], number>;

const toState = (status = ""): State => SEVERITY.find((state) => state === status.toLowerCase()) ?? "unknown";

function parse(data: Record<string, Bar>) {
  const monitors = Object.entries(data).map(([tag, { name, currentStatus, uptime, uptimeData }]) => {
    const days: Day[] = uptimeData.map((day) => ({
      ts: day.ts,
      up: day.countOfUp,
      maintenance: day.countOfMaintenance,
      degraded: day.countOfDegraded,
      down: day.countOfDown
    }));
    const hasRecords = days.some((day) => SEGMENTS.some((state) => day[state]));
    return { tag, name, state: toState(currentStatus), uptime: hasRecords ? Number(uptime) : null, days };
  });
  const overall = SEVERITY[Math.max(...monitors.map(({ state }) => SEVERITY.indexOf(state)))];
  return { overall, monitors };
}

export function useStatus() {
  return useQuery({
    queryKey: ["status"],
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async () => {
      const response = await fetch("/status.json", { signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error(t.status.unavailable);
      const { data } = (await response.json()) as { data: Record<string, Bar> };
      if (!Object.keys(data).length) throw new Error(t.status.unavailable);
      return parse(data);
    }
  });
}
