import { type ChangeEvent, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Link2, Star, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import ThemeTagPicker from "@/components/books/ThemeTagPicker";
import type { Book, BookDraft, BookStatus, CustomShelf } from "@/lib/types";

const MAX_REVIEW_LENGTH = 1000;

const EMPTY: BookDraft = {
  title: "",
  author: "",
  cover_url: "",
  pages: 0,
  genre: "Ficção",
  status: "unread",
  challenge_tags: [],
  review: "",
  reading_year: null,
  shelf: null,
  rating: null,
  favorite: false,
};

function compressImageToDataUrl(file: File, maxWidth = 420, maxHeight = 640, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Arquivo de imagem inválido."));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Não foi possível processar a imagem."));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 480_000) {
          resolve(canvas.toDataURL("image/jpeg", 0.65));
          return;
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// Create (no `book`) or edit an existing book, including cover, rating, favorite, review, reading year, shelf, and challenge tags.
export default function BookForm({ book, onDone }: { book?: Book; onDone: () => void }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<BookDraft>(
    book
      ? {
          title: book.title,
          author: book.author,
          cover_url: book.cover_url ?? "",
          pages: book.pages,
          genre: book.genre,
          status: book.status,
          challenge_tags: book.challenge_tags ?? [],
          review: book.review ?? "",
          reading_year: book.reading_year ?? null,
          shelf: book.shelf ?? null,
          rating: book.rating ?? null,
          favorite: Boolean(book.favorite),
        }
      : EMPTY,
  );
  const [coverMode, setCoverMode] = useState<"url" | "file">(
    book?.cover_url?.startsWith("data:image/") ? "file" : "url",
  );
  const [coverError, setCoverError] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);

  const customShelvesQuery = useQuery({
    queryKey: ["custom-shelves"],
    queryFn: () => apiGet<CustomShelf[]>("/books/shelves"),
  });
  const customShelves = customShelvesQuery.data || [];

  useEffect(() => {
    setPreviewFailed(false);
  }, [draft.cover_url]);

  const prefix = book ? "edit" : "manual";
  const isDataUrl = Boolean(draft.cover_url?.startsWith("data:image/"));
  const reviewText = draft.review ?? "";
  const showReviewField = draft.status === "finished" || reviewText.trim().length > 0;
  const currentShelfMissing =
    Boolean(draft.shelf) && !customShelves.some((item) => item.name === draft.shelf);

  const mutation = useMutation({
    mutationFn: () => {
      const payload: BookDraft = {
        ...draft,
        cover_url: (draft.cover_url ?? "").trim(),
        review: reviewText.trim(),
        reading_year: draft.reading_year ?? null,
        shelf: (draft.shelf ?? "").trim() || null,
        rating: draft.rating ?? null,
        favorite: Boolean(draft.favorite),
      };
      return book ? apiPatch<Book>(`/books/${book.id}`, payload) : apiPost<Book>("/books", payload);
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      if (book) void client.invalidateQueries({ queryKey: ["book", book.id] });
      void client.invalidateQueries({ queryKey: ["challenges"] });
      toast.success(book ? "Livro atualizado" : "Livro adicionado à sua estante");
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar o livro."),
  });

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCoverError("Escolha um arquivo de imagem (JPG, PNG ou WebP).");
      event.target.value = "";
      return;
    }
    try {
      setCoverError("");
      const compressed = await compressImageToDataUrl(file);
      setDraft((prev) => ({ ...prev, cover_url: compressed }));
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : "Não foi possível carregar a imagem.");
    } finally {
      event.target.value = "";
    }
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (
          draft.reading_year !== null &&
          draft.reading_year !== undefined &&
          (!Number.isInteger(draft.reading_year) || draft.reading_year < 1900 || draft.reading_year > 2100)
        ) {
          toast.error("Informe um ano de leitura válido entre 1900 e 2100.");
          return;
        }
        mutation.mutate();
      }}
      data-testid={`${prefix}-book-form`}
    >
      <label className="block text-sm font-bold">
        Título
        <Input
          required
          value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          placeholder="O nome do livro"
          data-testid={`${prefix}-title-input`}
        />
      </label>

      <label className="block text-sm font-bold">
        Autor
        <Input
          required
          value={draft.author}
          onChange={(event) => setDraft({ ...draft, author: event.target.value })}
          placeholder="Quem escreveu?"
          data-testid={`${prefix}-author-input`}
        />
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">Capa do livro</span>
          <div className="flex overflow-hidden rounded-[6px] border border-input bg-background text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setCoverMode("url");
                setCoverError("");
              }}
              className={`flex items-center gap-1 px-2.5 py-1 transition ${
                coverMode === "url" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
              }`}
              data-testid={`${prefix}-cover-mode-url`}
            >
              <Link2 size={12} /> Link
            </button>
            <button
              type="button"
              onClick={() => {
                setCoverMode("file");
                setCoverError("");
              }}
              className={`flex items-center gap-1 px-2.5 py-1 transition ${
                coverMode === "file" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
              }`}
              data-testid={`${prefix}-cover-mode-file`}
            >
              <Upload size={12} /> Arquivo
            </button>
          </div>
        </div>

        {coverMode === "url" ? (
          <Input
            type="url"
            value={isDataUrl ? "" : (draft.cover_url ?? "")}
            onChange={(event) => {
              setCoverError("");
              setDraft({ ...draft, cover_url: event.target.value });
            }}
            placeholder="https://exemplo.com/capa.jpg"
            data-testid={`${prefix}-cover-url-input`}
          />
        ) : (
          <Input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="cursor-pointer file:mr-3 file:rounded-[4px] file:border-0 file:bg-secondary file:px-2.5 file:py-1 file:text-xs file:font-semibold"
            data-testid={`${prefix}-cover-file-input`}
          />
        )}

        {coverError && <p className="text-xs font-medium text-destructive">{coverError}</p>}

        {draft.cover_url && (
          <div className="flex items-center gap-3 rounded-[6px] border border-border bg-secondary/40 p-2">
            {!previewFailed ? (
              <img
                src={draft.cover_url}
                alt="Prévia da capa"
                referrerPolicy="no-referrer"
                onError={() => setPreviewFailed(true)}
                className="h-20 w-14 shrink-0 rounded-[4px] object-cover"
              />
            ) : (
              <div className="grid h-20 w-14 shrink-0 place-items-center rounded-[4px] bg-destructive/10 px-1 text-center text-[10px] font-semibold text-destructive">
                Imagem inválida
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{isDataUrl ? "Imagem enviada" : "Capa via link"}</p>
              <p className="text-[11px] text-muted-foreground">
                {previewFailed ? "Não foi possível carregar esse link." : "Prévia pronta para salvar."}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setCoverError("");
                setDraft({ ...draft, cover_url: "" });
              }}
              aria-label="Remover capa"
              data-testid={`${prefix}-cover-remove-button`}
            >
              <X size={14} />
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">
          Páginas
          <Input
            type="number"
            min="0"
            value={draft.pages}
            onChange={(event) => setDraft({ ...draft, pages: Number(event.target.value) })}
            data-testid={`${prefix}-pages-input`}
          />
        </label>
        <label className="block text-sm font-bold">
          Gênero
          <Input
            value={draft.genre}
            onChange={(event) => setDraft({ ...draft, genre: event.target.value })}
            data-testid={`${prefix}-genre-input`}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">
          Status
          <select
            value={draft.status}
            onChange={(event) => {
              const nextStatus = event.target.value as BookStatus;
              setDraft((prev) => ({
                ...prev,
                status: nextStatus,
                reading_year:
                  nextStatus === "finished" && !prev.reading_year
                    ? new Date().getFullYear()
                    : prev.reading_year,
              }));
            }}
            className="mt-1 h-9 w-full rounded-[6px] border border-input bg-background px-3 text-sm font-normal"
            data-testid={`${prefix}-status-select`}
          >
            <option value="unread">Quero ler</option>
            <option value="reading">Lendo agora</option>
            <option value="finished">Concluído</option>
          </select>
        </label>

        <label className="block text-sm font-bold">
          Ano de leitura
          <Input
            type="number"
            min={1900}
            max={2100}
            value={draft.reading_year ?? ""}
            onChange={(event) =>
              setDraft({
                ...draft,
                reading_year: event.target.value ? Number(event.target.value) : null,
              })
            }
            placeholder="Ex.: 2026"
            className="mt-1 font-normal"
            data-testid={`${prefix}-reading-year-input`}
          />
        </label>
      </div>

      <label className="block text-sm font-bold">
        Prateleira personalizada
        <select
          value={draft.shelf ?? ""}
          onChange={(event) => setDraft({ ...draft, shelf: event.target.value || null })}
          className="mt-1 h-9 w-full rounded-[6px] border border-input bg-background px-3 text-sm font-normal"
          data-testid={`${prefix}-shelf-select`}
        >
          <option value="">Sem prateleira</option>
          {currentShelfMissing && draft.shelf && <option value={draft.shelf}>{draft.shelf}</option>}
          {customShelves.map((shelf) => (
            <option key={shelf.id} value={shelf.name}>
              {shelf.name}
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-1.5">
        <span className="block text-sm font-bold">Avaliação e favorito</span>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-input bg-background px-3 py-2">
          <div className="flex items-center gap-1" role="group" aria-label="Nota em estrelas">
            {[1, 2, 3, 4, 5].map((star) => {
              const active = (draft.rating ?? 0) >= star;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      rating: prev.rating === star ? null : star,
                    }))
                  }
                  className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus:ring-1 focus:ring-primary"
                  aria-label={`${star} ${star === 1 ? "estrela" : "estrelas"}`}
                  aria-pressed={draft.rating === star}
                  data-testid={`${prefix}-star-${star}`}
                >
                  <Star
                    size={18}
                    className={
                      active
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/35 hover:text-amber-400"
                    }
                  />
                </button>
              );
            })}
            <span className="ml-1.5 text-xs font-medium text-muted-foreground">
              {draft.rating ? `${draft.rating}/5` : "Sem nota"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, favorite: !prev.favorite }))}
            className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
              draft.favorite
                ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
            aria-pressed={Boolean(draft.favorite)}
            data-testid={`${prefix}-favorite-toggle`}
          >
            <Heart size={14} className={draft.favorite ? "fill-rose-500 text-rose-500" : ""} />
            {draft.favorite ? "Favorito" : "Favoritar"}
          </button>
        </div>
      </div>

      {showReviewField && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${prefix}-review-input`} className="text-sm font-bold">
              Resenha (opcional)
            </label>
            <span className="font-mono text-[11px] text-muted-foreground">
              {reviewText.length}/{MAX_REVIEW_LENGTH}
            </span>
          </div>
          <Textarea
            id={`${prefix}-review-input`}
            value={reviewText}
            onChange={(event) => setDraft({ ...draft, review: event.target.value })}
            maxLength={MAX_REVIEW_LENGTH}
            placeholder="Escreva o que achou deste livro (até 1000 caracteres)..."
            className="min-h-28 resize-y"
            data-testid={`${prefix}-review-input`}
          />
        </div>
      )}

      <ThemeTagPicker value={draft.challenge_tags} onChange={(challenge_tags) => setDraft({ ...draft, challenge_tags })} />

      <Button type="submit" disabled={mutation.isPending} className="w-full" data-testid="book-form-submit-button">
        {mutation.isPending ? "Salvando..." : book ? "Salvar alterações" : "Adicionar à estante"}
      </Button>
    </form>
  );
}
