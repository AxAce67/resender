import { useState } from "react";
import type { Query } from "@tanstack/react-query";

const PAGE = 200;

/** How many emails to load for the list identified by "key". Another list starts from the first page */
export function usePaging(key: string) {
  const [paging, setPaging] = useState({ key, limit: PAGE });
  const limit = paging.key === key ? paging.limit : PAGE;
  return { limit, showMore: () => setPaging({ key, limit: limit + PAGE }) };
}

/** Keeps the emails on screen while more of the same list load. The limit is the last part of the query key */
export const keepSameList =
  (queryKey: unknown[]) =>
  <T, Q extends Pick<Query, "queryKey">>(previous: T | undefined, query: Q | undefined) =>
    JSON.stringify(query?.queryKey.slice(0, -1)) === JSON.stringify(queryKey.slice(0, -1)) ? previous : undefined;
