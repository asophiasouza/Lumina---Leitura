import { useEffect, useState, type ReactNode } from "react";
import { ClerkProvider, useAuth } from "@clerk/react";
import { useNavigate } from "react-router-dom";
import { setAuthTokenProvider } from "@/lib/api";

const appearance = {
  variables: {
    colorPrimary: "#6c3ce9",
    colorPrimaryForeground: "#fffaf1",
    colorBackground: "#fffaf1",
    colorForeground: "#211d3a",
    colorInput: "#fffdf8",
    colorInputForeground: "#211d3a",
    colorBorder: "#eadfce",
    fontFamily: "Outfit, sans-serif",
    borderRadius: "1rem",
  },
};

function ClerkApiBridge() {
  const { getToken } = useAuth();
  useEffect(() => {
    setAuthTokenProvider(getToken);
    return () => setAuthTokenProvider(null);
  }, [getToken]);
  return null;
}

export default function ClerkAuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<{ publishable_key: string; proxy_url?: string } | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const response = await fetch("https://lumina-backend-zaxu.onrender.com/api/clerk/config");
        const data = (await response.json()) as { enabled: boolean; publishable_key: string; proxy_url?: string };
        if (data.enabled) return cancelled || setConfig(data);
      } catch {
        // Retry while the managed auth service is starting.
      }
      if (cancelled) return;
      if (attempt >= 20) return setUnavailable(true);
      window.setTimeout(() => load(attempt + 1), 1500);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (unavailable) {
    return <main className="flex min-h-svh items-center justify-center bg-background p-6" data-testid="auth-unavailable-state"><p data-testid="auth-unavailable-message">O login está indisponível no momento. Atualize a página para tentar novamente.</p></main>;
  }
  if (!config) {
    return <main className="flex min-h-svh items-center justify-center bg-background" data-testid="auth-loading-state"><p data-testid="auth-loading-message">Abrindo sua biblioteca...</p></main>;
  }
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      <ClerkApiBridge />
      {children}
    </ClerkProvider>
  );
}
