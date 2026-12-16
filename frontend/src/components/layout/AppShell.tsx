import { Link, useLocation } from "react-router-dom";
import { CircleUserRound, LayoutDashboard, LibraryBig, Moon, Quote, Sun, Trophy, Users } from "lucide-react";
import { UserButton, useUser } from "@clerk/react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LuminaMark } from "@/components/layout/LuminaLogo";

const links = [
  { to: "/", label: "Painel", icon: LayoutDashboard, testId: "nav-dashboard-link" },
  { to: "/library", label: "Minha estante", icon: LibraryBig, testId: "nav-library-link" },
  { to: "/clubs", label: "Clubes", icon: Users, testId: "nav-clubs-link" },
  { to: "/challenges", label: "Desafios", icon: Trophy, testId: "nav-challenges-link" },
  { to: "/quotes", label: "Citações", icon: Quote, testId: "nav-quotes-link" },
];

function isActive(pathname: string, to: string) {
  return to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
}

export default function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user } = useUser();
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      localStorage.getItem("lumina-theme") === "dark" ||
      document.documentElement.classList.contains("dark")
    );
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("lumina-theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <div className="min-h-svh bg-background text-foreground" data-testid="app-shell">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/85 px-4 py-3.5 backdrop-blur-xl sm:px-8" data-testid="app-header">
        <div className="mx-auto flex max-w-7xl items-center gap-5">
          <Link to="/" className="mr-auto flex items-center gap-2" data-testid="brand-home-link">
            <span
              className="grid size-9 rotate-[-5deg] place-items-center rounded-xl bg-[var(--marigold)] text-[var(--ink)] shadow-[4px_4px_0_var(--lavender)]"
              data-testid="brand-mark"
            >
              <LuminaMark size={26} />
            </span>
            <span className="font-serif text-xl font-black tracking-tight" data-testid="brand-name">Lumina</span>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" data-testid="desktop-navigation">
            {links.map(({ to, label, icon: Icon, testId }) => (
              <Link
                key={to}
                to={to}
                data-testid={testId}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition hover:-translate-y-0.5 hover:bg-secondary",
                  isActive(location.pathname, to) && "bg-secondary text-primary",
                )}
              >
                <Icon size={16} /> {label}
              </Link>
            ))}
          </nav>
          <Link
            to="/library?add=1"
            className="hidden rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground shadow-[3px_3px_0_var(--lavender)] transition hover:-translate-y-0.5 hover:shadow-[5px_5px_0_var(--lavender)] sm:inline-flex"
            data-testid="nav-add-book-button"
          >
            + Adicionar livro
          </Link>
          <button
            type="button"
            onClick={() => setDark((value) => !value)}
            className="grid size-9 place-items-center rounded-full border border-border transition hover:rotate-12 hover:bg-secondary"
            data-testid="theme-toggle-button"
            aria-label="Alternar tema"
          >
            {dark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <div className="flex items-center gap-2" data-testid="user-menu-wrapper">
            <span className="hidden text-right text-xs sm:block" data-testid="user-greeting">
              <strong className="block text-sm">{user?.firstName || "Leitor"}</strong> hoje é dia de ler
            </span>
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-8 lg:pb-10" data-testid="app-main">
        {children}
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-background/95 px-2 py-2 backdrop-blur-xl lg:hidden"
        data-testid="mobile-navigation"
      >
        {links.map(({ to, label, icon: Icon, testId }) => (
          <Link
            key={to}
            to={to}
            data-testid={`${testId}-mobile`}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-bold",
              isActive(location.pathname, to) ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Icon size={17} />
            <span data-testid={`${testId}-mobile-label`}>{label}</span>
          </Link>
        ))}
        <span className="hidden"><CircleUserRound /></span>
      </nav>
    </div>
  );
}
