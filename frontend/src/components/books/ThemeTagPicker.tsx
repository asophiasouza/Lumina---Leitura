import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { apiGet } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { ChallengeOverview } from "@/lib/types";

export const challengesQuery = { queryKey: ["challenges"], queryFn: () => apiGet<ChallengeOverview>("/challenges") };

// Checkbox chips: which challenge themes a book counts toward (several allowed).
export default function ThemeTagPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const { data, isLoading } = useQuery(challengesQuery);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((tag) => tag !== id) : [...value, id]);

  return (
    <fieldset data-testid="theme-tag-picker">
      <legend className="text-sm font-bold">Desafios deste livro</legend>
      <p className="mb-2 text-xs text-muted-foreground">Quando o livro estiver concluído, ele conta para cada tema marcado.</p>
      {isLoading && <p className="text-xs text-muted-foreground" data-testid="theme-tag-picker-loading">Carregando temas...</p>}
      <div className="flex flex-wrap gap-1.5">
        {data?.themes.map((theme) => {
          const checked = value.includes(theme.id);
          return (
            <button
              key={theme.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              onClick={() => toggle(theme.id)}
              className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-[background-color,border-color,transform] active:scale-95", checked ? "text-white" : "border-border bg-background hover:bg-secondary")}
              style={checked ? { backgroundColor: theme.accent, borderColor: theme.accent } : undefined}
              data-testid={`theme-tag-${theme.id}`}
            >
              {checked && <Check size={12} />}
              {theme.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
