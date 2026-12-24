import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { account } from "./appwrite";
import { forgetFileAccess } from "./files";
import { forgetUnsavedDrafts } from "./drafts";
import { flushOutbox } from "./outbox";
import { turnPushOff } from "./push";

type AuthUser = { id: string; email: string; emailVerified: boolean };

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchUser(): Promise<AuthUser> {
  const user = await account.get();
  return { id: user.$id, email: user.email, emailVerified: user.emailVerification };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    fetchUser()
      .catch(() => null)
      .then((nextUser) => {
        if (!isMounted) return;
        setUser(nextUser);
        setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const refreshUser = useCallback(async () => {
    setUser(await fetchUser());
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await account.createEmailPasswordSession({ email, password });
      await refreshUser();
    },
    [refreshUser]
  );

  const signOut = useCallback(async () => {
    await flushOutbox();
    // Don't show the previous user's mail notifications in this browser
    await turnPushOff().catch(() => undefined);
    await account.deleteSession({ sessionId: "current" });
    queryClient.clear();
    forgetFileAccess();
    forgetUnsavedDrafts();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, signIn, signOut, refreshUser }),
    [user, isLoading, signIn, signOut, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
