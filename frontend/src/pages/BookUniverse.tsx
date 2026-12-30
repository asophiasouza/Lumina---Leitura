import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Heart,
  ImagePlus,
  LoaderCircle,
  Music,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPatch, apiPut } from "@/lib/api";
import type { Book, BookStatus } from "@/lib/types";
import AppShell from "@/components/layout/AppShell";
import BookForm from "@/components/books/BookForm";
import ProgressControl from "@/components/books/ProgressControl";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type BookWithReview = Book & { review?: string | null };

interface AestheticImage {
  id: string;
  image_url: string;
  caption?: string | null;
}

interface SoundtrackItem {
  id: string;
  title: string;
  url: string;
  note?: string | null;
}

interface BookUniverseData {
  book_id: string;
  user_id: string;
  aesthetics: AestheticImage[];
  soundtrack: SoundtrackItem[];
  vibe_notes?: string | null;
  updated_at?: string;
}

interface BookUniversePayload {
  aesthetics: AestheticImage[];
  soundtrack: SoundtrackItem[];
  vibe_notes: string | null;
}

const MAX_AESTHETICS = 16;
const MAX_SOUNDTRACK = 12;
const MAX_BASE64_LENGTH = 430_000;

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

function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function compressImageFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      el.src = objectUrl;
    });

    const render = (maxSide: number, quality: number) => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Falha ao preparar a imagem.");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", quality);
    };

    const attempts: Array<[number, number]> = [
      [960, 0.8],
      [820, 0.68],
      [680, 0.56],
      [540, 0.48],
    ];

    for (const [maxSide, quality] of attempts) {
      const dataUrl = render(maxSide, quality);
      if (dataUrl.length <= MAX_BASE64_LENGTH) return dataUrl;
    }

    throw new Error("Imagem grande demais mesmo após compressão.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getEmbedInfo(rawUrl: string): { embedUrl: string; height: number; label: string } | null {
  const url = rawUrl.trim();

  const spotifyMatch = url.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]+)/i,
  );
  if (spotifyMatch) {
    const kind = spotifyMatch[1].toLowerCase();
    const id = spotifyMatch[2];
    const height = kind === "playlist" || kind === "album" ? 352 : 152;
    return {
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
      height,
      label: "Spotify",
    };
  }

  const ytVideoMatch = url.match(
    /(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
  );
  if (ytVideoMatch) {
    return {
      embedUrl: `https://www.youtube.com/embed/${ytVideoMatch[1]}`,
      height: 210,
      label: "YouTube",
    };
  }

  const ytPlaylistMatch = url.match(/youtube\.com\/playlist\?.*?list=([a-zA-Z0-9_-]+)/i);
  if (ytPlaylistMatch) {
    return {
      embedUrl: `https://www.youtube.com/embed/videoseries?list=${ytPlaylistMatch[1]}`,
      height: 210,
      label: "YouTube Playlist",
    };
  }

  return null;
}

