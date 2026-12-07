import { useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

// Auth state holder: Supabase owns the session; this context only mirrors it for React.
interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = { current: null as AuthState | null };

export function useAuthState(): AuthState {
  const [state, setState] = useState<AuthState>({ session: null, user: null, loading: true, signOut });
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setState((prev) => ({ ...prev, session: data.session, user: data.session?.user ?? null, loading: false }));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setState((prev) => ({ ...prev, session, user: session?.user ?? null, loading: false }));
    });
    return () => subscription.unsubscribe();
  }, []);
  AuthContext.current = state;
  return state;
}

export function useAuth(): AuthState {
  const state = AuthContext.current;
  if (!state) throw new Error("useAuth must be used inside an authenticated tree that called useAuthState");
  return state;
}

export { AuthContext };

async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const state = useAuthState();
  return <AuthBridge value={state}>{children}</AuthBridge>;
}

// Placeholder re-export to keep the tree shakeable — the real component context bridge lives here.
function AuthBridge({ children, value }: { children: ReactNode; value: AuthState }) {
  return <AuthStateContext.Provider value={value}>{children}</AuthStateContext.Provider>;
}

import { createContext, useContext } from "react";

export const AuthStateContext = createContext<AuthState | null>(null);

export function useAuthContext(): AuthState {
  const ctx = useContext(AuthStateContext);
  if (!ctx) throw new Error("useAuthContext must be used within AuthProvider");
  return ctx;
}

export { AuthContext as _AuthContextInternal };
