import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Sparkles, Star, Trash2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiDelete, apiPatch, apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { challengesQuery } from "@/components/books/ThemeTagPicker";
import type { ChallengeOverview, ChallengeTheme } from "@/lib/types";
import AppShell from "@/components/layout/AppShell";

const ACCENTS = ["#6C3CE9", "#E05A47", "#0D9488", "#DB2777", "#A16207", "#2563EB"];

export const LEVEL_TITLES = [
  "Iniciante da Luz",
  "Explorador do Brilho",
  "Veterano da Chama",
  "Sábio do Farol",
  "Mestre Lumina",
];

export function getLevelTitle(level: number) {
  if (level <= 0) return "Ainda sem nível";
  return LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
}

export function rungProgress(theme: ChallengeTheme) {
  if (theme.next_target === null) return 100;
  return Math.round(((theme.completed - theme.level_floor) / (theme.next_target - theme.level_floor)) * 100);
}

export function LevelLadder({ theme, levels, size = "md" }: { theme: ChallengeTheme; levels: number[]; size?: "md" | "lg" }) {
  return (
    <div className="flex items-center gap-1.5" data-testid={`level-ladder-${theme.id}`} aria-label={`Nível ${theme.level} de ${levels.length}`}>
      {levels.map((threshold, index) => {
        const reached = theme.level > index;
        return (
          <div key={threshold} className="flex flex-1 flex-col items-center gap-1">
            <div
              className={cn("w-full rounded-full transition-[background-color]", size === "lg" ? "h-3" : "h-2")}
              style={{ backgroundColor: reached ? theme.accent : "color-mix(in oklch, currentColor 12%, transparent)" }}
            />
            <span className={cn("font-mono font-bold tabular-nums", size === "lg" ? "text-[11px]" : "text-[9px]", reached ? "" : "opacity-50")}>
              {threshold}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ThemeCard({
  theme,
  levels,
  featured,
  onFeature,
  onDelete,
}: {
  theme: ChallengeTheme;
  levels: number[];
  featured: boolean;
  onFeature: () => void;
  onDelete: () => void;
}) {
  const remaining = theme.next_target === null ? 0 : theme.next_target - theme.completed;
  return (
    <Card
      className={cn("border-border/70 bg-card transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-lg", featured && "ring-2")}
      style={featured ? { ["--tw-ring-color" as string]: theme.accent } : undefined}
      data-testid={`challenge-theme-card-${theme.id}`}
    >
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: theme.accent }} />
            <h3 className="mt-2 font-serif text-xl font-bold leading-tight" data-testid={`challenge-theme-name-${theme.id}`}>
              {theme.name}
            </h3>
            <p className="mt-1 text-xs font-semibold text-muted-foreground" data-testid={`challenge-theme-status-${theme.id}`}>
              {theme.level === 0 ? "Ainda sem nível" : `Nível ${theme.level} · ${getLevelTitle(theme.level)}`} · {theme.completed}{" "}
              {theme.completed === 1 ? "livro concluído" : "livros concluídos"}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={onFeature}
              className={cn(
                "grid size-8 place-items-center rounded-full border transition-[background-color]",
                featured ? "border-transparent text-white" : "border-border hover:bg-secondary",
              )}
              style={featured ? { backgroundColor: theme.accent } : undefined}
              aria-label={featured ? "Tema em destaque" : "Destacar no Painel"}
              aria-pressed={featured}
              data-testid={`challenge-feature-${theme.id}`}
            >
              <Star size={14} fill={featured ? "currentColor" : "none"} />
            </button>
            {theme.custom && (
              <button
                type="button"
                onClick={onDelete}
                className="grid size-8 place-items-center rounded-full border border-border text-muted-foreground transition-[background-color,color] hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Excluir tema ${theme.name}`}
                data-testid={`challenge-delete-${theme.id}`}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
        <LevelLadder theme={theme} levels={levels} />
        <p className="text-xs text-muted-foreground" data-testid={`challenge-theme-next-${theme.id}`}>
          {theme.next_target === null ? "Mestre Lumina alcançado. Que estante!" : `Faltam ${remaining} para ${getLevelTitle(theme.level + 1)}`}
        </p>
        {theme.books.length > 0 && (
          <p className="line-clamp-2 text-xs italic text-muted-foreground" data-testid={`challenge-theme-books-${theme.id}`}>
            {theme.books.slice(0, 4).map((b) => b.title).join(" · ")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function Challenges() {
  const client = useQueryClient();
  const { data, isLoading } = useQuery(challengesQuery);
  const [name, setName] = useState("");
  const [accent, setAccent] = useState(ACCENTS[0]);
  const store = (overview: ChallengeOverview) => client.setQueryData(["challenges"], overview);

  const feature = useMutation({
    mutationFn: (themeId: string) => apiPatch<ChallengeOverview>("/challenges/featured", { theme_id: themeId }),
    onSuccess: (o) => {
      store(o);
      toast.success("Tema destacado no Painel");
    },
  });
  const create = useMutation({
    mutationFn: () => apiPost<ChallengeOverview>("/challenges/themes", { name: name.trim(), accent }),
    onSuccess: (o) => {
      store(o);
      setName("");
      toast.success("Tema criado — marque-o nos seus livros");
    },
    onError: (error) =>
      toast.error(error instanceof ApiError && error.status === 409 ? "Já existe um tema com esse nome" : "Não foi possível criar o tema"),
  });
  const remove = useMutation({
    mutationFn: (themeId: string) => apiDelete<ChallengeOverview>(`/challenges/themes/${themeId}`),
    onSuccess: (o) => {
      store(o);
      void client.invalidateQueries({ queryKey: ["books"] });
      toast.success("Tema excluído");
    },
  });

  const featured = data?.themes.find((t) => t.id === data.featured_id);
  const totalLevels = data?.themes.reduce((sum, t) => sum + t.level, 0) ?? 0;

  return (
    <AppShell>
      <div className="space-y-8" data-testid="challenges-page">
        <section>
          <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary" data-testid="challenges-overline">
            Desafios temáticos
          </p>
          <h1 className="mt-2 font-serif text-4xl font-black" data-testid="challenges-title">
            Cada tema, uma escada de leituras.
          </h1>
          <p className="mt-2 max-w-2xl text-muted-foreground" data-testid="challenges-description
