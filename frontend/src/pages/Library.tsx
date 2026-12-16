import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Layers, LoaderCircle, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Book, BookStatus, GoogleBookResult, GoogleBooksSearchResponse } from "@/lib/types";
import BookForm from "@/components/books/BookForm";
import AppShell from "@/components/layout/AppShell";
import ProgressControl from "@/components/books/ProgressControl";
import BookshelfView from "@/components/books/BookshelfView";
import DeleteBookDialog from "@/components/books/DeleteBookDialog";

const statusLabel: Record<BookStatus, string> = {
  unread: "Quero ler",
  reading: "Lendo agora",
  finished: "Concluído",
};
const statusStyle: Record<BookStatus, string> = {
  unread: "bg-amber-100 text-amber-950 border-amber-300",
  reading: "bg-violet-100 text-violet-950 border-violet-300",
  finished: "bg-emerald-100 text-emerald-950 border-emerald-300",
};

function Cover({
  book,
  result,
  interactive = false,
}: {
  book?: Book;
  result?: GoogleBookResult;
  interactive?: boolean;
}) {
  const title = book?.title || result?.title || "Livro";
  const cover = book?.cover_url || result?.cover_url;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cover]);

  const hoverEffect = interactive ? "transition duration-300 group-hover/cover:scale-[1.04]" : "";

  return cover && !failed ? (
    <img
      src={cover}
      alt={`Capa de ${title}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-52 w-full rounded-xl object-cover ${hoverEffect}`}
      data-testid={`library-cover-${book?.id || result?.volume_id}`}
    />
  ) : (
    <div
      className={`grid h-52 w-full place-items-center rounded-xl bg-[var(--lavender)] p-4 text-center font-serif text-xl font-black ${hoverEffect}`}
      data-testid={`library-cover-fallback-${book?.id || result?.volume_id}`}
    >
      {title}
    </div>
  );
}

