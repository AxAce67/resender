import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./auth-context";
import { getConfig } from "./mail";

export function useResendConfig() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["resend-config", user?.id],
    enabled: Boolean(user),
    queryFn: getConfig,
    staleTime: 5 * 60_000
  });

  const canSend = Boolean(query.data?.hasApiKey && query.data.mailboxes.length);
  return {
    config: query.data,
    canSend,
    canReceive: canSend && Boolean(query.data?.hasWebhookSecret),
    isLoading: query.isLoading,
    error: query.error
  };
}
