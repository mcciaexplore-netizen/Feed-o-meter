"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { AdminRole, AdminUser } from "@/lib/schemas";
import { getAdminToken, setAdminSession, subscribeAdminSession } from "./storage";

type Status = "loading" | "signed_in" | "signed_out";

interface AuthValue {
  status: Status;
  user: AdminUser | null;
  login(email: string, password: string): Promise<AdminUser>;
  logout(): Promise<void>;
  can(...roles: AdminRole[]): boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * Admin auth. Today: email + password against POST /auth/login.
 * Later: swap login() for the MCCIA App Hub SSO redirect; screens keep using useAuth().
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // undefined on the server / first render = "not known yet"
  const token = useSyncExternalStore(subscribeAdminSession, getAdminToken, () => undefined);
  const me = useQuery({
    queryKey: [...qk.me, token],
    queryFn: authApi.me,
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (me.isError) setAdminSession(null);
  }, [me.isError]);

  const status: Status =
    token === undefined
      ? "loading"
      : token === null
        ? "signed_out"
        : me.isSuccess
          ? "signed_in"
          : me.isError
            ? "signed_out"
            : "loading";
  const user = status === "signed_in" ? (me.data ?? null) : null;

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authApi.login({ email, password });
      qc.setQueryData([...qk.me, res.token], res.user);
      setAdminSession({ token: res.token, expires_at: res.expires_at });
      return res.user;
    },
    [qc],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* token may already be invalid */
    }
    setAdminSession(null);
    qc.clear();
  }, [qc]);

  const value = useMemo<AuthValue>(
    () => ({ status, user, login, logout, can: (...roles) => !!user && roles.includes(user.role) }),
    [status, user, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