export default function Library() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get("add") === "1");
  const [status, setStatus] = useState<BookStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GoogleBookResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [view, setView] = useState<"covers" | "shelf">("covers");
  const [toDelete, setToDelete] = useState<Book | null>(null);

  const books = useQuery({
    queryKey: ["books", status],
    queryFn: () => apiGet<Book[]>(status === "all" ? "/books" : `/books?status=${status}`),
  });
  const allBooks = useQuery({
    queryKey: ["books", "all"],
    queryFn: () => apiGet<Book[]>("/books"),
  });

  const client = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (book: Book) => apiDelete<void>(`/books/${book.id}`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      void client.invalidateQueries({ queryKey: ["challenges"] });
      void client.invalidateQueries({ queryKey: ["quotes"] });
      toast.success("Livro removido da estante");
      setToDelete(null);
    },
    onError: () => toast.error("Não foi possível excluir o livro."),
  });

  const searchMutation = useMutation({
    mutationFn: () => apiGet<GoogleBooksSearchResponse>(`/books/search?q=${encodeURIComponent(query.trim())}`),
    onSuccess: (data) => {
      setSearchResults(data.items);
      setSearched(true);
      if (data.provider === "openlibrary") {
        toast.info("Resultados via Open Library", {
          description: "O Google Books não respondeu, então usamos a Open Library.",
        });
      }
      if (data.provider === "saved") {
        toast.info("Provedores temporariamente indisponíveis", {
          description: "Exibindo seus livros já salvos.",
        });
      }
    },
  });

  const importMutation = useMutation({
    mutationFn: ({ result, nextStatus }: { result: GoogleBookResult; nextStatus: BookStatus }) =>
      apiPost<Book>("/books/import", {
        volume_id: result.volume_id,
        provider: result.provider === "openlibrary" ? "openlibrary" : "google",
        status: nextStatus,
        title: result.title,
        author: result.author,
        cover_url: result.cover_url,
        pages: result.pages,
        genre: result.genre,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      toast.success("Livro salvo na sua estante");
    },
  });

  useEffect(() => {
    if (params.get("add") === "1") setOpen(true);
  }, [params]);

  const close = () => {
    setOpen(false);
    if (params.has("add")) {
      params.delete("add");
      setParams(params);
    }
  };

  const visibleBooks = books.data || [];
  const totalPagesRead = (allBooks.data || []).reduce((sum, book) => {
    const pagesRead =
      book.status === "finished"
        ? Math.max(book.pages || 0, book.current_page || 0)
        : book.current_page || 0;
    return sum + pagesRead;
  }, 0);

  return (
    <AppShell>
      <div className="space-y-8" data-testid="library-page">
        <section
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
          data-testid="library-header"
        >
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary" data-testid="library-overline">
              Minha estante
            </p>
            <h1 className="mt-2 font-serif text-4xl font-black" data-testid="library-title">
              Livros para viver devagar.
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground" data-testid="library-description">
              Uma prateleira viva para tudo que você quer ler, está lendo ou já terminou.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold shadow-sm"
              data-testid="library-pages-read"
            >
              <BookOpen size={15} className="text-primary" />
              <span>{totalPagesRead.toLocaleString("pt-BR")}</span>
              <span className="font-normal text-muted-foreground">páginas lidas</span>
            </div>
            <Button
              type="button"
              onClick={() => setOpen(true)}
              className="shadow-[4px_4px_0_var(--coral)]"
              data-testid="library-add-book-button"
            >
              <Plus size={16} /> Adicionar livro
            </Button>
          </div>
        </section>

        <div
          className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center"
          data-testid="library-toolbar"
        >
          <div className="flex flex-wrap gap-2" data-testid="status-filters">
            {(["all", "unread", "reading", "finished"] as const).map((value) => (
              <button
                type="button"
                key={value}
                onClick={() => setStatus(value)}
                className={`rounded-full border px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5 ${
                  status === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:bg-secondary"
                }`}
                data-testid={value === "all" ? "filter-status-all" : `filter-status-${value}`}
              >
                {value === "all" ? "Todos" : statusLabel[value]}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div
              className="flex overflow-hidden rounded-full border border-border bg-card"
              role="group"
              aria-label="Modo de visualização"
              data-testid="view-toggle"
            >
              <button
                type="button"
                onClick={() => setView("covers")}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold transition ${
                  view === "covers" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
                }`}
                aria-pressed={view === "covers"}
                data-testid="view-toggle-covers"
              >
                <Layers size={14} /> Visão Capas
              </button>
              <button
                type="button"
                onClick={() => setView("shelf")}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold transition ${
                  view === "shelf" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"
                }`}
                aria-pressed={view === "shelf"}
                data-testid="view-toggle-shelf"
              >
                <BookOpen size={14} /> Visão Estante
              </button>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="library-count">
              <SlidersHorizontal size={15} /> {visibleBooks.length} títulos
            </div>
          </div>
        </div>

        {books.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-muted-foreground" data-testid="library-loading-state">
            <LoaderCircle className="animate-spin" size={18} /> Abrindo a estante...
          </div>
        ) : visibleBooks.length === 0 ? (
          <Card className="border-dashed bg-card/60" data-testid="library-empty-state">
            <CardContent className="flex flex-col items-center justify-center gap-4 py-20 text-center">
              <BookOpen size={34} className="text-primary" />
              <h2 className="font-serif text-2xl font-bold" data-testid="library-empty-title">
                Sua estante está esperando uma primeira história.
              </h2>
              <p className="max-w-md text-sm text-muted-foreground" data-testid="library-empty-message">
                Busque no Google Books ou cadastre manualmente — o importante é deixar a próxima leitura à vista.
              </p>
              <Button type="button" onClick={() => setOpen(true)} data-testid="library-empty-action">
                <Plus size={16} /> Escolher primeiro livro
              </Button>
            </CardContent>
          </Card>
        ) : view === "shelf" ? (
          <BookshelfView books={visibleBooks} onOpen={(book) => navigate(`/library/${book.id}`)} />
        ) : (
          <div
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
            data-testid="library-book-grid"
          >
            {visibleBooks.map((book) => (
              <Card
                key={book.id}
                className="group border-border/70 bg-card transition duration-200 hover:-translate-y-1 hover:shadow-xl"
                data-testid={`book-card-${book.id}`}
              >
                <CardContent className="relative space-y-3 p-3">
                  <Link
                    to={`/library/${book.id}`}
                    className="group/cover block overflow-hidden rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
                    aria-label={`Abrir universo de ${book.title}`}
                  >
                    <Cover book={book} interactive />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setEditing(book)}
                    className="absolute right-5 top-5 z-10 grid size-8 place-items-center rounded-full bg-background/90 shadow-md backdrop-blur transition-[transform,background-color] hover:scale-105 hover:bg-background"
                    aria-label={`Editar ${book.title}`}
                    data-testid={`book-edit-${book.id}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(book)}
                    className="absolute right-14 top-5 z-10 grid size-8 place-items-center rounded-full bg-background/90 shadow-md backdrop-blur transition-[transform,background-color] hover:scale-105 hover:bg-background"
                    aria-label={`Excluir ${book.title}`}
                    data-testid={`book-delete-${book.id}`}
                  >
                    <Trash2 size={14} className="text-destructive" />
                  </button>
                  <div>
                    <div
                      className={`mb-2 inline-flex rounded-full border px-2 py-1 text-[10px] font-black uppercase tracking-wide ${statusStyle[book.status]}`}
                      data-testid={`book-status-${book.id}`}
                    >
                      {statusLabel[book.status]}
                    </div>
                    {book.challenge_tags?.length > 0 && (
                      <p className="mb-1 text-[10px] font-semibold text-muted-foreground" data-testid={`book-tags-${book.id}`}>
                        {book.challenge_tags.length} desafio{book.challenge_tags.length > 1 ? "s" : ""}
                      </p>
                    )}
                    <h3 className="line-clamp-2 font-serif text-lg font-bold leading-tight" data-testid={`book-title-${book.id}`}>
                      {book.title}
                    </h3>
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground" data-testid={`book-author-${book.id}`}>
                      {book.author}
                    </p>
                  </div>
                  <div data-testid={`book-progress-${book.id}`}>
                    <div className="mb-1 flex justify-between text-[10px] font-bold text-muted-foreground">
                      <span>
                        {book.current_page}/{book.pages || "?"} pág.
                      </span>
                      <span>{Math.round(book.progress)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-secondary">
                      <div className="h-1.5 rounded-full bg-primary" style={{ width: `${book.progress}%` }} />
                    </div>
                  </div>
                  {book.status !== "finished" && <ProgressControl book={book} compact />}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={open} onOpenChange={(value) => (value ? setOpen(true) : close())}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="add-book-dialog">
            <DialogHeader>
              <DialogTitle className="font-serif text-3xl" data-testid="add-book-dialog-title">
                Adicionar uma nova leitura
              </DialogTitle>
              <DialogDescription data-testid="add-book-dialog-description">
                Encontre no catálogo ou preencha os detalhes do seu jeito.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-7 md:grid-cols-[1.15fr_.85fr]">
              <section data-testid="google-books-search-section">
                <div className="flex gap-2">
                  <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && query.trim().length > 1) searchMutation.mutate();
                    }}
                    placeholder="Título, autor ou ISBN"
                    data-testid="google-books-search-input"
                  />
                  <Button
                    type="button"
                    onClick={() => searchMutation.mutate()}
                    disabled={searchMutation.isPending || query.trim().length < 2}
                    data-testid="google-books-search-submit"
                  >
                    <Search size={15} /> Buscar
                  </Button>
                </div>
                {searchMutation.isPending && (
                  <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground" data-testid="google-books-search-loading">
                    <LoaderCircle className="animate-spin" size={15} /> Procurando nas prateleiras...
                  </p>
                )}
                {searched && searchResults.length === 0 && (
                  <p className="mt-5 text-sm text-muted-foreground" data-testid="google-books-search-empty">
                    Nenhum livro encontrado. Tente outro termo ou cadastre manualmente.
                  </p>
                )}
                <div className="mt-5 space-y-3" data-testid="google-books-results">
                  {searchResults.map((result) => (
                    <div
                      key={result.volume_id}
                      className="flex gap-3 rounded-xl border border-border p-3"
                      data-testid={`google-book-result-${result.volume_id}`}
                    >
                      <div className="w-14 shrink-0">
                        <Cover result={result} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 text-sm font-bold" data-testid={`google-book-result-title-${result.volume_id}`}>
                          {result.title}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground" data-testid={`google-book-result-author-${result.volume_id}`}>
                          {result.author}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground" data-testid={`google-book-result-pages-${result.volume_id}`}>
                          {result.pages ? `${result.pages} páginas` : "Páginas não informadas"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => importMutation.mutate({ result, nextStatus: "unread" })}
                            data-testid={`google-book-add-unread-${result.volume_id}`}
                          >
                            Quero ler
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => importMutation.mutate({ result, nextStatus: "reading" })}
                            data-testid={`google-book-add-reading-${result.volume_id}`}
                          >
                            Começar agora
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section
                className="border-t border-border pt-5 md:border-l md:border-t-0 md:pl-7 md:pt-0"
                data-testid="manual-book-section"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-serif text-xl font-bold" data-testid="manual-book-title">
                      Cadastro manual
                    </h3>
                    <p className="text-xs text-muted-foreground" data-testid="manual-book-description">
                      Para livros fora do catálogo.
                    </p>
                  </div>
                  <X size={16} className="text-muted-foreground" />
                </div>
                <BookForm onDone={close} />
              </section>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={editing !== null} onOpenChange={(value) => { if (!value) setEditing(null); }}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" data-testid="edit-book-dialog">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl" data-testid="edit-book-dialog-title">
                Detalhes do livro
              </DialogTitle>
              <DialogDescription>Ajuste os dados e marque os desafios deste livro.</DialogDescription>
            </DialogHeader>
            {editing && (
              <div className="space-y-4">
                <BookForm key={editing.id} book={editing} onDone={() => setEditing(null)} />
                <Button
                  type="button"
                  variant="destructive"
                  className="w-full"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    setToDelete(editing);
                    setEditing(null);
                  }}
                  data-testid="edit-book-delete-button"
                >
                  <Trash2 size={15} /> Excluir este livro
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <DeleteBookDialog
          book={toDelete}
          pending={deleteMutation.isPending}
          onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
          onOpenChange={(value) => {
            if (!value) setToDelete(null);
          }}
        />
      </div>
    </AppShell>
  );
}
