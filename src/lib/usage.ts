import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth-context";
import { getUsage } from "./mail";

export function useUsage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["usage", user?.id],
    enabled: Boolean(user),
    queryFn: getUsage,
    staleTime: 5 * 60_000
  });
  const ratio = query.data ? query.data.used / query.data.limit : 0;
  return { ...query, ratio, isFull: ratio >= 1, isNearlyFull: ratio >= 0.9 };
}
