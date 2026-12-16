import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Music,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPut } from "@/lib/api";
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
                  className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity
