import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BookMarked, Check, Flame, Instagram, PartyPopper, RefreshCw, Sparkles, Trophy, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiGet } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Book, Quote } from "@/lib/types";
import { challengesQuery } from "@/components/books/ThemeTagPicker";
import { LevelLadder } from "@/pages/Challenges";
import AppShell from "@/components/layout/AppShell";
import ProgressControl from "@/components/books/ProgressControl";
import StoryCardDialog from "@/components/sharing/StoryCardDialog";

interface LiteraryQuote {
  text: string;
  author: string;
  book: string;
}

const LITERARY_QUOTES: LiteraryQuote[] = [
  {
    text: "Escrever é procurar entender, é procurar reproduzir o irreproduzível.",
    author: "Clarice Lispector",
    book: "A Descoberta do Mundo",
  },
  {
    text: "A literatura é uma representação falaz da vida que, no entanto, nos ajuda a entendê-la melhor.",
    author: "Mario Vargas Llosa",
    book: "A Verdade das Mentiras",
  },
  {
    text: "Um livro é mais que uma estrutura verbal; é o diálogo que entabula com seu leitor.",
    author: "Jorge Luis Borges",
    book: "Outras Inquisições",
  },
  {
    text: "Liberdade é pouco. O que eu desejo ainda não tem nome.",
    author: "Clarice Lispector",
    book: "Perto do Coração Selvagem",
  },
  {
    text: "O mundo era tão recente que muitas coisas careciam de nome.",
    author: "Gabriel García Márquez",
    book: "Cem Anos de Solidão",
  },
  {
    text: "O real não está na saída nem na chegada: ele se dispõe para a gente é no meio da travessia.",
    author: "Guimarães Rosa",
    book: "Grande Sertão: Veredas",
  },
  {
    text: "Renda-se, como eu me rendi. Mergulhe no que você não conhece como eu mergulhei.",
    author: "Clarice Lispector",
    book: "A Paixão Segundo G.H.",
  },
];

const MILESTONE_STORAGE_KEY = "lumina:celebrated-milestone";

const CONFETTI_COLORS = ["#F7C948", "#B79AFF", "#E05A47", "#5EEAD4", "#6C3CE9"];

interface ConfettiPiece {
  id: number;
  left: number;
  delay: number;
  duration: number;
  color: string;
  size: number;
  round: boolean;
}

function getDailyQuoteIndex(total: number) {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / 86_400_000);
  return dayOfYear % total;
}

function Cover({ book }: { book: Book }) {
  return book.cover_url ? (
    <img
      src={book.cover_url}
      alt={`Capa de ${book.title}`}
      className="h-64 w-44 rounded-2xl object-cover shadow-xl"
      data-testid={`book-cover-${book.id}`}
    />
  ) : (
    <div
      className="grid h-64 w-44 place-items-center rounded-2xl bg-[var(--lavender)] p-4 text-center font-serif text-2xl font-black shadow-xl"
      data-testid={`book-cover-fallback-${book.id}`}
    >
      {book.title}
    </div>
  );
}

