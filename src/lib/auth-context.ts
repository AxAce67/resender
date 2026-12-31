import { createContext, useContext } from "react";

export type AuthUser = { id: string; email: string; emailVerified: boolean; hasTwoStep: boolean };

export type AuthContextValue = {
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

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
