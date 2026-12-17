import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calendar,
  ExternalLink,
  FolderPlus,
  Layers,
  Plus,
  SlidersHorizontal,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Book, CustomShelf } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type GroupMode = "all" | "year" | "genre" | "custom";

interface SpinePalette {
  from: string;
  to: string;
  text: string;
}

// Paleta fixa inspirada diretamente nas cores oficiais do Lumina
const LUMINA_SPINE_PALETTES: SpinePalette[] = [
  { from: "#6A43A6", to: "#49297B", text: "#FFF9F0" }, // Roxo Lumina (primary)
  { from: "#F2C44B", to: "#D49B20", text: "#211D3A" }, // Marigold
  { from: "#E05A47", to: "#B63D2C", text: "#FFF9F0" }, // Coral
  { from: "#7ED9B0", to: "#4FB388", text: "#182B22" }, // Menta
  { from: "#B79AFF", to: "#8E6CE6", text: "#211D3A" }, // Lavanda
  { from: "#362F5B", to: "#211D3A", text: "#F8F3E8" }, // Índigo (ink)
];

const SPINE_MIN_W = 32;
const SPINE_MAX_W = 56;
const SPINE_GAP = 6;
const UNASSIGNED_YEAR_KEY = "__no_year__";
const UNASSIGNED_SHELF_KEY = "__no_shelf__";

interface ShelfGroup {
  key: string;
  label: string;
  books: Book[];
  customShelfId?: string;
  isUnassigned?: boolean;
}

interface ReorderPayloadItem {
  book_id: string;
  shelf_order: number;
  reading_year?: number | null;
  genre?: string;
  shelf?: string | null;
}

function hashId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getSpineWidth(book: Book): number {
  const pages = book.pages > 0 ? book.pages : 300;
  const raw = SPINE_MIN_W + ((pages - 100) / 850) * (SPINE_MAX_W - SPINE_MIN_W);
  return Math.round(Math.max(SPINE_MIN_W, Math.min(SPINE_MAX_W, raw)));
}

function getSpineHeight(book: Book): number {
  return 164 + (hashId(book.id) % 19); // variação natural entre 164px e 182px
}

function assignRowPalettes(rowBooks: Book[]): SpinePalette[] {
  const chosenIndices: number[] = [];
  return rowBooks.map((book) => {
    const base = hashId(book.id) % LUMINA_SPINE_PALETTES.length;
    const recent = new Set(chosenIndices.slice(-2));
    let picked = base;
    if (recent.has(picked)) {
      for (let step = 1; step < LUMINA_SPINE_PALETTES.length; step += 1) {
        const candidate = (base + step) % LUMINA_SPINE_PALETTES.length;
        if (!recent.has(candidate)) {
          picked = candidate;
          break;
        }
      }
    }
    chosenIndices.push(picked);
    return LUMINA_SPINE_PALETTES[picked];
  });
}

function packBooksIntoRows(books: Book[], containerWidth: number): Book[][] {
  if (books.length === 0) return [];
  const usableWidth = Math.max(240, containerWidth - 24);
  const rows: Book[][] = [];
  let current: Book[] = [];
  let used = 0;

  for (const book of books) {
    const width = getSpineWidth(book);
    const needed = current.length === 0 ? width : width + SPINE_GAP;
    if (current.length > 0 && used + needed > usableWidth) {
      rows.push(current);
      current = [book];
      used = width;
    } else {
      current.push(book);
      used += needed;
    }
  }
  if (current.length > 0) rows.push(current);
  return rows;
}

function sortShelfBooks(items: Book[]): Book[] {
  return [...items].sort((a, b) => {
    const orderA = a.shelf_order ?? 0;
    const orderB = b.shelf_order ?? 0;
    if (orderA !== orderB) return orderA - orderB;
    return b.updated_at.localeCompare(a.updated_at);
  });
}

