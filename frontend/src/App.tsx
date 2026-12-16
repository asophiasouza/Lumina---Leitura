import { Routes, Route, Link, Navigate } from "react-router-dom";
import type { ReactNode } from "react";
import { SignIn, SignUp, useAuth } from "@clerk/react";
import { Button } from "@/components/ui/button";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { LuminaMark } from "@/components/layout/LuminaLogo";
import Dashboard from "@/pages/Dashboard";
import Library from "@/pages/Library";
import BookUniverse from "@/pages/BookUniverse";
import Clubs from "@/pages/Clubs";
import ClubRoom from "@/pages/ClubRoom";
import Challenges from "@/pages/Challenges";
import Quotes from "@/pages/Quotes";

function Welcome() {
  return (
    <main className="grid min-h-svh place-items-center bg-background p-6" data-testid="welcome-page">
      <div className="grid w-full max-w-5xl gap-10 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
        <div>
          <div className="flex items-center gap-2.5" data-testid="welcome-brand">
            <span className="grid size-10 rotate-[-5deg] place-items-center rounded-xl bg-[var(--marigold)] text-[var(--ink)] shadow-[4px_4px_0_var(--lavender)]">
              <LuminaMark size={28} />
            </span>
            <span className="font-serif text-2xl font-black">Lumina</span>
          </div>
          <p className="mt-12 font-mono text-xs font-bold uppercase tracking-[0.22em] text-primary" data-testid="welcome-overline">
            Seu diário de leituras digital
          </p>
          <h1 className="mt-4 max-w-xl font-serif text-5xl font-black leading-[.95] sm:text-7xl" data-testid="welcome-title">
            Mais páginas. Mais mundos. Mais você.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground" data-testid="welcome-description">
            Organize o que quer ler, acompanhe seu momento e transforme cada mês em um desafio gostoso.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button onClick={() => window.location.assign("/sign-in")} className="rounded-full px-6 py-3" data-testid="welcome-login-button">
              Entrar na Lumina
            </Button>
            <Link
              to="/sign-up"
              className="inline-flex h-9 items-center justify-center rounded-full border border-border px-6 text-sm font-semibold transition hover:bg-secondary"
              data-testid="welcome-signup-link"
            >
              Criar minha conta
            </Link>
          </div>
        </div>

        <div
          className="relative overflow-hidden rounded-[2rem] bg-[var(--ink)] p-7 text-[var(--paper)] shadow-[10px_10px_0_var(--coral)] sm:p-10"
          data-testid="welcome-feature-card"
        >
          <div className="absolute -right-16 -top-16 size-48 rounded-full bg-[var(--lavender)]/70 blur-2xl" />
          <div className="relative">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--mint)]" data-testid="welcome-feature-label">
              Uma estante que respira
            </p>
            <div className="mt-12 space-y-3">
              <div className="rounded-2xl bg-white/10 p-4">
                <p className="font-serif text-2xl font-bold">A paixão segundo G.H.</p>
                <p className="mt-1 text-sm text-white/60">Lendo agora · 68%</p>
                <div className="mt-4 h-2 rounded-full bg-white/10">
                  <div className="h-2 w-[68%] rounded-full bg-[var(--mint)]" />
                </div>
              </div>
              <div className="ml-10 rounded-2xl bg-[var(--marigold)] p-4 text-[var(--ink)]">
                <p className="font-mono text-xs font-bold uppercase">Desafio do mês</p>
                <p className="mt-2 font-serif text-2xl font-black">Literatura latino-americana</p>
              </div>
            </div>
            <p className="mt-12 text-sm text-white/60" data-testid="welcome-feature-copy">
              Seu progresso, suas citações, seu ritmo.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

function Protected({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) {
    return (
      <main className="grid min-h-svh place-items-center bg-background" data-testid="protected-loading">
        <p data-testid="protected-loading-message">Preparando sua estante...</p>
      </main>
    );
  }
  return isSignedIn ? children : <Navigate to="/sign-in" replace />;
}

function Root() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) {
    return (
      <main className="grid min-h-svh place-items-center bg-background" data-testid="root-loading">
        <p data-testid="root-loading-message">Abrindo Lumina...</p>
      </main>
    );
  }
  return isSignedIn ? <Dashboard /> : <Welcome />;
}

export default function App() {
  return (
    <ClerkAuthProvider>
      <Routes>
        <Route
          path="/sign-in/*"
          element={
            <main className="grid min-h-svh place-items-center bg-[var(--paper)] p-4" data-testid="sign-in-page">
              <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
            </main>
          }
        />
        <Route
          path="/sign-up/*"
          element={
            <main className="grid min-h-svh place-items-center bg-[var(--paper)] p-4" data-testid="sign-up-page">
              <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
            </main>
          }
        />
        <Route path="/" element={<Root />} />
        <Route
          path="/library"
          element={
            <Protected>
              <Library />
            </Protected>
          }
        />
        <Route
          path="/library/:bookId"
          element={
            <Protected>
              <BookUniverse />
            </Protected>
          }
        />
                <Route
          path="/clubs"
          element={
            <Protected>
              <Clubs />
            </Protected>
          }
        />
        <Route
          path="/clubs/:clubId"
          element={
            <Protected>
              <ClubRoom />
            </Protected>
          }
        />
        <Route
          path="/challenges"
          element={
            <Protected>
              <Challenges />
            </Protected>
          }
        />
        <Route
          path="/quotes"
          element={
            <Protected>
              <Quotes />
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ClerkAuthProvider>
  );
}
