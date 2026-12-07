import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { Download, Eye, EyeOff, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { apiGetBlob } from "@/lib/api";
import { blobToDataUrl, DEFAULT_PALETTE, extractPalette, type CoverPalette } from "@/lib/coverColors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Book, Quote } from "@/lib/types";

const CARD_W = 1080;
const CARD_H = 1920;
const PREVIEW_W = 270;
const SCALE = PREVIEW_W / CARD_W;

type Background = "cover" | "black" | "white" | "transparent";

const BACKGROUNDS: { id: Background; label: string; swatch: string }[] = [
  { id: "cover", label: "Cores da capa", swatch: "linear-gradient(135deg,#f7c948,#e05a47,#6c3ce9)" },
  { id: "black", label: "Preto", swatch: "#0d0d0f" },
  { id: "white", label: "Branco", swatch: "#ffffff" },
  { id: "transparent", label: "Transparente", swatch: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 12px 12px" },
];

interface CardTheme {
  background: string;
  text: string;
  muted: string;
  track: string;
  fill: string;
  textShadow?: string;
}

function themeFor(background: Background, palette: CoverPalette): CardTheme {
  switch (background) {
    case "black":
      return { background: "#0d0d0f", text: "#ffffff", muted: "rgba(255,255,255,0.68)", track: "rgba(255,255,255,0.18)", fill: "#ffffff" };
    case "white":
      return { background: "#ffffff", text: "#111111", muted: "rgba(17,17,17,0.62)", track: "rgba(17,17,17,0.12)", fill: "#111111" };
    case "transparent":
      return { background: "transparent", text: "#ffffff", muted: "rgba(255,255,255,0.9)", track: "rgba(255,255,255,0.35)", fill: "#ffffff", textShadow: "0 4px 28px rgba(0,0,0,0.55)" };
    default: {
      const light = palette.text !== "#ffffff";
      return {
        background: `linear-gradient(165deg, ${palette.from} 0%, ${palette.to} 100%)`,
        text: palette.text,
        muted: light ? "rgba(26,23,38,0.68)" : "rgba(255,255,255,0.75)",
        track: light ? "rgba(26,23,38,0.16)" : "rgba(255,255,255,0.22)",
        fill: palette.text,
      };
    }
  }
}

interface CoverAsset {
  dataUrl: string;
  palette: CoverPalette;
}

async function loadCover(url: string): Promise<CoverAsset> {
  const dataUrl = await blobToDataUrl(await apiGetBlob(`/covers?url=${encodeURIComponent(url)}`));
  const palette = await extractPalette(dataUrl).catch(() => DEFAULT_PALETTE);
  return { dataUrl, palette };
}

interface StoryCardProps {
  book: Book;
  cover: string | null;
  theme: CardTheme;
  showTitle: boolean;
  quote: string;
}

// Rendered at true 1080×1920 and scaled down for preview; html-to-image captures it unscaled.
function StoryCard({ book, cover, theme, showTitle, quote }: StoryCardProps) {
  const hasQuote = quote.trim().length > 0;
  const coverW = hasQuote ? 520 : 620;
  const coverH = Math.round(coverW * 1.5);
  const progress = Math.round(book.progress);
  const pagesLabel = book.pages > 0 ? `${book.current_page} de ${book.pages} páginas` : `página ${book.current_page}`;
  const shadow: CSSProperties = theme.textShadow ? { textShadow: theme.textShadow } : {};

  return (
    <div
      style={{ width: CARD_W, height: CARD_H, background: theme.background, color: theme.text, padding: "128px 112px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 72, boxSizing: "border-box", fontFamily: "'Outfit Variable', sans-serif" }}
      data-testid="story-card-canvas"
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 44 }}>
        {cover ? (
          <img src={cover} alt="" style={{ width: coverW, height: coverH, objectFit: "cover", borderRadius: 32, boxShadow: "0 48px 96px rgba(0,0,0,0.38)" }} data-testid="story-card-cover" />
        ) : (
          <div style={{ width: coverW, height: coverH, borderRadius: 32, background: "linear-gradient(160deg,#b79aff,#6c3ce9)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", padding: 56, textAlign: "center", fontFamily: "'Playfair Display Variable', serif", fontSize: 64, fontWeight: 800, lineHeight: 1.1, boxShadow: "0 48px 96px rgba(0,0,0,0.38)", boxSizing: "border-box" }} data-testid="story-card-cover-fallback">
            {book.title}
          </div>
        )}
        {showTitle && (
          <div style={{ textAlign: "center", maxWidth: 820, ...shadow }} data-testid="story-card-title-block">
            <div style={{ fontFamily: "'Playfair Display Variable', serif", fontSize: 68, fontWeight: 800, lineHeight: 1.08, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{book.title}</div>
            <div style={{ marginTop: 16, fontSize: 38, fontWeight: 500, color: theme.muted }}>{book.author}</div>
          </div>
        )}
      </div>

      <div style={{ width: "100%", ...shadow }} data-testid="story-card-progress">
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 24 }}>
          <span style={{ fontFamily: "'Playfair Display Variable', serif", fontSize: 104, fontWeight: 800, lineHeight: 0.9 }}>{progress}%</span>
          <span style={{ fontSize: 38, fontWeight: 600, color: theme.muted }}>{pagesLabel}</span>
        </div>
        <div style={{ height: 26, borderRadius: 999, background: theme.track, overflow: "hidden", boxShadow: theme.textShadow ? "0 4px 20px rgba(0,0,0,0.35)" : undefined }}>
          <div style={{ width: `${Math.max(progress, 2)}%`, height: "100%", borderRadius: 999, background: theme.fill }} />
        </div>
      </div>

      {hasQuote && (
        <div style={{ fontFamily: "'Playfair Display Variable', serif", fontStyle: "italic", fontSize: 48, fontWeight: 600, lineHeight: 1.34, textAlign: "center", maxWidth: 840, display: "-webkit-box", WebkitLineClamp: 5, WebkitBoxOrient: "vertical", overflow: "hidden", ...shadow }} data-testid="story-card-quote">
          “{quote.trim()}”
        </div>
      )}
    </div>
  );
}

interface StoryCardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  books: Book[];
  quotes: Quote[];
  initialBookId?: string;
}

export default function StoryCardDialog({ open, onOpenChange, books, quotes, initialBookId }: StoryCardDialogProps) {
  const [bookId, setBookId] = useState(initialBookId ?? "");
  const [showTitle, setShowTitle] = useState(true);
  const [quote, setQuote] = useState("");
  const [background, setBackground] = useState<Background>("cover");
  const [downloading, setDownloading] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && !books.some((b) => b.id === bookId)) setBookId(initialBookId ?? books[0]?.id ?? "");
  }, [open, books, bookId, initialBookId]);

  const book = books.find((b) => b.id === bookId);
  const bookQuotes = useMemo(() => quotes.filter((q) => q.book_id === bookId), [quotes, bookId]);
  const cover = useQuery({
    queryKey: ["story-cover", book?.cover_url],
    queryFn: () => loadCover(book!.cover_url!),
    enabled: open && Boolean(book?.cover_url),
    staleTime: Infinity,
    retry: false,
  });
  const coverData = cover.isError ? null : cover.data?.dataUrl ?? null;
  const theme = themeFor(background, cover.data?.palette ?? DEFAULT_PALETTE);
  const coverLoading = Boolean(book?.cover_url) && cover.isLoading;

  const download = async () => {
    if (!cardRef.current || !book) return;
    setDownloading(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(cardRef.current, {
        width: CARD_W,
        height: CARD_H,
        pixelRatio: 1,
        cacheBust: true,
        backgroundColor: background === "transparent" ? undefined : background === "white" ? "#ffffff" : background === "black" ? "#0d0d0f" : undefined,
        style: { transform: "none", margin: "0" },
      });
            const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], "card-lumina.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Card Lumina" });
      } else {
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = "card-lumina.png";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        toast.success("card-lumina.png salvo", { description: "1080x1920 - pronto para os Stories." });
      }
    } catch {
      toast.error("Não foi possível gerar a imagem. Tente novamente.");
    } finally {
      setDownloading(false);
    }
  };

  const pick = (id: string) => { setBookId(id); setQuote(""); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl" data-testid="story-card-dialog">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl" data-testid="story-card-dialog-title">Card para Stories</DialogTitle>
          <DialogDescription data-testid="story-card-dialog-description">Imagem vertical 9:16 em 1080×1920px, pronta para postar.</DialogDescription>
        </DialogHeader>

        {!book ? (
          <p className="py-10 text-center text-sm text-muted-foreground" data-testid="story-card-empty">Adicione um livro à estante para montar seu card.</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="mx-auto">
              <div
                className="relative overflow-hidden rounded-2xl ring-1 ring-foreground/10"
                style={{ width: PREVIEW_W, height: CARD_H * SCALE, background: background === "transparent" ? "repeating-conic-gradient(#3f3f46 0% 25%, #52525b 0% 50%) 50% / 16px 16px" : undefined }}
                data-testid="story-card-preview"
              >
                <div style={{ transform: `scale(${SCALE})`, transformOrigin: "top left", width: CARD_W, height: CARD_H }}>
                  <div ref={cardRef}>
                    <StoryCard book={book} cover={coverData} theme={theme} showTitle={showTitle} quote={quote} />
                  </div>
                </div>
                {coverLoading && (
                  <div className="absolute inset-0 grid place-items-center bg-background/40 backdrop-blur-sm" data-testid="story-card-cover-loading">
                    <LoaderCircle className="animate-spin" />
                  </div>
                )}
              </div>
              <p className="mt-2 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="story-card-size-label">1080 × 1920 px</p>
            </div>

            <div className="space-y-5">
              <label className="block text-sm font-bold" data-testid="story-card-book-label">
                Livro
                <select value={bookId} onChange={(event) => pick(event.target.value)} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal" data-testid="story-card-book-select">
                  {books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                </select>
              </label>

              <div>
                <p className="text-sm font-bold" data-testid="story-card-background-label">Fundo</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Fundo do card">
                  {BACKGROUNDS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={background === option.id}
                      onClick={() => setBackground(option.id)}
                      className={cn("flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold transition-[border-color,transform] hover:-translate-y-0.5", background === option.id ? "border-primary ring-2 ring-primary/30" : "border-border")}
                      data-testid={`story-card-bg-${option.id}`}
                    >
                      <span className="h-9 w-full rounded-lg ring-1 ring-foreground/10" style={{ background: option.id === "cover" && cover.data ? `linear-gradient(165deg, ${cover.data.palette.from}, ${cover.data.palette.to})` : option.swatch }} />
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowTitle((value) => !value)}
                className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-2.5 text-sm font-semibold transition-[background-color] hover:bg-secondary"
                aria-pressed={showTitle}
                data-testid="story-card-toggle-title"
              >
                <span>Título e autor abaixo da capa</span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">{showTitle ? <><Eye size={14} /> Visível</> : <><EyeOff size={14} /> Oculto</>}</span>
              </button>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="story-card-quote" className="text-sm font-bold" data-testid="story-card-quote-label">Citação (opcional)</label>
                  {quote && (
                    <button type="button" onClick={() => setQuote("")} className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground" data-testid="story-card-quote-clear">
                      <X size={12} /> Limpar
                    </button>
                  )}
                </div>
                <Textarea id="story-card-quote" value={quote} onChange={(event) => setQuote(event.target.value)} maxLength={280} placeholder="Digite ou cole uma frase — ou deixe em branco" className="mt-1 min-h-24" data-testid="story-card-quote-input" />
                {bookQuotes.length > 0 && (
                  <div className="mt-2 space-y-1.5" data-testid="story-card-saved-quotes">
                    <p className="text-xs font-semibold text-muted-foreground">Citações salvas deste livro</p>
                    {bookQuotes.slice(0, 4).map((q) => (
                      <button key={q.id} type="button" onClick={() => setQuote(q.text)} className={cn("line-clamp-2 w-full rounded-lg border px-3 py-2 text-left font-serif text-sm italic transition-[background-color] hover:bg-secondary", quote === q.text ? "border-primary bg-primary/5" : "border-border")} data-testid={`story-card-saved-quote-${q.id}`}>
                        “{q.text}”
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Button type="button" onClick={download} disabled={downloading || coverLoading} className="h-10 w-full" data-testid="download-story-card-button">
                {downloading ? <LoaderCircle className="animate-spin" size={16} /> : <Download size={16} />}
                {downloading ? "Gerando PNG..." : "Baixar PNG"}
              </Button>
              {cover.isError && <p className="text-xs text-muted-foreground" data-testid="story-card-cover-error">Não conseguimos carregar a capa deste livro; o card usa uma capa ilustrada.</p>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
