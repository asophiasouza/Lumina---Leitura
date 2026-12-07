import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Book } from "@/lib/types";

interface ProgressControlProps {
  book: Book;
  tone?: "dark" | "light";
  compact?: boolean;
}

// Page-by-page progress: ±1 steps plus a typed exact page, committed with Salvar / Enter.
export default function ProgressControl({ book, tone = "light", compact = false }: ProgressControlProps) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(String(book.current_page));
  useEffect(() => setDraft(String(book.current_page)), [book.current_page]);

  const max = book.pages > 0 ? book.pages : undefined;
  const parsed = Number(draft);
  const valid = draft.trim() !== "" && Number.isInteger(parsed) && parsed >= 0 && (max === undefined || parsed <= max);
  const dirty = valid && parsed !== book.current_page;

  const save = useMutation({
    mutationFn: (page: number) => apiPost<Book>(`/books/${book.id}/progress`, { current_page: page }),
    onSuccess: (updated) => {
      void client.invalidateQueries({ queryKey: ["books"] });
      void client.invalidateQueries({ queryKey: ["challenges"] });
      toast.success(updated.status === "finished" ? "Livro concluído! Que leitura." : `Página ${updated.current_page} salva`);
    },
    onError: () => toast.error("Não foi possível salvar a página. Tente de novo."),
  });

  const step = (delta: number) => {
    const base = Number.isInteger(parsed) ? parsed : book.current_page;
    const next = Math.max(0, max === undefined ? base + delta : Math.min(max, base + delta));
    setDraft(String(next));
  };
  const commit = () => {
    if (!valid) {
      toast.error(max ? `Digite uma página entre 0 e ${max}` : "Digite um número de página válido");
      return;
    }
    if (dirty) save.mutate(parsed);
  };

  const dark = tone === "dark";
  const iconBtn = cn(
    "grid shrink-0 place-items-center rounded-full border transition-[background-color,transform] active:scale-95 disabled:opacity-40",
    compact ? "size-7" : "size-9",
    dark ? "border-white/20 text-[var(--paper)] hover:bg-white/10" : "border-border hover:bg-secondary",
  );

  return (
    <div className={cn("flex flex-wrap items-center", compact ? "gap-1" : "gap-2")} data-testid={`progress-control-${book.id}`}>
      <button type="button" className={iconBtn} onClick={() => step(-1)} disabled={save.isPending || parsed <= 0} aria-label="Voltar uma página" data-testid={`progress-decrement-${book.id}`}>
        <Minus size={compact ? 13 : 16} />
      </button>
      <label className={cn("flex items-center gap-1.5 rounded-full border px-3", compact ? "h-7 text-xs" : "h-9 text-sm", dark ? "border-white/20 bg-white/5" : "border-border bg-background", !valid && "border-destructive")} data-testid={`progress-page-label-${book.id}`}>
        {!compact && <span className={dark ? "text-[var(--paper)]/60" : "text-muted-foreground"}>pág.</span>}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={max}
          step={1}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") commit(); }}
          aria-label="Página atual"
          className={cn("bg-transparent font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none", compact ? "w-9" : "w-14")}
          data-testid={`progress-page-input-${book.id}`}
        />
        {max !== undefined && <span className={dark ? "text-[var(--paper)]/60" : "text-muted-foreground"}>/ {max}</span>}
      </label>
      <button type="button" className={iconBtn} onClick={() => step(1)} disabled={save.isPending || (max !== undefined && parsed >= max)} aria-label="Avançar uma página" data-testid={`progress-increment-${book.id}`}>
        <Plus size={compact ? 13 : 16} />
      </button>
      <button
        type="button"
        onClick={commit}
        disabled={!dirty || save.isPending}
        className={cn(
          "inline-flex items-center justify-center gap-1 rounded-full font-bold transition-[background-color,transform,opacity] active:scale-95 disabled:opacity-40",
          compact ? "size-7" : "h-9 px-4 text-sm",
          dark ? "bg-[var(--mint)] text-[var(--ink)] hover:bg-[var(--mint)]/85" : "bg-primary text-primary-foreground hover:bg-primary/85",
        )}
        aria-label="Salvar página"
        data-testid={`progress-save-${book.id}`}
      >
        <Check size={compact ? 13 : 15} />
        {!compact && (save.isPending ? "Salvando..." : "Salvar")}
      </button>
    </div>
  );
}