function Spine({
  book,
  palette,
  organizeMode,
  isDragging,
  isDropTarget,
  onClick,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  book: Book;
  palette: SpinePalette;
  organizeMode: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onClick: () => void;
  onDragStart: (event: React.DragEvent) => void;
  onDragEnd: () => void;
  onDragOver: (event: React.DragEvent) => void;
  onDrop: (event: React.DragEvent) => void;
}) {
  const width = getSpineWidth(book);
  const height = getSpineHeight(book);
  const reading = book.status === "reading";

  return (
    <button
      type="button"
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onClick}
      title={`${book.title} — ${book.author}${book.reading_year ? ` (${book.reading_year})` : ""}`}
      aria-label={organizeMode ? `Mover ${book.title}` : `Abrir detalhes de ${book.title}`}
      className={`group relative flex shrink-0 flex-col items-center justify-between overflow-hidden rounded-t-[3px] transition-transform duration-150 hover:-translate-y-1.5 hover:z-10 focus-visible:-translate-y-1.5 ${
        organizeMode ? "cursor-grab active:cursor-grabbing ring-1 ring-primary/40" : "cursor-grab active:cursor-grabbing"
      } ${isDragging ? "opacity-40" : ""} ${
        isDropTarget ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""
      }`}
      style={{
        width,
        height,
        background: `linear-gradient(180deg, ${palette.from}, ${palette.to})`,
        color: palette.text,
      }}
      data-testid={`book-spine-${book.id}`}
    >
      <span className="pointer-events-none absolute inset-y-0 left-1 w-px bg-white/25" />
      <span className="pointer-events-none absolute inset-y-0 right-1 w-px bg-black/20" />
      <span
        className="mt-2.5 w-6 overflow-hidden text-center font-serif text-[11px] font-bold whitespace-nowrap"
        style={{
          maxHeight: height - 38,
          writingMode: "vertical-rl",
          textOrientation: "mixed",
        }}
        data-testid={`book-spine-title-${book.id}`}
      >
        {book.title}
      </span>
      {reading ? (
        <span
          className="mb-1.5 rounded-full bg-background/85 p-0.5 text-foreground shadow-sm"
          data-testid={`book-spine-reading-${book.id}`}
        >
          <Bookmark size={9} fill="currentColor" />
        </span>
      ) : (
        <span
          className="mb-1.5 h-1 w-1.5 rounded-full"
          style={{ background: palette.text, opacity: 0.4 }}
        />
      )}
    </button>
  );
}

