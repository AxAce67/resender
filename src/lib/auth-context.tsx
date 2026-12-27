import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppwriteException } from "appwrite";
import { account, isAppwriteError } from "./appwrite";
import { forgetFileAccess } from "./files";
import { forgetUnsavedDrafts } from "./drafts";
import { forgetKeys, takePassword } from "./keys";
import { flushOutbox } from "./outbox";
import { turnPushOff } from "./push";
import { forgetTransfer } from "./transfer-state";

type AuthUser = { id: string; email: string; emailVerified: boolean; hasTwoStep: boolean };

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  /** The server can't be reached, so we don't know yet whether anyone is signed in */
  isOffline: boolean;
  /** The password was right, and the code of two-step login is still missing */
  needsCode: boolean;
  /** Returns false if a code is needed next */
  signIn: (email: string, password: string) => Promise<boolean>;
  cancelSignIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const NEEDS_CODE = "user_more_factors_required";

const isSignedOut = (error: unknown) =>
  error instanceof AppwriteException &&
  error.code >= 400 &&
  error.code < 500 &&
  error.code !== 408 &&
  error.code !== 429;

async function fetchUser(): Promise<AuthUser> {
  const user = await account.get();
  return { id: user.$id, email: user.email, emailVerified: user.emailVerification, hasTwoStep: Boolean(user.mfa) };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let timer = 0;
    async function load() {
      try {
        const nextUser = await fetchUser().catch((error: unknown) => {
          if (isAppwriteError(error, NEEDS_CODE)) setNeedsCode(true);
          if (isSignedOut(error)) return null;
          throw error;
        });
        if (!isMounted) return;
        setUser(nextUser);
        setIsLoading(false);
        setIsOffline(false);
      } catch {
        if (!isMounted) return;
        setIsOffline(true);
        timer = window.setTimeout(() => void load(), 3000);
      }
    }
    void load();
    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, []);

  const refreshUser = useCallback(async () => {
    setUser(await fetchUser());
    setNeedsCode(false);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await account.createEmailPasswordSession({ email, password: await takePassword(password, email) });
      try {
        await refreshUser();
      } catch (error) {
        if (!isAppwriteError(error, NEEDS_CODE)) throw error;
        setNeedsCode(true);
        return false;
      }
      return true;
    },
    [refreshUser]
  );

  const cancelSignIn = useCallback(async () => {
    await account.deleteSession({ sessionId: "current" });
    await forgetKeys();
    setNeedsCode(false);
  }, []);

  const signOut = useCallback(async () => {
    await flushOutbox();
    forgetTransfer();
    // Don't show the previous user's mail notifications in this browser
    await turnPushOff().catch(() => undefined);
    await account.deleteSession({ sessionId: "current" });
    queryClient.clear();
    forgetFileAccess();
    forgetUnsavedDrafts();
    await forgetKeys();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, isOffline, needsCode, signIn, cancelSignIn, signOut, refreshUser }),
    [user, isLoading, isOffline, needsCode, signIn, cancelSignIn, signOut, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