function ConfettiCelebration({
  milestone,
  onClose,
  onCreateCard,
}: {
  milestone: number;
  onClose: () => void;
  onCreateCard: () => void;
}) {
  const pieces = useMemo<ConfettiPiece[]>(
    () =>
      Array.from({ length: 56 }, (_, i) => ({
        id: i,
        left: (i * 17.7) % 100,
        delay: (i % 14) * 0.08,
        duration: 2.4 + (i % 7) * 0.25,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        size: 7 + (i % 4) * 2,
        round: i % 3 === 0,
      })),
    [],
  );

  return (
    <>
      <style>{`
        @keyframes lumina-confetti-fall {
          0% {
            transform: translate3d(0, -12vh, 0) rotate(0deg);
            opacity: 1;
          }
          85% {
            opacity: 1;
          }
          100% {
            transform: translate3d(24px, 108vh, 0) rotate(540deg);
            opacity: 0;
          }
        }
      `}</style>

      {/* Chuva de confetes */}
      <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
        {pieces.map((p) => (
          <span
            key={p.id}
            style={{
              position: "absolute",
              top: 0,
              left: `${p.left}%`,
              width: p.size,
              height: p.round ? p.size : p.size * 1.6,
              borderRadius: p.round ? "999px" : "2px",
              backgroundColor: p.color,
              animation: `lumina-confetti-fall ${p.duration}s ease-in ${p.delay}s forwards`,
            }}
          />
        ))}
      </div>

      {/* Balão comemorativo */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="milestone-celebration-title"
        data-testid="milestone-celebration-modal"
      >
        <div className="relative w-full max-w-md rounded-3xl border-0 bg-[var(--ink)] p-7 text-[var(--paper)] shadow-[10px_10px_0_var(--marigold)] sm:p-8">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-[var(--paper)]/60 transition hover:bg-white/10 hover:text-[var(--paper)]"
            aria-label="Fechar comemoração"
          >
            <X size={16} />
          </button>

          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--marigold)] px-3.5 py-1 text-xs font-black uppercase tracking-[0.18em] text-[var(--ink)]">
            <PartyPopper size={14} /> Novo marco
          </div>

          <div className="mt-5 flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--lavender)] text-[var(--ink)] shadow-[4px_4px_0_var(--coral)]">
              <Trophy size={30} />
            </div>
            <div>
              <h2 id="milestone-celebration-title" className="font-serif text-4xl font-black leading-none text-[var(--marigold)]">
                {milestone} livros!
              </h2>
              <p className="mt-1 text-sm font-semibold text-[var(--mint)]">Marco de leitura desbloqueado</p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-[var(--paper)]/80">
            Você acaba de alcançar <strong>{milestone} livros concluídos</strong> na sua estante. Que jornada incrível! Quer gerar um card
            especial para comemorar nos Stories?
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Button
              type="button"
              onClick={onCreateCard}
              className="flex-1 bg-[var(--marigold)] font-bold text-[var(--ink)] hover:bg-[var(--marigold)]/90"
              data-testid="milestone-create-story-button"
            >
              <Sparkles size={15} /> Gerar card para Stories
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="text-[var(--paper)]/75 hover:bg-white/10 hover:text-[var(--paper)]"
            >
              Continuar
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

export default function Dashboard() {
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMode, setShareMode] = useState<"book" | "milestone">("book");
  const [shareMilestone, setShareMilestone] = useState<number | undefined>(undefined);
  const [celebrationMilestone, setCelebrationMilestone] = useState<number | null>(null);
  const [quoteIndex, setQuoteIndex] = useState(() => getDailyQuoteIndex(LITERARY_QUOTES.length));

  const books = useQuery({ queryKey: ["books"], queryFn: () => apiGet<Book[]>("/books") });
  const challenges = useQuery(challengesQuery);
  const featured = challenges.data?.themes.find((theme) => theme.id === challenges.data.featured_id);
  const quotes = useQuery({ queryKey: ["quotes"], queryFn: () => apiGet<Quote[]>("/quotes") });
  const reading = books.data?.find((book) => book.status === "reading");

  const counts = {
    unread: books.data?.filter((book) => book.status === "unread").length || 0,
    reading: books.data?.filter((book) => book.status === "reading").length || 0,
    finished: books.data?.filter((book) => book.status === "finished").length || 0,
  };

  useEffect(() => {
    if (!books.data) return;
    const currentMilestone = Math.floor(counts.finished / 10) * 10;
    if (currentMilestone < 10) return;

    try {
      const saved = Number(window.localStorage.getItem(MILESTONE_STORAGE_KEY) || "0");
      if (currentMilestone > saved) {
        window.localStorage.setItem(MILESTONE_STORAGE_KEY, String(currentMilestone));
        setCelebrationMilestone(currentMilestone);
      }
    } catch {
      // Ignora bloqueio de storage em navegação privada restrita
    }
  }, [books.data, counts.finished]);

  const openBookShare = () => {
    setShareMode("book");
    setShareMilestone(undefined);
    setShareOpen(true);
  };

  const openMilestoneShare = (milestone: number) => {
    setCelebrationMilestone(null);
    setShareMode("milestone");
    setShareMilestone(milestone);
    setShareOpen(true);
  };

  const activeQuote = LITERARY_QUOTES[quoteIndex];

  return (
    <AppShell>
      {celebrationMilestone !== null && (
        <ConfettiCelebration
          milestone={celebrationMilestone}
          onClose={() => setCelebrationMilestone(null)}
          onCreateCard={() => openMilestoneShare(celebrationMilestone)}
        />
      )}

      <div className="space-y-8" data-testid="dashboard-page">
        <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between" data-testid="dashboard-welcome">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.22em] text-primary" data-testid="dashboard-overline">
              Seu cantinho de leitura
            </p>
            <h1 className="mt-2 max-w-2xl font-serif text-4xl font-black tracking-tight sm:text-5xl" data-testid="dashboard-title">
              Toda história começa com uma página.
            </h1>
            <p className="mt-3 max-w-xl text-muted-foreground" data-testid="dashboard-description">
              Organize sua estante, acompanhe o ritmo e faça de cada mês uma pequena aventura literária.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold" data-testid="reading-streak">
            <Flame size={17} className="text-[var(--coral)]" /> seu ritmo está aceso
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" data-testid="dashboard-bento-grid">
          <Card
            className="overflow-visible border-0 bg-[var(--ink)] text-[var(--paper)] shadow-[8px_8px_0_var(--coral)] lg:col-span-7 lg:row-span-2"
            data-testid="current-reading-card"
          >
            <CardContent className="flex h-full min-h-[320px] flex-col justify-between gap-7 p-6 sm:flex-row sm:p-8">
              <div className="flex flex-col justify-between">
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--mint)]" data-testid="current-reading-label">
                    Leitura em destaque
                  </p>
                  <h2 className="mt-3 max-w-sm font-serif text-4xl font-black" data-testid="current-reading-title">
                    {reading?.title || "Sua próxima grande leitura"}
                  </h2>
                  <p className="mt-2 text-[var(--paper)]/65" data-testid="current-reading-author">
                    {reading?.author || "Adicione um livro para começar"}
                  </p>
                </div>
                <div>
                  {reading ? (
                    <>
                      <div className="mb-2 flex justify-between text-xs font-bold" data-testid="current-reading-progress-label">
                        <span>
                          {reading.current_page} de {reading.pages || "?"} páginas
                        </span>
                        <span>{Math.round(reading.progress)}%</span>
                      </div>
                      <div className="h-3 w-full max-w-xs rounded-full bg-white/15" data-testid="current-reading-progress-bar">
                        <div className="h-3 rounded-full bg-[var(--mint)] transition-[width] duration-500" style={{ width: `${reading.progress}%` }} />
                      </div>
                      <div className="mt-5" data-testid="current-reading-progress-control">
                        <ProgressControl book={reading} tone="dark" />
                      </div>
                    </>
                  ) : (
                    <Button
                      type="button"
                      onClick={() => window.location.assign("/library?add=1")}
                      className="mt-5 bg-[var(--marigold)] text-[var(--ink)]"
                      data-testid="current-reading-empty-action"
                    >
                      Escolher um livro
                    </Button>
                  )}
                </div>
              </div>
              {reading && <Cover book={reading} />}
            </CardContent>
          </Card>

          <Card className="border-0 bg-[var(--marigold)] shadow-[6px_6px_0_var(--ink)] lg:col-span-5" data-testid="monthly-challenge-widget">
            <CardHeader className="p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--ink)]/65" data-testid="challenge-overline">
                    Desafio em destaque
                  </p>
                  <CardTitle className="mt-2 max-w-xs font-serif text-3xl font-black" data-testid="challenge-theme">
                    {featured?.name || "Carregando desafios..."}
                  </CardTitle>
                </div>
                <Link
                  to="/challenges"
                  className="shrink-0 rounded-full bg-white/40 px-3 py-1 text-xs font-bold transition-[background-color] hover:bg-white/60"
                  data-testid="challenge-see-all-link"
                >
                  Ver todos
                </Link>
              </div>
            </CardHeader>
            <CardContent className="p-6 pt-0 text-[var(--ink)]">
              <div className="flex items-end justify-between" data-testid="challenge-progress-summary">
                <span className="font-serif text-5xl font-black">Nível {featured?.level ?? 0}</span>
                <span className="pb-2 text-sm font-bold">
                  {featured?.completed ?? 0} {featured?.completed === 1 ? "livro" : "livros"}
                </span>
              </div>
              {featured && challenges.data && (
                <div className="mt-4" data-testid="challenge-progress-bar">
                  <LevelLadder theme={featured} levels={challenges.data.levels} />
                </div>
              )}
              <p className="mt-3 text-sm font-semibold" data-testid="challenge-progress-message">
                {!featured
                  ? ""
                  : featured.next_target === null
                    ? "Nível máximo! Escolha outro tema para escalar."
                    : `Faltam ${featured.next_target - featured.completed} para o nível ${featured.level + 1}.`}
              </p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-3 gap-3 lg:col-span-5" data-testid="shelf-stats">
            {[
              ["unread", "Não lidos", BookMarked],
              ["reading", "Lendo", Sparkles],
              ["finished", "Concluídos", Check],
            ].map(([key, label, Icon]) => (
              <Card key={key as string} className="border-border/70 bg-card" data-testid={`stat-card-${key}`}>
                <CardContent className="p-4">
                  <Icon size={18} className="mb-6 text-primary" />
                  <p className="font-serif text-3xl font-black" data-testid={`stat-count-${key}`}>
                    {counts[key as keyof typeof counts]}
                  </p>
                  <p className="mt-1 text-xs font-bold text-muted-foreground" data-testid={`stat-label-${key}`}>
                    {label as string}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-0 bg-[var(--lavender)]/35 lg:col-span-8" data-testid="quote-of-day-card">
            <CardContent className="flex h-full flex-col justify-between gap-6 p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary" data-testid="quote-overline">
                    Uma frase para guardar
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuoteIndex((current) => (current + 1) % LITERARY_QUOTES.length)}
                    className="grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-background/60 hover:text-foreground"
                    aria-label="Mostrar outra frase"
                    title="Outra frase"
                    data-testid="quote-next-button"
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
                <blockquote className="mt-5 max-w-2xl font-serif text-2xl font-bold italic leading-tight sm:text-3xl" data-testid="quote-of-day-text">
                  “{activeQuote.text}”
                </blockquote>
              </div>
              <div data-testid="quote-attribution">
                <p className="text-sm font-bold text-foreground">{activeQuote.book}</p>
                <p className="text-xs font-medium text-muted-foreground">{activeQuote.author}</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 bg-[var(--mint)] shadow-[5px_5px_0_var(--ink)] lg:col-span-4" data-testid="instagram-share-banner">
            <CardContent className="flex h-full flex-col justify-between gap-10 p-6">
              <div>
                <Instagram size={24} className="text-[var(--ink)]" />
                <h3 className="mt-5 font-serif text-3xl font-black" data-testid="instagram-share-title">
                  Card para Stories
                </h3>
                <p className="mt-2 text-sm font-semibold text-[var(--ink)]/70" data-testid="instagram-share-description">
                  Gere uma imagem 9:16 (1080×1920) com a capa, seu progresso ou seus marcos de leitura, pronta para postar.
                </p>
              </div>
              <Button
                type="button"
                onClick={openBookShare}
                className="w-full bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--ink)]/85"
                data-testid="instagram-share-banner-button"
              >
                Criar card <ArrowUpRight size={16} />
              </Button>
            </CardContent>
          </Card>
        </div>

        <StoryCardDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          books={books.data ?? []}
          quotes={quotes.data ?? []}
          initialBookId={reading?.id}
          finishedCount={counts.finished}
          initialMode={shareMode}
          initialMilestone={shareMilestone}
        />
      </div>
    </AppShell>
  );
}