export default function BookUniverse() {
  const { bookId = "" } = useParams();
  const client = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [aesthetics, setAesthetics] = useState<AestheticImage[]>([]);
  const [soundtrack, setSoundtrack] = useState<SoundtrackItem[]>([]);
  const [vibeNotes, setVibeNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<AestheticImage | null>(null);
  const [captionDraft, setCaptionDraft] = useState("");
  const [editingBook, setEditingBook] = useState(false);

  const [trackOpen, setTrackOpen] = useState(false);
  const [trackTitle, setTrackTitle] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [trackNote, setTrackNote] = useState("");

  const bookQuery = useQuery({
    queryKey: ["book", bookId],
    queryFn: () => apiGet<BookWithReview>(`/books/${bookId}`),
    enabled: Boolean(bookId),
  });

  const universeQuery = useQuery({
    queryKey: ["book-universe", bookId],
    queryFn: () => apiGet<BookUniverseData>(`/books/${bookId}/universe`),
    enabled: Boolean(bookId),
  });

  useEffect(() => {
    if (!universeQuery.data) return;
    setAesthetics(universeQuery.data.aesthetics || []);
    setSoundtrack(universeQuery.data.soundtrack || []);
    setVibeNotes(universeQuery.data.vibe_notes || "");
    setNotesDirty(false);
  }, [universeQuery.data]);

  const quickBookMutation = useMutation({
    mutationFn: (data: { rating?: number | null; favorite?: boolean }) =>
      apiPatch<BookWithReview>(`/books/${bookId}`, data),
    onSuccess: (updated) => {
      client.setQueryData(["book", bookId], updated);
      void client.invalidateQueries({ queryKey: ["books"] });
    },
    onError: () => {
      toast.error("Não foi possível atualizar a avaliação.");
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: BookUniversePayload) =>
      apiPut<BookUniverseData>(`/books/${bookId}/universe`, payload),
    onSuccess: (saved) => {
      client.setQueryData(["book-universe", bookId], saved);
      setNotesDirty(false);
    },
    onError: () => {
      toast.error("Não foi possível salvar as alterações do universo.");
    },
  });

  const persistUniverse = (
    nextAesthetics: AestheticImage[],
    nextSoundtrack: SoundtrackItem[],
    nextNotes: string,
    successMessage?: string,
  ) => {
    setAesthetics(nextAesthetics);
    setSoundtrack(nextSoundtrack);
    setVibeNotes(nextNotes);
    saveMutation.mutate(
      {
        aesthetics: nextAesthetics,
        soundtrack: nextSoundtrack,
        vibe_notes: nextNotes.trim() || null,
      },
      {
        onSuccess: () => {
          if (successMessage) toast.success(successMessage);
        },
      },
    );
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MAX_AESTHETICS - aesthetics.length;
    if (remaining <= 0) {
      toast.info(`Você já atingiu o limite de ${MAX_AESTHETICS} imagens neste mural.`);
      return;
    }

    const chosen = Array.from(files).slice(0, remaining);
    if (files.length > remaining) {
      toast.info(`Adicionando as primeiras ${remaining} imagens (limite de ${MAX_AESTHETICS} por livro).`);
    }

    setUploading(true);
    try {
      const added: AestheticImage[] = [];
      for (const file of chosen) {
        if (!file.type.startsWith("image/")) continue;
        try {
          const compressed = await compressImageFile(file);
          added.push({ id: makeId(), image_url: compressed, caption: null });
        } catch {
          toast.error(`Não foi possível otimizar "${file.name}".`);
        }
      }

      if (added.length > 0) {
        persistUniverse(
          [...aesthetics, ...added],
          soundtrack,
          vibeNotes,
          added.length === 1 ? "Imagem adicionada ao moodboard" : `${added.length} imagens adicionadas ao moodboard`,
        );
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveImage = (id: string) => {
    const next = aesthetics.filter((item) => item.id !== id);
    if (selectedImage?.id === id) setSelectedImage(null);
    persistUniverse(next, soundtrack, vibeNotes, "Imagem removida do moodboard");
  };

  const handleSaveCaption = () => {
    if (!selectedImage) return;
    const cleaned = captionDraft.trim() || null;
    const next = aesthetics.map((item) =>
      item.id === selectedImage.id ? { ...item, caption: cleaned } : item,
    );
    setSelectedImage({ ...selectedImage, caption: cleaned });
    persistUniverse(next, soundtrack, vibeNotes, "Legenda salva");
  };

  const handleAddTrack = (event: React.FormEvent) => {
    event.preventDefault();
    const title = trackTitle.trim();
    const url = trackUrl.trim();
    const note = trackNote.trim() || null;

    if (!title || !url) {
      toast.error("Informe o nome e o link da música ou playlist.");
      return;
    }
    if (soundtrack.length >= MAX_SOUNDTRACK) {
      toast.info(`Limite de ${MAX_SOUNDTRACK} faixas/playlists por livro.`);
      return;
    }

    const next = [...soundtrack, { id: makeId(), title, url, note }];
    persistUniverse(aesthetics, next, vibeNotes, "Trilha adicionada ao livro");
    setTrackTitle("");
    setTrackUrl("");
    setTrackNote("");
    setTrackOpen(false);
  };

  const handleRemoveTrack = (id: string) => {
    const next = soundtrack.filter((item) => item.id !== id);
    persistUniverse(aesthetics, next, vibeNotes, "Item removido da trilha sonora");
  };

  const book = bookQuery.data;

  return (
    <AppShell>
      <div className="space-y-8 pb-12" data-testid="book-universe-page">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/library"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5 hover:bg-secondary"
          >
            <ArrowLeft size={15} /> Voltar para a estante
          </Link>

          {saveMutation.isPending && (
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <LoaderCircle size={14} className="animate-spin" /> Salvando universo...
            </span>
          )}
        </div>

        {bookQuery.isLoading ? (
          <div className="flex items-center gap-2 py-16 text-muted-foreground">
            <LoaderCircle className="animate-spin" size={18} /> Abrindo o universo deste livro...
          </div>
        ) : !book ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
              <BookOpen size={30} className="text-primary" />
              <h1 className="font-serif text-2xl font-bold">Livro não encontrado</h1>
              <Link
                to="/library"
                className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                Voltar para minha estante
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* Cabeçalho imersivo puxando a atmosfera da capa */}
            <section className="relative overflow-hidden rounded-[2rem] border border-border/80 bg-card shadow-lg">
              {book.cover_url ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-25 blur-3xl saturate-150"
                  style={{ backgroundImage: `url(${book.cover_url})` }}
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--lavender)]/40 via-transparent to-[var(--marigold)]/30"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card via-card/80 to-card/45"
              />

              <div className="relative grid gap-6 p-6 sm:grid-cols-[170px_1fr] sm:items-end sm:p-8">
                <div className="mx-auto w-40 shrink-0 sm:mx-0 sm:w-full">
                  {book.cover_url ? (
                    <img
                      src={book.cover_url}
                      alt={`Capa de ${book.title}`}
                      referrerPolicy="no-referrer"
                      className="aspect-[2/3] w-full rounded-2xl object-cover shadow-2xl ring-1 ring-black/10"
                    />
                  ) : (
                    <div className="grid aspect-[2/3] w-full place-items-center rounded-2xl bg-[var(--lavender)] p-4 text-center font-serif text-xl font-black shadow-xl">
                      {book.title}
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1 text-[11px] font-black uppercase tracking-wide ${statusStyle[book.status]}`}
                      >
                        {statusLabel[book.status]}
                      </span>
                      {book.genre && (
                        <span className="rounded-full border border-border/80 bg-background/70 px-3 py-1 text-xs font-semibold backdrop-blur">
                          {book.genre}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingBook(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/80 px-3 py-1.5 text-xs font-bold backdrop-blur transition hover:bg-background"
                      aria-label={`Editar ${book.title}`}
                    >
                      <Pencil size={13} /> Editar livro
                    </button>
                  </div>

                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
                      Universo da leitura
                    </p>
                    <h1 className="mt-1 font-serif text-3xl font-black leading-tight sm:text-5xl">
                      {book.title}
                    </h1>
                    <p className="mt-1 text-base text-muted-foreground">{book.author}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-background/75 px-3 py-1.5 backdrop-blur"
                      role="group"
                      aria-label={`Avaliação de ${book.title}`}
                      data-testid="book-universe-rating"
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = (book.rating ?? 0) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            disabled={quickBookMutation.isPending}
                            onClick={() =>
                              quickBookMutation.mutate({
                                rating: book.rating === star ? null : star,
                              })
                            }
                            className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus:ring-1 focus:ring-primary"
                            aria-label={`${star} ${star === 1 ? "estrela" : "estrelas"}`}
                            aria-pressed={book.rating === star}
                            data-testid={`book-universe-star-${star}`}
                          >
                            <Star
                              size={16}
                              className={
                                active
                                  ? "fill-amber-400 text-amber-400"
                                  : "text-muted-foreground/40 hover:text-amber-400"
                              }
                            />
                          </button>
                        );
                      })}
                      <span className="ml-1.5 text-xs font-semibold text-muted-foreground">
                        {book.rating ? `${book.rating}/5` : "Sem nota"}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={quickBookMutation.isPending}
                      onClick={() => quickBookMutation.mutate({ favorite: !book.favorite })}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold backdrop-blur transition ${
                        book.favorite
                          ? "border-rose-500/40 bg-rose-500/15 text-rose-500 hover:bg-rose-500/20"
                          : "border-border/80 bg-background/75 text-muted-foreground hover:bg-background hover:text-foreground"
                      }`}
                      aria-pressed={Boolean(book.favorite)}
                      data-testid="book-universe-favorite"
                    >
                      <Heart size={14} className={book.favorite ? "fill-rose-500 text-rose-500" : ""} />
                      {book.favorite ? "Favorito" : "Favoritar"}
                    </button>
                  </div>

                  {book.challenge_tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {book.challenge_tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-secondary/90 px-2.5 py-1 text-[11px] font-semibold"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="max-w-md space-y-2 pt-1">
                    <div className="flex justify-between text-xs font-bold text-muted-foreground">
                      <span>
                        {book.current_page}/{book.pages || "?"} páginas
                      </span>
                      <span>{Math.round(book.progress)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-secondary">
                      <div
                        className="h-2 rounded-full bg-primary transition-all"
                        style={{ width: `${book.progress}%` }}
                      />
                    </div>
                    {book.status !== "finished" && (
                      <div className="pt-1">
                        <ProgressControl book={book} compact />
                      </div>
                    )}
                  </div>

                  {book.review && (
                    <p className="max-w-2xl rounded-2xl border border-border/70 bg-background/70 p-3.5 text-sm italic text-foreground/90 backdrop-blur">
                      “{book.review}”
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Moodboard / Aesthetics */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Moodboard
                  </p>
                  <h2 className="mt-1 font-serif text-3xl font-black">Aesthetics deste livro</h2>
                  <p className="text-sm text-muted-foreground">
                    Cenários, cores, figurinos e referências que moram na sua cabeça enquanto lê.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(event) => void handleUploadFiles(event.target.files)}
                  />
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || aesthetics.length >= MAX_AESTHETICS}
                    className="shadow-[4px_4px_0_var(--lavender)]"
                  >
                    {uploading ? (
                      <>
                        <LoaderCircle size={15} className="animate-spin" /> Preparando fotos...
                      </>
                    ) : (
                      <>
                        <ImagePlus size={15} /> Subir imagens ({aesthetics.length}/{MAX_AESTHETICS})
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {universeQuery.isLoading ? (
                <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
                  <LoaderCircle size={16} className="animate-spin" /> Carregando mural...
                </div>
              ) : aesthetics.length === 0 ? (
                <Card className="border-dashed bg-card/60">
                  <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                    <Sparkles size={28} className="text-primary" />
                    <h3 className="font-serif text-xl font-bold">Seu mural ainda está em branco</h3>
                    <p className="max-w-md text-sm text-muted-foreground">
                      Suba fotos da galeria do celular ou do computador para criar a atmosfera visual desta história.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                    >
                      <ImagePlus size={15} /> Escolher primeiras imagens
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="columns-2 gap-4 space-y-4 sm:columns-3 lg:columns-4">
                  {aesthetics.map((item) => (
                    <figure
                      key={item.id}
                      className="group relative break-inside-avoid overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition hover:shadow-xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedImage(item);
                          setCaptionDraft(item.caption || "");
                        }}
                        className="block w-full text-left"
                      >
                        <img
                          src={item.image_url}
                          alt={item.caption || `Aesthetic de ${book.title}`}
                          className="w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveImage(item.id)}
                        className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-background/90 text-destructive opacity-90 shadow-md backdrop-blur transition hover:scale-105 sm:opacity-0 sm:group-hover:opacity-100"
                        aria-label="Remover imagem do moodboard"
                      >
                        <Trash2 size={14} />
                      </button>

                      {item.caption && (
                        <figcaption className="px-3 py-2 text-xs text-muted-foreground">
                          {item.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}
            </section>

            {/* Trilha Sonora + Notas de Atmosfera */}
            <div className="grid gap-8 lg:grid-cols-[1.15fr_.85fr]">
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                      Trilha sonora
                    </p>
                    <h2 className="mt-1 font-serif text-3xl font-black">Músicas &amp; playlists</h2>
                    <p className="text-sm text-muted-foreground">
                      Links do Spotify e YouTube ganham player embutido direto aqui.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setTrackOpen(true)}
                    disabled={soundtrack.length >= MAX_SOUNDTRACK}
                  >
                    <Plus size={15} /> Adicionar faixa ou playlist
                  </Button>
                </div>

                {soundtrack.length === 0 ? (
                  <Card className="border-dashed bg-card/60">
                    <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                      <Music size={26} className="text-primary" />
                      <p className="font-serif text-lg font-bold">Qual é o som desta história?</p>
                      <p className="max-w-sm text-sm text-muted-foreground">
                        Cole uma playlist do Spotify, uma faixa do YouTube ou qualquer link musical que combine com o livro.
                      </p>
                      <Button type="button" size="sm" variant="outline" onClick={() => setTrackOpen(true)}>
                        <Plus size={14} /> Adicionar primeira música
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="space-y-4">
                    {soundtrack.map((item) => {
                      const embed = getEmbedInfo(item.url);
                      return (
                        <Card key={item.id} className="overflow-hidden border-border/70 bg-card">
                          <CardContent className="space-y-3 p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="font-serif text-lg font-bold leading-snug">
                                  {item.title}
                                </h3>
                                {item.note && (
                                  <p className="mt-0.5 text-xs text-muted-foreground">{item.note}</p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="grid size-8 place-items-center rounded-full border border-border bg-background transition hover:bg-secondary"
                                  aria-label={`Abrir ${item.title}`}
                                >
                                  <ExternalLink size={14} />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTrack(item.id)}
                                  className="grid size-8 place-items-center rounded-full border border-border bg-background text-destructive transition hover:bg-secondary"
                                  aria-label={`Remover ${item.title}`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>

                            {embed ? (
                              <iframe
                                src={embed.embedUrl}
                                title={item.title}
                                width="100%"
                                height={embed.height}
                                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                                loading="lazy"
                                className="rounded-xl border-0"
                              />
                            ) : (
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between rounded-xl border border-border bg-secondary/50 px-3.5 py-2.5 text-xs font-semibold transition hover:bg-secondary"
                              >
                                <span className="truncate">{item.url}</span>
                                <ExternalLink size={13} className="ml-2 shrink-0" />
                              </a>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Diário secreto
                  </p>
                  <h2 className="mt-1 font-serif text-3xl font-black">Vibe &amp; anotações</h2>
                  <p className="text-sm text-muted-foreground">
                    Sensações, teorias, elenco imaginário ou detalhes que você não quer esquecer.
                  </p>
                </div>

                <Card className="border-border/70 bg-card">
                  <CardContent className="space-y-3 p-4">
                    <textarea
                      value={vibeNotes}
                      onChange={(event) => {
                        setVibeNotes(event.target.value);
                        setNotesDirty(true);
                      }}
                      rows={9}
                      maxLength={2000}
                      placeholder="Ex.: cheiro de chuva e café, paleta azul petróleo e dourado, cena do capítulo 7..."
                      className="w-full resize-y rounded-xl border border-input bg-background px-3.5 py-3 text-sm leading-relaxed outline-none transition focus:border-primary"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {vibeNotes.length}/2000 caracteres
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!notesDirty || saveMutation.isPending}
                        onClick={() =>
                          persistUniverse(aesthetics, soundtrack, vibeNotes, "Anotações salvas")
                        }
                      >
                        Salvar anotações
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </section>
            </div>
          </>
        )}

        {/* Modal de ampliar imagem e editar legenda */}
        <Dialog
          open={selectedImage !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedImage(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Detalhe do moodboard</DialogTitle>
              <DialogDescription>Adicione uma legenda curta se quiser lembrar dessa referência.</DialogDescription>
            </DialogHeader>
            {selectedImage && (
              <div className="space-y-4">
                <img
                  src={selectedImage.image_url}
                  alt={selectedImage.caption || "Imagem de aesthetic"}
                  className="max-h-[55vh] w-full rounded-xl object-contain bg-secondary/40"
                />
                <div className="flex gap-2">
                  <Input
                    value={captionDraft}
                    onChange={(event) => setCaptionDraft(event.target.value)}
                    maxLength={160}
                    placeholder="Legenda opcional (ex.: quarto da protagonista)"
                  />
                  <Button type="button" onClick={handleSaveCaption} disabled={saveMutation.isPending}>
                    Salvar
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* Modal de adicionar música/playlist */}
        <Dialog open={trackOpen} onOpenChange={setTrackOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Adicionar à trilha sonora</DialogTitle>
              <DialogDescription>
                Cole o link do Spotify, YouTube ou outra plataforma de música.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddTrack} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Nome da música ou playlist
                </label>
                <Input
                  value={trackTitle}
                  onChange={(event) => setTrackTitle(event.target.value)}
                  placeholder="Ex.: Playlist leitura chuvosa"
                  maxLength={120}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Link
                </label>
                <Input
                  value={trackUrl}
                  onChange={(event) => setTrackUrl(event.target.value)}
                  placeholder="https://open.spotify.com/..."
                  maxLength={500}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Nota (opcional)
                </label>
                <Input
                  value={trackNote}
                  onChange={(event) => setTrackNote(event.target.value)}
                  placeholder="Ex.: Tocar nos capítulos finais"
                  maxLength={160}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setTrackOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saveMutation.isPending}>
                  Salvar na trilha
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal de editar dados do livro */}
        <Dialog open={editingBook} onOpenChange={setEditingBook}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Detalhes do livro</DialogTitle>
              <DialogDescription>Ajuste os dados e desafios deste livro.</DialogDescription>
            </DialogHeader>
            {book && (
              <BookForm
                key={book.id}
                book={book}
                onDone={() => {
                  setEditingBook(false);
                  void client.invalidateQueries({ queryKey: ["book", bookId] });
                  void client.invalidateQueries({ queryKey: ["books"] });
                }}
              />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