export default function BookshelfView({
  books,
  onOpen,
}: {
  books: Book[];
  onOpen: (book: Book) => void;
}) {
  const client = useQueryClient();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const [containerWidth, setContainerWidth] = useState(1040);
  const [groupMode, setGroupMode] = useState<GroupMode>(() => {
    if (typeof window === "undefined") return "all";
    const saved = localStorage.getItem("lumina-shelf-group");
    if (saved === "year" || saved === "genre" || saved === "custom" || saved === "all") {
      return saved;
    }
    return "all";
  });
  const [organizeMode, setOrganizeMode] = useState(false);

  const [draggedBookId, setDraggedBookId] = useState<string | null>(null);
  const [overGroupKey, setOverGroupKey] = useState<string | null>(null);
  const [overBookId, setOverBookId] = useState<string | null>(null);

  const [extraYears, setExtraYears] = useState<number[]>(() => [new Date().getFullYear()]);
  const [extraGenres, setExtraGenres] = useState<string[]>([]);
  const [newShelfOpen, setNewShelfOpen] = useState(false);
  const [newShelfInput, setNewShelfInput] = useState("");

  const [movingBook, setMovingBook] = useState<Book | null>(null);
  const [moveYear, setMoveYear] = useState("");
  const [moveGenre, setMoveGenre] = useState("");
  const [moveShelf, setMoveShelf] = useState("");

  useEffect(() => {
    localStorage.setItem("lumina-shelf-group", groupMode);
  }, [groupMode]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setContainerWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const customShelvesQuery = useQuery({
    queryKey: ["custom-shelves"],
    queryFn: () => apiGet<CustomShelf[]>("/books/shelves"),
  });

  const customShelves = customShelvesQuery.data || [];

  const createShelfMutation = useMutation({
    mutationFn: (name: string) => apiPost<CustomShelf>("/books/shelves", { name }),
    onSuccess: (created) => {
      void client.invalidateQueries({ queryKey: ["custom-shelves"] });
      toast.success(`Prateleira "${created.name}" criada`);
      setNewShelfInput("");
      setNewShelfOpen(false);
    },
    onError: () => toast.error("Não foi possível criar essa prateleira (verifique se o nome já existe)."),
  });

  const deleteShelfMutation = useMutation({
    mutationFn: (shelfId: string) => apiDelete<void>(`/books/shelves/${shelfId}`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["custom-shelves"] });
      void client.invalidateQueries({ queryKey: ["books"] });
      toast.success("Prateleira removida (seus livros continuam na estante)");
    },
    onError: () => toast.error("Não foi possível remover a prateleira."),
  });

  const reorderMutation = useMutation({
    mutationFn: (items: ReorderPayloadItem[]) => apiPatch<void>("/books/reorder", { items }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      toast.error("Não foi possível salvar a nova organização.");
    },
  });

  const updateBookMutation = useMutation({
    mutationFn: ({
      bookId,
      payload,
    }: {
      bookId: string;
      payload: { reading_year?: number | null; genre?: string; shelf?: string | null };
    }) => apiPatch<Book>(`/books/${bookId}`, payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      toast.success("Livro atualizado na estante");
      setMovingBook(null);
    },
    onError: () => toast.error("Não foi possível atualizar o livro."),
  });

  const availableYears = useMemo(() => {
    const set = new Set<number>(extraYears);
    books.forEach((b) => {
      if (b.reading_year) set.add(b.reading_year);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [books, extraYears]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>(extraGenres);
    books.forEach((b) => {
      set.add((b.genre || "Ficção").trim() || "Ficção");
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [books, extraGenres]);

  const groups: ShelfGroup[] = useMemo(() => {
    if (groupMode === "all") {
      return [{ key: "all", label: "Estante completa", books: sortShelfBooks(books) }];
    }

    if (groupMode === "year") {
      const result: ShelfGroup[] = availableYears.map((year) => ({
        key: String(year),
        label: String(year),
        books: sortShelfBooks(books.filter((b) => b.reading_year === year)),
      }));
      const withoutYear = sortShelfBooks(books.filter((b) => !b.reading_year));
      if (withoutYear.length > 0 || result.length === 0) {
        result.push({
          key: UNASSIGNED_YEAR_KEY,
          label: "Sem ano de leitura",
          books: withoutYear,
          isUnassigned: true,
        });
      }
      return result;
    }

    if (groupMode === "genre") {
      return availableGenres.map((genre) => ({
        key: genre,
        label: genre,
        books: sortShelfBooks(books.filter((b) => ((b.genre || "Ficção").trim() || "Ficção") === genre)),
      }));
    }

    // Prateleiras personalizadas
    const shelfNames = new Set(customShelves.map((s) => s.name));
    const result: ShelfGroup[] = customShelves.map((shelf) => ({
      key: shelf.name,
      label: shelf.name,
      customShelfId: shelf.id,
      books: sortShelfBooks(books.filter((b) => b.shelf === shelf.name)),
    }));
    const unassigned = sortShelfBooks(books.filter((b) => !b.shelf || !shelfNames.has(b.shelf)));
    result.push({
      key: UNASSIGNED_SHELF_KEY,
      label: "Sem prateleira",
      books: unassigned,
      isUnassigned: true,
    });
    return result;
  }, [availableGenres, availableYears, books, customShelves, groupMode]);

  const applyMoveOrReorder = (
    sourceBookId: string,
    targetGroupKey: string,
    beforeBookId?: string,
  ) => {
    const sourceBook = books.find((b) => b.id === sourceBookId);
    if (!sourceBook) return;

    const targetGroup = groups.find((g) => g.key === targetGroupKey);
    if (!targetGroup) return;

    const nextList = targetGroup.books.filter((b) => b.id !== sourceBookId);
    if (beforeBookId && beforeBookId !== sourceBookId) {
      const insertAt = nextList.findIndex((b) => b.id === beforeBookId);
      if (insertAt >= 0) {
        nextList.splice(insertAt, 0, sourceBook);
      } else {
        nextList.push(sourceBook);
      }
    } else {
      nextList.push(sourceBook);
    }

    const groupFieldPatch: Partial<Pick<Book, "reading_year" | "genre" | "shelf">> = {};
    if (groupMode === "year") {
      groupFieldPatch.reading_year =
        targetGroupKey === UNASSIGNED_YEAR_KEY ? null : Number(targetGroupKey);
    } else if (groupMode === "genre") {
      groupFieldPatch.genre = targetGroupKey;
    } else if (groupMode === "custom") {
      groupFieldPatch.shelf = targetGroupKey === UNASSIGNED_SHELF_KEY ? null : targetGroupKey;
    }

    const payloadItems: ReorderPayloadItem[] = nextList.map((book, index) => {
      const item: ReorderPayloadItem = {
        book_id: book.id,
        shelf_order: index + 1,
      };
      if (book.id === sourceBookId) {
        if ("reading_year" in groupFieldPatch) item.reading_year = groupFieldPatch.reading_year;
        if ("genre" in groupFieldPatch && groupFieldPatch.genre) item.genre = groupFieldPatch.genre;
        if ("shelf" in groupFieldPatch) item.shelf = groupFieldPatch.shelf;
      }
      return item;
    });

    const patchById = new Map(payloadItems.map((item) => [item.book_id, item]));
    client.setQueriesData<Book[]>({ queryKey: ["books"] }, (prev) => {
      if (!prev) return prev;
      return prev.map((book) => {
        const update = patchById.get(book.id);
        if (!update) return book;
        return {
          ...book,
          shelf_order: update.shelf_order,
          ...("reading_year" in update ? { reading_year: update.reading_year } : {}),
          ...("genre" in update && update.genre ? { genre: update.genre } : {}),
          ...("shelf" in update ? { shelf: update.shelf } : {}),
        };
      });
    });

    reorderMutation.mutate(payloadItems);
  };

  const openMoveDialog = (book: Book) => {
    setMovingBook(book);
    setMoveYear(book.reading_year ? String(book.reading_year) : "");
    setMoveGenre(book.genre || "Ficção");
    setMoveShelf(book.shelf || "");
  };

  const shiftBookInCurrentGroup = (book: Book, delta: -1 | 1) => {
    const group = groups.find((g) => g.books.some((item) => item.id === book.id));
    if (!group) return;
    const index = group.books.findIndex((item) => item.id === book.id);
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= group.books.length) return;

    const reordered = [...group.books];
    const [removed] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, removed);

    const payloadItems: ReorderPayloadItem[] = reordered.map((item, idx) => ({
      book_id: item.id,
      shelf_order: idx + 1,
    }));

    const orderMap = new Map(payloadItems.map((item) => [item.book_id, item.shelf_order]));
    client.setQueriesData<Book[]>({ queryKey: ["books"] }, (prev) =>
      prev ? prev.map((b) => (orderMap.has(b.id) ? { ...b, shelf_order: orderMap.get(b.id) } : b)) : prev,
    );
    reorderMutation.mutate(payloadItems);
  };

  const handleAddBucket = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = newShelfInput.trim();
    if (!cleaned) return;

    if (groupMode === "custom") {
      createShelfMutation.mutate(cleaned);
      return;
    }

    if (groupMode === "year") {
      const parsed = Number(cleaned);
      if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
        toast.error("Informe um ano válido (ex.: 2025).");
        return;
      }
      setExtraYears((prev) => (prev.includes(parsed) ? prev : [...prev, parsed]));
      toast.success(`Prateleira do ano ${parsed} pronta para receber livros`);
      setNewShelfInput("");
      setNewShelfOpen(false);
      return;
    }

    if (groupMode === "genre") {
      setExtraGenres((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
      toast.success(`Prateleira "${cleaned}" pronta para receber livros`);
      setNewShelfInput("");
      setNewShelfOpen(false);
    }
  };

  const groupTabs: Array<{ id: GroupMode; label: string; icon: typeof Layers }> = [
    { id: "all", label: "Livre", icon: Layers },
    { id: "year", label: "Por ano", icon: Calendar },
    { id: "genre", label: "Por gênero", icon: Tag },
    { id: "custom", label: "Minhas prateleiras", icon: FolderPlus },
  ];

  const addButtonLabel =
    groupMode === "year"
      ? "Adicionar ano"
      : groupMode === "genre"
        ? "Novo gênero"
        : "Nova prateleira";

  return (
    <div ref={containerRef} className="space-y-6" data-testid="library-shelf-view">
      {/* Barra de organização da estante */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border/80 bg-card/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {groupTabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setGroupMode(id)}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                groupMode === id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
              data-testid={`shelf-group-${id}`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {groupMode !== "all" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setNewShelfInput(groupMode === "year" ? String(new Date().getFullYear() - 1) : "");
                setNewShelfOpen(true);
              }}
            >
              <Plus size={13} /> {addButtonLabel}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant={organizeMode ? "default" : "outline"}
            onClick={() => setOrganizeMode((prev) => !prev)}
          >
            <SlidersHorizontal size={13} />
            {organizeMode ? "Concluir organização" : "Organizar livros"}
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {organizeMode
          ? "Modo organizar ativo: toque em qualquer lombada para mover de prateleira, definir o ano/gênero ou trocar a ordem."
          : "Dica: arraste qualquer livro para mudar a ordem ou trocar de prateleira — no celular, use o botão \"Organizar livros\"."}
      </p>

      {/* Prateleiras agrupadas */}
      <div className="space-y-10">
        {groups.map((group) => {
          const rows = packBooksIntoRows(group.books, containerWidth);
          const isGroupDropTarget = overGroupKey === group.key && draggedBookId !== null;

          return (
            <section
              key={group.key}
              onDragOver={(event) => {
                event.preventDefault();
                setOverGroupKey(group.key);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setOverGroupKey((prev) => (prev === group.key ? null : prev));
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                const droppedId = event.dataTransfer.getData("text/plain") || draggedBookId;
                setDraggedBookId(null);
                setOverGroupKey(null);
                setOverBookId(null);
                if (droppedId) applyMoveOrReorder(droppedId, group.key);
              }}
              className={`rounded-[10px] transition-colors ${
                isGroupDropTarget ? "bg-primary/5 ring-1 ring-primary/50" : ""
              }`}
              data-testid={`library-shelf-group-${group.key}`}
            >
              {groupMode !== "all" && (
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-serif text-xl font-bold">{group.label}</h2>
                    <span className="font-mono text-xs text-muted-foreground">
                      {group.books.length} {group.books.length === 1 ? "livro" : "livros"}
                    </span>
                  </div>
                  {group.customShelfId && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remover a prateleira "${group.label}"? Os livros continuam salvos.`)) {
                          deleteShelfMutation.mutate(group.customShelfId!);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Remover prateleira ${group.label}`}
                    >
                      <Trash2 size={13} /> Remover
                    </button>
                  )}
                </div>
              )}

              {rows.length === 0 ? (
                <div className="relative">
                  <div className="flex min-h-[120px] items-center justify-center rounded-t-[6px] border border-dashed border-border/80 bg-secondary/20 px-4 text-center text-xs text-muted-foreground">
                    Arraste livros para esta prateleira ou use &ldquo;Organizar livros&rdquo;.
                  </div>
                  <div className="h-2.5 rounded-b-md bg-gradient-to-b from-[#a0714f] to-[#7d5233] shadow-[0_6px_12px_rgba(0,0,0,0.22)]" />
                  <div className="h-1.5 rounded-b-lg bg-[#5c3a20]/60" />
                </div>
              ) : (
                <div className="space-y-6">
                  {rows.map((rowBooks, rowIndex) => {
                    const rowPalettes = assignRowPalettes(rowBooks);
                    return (
                      <div key={`${group.key}-row-${rowIndex}`} className="relative">
                        <div className="flex min-h-[188px] items-end gap-[6px] px-3 pb-0">
                          {rowBooks.map((book, idx) => (
                            <Spine
                              key={book.id}
                              book={book}
                              palette={rowPalettes[idx]}
                              organizeMode={organizeMode}
                              isDragging={draggedBookId === book.id}
                              isDropTarget={overBookId === book.id && draggedBookId !== book.id}
                              onClick={() => {
                                if (draggingRef.current) return;
                                if (organizeMode) {
                                  openMoveDialog(book);
                                } else {
                                  onOpen(book);
                                }
                              }}
                              onDragStart={(event) => {
                                draggingRef.current = true;
                                setDraggedBookId(book.id);
                                event.dataTransfer.effectAllowed = "move";
                                event.dataTransfer.setData("text/plain", book.id);
                              }}
                              onDragEnd={() => {
                                setTimeout(() => {
                                  draggingRef.current = false;
                                }, 80);
                                setDraggedBookId(null);
                                setOverGroupKey(null);
                                setOverBookId(null);
                              }}
                              onDragOver={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                setOverGroupKey(group.key);
                                setOverBookId(book.id);
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                const droppedId =
                                  event.dataTransfer.getData("text/plain") || draggedBookId;
                                setDraggedBookId(null);
                                setOverGroupKey(null);
                                setOverBookId(null);
                                if (droppedId && droppedId !== book.id) {
                                  applyMoveOrReorder(droppedId, group.key, book.id);
                                }
                              }}
                            />
                          ))}
                        </div>
                        <div className="h-2.5 rounded-b-md bg-gradient-to-b from-[#a0714f] to-[#7d5233] shadow-[0_6px_12px_rgba(0,0,0,0.22)]" />
                        <div className="h-1.5 rounded-b-lg bg-[#5c3a20]/60" />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Modal para criar nova prateleira / ano / gênero */}
      <Dialog open={newShelfOpen} onOpenChange={setNewShelfOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">{addButtonLabel}</DialogTitle>
            <DialogDescription>
              {groupMode === "year"
                ? "Crie uma prateleira para o ano em que você leu os livros."
                : groupMode === "genre"
                  ? "Crie uma prateleira para um gênero e arraste seus livros para ela."
                  : "Dê um nome para sua prateleira personalizada (ex.: Favoritos, Releituras, Clube)."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddBucket} className="space-y-4">
            <Input
              type={groupMode === "year" ? "number" : "text"}
              value={newShelfInput}
              onChange={(e) => setNewShelfInput(e.target.value)}
              placeholder={
                groupMode === "year"
                  ? "Ex.: 2025"
                  : groupMode === "genre"
                    ? "Ex.: Distopia"
                    : "Ex.: Favoritos da vida"
              }
              maxLength={60}
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setNewShelfOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createShelfMutation.isPending}>
                {createShelfMutation.isPending ? "Criando..." : "Criar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal rápido de organização (ideal para celular ou ajustes pontuais) */}
      <Dialog open={movingBook !== null} onOpenChange={(open) => !open && setMovingBook(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Organizar livro</DialogTitle>
            <DialogDescription>
              {movingBook ? `${movingBook.title} — ${movingBook.author}` : ""}
            </DialogDescription>
          </DialogHeader>
          {movingBook && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const parsedYear = moveYear.trim() ? Number(moveYear.trim()) : null;
                if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)) {
                  toast.error("Informe um ano válido entre 1900 e 2100.");
                  return;
                }
                updateBookMutation.mutate({
                  bookId: movingBook.id,
                  payload: {
                    reading_year: parsedYear,
                    genre: moveGenre.trim() || "Ficção",
                    shelf: moveShelf.trim() || null,
                  },
                });
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Posição nesta prateleira
                </label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => shiftBookInCurrentGroup(movingBook, -1)}
                  >
                    <ArrowLeft size={14} /> Mover à esquerda
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => shiftBookInCurrentGroup(movingBook, 1)}
                  >
                    Mover à direita <ArrowRight size={14} />
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Ano de leitura
                </label>
                <Input
                  type="number"
                  min={1900}
                  max={2100}
                  value={moveYear}
                  onChange={(e) => setMoveYear(e.target.value)}
                  placeholder="Ex.: 2026 (deixe vazio para sem ano)"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Gênero
                </label>
                <Input
                  value={moveGenre}
                  onChange={(e) => setMoveGenre(e.target.value)}
                  list="lumina-genre-suggestions"
                  placeholder="Ex.: Fantasia, Romance, Distopia"
                  maxLength={80}
                />
                <datalist id="lumina-genre-suggestions">
                  {availableGenres.map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Prateleira personalizada
                </label>
                <select
                  value={moveShelf}
                  onChange={(e) => setMoveShelf(e.target.value)}
                  className="flex h-9 w-full rounded-[6px] border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring"
                >
                  <option value="">Sem prateleira</option>
                  {customShelves.map((shelf) => (
                    <option key={shelf.id} value={shelf.name}>
                      {shelf.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const target = movingBook;
                    setMovingBook(null);
                    onOpen(target);
                  }}
                >
                  <ExternalLink size={13} /> Abrir livro
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setMovingBook(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={updateBookMutation.isPending}>
                    {updateBookMutation.isPending ? "Salvando..." : "Salvar"}
                  </Button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
