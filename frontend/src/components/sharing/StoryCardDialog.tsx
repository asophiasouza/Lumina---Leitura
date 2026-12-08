import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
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
const MAX_QUOTE_LENGTH = 500;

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

interface CardLayout {
  padX: number;
  padY: number;
  gap: number;
  headerGap: number;
  coverW: number;
  coverH: number;
  coverRadius: number;
  titleSize: number;
  titleLineH: number;
  authorSize: number;
  authorGap: number;
  percentSize: number;
  pagesSize: number;
  progressHeaderGap: number;
  barH: number;
  quoteSize: number;
  quoteLineH: number;
  quoteFont: "serif" | "sans";
  quoteItalic: boolean;
  quoteWeight: number;
  quoteMaxLines: number;
}

function getCardLayout(quote: string): CardLayout {
  const trimmed = quote.trim();
  const lineBreaks = trimmed ? trimmed.split(/\r?\n/).length - 1 : 0;
  const effectiveLen = trimmed.length === 0 ? 0 : Math.max(trimmed.length, lineBreaks * 55);

  if (effectiveLen === 0) {
    return {
      padX: 112,
      padY: 128,
      gap: 72,
      headerGap: 44,
      coverW: 620,
      coverH: 930,
      coverRadius: 32,
      titleSize: 64,
      titleLineH: 70,
      authorSize: 38,
      authorGap: 16,
      percentSize: 104,
      pagesSize: 38,
      progressHeaderGap: 24,
      barH: 26,
      quoteSize: 48,
      quoteLineH: 64,
      quoteFont: "serif",
      quoteItalic: true,
      quoteWeight: 600,
      quoteMaxLines: 6,
    };
  }

  if (effectiveLen <= 180) {
    return {
      padX: 112,
      padY: 120,
      gap: 64,
      headerGap: 40,
      coverW: 510,
      coverH: 765,
      coverRadius: 32,
      titleSize: 60,
      titleLineH: 66,
      authorSize: 36,
      authorGap: 14,
      percentSize: 94,
      pagesSize: 36,
      progressHeaderGap: 22,
      barH: 24,
      quoteSize: 46,
      quoteLineH: 62,
      quoteFont: "serif",
      quoteItalic: true,
      quoteWeight: 600,
      quoteMaxLines: 7,
    };
  }

  if (effectiveLen <= 330) {
    return {
      padX: 100,
      padY: 112,
      gap: 48,
      headerGap: 30,
      coverW: 410,
      coverH: 615,
      coverRadius: 28,
      titleSize: 52,
      titleLineH: 58,
      authorSize: 32,
      authorGap: 10,
      percentSize: 70,
      pagesSize: 32,
      progressHeaderGap: 18,
      barH: 20,
      quoteSize: 38,
      quoteLineH: 53,
      quoteFont: "sans",
      quoteItalic: false,
      quoteWeight: 500,
      quoteMaxLines: 11,
    };
  }

  return {
    padX: 92,
    padY: 108,
    gap: 40,
    headerGap: 24,
    coverW: 330,
    coverH: 495,
    coverRadius: 24,
    titleSize: 46,
    titleLineH: 52,
    authorSize: 30,
    authorGap: 8,
    percentSize: 54,
    pagesSize: 30,
    progressHeaderGap: 16,
    barH: 18,
    quoteSize: 35,
    quoteLineH: 49,
    quoteFont: "sans",
    quoteItalic: false,
    quoteWeight: 500,
    quoteMaxLines: 15,
  };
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
  const dataUrl = url.startsWith("data:image/")
    ? url
    : await blobToDataUrl(await apiGetBlob(`/covers?url=${encodeURIComponent(url)}`));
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

function StoryCard({ book, cover, theme, showTitle, quote }: StoryCardProps) {
  const trimmedQuote = quote.trim();
  const hasQuote = trimmedQuote.length > 0;
  const layout = getCardLayout(quote);
  const progress = Math.round(book.progress);
  const pagesLabel = book.pages > 0 ? `${book.current_page} de ${book.pages} páginas` : `página ${book.current_page}`;
  const shadow: CSSProperties = theme.textShadow ? { textShadow: theme.textShadow } : {};
  const quoteFontFamily =
    layout.quoteFont === "serif" ? "'Playfair Display Variable', Georgia, serif" : "'Outfit Variable', system-ui, sans-serif";

  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        background: theme.background,
        color: theme.text,
        padding: `${layout.padY}px ${layout.padX}px`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: layout.gap,
        boxSizing: "border-box",
        fontFamily: "'Outfit Variable', system-ui, sans-serif",
      }}
      data-testid="story-card-canvas"
    >
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: layout.headerGap }}>
        {cover ? (
          <img
            src={cover}
            alt=""
            style={{
              width: layout.coverW,
              height: layout.coverH,
              objectFit: "cover",
              borderRadius: layout.coverRadius,
              boxShadow: "0 48px 96px rgba(0,0,0,0.38)",
            }}
            data-testid="story-card-cover"
          />
        ) : (
          <div
            style={{
              width: layout.coverW,
              height: layout.coverH,
              borderRadius: layout.coverRadius,
              background: "linear-gradient(160deg,#b79aff,#6c3ce9)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: Math.round(layout.coverW * 0.1),
              textAlign: "center",
              fontFamily: "'Playfair Display Variable', Georgia, serif",
              fontSize: Math.round(layout.coverW * 0.11),
              fontWeight: 800,
              lineHeight: 1.1,
              boxShadow: "0 48px 96px rgba(0,0,0,0.38)",
              boxSizing: "border-box",
            }}
            data-testid="story-card-cover-fallback"
          >
            {book.title}
          </div>
        )}
        {showTitle && (
          <div style={{ textAlign: "center", maxWidth: CARD_W - layout.padX * 2, ...shadow }} data-testid="story-card-title-block">
            <div
              style={{
                fontFamily: "'Playfair Display Variable', Georgia, serif",
                fontSize: layout.titleSize,
                fontWeight: 800,
                lineHeight: `${layout.titleLineH}px`,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {book.title}
            </div>
            <div style={{ marginTop: layout.authorGap, fontSize: layout.authorSize, fontWeight: 500, color: theme.muted }}>
              {book.author}
            </div>
          </div>
        )}
      </div>

      <div style={{ width: "100%", ...shadow }} data-testid="story-card-progress">
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: layout.progressHeaderGap }}>
          <span style={{ fontFamily: "'Playfair Display Variable', Georgia, serif", fontSize: layout.percentSize, fontWeight: 800, lineHeight: 0.9 }}>
            {progress}%
          </span>
          <span style={{ fontSize: layout.pagesSize, fontWeight: 600, color: theme.muted }}>{pagesLabel}</span>
        </div>
        <div
          style={{
            height: layout.barH,
            borderRadius: 999,
            background: theme.track,
            overflow: "hidden",
            boxShadow: theme.textShadow ? "0 4px 20px rgba(0,0,0,0.35)" : undefined,
          }}
        >
          <div style={{ width: `${Math.max(progress, 2)}%`, height: "100%", borderRadius: 999, background: theme.fill }} />
        </div>
      </div>

      {hasQuote && (
        <div
          style={{
            fontFamily: quoteFontFamily,
            fontStyle: layout.quoteItalic ? "italic" : "normal",
            fontSize: layout.quoteSize,
            fontWeight: layout.quoteWeight,
            lineHeight: `${layout.quoteLineH}px`,
            textAlign: "center",
            maxWidth: CARD_W - layout.padX * 2,
            whiteSpace: "pre-line",
            overflowWrap: "anywhere",
            display: "-webkit-box",
            WebkitLineClamp: layout.quoteMaxLines,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            ...shadow,
          }}
          data-testid="story-card-quote"
        >
          “{trimmedQuote}”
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
    if (!book) return;
    setDownloading(true);
    try {
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = CARD_W;
      canvas.height = CARD_H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no ctx");

      // 1. Fundo
      const pal = cover.data?.palette ?? DEFAULT_PALETTE;
      if (background === "black") {
        ctx.fillStyle = "#0d0d0f";
        ctx.fillRect(0, 0, CARD_W, CARD_H);
      } else if (background === "white") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, CARD_W, CARD_H);
      } else if (background === "cover") {
        const grad = ctx.createLinearGradient(0, 0, CARD_W * 0.27, CARD_H);
        grad.addColorStop(0, pal.from);
        grad.addColorStop(1, pal.to);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, CARD_W, CARD_H);
      }

      const trimmedQuote = quote.trim();
      const hasQuote = trimmedQuote.length > 0;
      const layout = getCardLayout(quote);
      const progress = Math.round(book.progress);
      const pagesLabel = book.pages > 0 ? `${book.current_page} de ${book.pages} páginas` : `página ${book.current_page}`;
      const maxContentW = CARD_W - layout.padX * 2;

      const wrapLines = (text: string, maxW: number, maxLines: number) => {
        const lines: string[] = [];
        const paragraphs = text.split(/\r?\n/);

        for (const paragraph of paragraphs) {
          if (lines.length >= maxLines) break;
          const words = paragraph.trim().split(/\s+/).filter(Boolean);
          if (words.length === 0) {
            if (lines.length > 0 && lines.length < maxLines) lines.push("");
            continue;
          }

          let line = "";
          for (const rawWord of words) {
            if (lines.length >= maxLines) break;
            const test = line ? `${line} ${rawWord}` : rawWord;
            if (ctx.measureText(test).width <= maxW) {
              line = test;
              continue;
            }
            if (line) {
              lines.push(line);
              line = "";
              if (lines.length >= maxLines) break;
            }
            if (ctx.measureText(rawWord).width <= maxW) {
              line = rawWord;
            } else {
              let chunk = "";
              for (const char of rawWord) {
                if (ctx.measureText(chunk + char).width > maxW && chunk) {
                  lines.push(chunk);
                  chunk = char;
                  if (lines.length >= maxLines) break;
                } else {
                  chunk += char;
                }
              }
              if (lines.length < maxLines) line = chunk;
            }
          }
          if (line && lines.length < maxLines) lines.push(line);
        }

        return lines;
      };

      const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      const titleFont = `800 ${layout.titleSize}px 'Playfair Display Variable', Georgia, serif`;
      const authorFont = `500 ${layout.authorSize}px 'Outfit Variable', system-ui, sans-serif`;
      const percentFont = `800 ${layout.percentSize}px 'Playfair Display Variable', Georgia, serif`;
      const pagesFont = `600 ${layout.pagesSize}px 'Outfit Variable', system-ui, sans-serif`;
      const quoteFont = `${layout.quoteItalic ? "italic " : ""}${layout.quoteWeight} ${layout.quoteSize}px ${
        layout.quoteFont === "serif" ? "'Playfair Display Variable', Georgia, serif" : "'Outfit Variable', system-ui, sans-serif"
      }`;

      ctx.font = titleFont;
      const titleLines = showTitle ? wrapLines(book.title, maxContentW, 2) : [];
      const titleBlockH = showTitle
        ? layout.headerGap + titleLines.length * layout.titleLineH + layout.authorGap + layout.authorSize
        : 0;

      ctx.font = quoteFont;
      const quoteLines = hasQuote ? wrapLines(`“${trimmedQuote}”`, maxContentW, layout.quoteMaxLines) : [];
      const quoteBlockH = hasQuote ? layout.gap + quoteLines.length * layout.quoteLineH : 0;

      const progressBlockH = layout.gap + layout.percentSize + layout.progressHeaderGap + layout.barH;
      const totalH = layout.coverH + titleBlockH + progressBlockH + quoteBlockH;
      let y = Math.max(layout.padY, Math.round((CARD_H - totalH) / 2));

      // 2. Capa do livro
      const coverX = Math.round((CARD_W - layout.coverW) / 2);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.38)";
      ctx.shadowBlur = 96;
      ctx.shadowOffsetY = 48;
      roundRect(coverX, y, layout.coverW, layout.coverH, layout.coverRadius);
      ctx.fillStyle = "#8d79ff";
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(coverX, y, layout.coverW, layout.coverH, layout.coverRadius);
      ctx.clip();
      if (coverData) {
        const img = new Image();
        img.src = coverData;
        await img.decode();
        const scale = Math.max(layout.coverW / img.width, layout.coverH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, coverX + (layout.coverW - dw) / 2, y + (layout.coverH - dh) / 2, dw, dh);
      } else {
        const g = ctx.createLinearGradient(coverX, y, coverX + layout.coverW * 0.35, y + layout.coverH);
        g.addColorStop(0, "#b79aff");
        g.addColorStop(1, "#6c3ce9");
        ctx.fillStyle = g;
        ctx.fillRect(coverX, y, layout.coverW, layout.coverH);

        const fbFontSize = Math.round(layout.coverW * 0.11);
        const fbLineH = Math.round(fbFontSize * 1.15);
        ctx.font = `800 ${fbFontSize}px 'Playfair Display Variable', Georgia, serif`;
        const fbLines = wrapLines(book.title, layout.coverW * 0.8, 4);
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        let fbY = y + Math.round((layout.coverH - fbLines.length * fbLineH) / 2);
        for (const l of fbLines) {
          ctx.fillText(l, coverX + layout.coverW / 2, fbY);
          fbY += fbLineH;
        }
      }
      ctx.restore();
      y += layout.coverH;

      if (theme.textShadow) {
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetY = 4;
      }

      // 3. Título e autor
      if (showTitle) {
        y += layout.headerGap;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = theme.text;
        ctx.font = titleFont;
        for (const l of titleLines) {
          ctx.fillText(l, CARD_W / 2, y);
          y += layout.titleLineH;
        }
        y += layout.authorGap;
        ctx.fillStyle = theme.muted;
        ctx.font = authorFont;
        ctx.fillText(book.author, CARD_W / 2, y);
        y += layout.authorSize;
      }

      // 4. Progresso + barra
      y += layout.gap;
      const leftX = layout.padX;
      const rightX = CARD_W - layout.padX;
      const rowBottomY = y + layout.percentSize;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.fillStyle = theme.text;
      ctx.font = percentFont;
      ctx.fillText(`${progress}%`, leftX, rowBottomY);

      ctx.textAlign = "right";
      ctx.fillStyle = theme.muted;
      ctx.font = pagesFont;
      ctx.fillText(pagesLabel, rightX, rowBottomY);

      y = rowBottomY + layout.progressHeaderGap;
      const barRadius = Math.round(layout.barH / 2);
      roundRect(leftX, y, maxContentW, layout.barH, barRadius);
      ctx.fillStyle = theme.track;
      ctx.fill();

      const fillW = Math.max(layout.barH, Math.round((maxContentW * Math.max(progress, 2)) / 100));
      roundRect(leftX, y, fillW, layout.barH, barRadius);
      ctx.fillStyle = theme.fill;
      ctx.fill();
      y += layout.barH;

      // 5. Citação
      if (hasQuote) {
        y += layout.gap;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = theme.text;
        ctx.font = quoteFont;
        for (const l of quoteLines) {
          ctx.fillText(l, CARD_W / 2, y);
          y += layout.quoteLineH;
        }
      }

      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/png"),
      );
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

  const pick = (id: string) => {
    setBookId(id);
    setQuote("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl" data-testid="story-card-dialog">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl" data-testid="story-card-dialog-title">
            Card para Stories
          </DialogTitle>
          <DialogDescription data-testid="story-card-dialog-description">
            Imagem vertical 9:16 em 1080×1920px, pronta para postar.
          </DialogDescription>
        </DialogHeader>

        {!book ? (
          <p className="py-10 text-center text-sm text-muted-foreground" data-testid="story-card-empty">
            Adicione um livro à estante para montar seu card.
          </p>
        ) : (
          <div className="grid gap-6 md:grid-cols-[auto_1fr]">
            <div className="mx-auto">
              <div
                className="relative overflow-hidden rounded-2xl ring-1 ring-foreground/10"
                style={{
                  width: PREVIEW_W,
                  height: CARD_H * SCALE,
                  background:
                    background === "transparent"
                      ? "repeating-conic-gradient(#3f3f46 0% 25%, #52525b 0% 50%) 50% / 16px 16px"
                      : undefined,
                }}
                data-testid="story-card-preview"
              >
                <div style={{ transform: `scale(${SCALE})`, transformOrigin: "top left", width: CARD_W, height: CARD_H }}>
                  <StoryCard book={book} cover={coverData} theme={theme} showTitle={showTitle} quote={quote} />
                </div>
                {coverLoading && (
                  <div className="absolute inset-0 grid place-items-center bg-background/40 backdrop-blur-sm" data-testid="story-card-cover-loading">
                    <LoaderCircle className="animate-spin" />
                  </div>
                )}
              </div>
              <p className="mt-2 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="story-card-size-label">
                1080 × 1920 px
              </p>
            </div>

            <div className="space-y-5">
              <label className="block text-sm font-bold" data-testid="story-card-book-label">
                Livro
                <select
                  value={bookId}
                  onChange={(event) => pick(event.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal"
                  data-testid="story-card-book-select"
                >
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <p className="text-sm font-bold" data-testid="story-card-background-label">
                  Fundo
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Fundo do card">
                  {BACKGROUNDS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={background === option.id}
                      onClick={() => setBackground(option.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs font-semibold transition-[border-color,transform] hover:-translate-y-0.5",
                        background === option.id ? "border-primary ring-2 ring-primary/30" : "border-border",
                      )}
                      data-testid={`story-card-bg-${option.id}`}
                    >
                      <span
                        className="h-9 w-full rounded-lg ring-1 ring-foreground/10"
                        style={{
                          background:
                            option.id === "cover" && cover.data
                              ? `linear-gradient(165deg, ${cover.data.palette.from}, ${cover.data.palette.to})`
                              : option.swatch,
                        }}
                      />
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
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {showTitle ? (
                    <>
                      <Eye size={14} /> Visível
                    </>
                  ) : (
                    <>
                      <EyeOff size={14} /> Oculto
                    </>
                  )}
                </span>
              </button>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="story-card-quote" className="text-sm font-bold" data-testid="story-card-quote-label">
                    Citação (opcional)
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {quote.length}/{MAX_QUOTE_LENGTH}
                    </span>
                    {quote && (
                      <button
                        type="button"
                        onClick={() => setQuote("")}
                        className="flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                        data-testid="story-card-quote-clear"
                      >
                        <X size={12} /> Limpar
                      </button>
                    )}
                  </div>
                </div>
                <Textarea
                  id="story-card-quote"
                  value={quote}
                  onChange={(event) => setQuote(event.target.value)}
                  maxLength={MAX_QUOTE_LENGTH}
                  placeholder="Digite ou cole uma frase (até 500 caracteres) — ou deixe em branco"
                  className="mt-1 min-h-28"
                  data-testid="story-card-quote-input"
                />
                {bookQuotes.length > 0 && (
                  <div className="mt-2 space-y-1.5" data-testid="story-card-saved-quotes">
                    <p className="text-xs font-semibold text-muted-foreground">Citações salvas deste livro</p>
                    {bookQuotes.slice(0, 4).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setQuote(q.text.slice(0, MAX_QUOTE_LENGTH))}
                        className={cn(
                          "line-clamp-2 w-full rounded-lg border px-3 py-2 text-left font-serif text-sm italic transition-[background-color] hover:bg-secondary",
                          quote === q.text ? "border-primary bg-primary/5" : "border-border",
                        )}
                        data-testid={`story-card-saved-quote-${q.id}`}
                      >
                        “{q.text}”
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <Button
                type="button"
                onClick={download}
                disabled={downloading || coverLoading}
                className="h-10 w-full"
                data-testid="download-story-card-button"
              >
                {downloading ? <LoaderCircle className="animate-spin" size={16} /> : <Download size={16} />}
                {downloading ? "Gerando PNG..." : "Baixar PNG"}
              </Button>
              {cover.isError && (
                <p className="text-xs text-muted-foreground" data-testid="story-card-cover-error">
                  Não conseguimos carregar a capa deste livro; o card usa uma capa ilustrada.
                </p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
