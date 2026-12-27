import { useMutation } from "@tanstack/react-query";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";

export function LogOut() {
  const { signOut } = useAuth();
  const leave = useMutation({ mutationFn: signOut });
  return (
    <button onClick={() => leave.mutate()} disabled={leave.isPending}>
      <span className="underline underline-offset-4">{t.common.logOut}</span>
    </button>
  );
}
