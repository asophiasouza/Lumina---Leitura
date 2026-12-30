import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, BookOpen, Download, Eye, EyeOff, LoaderCircle, Monitor, Smartphone, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { apiGetBlob } from "@/lib/api";
import { blobToDataUrl, DEFAULT_PALETTE, extractPalette, type CoverPalette } from "@/lib/coverColors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Book, Quote } from "@/lib/types";

const VERTICAL_W = 1080;
const VERTICAL_H = 1920;
const HORIZONTAL_W = 1920;
const HORIZONTAL_H = 1080;
const MAX_QUOTE_LENGTH = 500;
const MAX_MILESTONE_QUOTE_LENGTH = 260;

const STAR_SVG_PATH =
  "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z";
const HEART_SVG_PATH =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

type CardMode = "book" | "milestone";
type Orientation = "vertical" | "horizontal";
type Background = "cover" | "black" | "white" | "transparent";
type MilestoneBackground = "lumina" | "marigold" | "lavender" | "black" | "white" | "transparent";

function getCardDimensions(orientation: Orientation) {
  return orientation === "horizontal"
    ? { width: HORIZONTAL_W, height: HORIZONTAL_H }
    : { width: VERTICAL_W, height: VERTICAL_H };
}

const BACKGROUNDS: { id: Background; label: string; swatch: string }[] = [
  { id: "cover", label: "Cores da capa", swatch: "linear-gradient(135deg,#f7c948,#e05a47,#6c3ce9)" },
  { id: "black", label: "Preto", swatch: "#0d0d0f" },
  { id: "white", label: "Branco", swatch: "#ffffff" },
  { id: "transparent", label: "Transparente", swatch: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 12px 12px" },
];

const MILESTONE_BACKGROUNDS: { id: MilestoneBackground; label: string; swatch: string }[] = [
  { id: "lumina", label: "Lumina", swatch: "linear-gradient(160deg,#251f38,#12101a)" },
  { id: "marigold", label: "Solar", swatch: "linear-gradient(160deg,#fbe07a,#f7c948)" },
  { id: "lavender", label: "Lilás", swatch: "linear-gradient(160deg,#d8c8ff,#b79aff)" },
  { id: "black", label: "Preto", swatch: "#0d0d0f" },
  { id: "white", label: "Branco", swatch: "#ffffff" },
  { id: "transparent", label: "Transparente", swatch: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 12px 12px" },
];

interface MilestoneQuotePreset {
  text: string;
  author: string;
}

const MILESTONE_QUOTES: MilestoneQuotePreset[] = [
  {
    text: "Um leitor vive mil vidas antes de morrer. Quem nunca lê vive apenas uma.",
    author: "George R. R. Martin",
  },
  {
    text: "Os livros são espelhos: neles só se vê o que possuímos dentro de nós.",
    author: "Carlos Ruiz Zafón",
  },
  {
    text: "Sempre imaginei que o paraíso fosse uma espécie de biblioteca.",
    author: "Jorge Luis Borges",
  },
  {
    text: "Ler é sonhar pela mão de outrem.",
    author: "Fernando Pessoa",
  },
  {
    text: "A leitura é para a mente o que o exercício é para o corpo.",
    author: "Joseph Addison",
  },
  {
    text: "Um livro aberto é um cérebro que fala; fechado, um amigo que espera.",
    author: "Provérbio hindu",
  },
];

interface CardTheme {
  background: string;
  text: string;
  muted: string;
  track: string;
  fill: string;
  starFill: string;
  heartFill: string;
  textShadow?: string;
}

interface MilestoneTheme {
  background: string;
  text: string;
  muted: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
  divider: string;
  textShadow?: string;
}

function milestoneThemeFor(bg: MilestoneBackground): MilestoneTheme {
  switch (bg) {
    case "marigold":
      return {
        background: "linear-gradient(165deg, #fbe07a 0%, #f7c948 100%)",
        text: "#1a1726",
        muted: "rgba(26,23,38,0.72)",
        accent: "#6c3ce9",
        badgeBg: "#1a1726",
        badgeText: "#fffbf2",
        divider: "rgba(26,23,38,0.16)",
      };
    case "lavender":
      return {
        background: "linear-gradient(165deg, #dfd2ff 0%, #b79aff 100%)",
        text: "#1a1726",
        muted: "rgba(26,23,38,0.72)",
        accent: "#1a1726",
        badgeBg: "#f7c948",
        badgeText: "#1a1726",
        divider: "rgba(26,23,38,0.16)",
      };
    case "black":
      return {
        background: "#0d0d0f",
        text: "#ffffff",
        muted: "rgba(255,255,255,0.68)",
        accent: "#f7c948",
        badgeBg: "#f7c948",
        badgeText: "#1a1726",
        divider: "rgba(255,255,255,0.16)",
      };
    case "white":
      return {
        background: "#ffffff",
        text: "#1a1726",
        muted: "rgba(26,23,38,0.62)",
        accent: "#6c3ce9",
        badgeBg: "#f7c948",
        badgeText: "#1a1726",
        divider: "rgba(26,23,38,0.12)",
      };
    case "transparent":
      return {
        background: "transparent",
        text: "#ffffff",
        muted: "rgba(255,255,255,0.92)",
        accent: "#f7c948",
        badgeBg: "#f7c948",
        badgeText: "#1a1726",
        divider: "rgba(255,255,255,0.35)",
        textShadow: "0 4px 28px rgba(0,0,0,0.55)",
      };
    default:
      return {
        background:
          "radial-gradient(circle at 82% 16%, rgba(183,154,255,0.28), transparent 45%), linear-gradient(165deg, #241f35 0%, #13111c 100%)",
        text: "#fffbf2",
        muted: "rgba(255,251,242,0.7)",
        accent: "#f7c948",
        badgeBg: "#f7c948",
        badgeText: "#1a1726",
        divider: "rgba(255,251,242,0.16)",
      };
  }
}

interface CardLayout {
  padX: number;
  padY: number;
  gap: number;
  colGap: number;
  headerGap: number;
  coverW: number;
  coverH: number;
  coverRadius: number;
  titleSize: number;
  titleLineH: number;
  authorSize: number;
  authorGap: number;
  ratingSize: number;
  ratingGap: number;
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

function getCardLayout(quote: string, orientation: Orientation): CardLayout {
  const trimmed = quote.trim();
  const lineBreaks = trimmed ? trimmed.split(/\r?\n/).length - 1 : 0;
  const effectiveLen = trimmed.length === 0 ? 0 : Math.max(trimmed.length, lineBreaks * 55);

  if (orientation === "horizontal") {
    if (effectiveLen === 0) {
      return {
        padX: 96,
        padY: 64,
        gap: 56,
        colGap: 88,
        headerGap: 0,
        coverW: 600,
        coverH: 900,
        coverRadius: 30,
        titleSize: 112,
        titleLineH: 122,
        authorSize: 58,
        authorGap: 20,
        ratingSize: 60,
        ratingGap: 14,
        percentSize: 96,
        pagesSize: 62,
        progressHeaderGap: 26,
        barH: 30,
        quoteSize: 48,
        quoteLineH: 66,
        quoteFont: "serif",
        quoteItalic: true,
        quoteWeight: 600,
        quoteMaxLines: 6,
      };
    }

    if (effectiveLen <= 180) {
      return {
        padX: 96,
        padY: 64,
        gap: 44,
        colGap: 84,
        headerGap: 0,
        coverW: 560,
        coverH: 840,
        coverRadius: 28,
        titleSize: 92,
        titleLineH: 100,
        authorSize: 48,
        authorGap: 14,
        ratingSize: 50,
        ratingGap: 12,
        percentSize: 82,
        pagesSize: 54,
        progressHeaderGap: 22,
        barH: 26,
        quoteSize: 44,
        quoteLineH: 60,
        quoteFont: "serif",
        quoteItalic: true,
        quoteWeight: 600,
        quoteMaxLines: 6,
      };
    }

    return {
      padX: 88,
      padY: 60,
      gap: 36,
      colGap: 76,
      headerGap: 0,
      coverW: 520,
      coverH: 780,
      coverRadius: 26,
      titleSize: 78,
      titleLineH: 86,
      authorSize: 44,
      authorGap: 12,
      ratingSize: 44,
      ratingGap: 10,
      percentSize: 72,
      pagesSize: 48,
      progressHeaderGap: 18,
      barH: 24,
      quoteSize: 38,
      quoteLineH: 52,
      quoteFont: "sans",
      quoteItalic: false,
      quoteWeight: 500,
      quoteMaxLines: 9,
    };
  }

  if (effectiveLen === 0) {
    return {
      padX: 112,
      padY: 128,
      gap: 60,
      colGap: 0,
      headerGap: 44,
      coverW: 620,
      coverH: 930,
      coverRadius: 32,
      titleSize: 64,
      titleLineH: 70,
      authorSize: 38,
      authorGap: 16,
      ratingSize: 52,
      ratingGap: 14,
      percentSize: 68,
      pagesSize: 46,
      progressHeaderGap: 20,
      barH: 20,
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
      gap: 52,
      colGap: 0,
      headerGap: 40,
      coverW: 510,
      coverH: 765,
      coverRadius: 32,
      titleSize: 60,
      titleLineH: 66,
      authorSize: 36,
      authorGap: 14,
      ratingSize: 46,
      ratingGap: 12,
      percentSize: 62,
      pagesSize: 44,
      progressHeaderGap: 18,
      barH: 18,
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
      gap: 42,
      colGap: 0,
      headerGap: 30,
      coverW: 410,
      coverH: 615,
      coverRadius: 28,
      titleSize: 52,
      titleLineH: 58,
      authorSize: 32,
      authorGap: 10,
      ratingSize: 40,
      ratingGap: 10,
      percentSize: 54,
      pagesSize: 40,
      progressHeaderGap: 16,
      barH: 18,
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
    gap: 34,
    colGap: 0,
    headerGap: 24,
    coverW: 330,
    coverH: 495,
    coverRadius: 24,
    titleSize: 46,
    titleLineH: 52,
    authorSize: 30,
    authorGap: 8,
    ratingSize: 36,
    ratingGap: 8,
    percentSize: 48,
    pagesSize: 38,
    progressHeaderGap: 14,
    barH: 16,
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
      return {
        background: "#0d0d0f",
        text: "#ffffff",
        muted: "rgba(255,255,255,0.68)",
        track: "rgba(255,255,255,0.18)",
        fill: "#ffffff",
        starFill: "#f7c948",
        heartFill: "#f43f5e",
      };
    case "white":
      return {
        background: "#ffffff",
        text: "#111111",
        muted: "rgba(17,17,17,0.62)",
        track: "rgba(17,17,17,0.14)",
        fill: "#111111",
        starFill: "#e0a106",
        heartFill: "#e11d48",
      };
    case "transparent":
      return {
        background: "transparent",
        text: "#ffffff",
        muted: "rgba(255,255,255,0.9)",
        track: "rgba(255,255,255,0.35)",
        fill: "#ffffff",
        starFill: "#f7c948",
        heartFill: "#f43f5e",
        textShadow: "0 4px 28px rgba(0,0,0,0.55)",
      };
    default: {
      const light = palette.text !== "#ffffff";
      return {
        background: `linear-gradient(165deg, ${palette.from} 0%, ${palette.to} 100%)`,
        text: palette.text,
        muted: light ? "rgba(26,23,38,0.68)" : "rgba(255,255,255,0.75)",
        track: light ? "rgba(26,23,38,0.18)" : "rgba(255,255,255,0.22)",
        fill: palette.text,
        starFill: light ? "#d99304" : "#f7c948",
        heartFill: "#f43f5e",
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

function ScaledPreview({
  cardW,
  cardH,
  maxWidth,
  transparent,
  loading,
  testId,
  children,
}: {
  cardW: number;
  cardH: number;
  maxWidth: number;
  transparent: boolean;
  loading?: boolean;
  testId: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(maxWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [maxWidth]);

  const scale = width / cardW;

  return (
    <div ref={ref} className="mx-auto w-full" style={{ maxWidth }}>
      <div
        className="relative overflow-hidden rounded-2xl ring-1 ring-foreground/10"
        style={{
          width,
          height: Math.round(cardH * scale),
          background: transparent
            ? "repeating-conic-gradient(#3f3f46 0% 25%, #52525b 0% 50%) 50% / 16px 16px"
            : undefined,
        }}
        data-testid={testId}
      >
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: cardW, height: cardH }}>
          {children}
        </div>
        {loading && (
          <div className="absolute inset-0 grid place-items-center bg-background/40 backdrop-blur-sm" data-testid="story-card-cover-loading">
            <LoaderCircle className="animate-spin" />
          </div>
        )}
      </div>
      <p className="mt-2 text-center font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground" data-testid="story-card-size-label">
        {cardW} × {cardH} px
      </p>
    </div>
  );
}

interface StoryCardProps {
  book: Book;
  cover: string | null;
  theme: CardTheme;
  showTitle: boolean;
  showRating: boolean;
  quote: string;
  orientation: Orientation;
}

function StoryCard({ book, cover, theme, showTitle, showRating, quote, orientation }: StoryCardProps) {
  const trimmedQuote = quote.trim();
  const hasQuote = trimmedQuote.length > 0;
  const { width: cardW, height: cardH } = getCardDimensions(orientation);
  const layout = getCardLayout(quote, orientation);
  const progress = Math.round(book.progress);
  const pagesLabel = book.pages > 0 ? `${book.current_page} de ${book.pages} páginas` : `página ${book.current_page}`;
  const shadow: CSSProperties = theme.textShadow ? { textShadow: theme.textShadow } : {};
  const quoteFontFamily =
    layout.quoteFont === "serif" ? "'Playfair Display Variable', Georgia, serif" : "'Outfit Variable', system-ui, sans-serif";

  const hasStars = Boolean(book.rating && book.rating > 0);
  const hasHeart = Boolean(book.favorite);
  const shouldShowRating = showRating && book.status === "finished" && (hasStars || hasHeart);

  const coverElement = cover ? (
    <img
      src={cover}
      alt=""
      style={{
        width: layout.coverW,
        height: layout.coverH,
        objectFit: "cover",
        borderRadius: layout.coverRadius,
        boxShadow: "0 48px 96px rgba(0,0,0,0.38)",
        flexShrink: 0,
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
        flexShrink: 0,
      }}
      data-testid="story-card-cover-fallback"
    >
      {book.title}
    </div>
  );

  const titleElement = showTitle && (
    <div
      style={{
        textAlign: orientation === "horizontal" ? "left" : "center",
        maxWidth: orientation === "horizontal" ? "100%" : cardW - layout.padX * 2,
        ...shadow,
      }}
      data-testid="story-card-title-block"
    >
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
  );

  const ratingElement = shouldShowRating && (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: orientation === "horizontal" ? "flex-start" : "center",
        gap: Math.round(layout.ratingSize * 0.45),
        filter: theme.textShadow ? "drop-shadow(0 4px 16px rgba(0,0,0,0.45))" : undefined,
      }}
      data-testid="story-card-rating"
    >
      {hasStars && (
        <div style={{ display: "flex", alignItems: "center", gap: layout.ratingGap }}>
          {[1, 2, 3, 4, 5].map((star) => (
            <svg
              key={star}
              viewBox="0 0 24 24"
              width={layout.ratingSize}
              height={layout.ratingSize}
              aria-hidden="true"
            >
              <path d={STAR_SVG_PATH} fill={(book.rating ?? 0) >= star ? theme.starFill : theme.track} />
            </svg>
          ))}
        </div>
      )}
      {hasHeart && (
        <svg viewBox="0 0 24 24" width={layout.ratingSize} height={layout.ratingSize} aria-hidden="true">
          <path d={HEART_SVG_PATH} fill={theme.heartFill} />
        </svg>
      )}
    </div>
  );

  const progressElement = (
    <div style={{ width: "100%", ...shadow }} data-testid="story-card-progress">
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 24,
          marginBottom: layout.progressHeaderGap,
        }}
      >
        <span
          style={{
            fontFamily: "'Outfit Variable', system-ui, sans-serif",
            fontSize: layout.percentSize,
            fontWeight: 700,
            lineHeight: 1,
            letterSpacing: "-0.02em",
            fontVariantNumeric: "tabular-nums",
            whiteSpace: "nowrap",
          }}
        >
          {progress}%
        </span>
        <span
          style={{
            fontSize: layout.pagesSize,
            fontWeight: 600,
            lineHeight: 1,
            color: theme.muted,
            whiteSpace: "nowrap",
          }}
        >
          {pagesLabel}
        </span>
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
  );

  const quoteElement = hasQuote && (
    <div
      style={{
        fontFamily: quoteFontFamily,
        fontStyle: layout.quoteItalic ? "italic" : "normal",
        fontSize: layout.quoteSize,
        fontWeight: layout.quoteWeight,
        lineHeight: `${layout.quoteLineH}px`,
        textAlign: orientation === "horizontal" ? "left" : "center",
        maxWidth: orientation === "horizontal" ? "100%" : cardW - layout.padX * 2,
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
  );

  if (orientation === "horizontal") {
    return (
      <div
        style={{
          width: cardW,
          height: cardH,
          background: theme.background,
          color: theme.text,
          padding: `${layout.padY}px ${layout.padX}px`,
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: layout.colGap,
          boxSizing: "border-box",
          fontFamily: "'Outfit Variable', system-ui, sans-serif",
        }}
        data-testid="story-card-canvas"
      >
        {coverElement}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            justifyContent: "center",
            gap: layout.gap,
          }}
        >
          {titleElement}
          {ratingElement}
          {progressElement}
          {quoteElement}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width: cardW,
        height: cardH,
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
        {coverElement}
        {titleElement}
      </div>
      {ratingElement}
      {progressElement}
      {quoteElement}
    </div>
  );
}

interface MilestoneStoryCardProps {
  milestone: number;
  theme: MilestoneTheme;
  quote: string;
  quoteAuthor: string;
  orientation: Orientation;
}

function MilestoneBrandBadge({ size = 84, textSize = 54 }: { size?: number; textSize?: number }) {
  const iconSize = Math.round(size * 0.71);
  const offset = Math.round(size * 0.12);
  const radius = Math.round(size * 0.28);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.28) }}>
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: "#f7c948",
          boxShadow: `${offset}px ${offset}px 0 #b79aff`,
          transform: "rotate(-5deg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg viewBox="0 0 120 120" width={iconSize} height={iconSize} fill="none" stroke="#1a1726" strokeLinecap="round" strokeLinejoin="round">
          <line x1="60" y1="10" x2="60" y2="21" strokeWidth="4" />
          <line x1="45" y1="14" x2="49" y2="23" strokeWidth="4" />
          <line x1="75" y1="14" x2="71" y2="23" strokeWidth="4" />
          <line x1="31" y1="22" x2="38" y2="29" strokeWidth="4" />
          <line x1="89" y1="22" x2="82" y2="29" strokeWidth="4" />
          <path d="M32 42C40 31.5 50 27.5 60 27.5C70 27.5 80 31.5 88 42C80 51.5 70 55.5 60 55.5C50 55.5 40 51.5 32 42Z" strokeWidth="4.5" />
          <circle cx="60" cy="41.5" r="8.5" fill="#1a1726" stroke="none" />
          <circle cx="57.4" cy="38.8" r="2.3" fill="#fffbf2" stroke="none" />
          <path d="M60 76C49 70 35 68 22 70L16 99C31 96.5 47 98.5 60 104C73 98.5 89 96.5 104 99L98 70C85 68 71 70 60 76Z" strokeWidth="4.5" />
          <line x1="60" y1="76" x2="60" y2="104" strokeWidth="4" />
          <path d="M14 82L10 107C28 104.5 46 106.5 60 111C74 106.5 92 104.5 110 107L106 82" strokeWidth="4.5" />
        </svg>
      </div>
      <span style={{ fontFamily: "'Playfair Display Variable', Georgia, serif", fontSize: textSize, fontWeight: 900, letterSpacing: "-0.02em" }}>
        Lumina
      </span>
    </div>
  );
}

function MilestoneStoryCard({ milestone, theme, quote, quoteAuthor, orientation }: MilestoneStoryCardProps) {
  const shadow: CSSProperties = theme.textShadow ? { textShadow: theme.textShadow } : {};
  const trimmedQuote = quote.trim();
  const trimmedAuthor = quoteAuthor.trim();
  const { width: cardW, height: cardH } = getCardDimensions(orientation);

  if (orientation === "horizontal") {
    return (
      <div
        style={{
          width: cardW,
          height: cardH,
          background: theme.background,
          color: theme.text,
          padding: "84px 112px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          boxSizing: "border-box",
          fontFamily: "'Outfit Variable', system-ui, sans-serif",
        }}
        data-testid="milestone-story-card-canvas"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", ...shadow }}>
          <MilestoneBrandBadge size={68} textSize={44} />
          <div
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: theme.muted,
            }}
          >
            seu diário de leituras digital
          </div>
        </div>

        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: trimmedQuote ? "space-between" : "center",
            gap: 84,
            ...shadow,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              width: trimmedQuote ? 640 : "auto",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                padding: "14px 32px",
                borderRadius: 999,
                background: theme.badgeBg,
                color: theme.badgeText,
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "0.24em",
                textTransform: "uppercase",
              }}
            >
              Marco de leitura
            </div>
            <div
              style={{
                marginTop: 36,
                fontFamily: "'Playfair Display Variable', Georgia, serif",
                fontSize: milestone >= 1000 ? 185 : 225,
                fontWeight: 900,
                lineHeight: 0.88,
                color: theme.accent,
                letterSpacing: "-0.03em",
              }}
            >
              {milestone}
            </div>
            <div
              style={{
                marginTop: 22,
                fontFamily: "'Playfair Display Variable', Georgia, serif",
                fontSize: 50,
                fontWeight: 800,
                lineHeight: 1.1,
              }}
            >
              livros concluídos
            </div>
          </div>

          {trimmedQuote && (
            <>
              <div style={{ width: 6, height: 360, borderRadius: 999, background: theme.divider, flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                <div
                  style={{
                    fontFamily: "'Playfair Display Variable', Georgia, serif",
                    fontStyle: "italic",
                    fontSize: trimmedQuote.length > 150 ? 38 : 44,
                    fontWeight: 600,
                    lineHeight: 1.35,
                    whiteSpace: "pre-line",
                  }}
                >
                  “{trimmedQuote}”
                </div>
                {trimmedAuthor && (
                  <div
                    style={{
                      marginTop: 28,
                      fontSize: 24,
                      fontWeight: 700,
                      letterSpacing: "0.14em",
                      textTransform: "uppercase",
                      color: theme.muted,
                    }}
                  >
                    — {trimmedAuthor}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div style={{ height: 12 }} />
      </div>
    );
  }

  return (
    <div
      style={{
        width: cardW,
        height: cardH,
        background: theme.background,
        color: theme.text,
        padding: "140px 104px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        boxSizing: "border-box",
        fontFamily: "'Outfit Variable', system-ui, sans-serif",
      }}
      data-testid="milestone-story-card-canvas"
    >
      <div style={shadow}>
        <MilestoneBrandBadge size={84} textSize={54} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", width: "100%", ...shadow }}>
        <div
          style={{
            padding: "16px 36px",
            borderRadius: 999,
            background: theme.badgeBg,
            color: theme.badgeText,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.24em",
            textTransform: "uppercase",
          }}
        >
          Marco de leitura
        </div>

        <div
          style={{
            marginTop: 48,
            fontFamily: "'Playfair Display Variable', Georgia, serif",
            fontSize: milestone >= 1000 ? 220 : 270,
            fontWeight: 900,
            lineHeight: 0.88,
            color: theme.accent,
            letterSpacing: "-0.03em",
          }}
        >
          {milestone}
        </div>

        <div
          style={{
            marginTop: 28,
            fontFamily: "'Playfair Display Variable', Georgia, serif",
            fontSize: 64,
            fontWeight: 800,
            lineHeight: 1.1,
          }}
        >
          livros concluídos
        </div>

        <div style={{ width: 160, height: 8, borderRadius: 999, background: theme.divider, margin: "68px 0" }} />

        {trimmedQuote && (
          <div style={{ maxWidth: 860 }}>
            <div
              style={{
                fontFamily: "'Playfair Display Variable', Georgia, serif",
                fontStyle: "italic",
                fontSize: trimmedQuote.length > 150 ? 44 : 52,
                fontWeight: 600,
                lineHeight: 1.32,
                whiteSpace: "pre-line",
              }}
            >
              “{trimmedQuote}”
            </div>
            {trimmedAuthor && (
              <div
                style={{
                  marginTop: 28,
                  fontSize: 28,
                  fontWeight: 700,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: theme.muted,
                }}
              >
                — {trimmedAuthor}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        style={{
          fontSize: 24,
          fontWeight: 600,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: theme.muted,
          ...shadow,
        }}
      >
        seu diário de leituras digital
      </div>
    </div>
  );
}

interface StoryCardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  books: Book[];
  quotes: Quote[];
  initialBookId?: string;
  finishedCount?: number;
  initialMode?: CardMode;
  initialMilestone?: number;
}

export default function StoryCardDialog({
  open,
  onOpenChange,
  books,
  quotes,
  initialBookId,
  finishedCount,
  initialMode = "book",
  initialMilestone,
}: StoryCardDialogProps) {
  const computedFinished = useMemo(
    () => finishedCount ?? books.filter((b) => b.status === "finished").length,
    [finishedCount, books],
  );

  const unlockedMilestones = useMemo(() => {
    const highest = Math.max(Math.floor(computedFinished / 10) * 10, initialMilestone ?? 0);
    const list: number[] = [];
    for (let m = 10; m <= highest; m += 10) {
      list.push(m);
    }
    return list;
  }, [computedFinished, initialMilestone]);

  const [mode, setMode] = useState<CardMode>(initialMode);
  const [orientation, setOrientation] = useState<Orientation>("vertical");
  const [bookId, setBookId] = useState(initialBookId ?? "");
  const [showTitle, setShowTitle] = useState(true);
  const [showRating, setShowRating] = useState(true);
  const [quote, setQuote] = useState("");
  const [background, setBackground] = useState<Background>("cover");
  const [milestone, setMilestone] = useState<number>(10);
  const [milestoneBg, setMilestoneBg] = useState<MilestoneBackground>("lumina");
  const [milestoneQuote, setMilestoneQuote] = useState(MILESTONE_QUOTES[0].text);
  const [milestoneAuthor, setMilestoneAuthor] = useState(MILESTONE_QUOTES[0].author);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    if (!books.some((b) => b.id === bookId)) {
      setBookId(initialBookId ?? books[0]?.id ?? "");
    }
    if (initialMilestone && initialMilestone >= 10) {
      setMilestone(initialMilestone);
    } else if (unlockedMilestones.length > 0) {
      setMilestone(unlockedMilestones[unlockedMilestones.length - 1]);
    } else {
      setMilestone(10);
    }
  }, [open, books, bookId, initialBookId, initialMode, initialMilestone, unlockedMilestones]);

  const book = books.find((b) => b.id === bookId);
  const bookQuotes = useMemo(() => quotes.filter((q) => q.book_id === bookId), [quotes, bookId]);
  const cover = useQuery({
    queryKey: ["story-cover", book?.cover_url],
    queryFn: () => loadCover(book!.cover_url!),
    enabled: open && mode === "book" && Boolean(book?.cover_url),
    staleTime: Infinity,
    retry: false,
  });
  const coverData = cover.isError ? null : cover.data?.dataUrl ?? null;
  const theme = themeFor(background, cover.data?.palette ?? DEFAULT_PALETTE);
  const activeMilestoneTheme = milestoneThemeFor(milestoneBg);
  const coverLoading = mode === "book" && Boolean(book?.cover_url) && cover.isLoading;
  const { width: cardW, height: cardH } = getCardDimensions(orientation);

  const bookHasRatingOrFav = Boolean((book?.rating && book.rating > 0) || book?.favorite);

  const downloadBookCard = async () => {
    if (!book) return;
    setDownloading(true);
    try {
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = cardW;
      canvas.height = cardH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no ctx");

      const pal = cover.data?.palette ?? DEFAULT_PALETTE;
      if (background === "black") {
        ctx.fillStyle = "#0d0d0f";
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (background === "white") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (background === "cover") {
        const grad = ctx.createLinearGradient(0, 0, cardW * 0.27, cardH);
        grad.addColorStop(0, pal.from);
        grad.addColorStop(1, pal.to);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cardW, cardH);
      }

      const trimmedQuote = quote.trim();
      const hasQuote = trimmedQuote.length > 0;
      const layout = getCardLayout(quote, orientation);
      const progress = Math.round(book.progress);
      const pagesLabel = book.pages > 0 ? `${book.current_page} de ${book.pages} páginas` : `página ${book.current_page}`;
      const hasStars = Boolean(book.rating && book.rating > 0);
      const hasHeart = Boolean(book.favorite);
      const shouldShowRating = showRating && book.status === "finished" && (hasStars || hasHeart);

      const starPath = new Path2D(STAR_SVG_PATH);
      const heartPath = new Path2D(HEART_SVG_PATH);

      const drawRatingRow = (startX: number, topY: number) => {
        const size = layout.ratingSize;
        const scale = size / 24;
        let x = startX;

        if (hasStars) {
          for (let i = 1; i <= 5; i++) {
            ctx.save();
            ctx.translate(x, topY);
            ctx.scale(scale, scale);
            ctx.fillStyle = (book.rating ?? 0) >= i ? theme.starFill : theme.track;
            ctx.fill(starPath);
            ctx.restore();
            x += size + layout.ratingGap;
          }
          x -= layout.ratingGap;
        }

        if (hasHeart) {
          if (hasStars) x += Math.round(size * 0.45);
          ctx.save();
          ctx.translate(x, topY);
          ctx.scale(scale, scale);
          ctx.fillStyle = theme.heartFill;
          ctx.fill(heartPath);
          ctx.restore();
        }
      };

      const ratingRowWidth = () => {
        const size = layout.ratingSize;
        const starsW = hasStars ? 5 * size + 4 * layout.ratingGap : 0;
        const heartW = hasHeart ? size : 0;
        const sep = hasStars && hasHeart ? Math.round(size * 0.45) : 0;
        return starsW + sep + heartW;
      };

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

      const drawCover = async (coverX: number, coverY: number) => {
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.38)";
        ctx.shadowBlur = 96;
        ctx.shadowOffsetY = 48;
        roundRect(coverX, coverY, layout.coverW, layout.coverH, layout.coverRadius);
        ctx.fillStyle = "#8d79ff";
        ctx.fill();
        ctx.restore();

        ctx.save();
        roundRect(coverX, coverY, layout.coverW, layout.coverH, layout.coverRadius);
        ctx.clip();
        if (coverData) {
          const img = new Image();
          img.src = coverData;
          await img.decode();
          const scale = Math.max(layout.coverW / img.width, layout.coverH / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, coverX + (layout.coverW - dw) / 2, coverY + (layout.coverH - dh) / 2, dw, dh);
        } else {
          const g = ctx.createLinearGradient(coverX, coverY, coverX + layout.coverW * 0.35, coverY + layout.coverH);
          g.addColorStop(0, "#b79aff");
          g.addColorStop(1, "#6c3ce9");
          ctx.fillStyle = g;
          ctx.fillRect(coverX, coverY, layout.coverW, layout.coverH);

          const fbFontSize = Math.round(layout.coverW * 0.11);
          const fbLineH = Math.round(fbFontSize * 1.15);
          ctx.font = `800 ${fbFontSize}px 'Playfair Display Variable', Georgia, serif`;
          const fbLines = wrapLines(book.title, layout.coverW * 0.8, 4);
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          let fbY = coverY + Math.round((layout.coverH - fbLines.length * fbLineH) / 2);
          for (const l of fbLines) {
            ctx.fillText(l, coverX + layout.coverW / 2, fbY);
            fbY += fbLineH;
          }
        }
        ctx.restore();
      };

      const titleFont = `800 ${layout.titleSize}px 'Playfair Display Variable', Georgia, serif`;
      const authorFont = `500 ${layout.authorSize}px 'Outfit Variable', system-ui, sans-serif`;
      const percentFont = `700 ${layout.percentSize}px 'Outfit Variable', system-ui, sans-serif`;
      const pagesFont = `600 ${layout.pagesSize}px 'Outfit Variable', system-ui, sans-serif`;
      const quoteFont = `${layout.quoteItalic ? "italic " : ""}${layout.quoteWeight} ${layout.quoteSize}px ${
        layout.quoteFont === "serif" ? "'Playfair Display Variable', Georgia, serif" : "'Outfit Variable', system-ui, sans-serif"
      }`;

      if (orientation === "horizontal") {
        const coverX = layout.padX;
        const coverY = Math.round((cardH - layout.coverH) / 2);
        await drawCover(coverX, coverY);

        if (theme.textShadow) {
          ctx.shadowColor = "rgba(0,0,0,0.45)";
          ctx.shadowBlur = 20;
          ctx.shadowOffsetY = 4;
        }

        const rightX = coverX + layout.coverW + layout.colGap;
        const rightW = cardW - layout.padX - rightX;

        ctx.font = titleFont;
        const titleLines = showTitle ? wrapLines(book.title, rightW, 2) : [];
        const titleBlockH = showTitle ? titleLines.length * layout.titleLineH + layout.authorGap + layout.authorSize : 0;
        const ratingBlockH = shouldShowRating ? layout.ratingSize : 0;

        ctx.font = quoteFont;
        const quoteLines = hasQuote ? wrapLines(`“${trimmedQuote}”`, rightW, layout.quoteMaxLines) : [];
        const quoteBlockH = hasQuote ? quoteLines.length * layout.quoteLineH : 0;

        const progressBlockH = Math.round(layout.percentSize * 0.9) + layout.progressHeaderGap + layout.barH;
        const activeHeights = [titleBlockH, ratingBlockH, progressBlockH, quoteBlockH].filter((h) => h > 0);
        const totalRightH = activeHeights.reduce((a, b) => a + b, 0) + Math.max(0, activeHeights.length - 1) * layout.gap;
        let y = Math.max(layout.padY, Math.round((cardH - totalRightH) / 2));

        if (showTitle) {
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillStyle = theme.text;
          ctx.font = titleFont;
          for (const l of titleLines) {
            ctx.fillText(l, rightX, y);
            y += layout.titleLineH;
          }
          y += layout.authorGap;
          ctx.fillStyle = theme.muted;
          ctx.font = authorFont;
          ctx.fillText(book.author, rightX, y, rightW);
          y += layout.authorSize + layout.gap;
        }

        if (shouldShowRating) {
          drawRatingRow(rightX, y);
          y += layout.ratingSize + layout.gap;
        }

        const rowBottomY = y + Math.round(layout.percentSize * 0.85);
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = "left";
        ctx.fillStyle = theme.text;
        ctx.font = percentFont;
        ctx.fillText(`${progress}%`, rightX, rowBottomY);

        ctx.textAlign = "right";
        ctx.fillStyle = theme.muted;
        ctx.font = pagesFont;
        ctx.fillText(pagesLabel, rightX + rightW, rowBottomY);

        y = rowBottomY + layout.progressHeaderGap;
        const barRadius = Math.round(layout.barH / 2);
        roundRect(rightX, y, rightW, layout.barH, barRadius);
        ctx.fillStyle = theme.track;
        ctx.fill();

        const fillW = Math.max(layout.barH, Math.round((rightW * Math.max(progress, 2)) / 100));
        roundRect(rightX, y, fillW, layout.barH, barRadius);
        ctx.fillStyle = theme.fill;
        ctx.fill();
        y += layout.barH;

        if (hasQuote) {
          y += layout.gap;
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillStyle = theme.text;
          ctx.font = quoteFont;
          for (const l of quoteLines) {
            ctx.fillText(l, rightX, y);
            y += layout.quoteLineH;
          }
        }
      } else {
        const maxContentW = cardW - layout.padX * 2;
        ctx.font = titleFont;
        const titleLines = showTitle ? wrapLines(book.title, maxContentW, 2) : [];
        const titleBlockH = showTitle
          ? layout.headerGap + titleLines.length * layout.titleLineH + layout.authorGap + layout.authorSize
          : 0;
        const ratingBlockH = shouldShowRating ? layout.gap + layout.ratingSize : 0;

        ctx.font = quoteFont;
        const quoteLines = hasQuote ? wrapLines(`“${trimmedQuote}”`, maxContentW, layout.quoteMaxLines) : [];
        const quoteBlockH = hasQuote ? layout.gap + quoteLines.length * layout.quoteLineH : 0;

        const progressBlockH = layout.gap + Math.round(layout.percentSize * 0.9) + layout.progressHeaderGap + layout.barH;
        const totalH = layout.coverH + titleBlockH + ratingBlockH + progressBlockH + quoteBlockH;
        let y = Math.max(layout.padY, Math.round((cardH - totalH) / 2));

        const coverX = Math.round((cardW - layout.coverW) / 2);
        await drawCover(coverX, y);
        y += layout.coverH;

        if (theme.textShadow) {
          ctx.shadowColor = "rgba(0,0,0,0.45)";
          ctx.shadowBlur = 20;
          ctx.shadowOffsetY = 4;
        }

        if (showTitle) {
          y += layout.headerGap;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = theme.text;
          ctx.font = titleFont;
          for (const l of titleLines) {
            ctx.fillText(l, cardW / 2, y);
            y += layout.titleLineH;
          }
          y += layout.authorGap;
          ctx.fillStyle = theme.muted;
          ctx.font = authorFont;
          ctx.fillText(book.author, cardW / 2, y, maxContentW);
          y += layout.authorSize;
        }

        if (shouldShowRating) {
          y += layout.gap;
          const rowW = ratingRowWidth();
          drawRatingRow(Math.round((cardW - rowW) / 2), y);
          y += layout.ratingSize;
        }

        y += layout.gap;
        const leftX = layout.padX;
        const rightX = cardW - layout.padX;
        const rowBottomY = y + Math.round(layout.percentSize * 0.85);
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

        if (hasQuote) {
          y += layout.gap;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillStyle = theme.text;
          ctx.font = quoteFont;
          for (const l of quoteLines) {
            ctx.fillText(l, cardW / 2, y);
            y += layout.quoteLineH;
          }
        }
      }

      const fileName = orientation === "horizontal" ? "card-lumina-horizontal.png" : "card-lumina.png";
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/png"),
      );
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Card Lumina" });
      } else {
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        toast.success(`${fileName} salvo`, {
          description:
            orientation === "horizontal" ? "1920×1080 — formato horizontal." : "1080×1920 — pronto para os Stories.",
        });
      }
    } catch {
      toast.error("Não foi possível gerar a imagem. Tente novamente.");
    } finally {
      setDownloading(false);
    }
  };

  const downloadMilestoneCard = async () => {
    setDownloading(true);
    try {
      await document.fonts.ready;
      const canvas = document.createElement("canvas");
      canvas.width = cardW;
      canvas.height = cardH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no ctx");

      const t = activeMilestoneTheme;

      const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
      };

      const wrapLines = (text: string, maxW: number, maxLines: number) => {
        const lines: string[] = [];
        const paragraphs = text.split(/\r?\n/);
        for (const paragraph of paragraphs) {
          if (lines.length >= maxLines) break;
          const words = paragraph.trim().split(/\s+/).filter(Boolean);
          if (words.length === 0) continue;
          let line = "";
          for (const word of words) {
            if (lines.length >= maxLines) break;
            const test = line ? `${line} ${word}` : word;
            if (ctx.measureText(test).width <= maxW) {
              line = test;
            } else {
              if (line) lines.push(line);
              line = word;
            }
          }
          if (line && lines.length < maxLines) lines.push(line);
        }
        return lines;
      };

      const drawBrandLogo = (startX: number, topY: number, badgeSize: number, textSize: number) => {
        const logoGap = Math.round(badgeSize * 0.28);
        const radius = Math.round(badgeSize * 0.28);
        const offset = Math.round(badgeSize * 0.12);
        const iconScale = (badgeSize * 0.71) / 120;

        ctx.save();
        ctx.translate(startX + badgeSize / 2, topY + badgeSize / 2);
        ctx.rotate((-5 * Math.PI) / 180);

        roundRect(-badgeSize / 2 + offset, -badgeSize / 2 + offset, badgeSize, badgeSize, radius);
        ctx.fillStyle = "#b79aff";
        ctx.fill();

        roundRect(-badgeSize / 2, -badgeSize / 2, badgeSize, badgeSize, radius);
        ctx.fillStyle = "#f7c948";
        ctx.fill();

        ctx.scale(iconScale, iconScale);
        ctx.translate(-60, -60);
        ctx.strokeStyle = "#1a1726";
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 4.5;

        const rays = [
          [60, 10, 60, 21],
          [45, 14, 49, 23],
          [75, 14, 71, 23],
          [31, 22, 38, 29],
          [89, 22, 82, 29],
        ];
        for (const [x1, y1, x2, y2] of rays) {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.moveTo(32, 42);
        ctx.bezierCurveTo(40, 31.5, 50, 27.5, 60, 27.5);
        ctx.bezierCurveTo(70, 27.5, 80, 31.5, 88, 42);
        ctx.bezierCurveTo(80, 51.5, 70, 55.5, 60, 55.5);
        ctx.bezierCurveTo(50, 55.5, 40, 51.5, 32, 42);
        ctx.stroke();

        ctx.fillStyle = "#1a1726";
        ctx.beginPath();
        ctx.arc(60, 41.5, 8.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fffbf2";
        ctx.beginPath();
        ctx.arc(57.4, 38.8, 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(60, 76);
        ctx.bezierCurveTo(49, 70, 35, 68, 22, 70);
        ctx.lineTo(16, 99);
        ctx.bezierCurveTo(31, 96.5, 47, 98.5, 60, 104);
        ctx.bezierCurveTo(73, 98.5, 89, 96.5, 104, 99);
        ctx.lineTo(98, 70);
        ctx.bezierCurveTo(85, 68, 71, 70, 60, 76);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(60, 76);
        ctx.lineTo(60, 104);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(14, 82);
        ctx.lineTo(10, 107);
        ctx.bezierCurveTo(28, 104.5, 46, 106.5, 60, 111);
        ctx.bezierCurveTo(74, 106.5, 92, 104.5, 110, 107);
        ctx.lineTo(106, 82);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = t.text;
        ctx.font = `900 ${textSize}px 'Playfair Display Variable', Georgia, serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("Lumina", startX + badgeSize + logoGap, topY + badgeSize / 2 + 2);
      };

      if (milestoneBg === "lumina") {
        const grad = ctx.createLinearGradient(0, 0, cardW * 0.25, cardH);
        grad.addColorStop(0, "#241f35");
        grad.addColorStop(1, "#13111c");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cardW, cardH);

        const glow = ctx.createRadialGradient(cardW * 0.82, cardH * 0.16, 10, cardW * 0.82, cardH * 0.16, 480);
        glow.addColorStop(0, "rgba(183, 154, 255, 0.26)");
        glow.addColorStop(1, "rgba(183, 154, 255, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (milestoneBg === "marigold") {
        const grad = ctx.createLinearGradient(0, 0, cardW * 0.25, cardH);
        grad.addColorStop(0, "#fbe07a");
        grad.addColorStop(1, "#f7c948");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (milestoneBg === "lavender") {
        const grad = ctx.createLinearGradient(0, 0, cardW * 0.25, cardH);
        grad.addColorStop(0, "#dfd2ff");
        grad.addColorStop(1, "#b79aff");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (milestoneBg === "black") {
        ctx.fillStyle = "#0d0d0f";
        ctx.fillRect(0, 0, cardW, cardH);
      } else if (milestoneBg === "white") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cardW, cardH);
      }

      if (t.textShadow) {
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 24;
        ctx.shadowOffsetY = 4;
      }

      const trimmedQuote = milestoneQuote.trim();
      const trimmedAuthor = milestoneAuthor.trim();

      if (orientation === "horizontal") {
        drawBrandLogo(112, 84, 68, 44);
        ctx.font = "600 20px 'Outfit Variable', system-ui, sans-serif";
        ctx.fillStyle = t.muted;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText("SEU DIÁRIO DE LEITURAS DIGITAL", cardW - 112, 84 + 34);

        const midY = 580;
        const leftCenterX = trimmedQuote ? 112 + 320 : cardW / 2;

        const pillLabel = "MARCO DE LEITURA";
        ctx.font = "800 20px 'Outfit Variable', system-ui, sans-serif";
        const pillW = ctx.measureText(pillLabel).width + 64;
        const pillH = 52;
        const numSize = milestone >= 1000 ? 185 : 225;
        const leftBlockH = pillH + 36 + Math.round(numSize * 0.9) + 22 + 54;
        const pillY = Math.round(midY - leftBlockH / 2);

        roundRect(leftCenterX - pillW / 2, pillY, pillW, pillH, 999);
        ctx.fillStyle = t.badgeBg;
        ctx.fill();

        ctx.fillStyle = t.badgeText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pillLabel, leftCenterX, pillY + pillH / 2 + 1);

        const numY = pillY + pillH + 36;
        ctx.font = `900 ${numSize}px 'Playfair Display Variable', Georgia, serif`;
        ctx.fillStyle = t.accent;
        ctx.textBaseline = "top";
        ctx.fillText(String(milestone), leftCenterX, numY);

        const subY = numY + Math.round(numSize * 0.9) + 22;
        ctx.font = "800 50px 'Playfair Display Variable', Georgia, serif";
        ctx.fillStyle = t.text;
        ctx.fillText("livros concluídos", leftCenterX, subY);

        if (trimmedQuote) {
          const divX = 112 + 640 + 84;
          roundRect(divX, midY - 180, 6, 360, 999);
          ctx.fillStyle = t.divider;
          ctx.fill();

          const qX = divX + 6 + 84;
          const qMaxW = cardW - 112 - qX;
          const qFontSize = trimmedQuote.length > 150 ? 38 : 44;
          const qLineH = Math.round(qFontSize * 1.35);
          ctx.font = `italic 600 ${qFontSize}px 'Playfair Display Variable', Georgia, serif`;
          const qLines = wrapLines(`“${trimmedQuote}”`, qMaxW, 6);
          const authorBlockH = trimmedAuthor ? 28 + 24 : 0;
          const qBlockH = qLines.length * qLineH + authorBlockH;
          let qY = Math.round(midY - qBlockH / 2);

          ctx.fillStyle = t.text;
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          for (const line of qLines) {
            ctx.fillText(line, qX, qY);
            qY += qLineH;
          }
          if (trimmedAuthor) {
            ctx.font = "700 24px 'Outfit Variable', system-ui, sans-serif";
            ctx.fillStyle = t.muted;
            ctx.fillText(`— ${trimmedAuthor.toUpperCase()}`, qX, qY + 28);
          }
        }
      } else {
        ctx.font = "900 54px 'Playfair Display Variable', Georgia, serif";
        const wordW = ctx.measureText("Lumina").width;
        const badgeSize = 84;
        const totalLogoW = badgeSize + Math.round(badgeSize * 0.28) + wordW;
        drawBrandLogo((cardW - totalLogoW) / 2, 140, badgeSize, 54);

        const pillLabel = "MARCO DE LEITURA";
        ctx.font = "800 24px 'Outfit Variable', system-ui, sans-serif";
        const pillW = ctx.measureText(pillLabel).width + 72;
        const pillH = 60;
        const pillY = 470;

        roundRect((cardW - pillW) / 2, pillY, pillW, pillH, 999);
        ctx.fillStyle = t.badgeBg;
        ctx.fill();

        ctx.fillStyle = t.badgeText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pillLabel, cardW / 2, pillY + pillH / 2 + 1);

        const numSize = milestone >= 1000 ? 220 : 270;
        ctx.font = `900 ${numSize}px 'Playfair Display Variable', Georgia, serif`;
        ctx.fillStyle = t.accent;
        ctx.textBaseline = "top";
        const numY = pillY + pillH + 56;
        ctx.fillText(String(milestone), cardW / 2, numY);

        const subY = numY + Math.round(numSize * 0.92) + 24;
        ctx.font = "800 64px 'Playfair Display Variable', Georgia, serif";
        ctx.fillStyle = t.text;
        ctx.fillText("livros concluídos", cardW / 2, subY);

        const divY = subY + 136;
        roundRect((cardW - 160) / 2, divY, 160, 8, 999);
        ctx.fillStyle = t.divider;
        ctx.fill();

        if (trimmedQuote) {
          const qFontSize = trimmedQuote.length > 150 ? 44 : 52;
          const qLineH = Math.round(qFontSize * 1.32);
          ctx.font = `italic 600 ${qFontSize}px 'Playfair Display Variable', Georgia, serif`;
          ctx.fillStyle = t.text;
          const qLines = wrapLines(`“${trimmedQuote}”`, 860, 5);
          let qY = divY + 76;
          for (const line of qLines) {
            ctx.fillText(line, cardW / 2, qY);
            qY += qLineH;
          }
          if (trimmedAuthor) {
            ctx.font = "700 28px 'Outfit Variable', system-ui, sans-serif";
            ctx.fillStyle = t.muted;
            ctx.fillText(`— ${trimmedAuthor.toUpperCase()}`, cardW / 2, qY + 24);
          }
        }

        ctx.font = "600 24px 'Outfit Variable', system-ui, sans-serif";
        ctx.fillStyle = t.muted;
        ctx.textBaseline = "bottom";
        ctx.fillText("SEU DIÁRIO DE LEITURAS DIGITAL", cardW / 2, cardH - 136);
      }

      const fileName =
        orientation === "horizontal"
          ? `marco-${milestone}-livros-lumina-horizontal.png`
          : `marco-${milestone}-livros-lumina.png`;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/png"),
      );
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `${milestone} livros lidos — Lumina` });
      } else {
        const blobUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = blobUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        toast.success(`${fileName} salvo`, {
          description:
            orientation === "horizontal" ? "1920×1080 — formato horizontal." : "1080×1920 — pronto para os Stories.",
        });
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

  const orientationSelector = (
    <div>
      <p className="text-sm font-bold">Formato</p>
      <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Formato do card">
        <button
          type="button"
          role="radio"
          aria-checked={orientation === "vertical"}
          onClick={() => setOrientation("vertical")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[6px] border px-3 py-2 text-xs font-semibold transition-colors",
            orientation === "vertical"
              ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
              : "border-border text-muted-foreground hover:bg-secondary",
          )}
          data-testid="story-card-orientation-vertical"
        >
          <Smartphone size={14} /> Vertical (9:16)
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={orientation === "horizontal"}
          onClick={() => setOrientation("horizontal")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[6px] border px-3 py-2 text-xs font-semibold transition-colors",
            orientation === "horizontal"
              ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
              : "border-border text-muted-foreground hover:bg-secondary",
          )}
          data-testid="story-card-orientation-horizontal"
        >
          <Monitor size={14} /> Horizontal (16:9)
        </button>
      </div>
    </div>
  );

  const previewMaxWidth = orientation === "horizontal" ? 400 : 270;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[92vh] overflow-y-auto",
          orientation === "horizontal" ? "sm:max-w-4xl" : "sm:max-w-3xl",
        )}
        data-testid="story-card-dialog"
      >
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl" data-testid="story-card-dialog-title">
            Card para Stories
          </DialogTitle>
          <DialogDescription data-testid="story-card-dialog-description">
            {orientation === "horizontal"
              ? "Imagem horizontal 16:9 em 1920×1080px, pronta para compartilhar."
              : "Imagem vertical 9:16 em 1080×1920px, pronta para postar."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 rounded-[8px] bg-secondary/70 p-1" role="tablist" aria-label="Tipo de card">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "book"}
            onClick={() => setMode("book")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-[6px] py-2 text-xs font-bold transition",
              mode === "book" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
            data-testid="story-card-mode-book"
          >
            <BookOpen size={14} /> Progresso de livro
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "milestone"}
            onClick={() => setMode("milestone")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-[6px] py-2 text-xs font-bold transition",
              mode === "milestone" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
            data-testid="story-card-mode-milestone"
          >
            <Award size={14} /> Marco de leitura
          </button>
        </div>

        {mode === "milestone" ? (
          <div className={cn("grid gap-6", orientation === "horizontal" ? "md:grid-cols-[400px_1fr]" : "md:grid-cols-[270px_1fr]")}>
            <div className="w-full">
              <ScaledPreview
                cardW={cardW}
                cardH={cardH}
                maxWidth={previewMaxWidth}
                transparent={milestoneBg === "transparent"}
                testId="milestone-story-card-preview"
              >
                <MilestoneStoryCard
                  milestone={milestone}
                  theme={activeMilestoneTheme}
                  quote={milestoneQuote}
                  quoteAuthor={milestoneAuthor}
                  orientation={orientation}
                />
              </ScaledPreview>
            </div>

            <div className="space-y-5">
              <div>
                <p className="text-sm font-bold">Último marco conquistado</p>
                {unlockedMilestones.length > 0 ? (
                  <div className="mt-2 flex items-center justify-between rounded-[8px] border border-primary/30 bg-primary/5 px-4 py-3">
                    <div>
                      <p className="font-serif text-lg font-black leading-none text-primary">
                        {milestone} livros concluídos
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {milestone + 10 - computedFinished === 1 ? "Falta" : "Faltam"}{" "}
                        <strong>{milestone + 10 - computedFinished}</strong> para o marco de {milestone + 10} livros
                      </p>
                    </div>
                    <Award size={20} className="shrink-0 text-primary" />
                  </div>
                ) : (
                  <p className="mt-1.5 rounded-[8px] border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                    Você tem <strong>{computedFinished}</strong>{" "}
                    {computedFinished === 1 ? "livro concluído" : "livros concluídos"}. Complete{" "}
                    <strong>{10 - computedFinished}</strong> para desbloquear seu primeiro marco oficial (prévia de 10 livros abaixo).
                  </p>
                )}
              </div>

              {orientationSelector}

              <div>
                <p className="text-sm font-bold">Fundo</p>
                <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Fundo do card de marco">
                  {MILESTONE_BACKGROUNDS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={milestoneBg === option.id}
                      onClick={() => setMilestoneBg(option.id)}
                      className={cn(
                        "flex flex-col items-center gap-1.5 rounded-[8px] border p-2 text-xs font-semibold transition-colors",
                        milestoneBg === option.id ? "border-primary ring-2 ring-primary/30" : "border-border hover:bg-secondary/50",
                      )}
                    >
                      <span className="h-8 w-full rounded-[5px] ring-1 ring-foreground/10" style={{ background: option.swatch }} />
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="milestone-story-quote" className="text-sm font-bold">
                    Frase sobre livros
                  </label>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {milestoneQuote.length}/{MAX_MILESTONE_QUOTE_LENGTH}
                  </span>
                </div>
                <Textarea
                  id="milestone-story-quote"
                  value={milestoneQuote}
                  onChange={(e) => setMilestoneQuote(e.target.value)}
                  maxLength={MAX_MILESTONE_QUOTE_LENGTH}
                  placeholder="Escolha uma frase abaixo ou escreva a sua..."
                  className="mt-1 min-h-20"
                />
                <input
                  type="text"
                  value={milestoneAuthor}
                  onChange={(e) => setMilestoneAuthor(e.target.value)}
                  placeholder="Autor(a) da frase (opcional)"
                  className="mt-2 h-9 w-full rounded-[6px] border border-input bg-background px-3 text-xs font-medium"
                />
                <div className="mt-2.5 space-y-1.5">
                  <p className="text-xs font-semibold text-muted-foreground">Sugestões rápidas</p>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {MILESTONE_QUOTES.map((preset) => (
                      <button
                        key={preset.author}
                        type="button"
                        onClick={() => {
                          setMilestoneQuote(preset.text);
                          setMilestoneAuthor(preset.author);
                        }}
                        className={cn(
                          "w-full rounded-[6px] border px-3 py-2 text-left transition hover:bg-secondary",
                          milestoneQuote === preset.text ? "border-primary bg-primary/5" : "border-border",
                        )}
                      >
                        <p className="line-clamp-1 font-serif text-xs italic">“{preset.text}”</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-muted-foreground">{preset.author}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <Button type="button" onClick={downloadMilestoneCard} disabled={downloading} className="h-10 w-full">
                {downloading ? <LoaderCircle className="animate-spin" size={16} /> : <Sparkles size={16} />}
                {downloading ? "Gerando PNG..." : `Baixar card de ${milestone} livros`}
              </Button>
            </div>
          </div>
        ) : !book ? (
          <p className="py-10 text-center text-sm text-muted-foreground" data-testid="story-card-empty">
            Adicione um livro à estante para montar seu card.
          </p>
        ) : (
          <div className={cn("grid gap-6", orientation === "horizontal" ? "md:grid-cols-[400px_1fr]" : "md:grid-cols-[270px_1fr]")}>
            <div className="w-full">
              <ScaledPreview
                cardW={cardW}
                cardH={cardH}
                maxWidth={previewMaxWidth}
                transparent={background === "transparent"}
                loading={coverLoading}
                testId="story-card-preview"
              >
                <StoryCard
                  book={book}
                  cover={coverData}
                  theme={theme}
                  showTitle={showTitle}
                  showRating={showRating}
                  quote={quote}
                  orientation={orientation}
                />
              </ScaledPreview>
            </div>

            <div className="space-y-5">
              <label className="block text-sm font-bold" data-testid="story-card-book-label">
                Livro
                <select
                  value={bookId}
                  onChange={(event) => pick(event.target.value)}
                  className="mt-1 h-9 w-full rounded-[6px] border border-input bg-background px-3 text-sm font-normal"
                  data-testid="story-card-book-select"
                >
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </label>

              {orientationSelector}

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
                        "flex flex-col items-center gap-1.5 rounded-[8px] border p-2 text-xs font-semibold transition-colors",
                        background === option.id ? "border-primary ring-2 ring-primary/30" : "border-border hover:bg-secondary/50",
                      )}
                      data-testid={`story-card-bg-${option.id}`}
                    >
                      <span
                        className="h-9 w-full rounded-[5px] ring-1 ring-foreground/10"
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

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowTitle((value) => !value)}
                  className="flex w-full items-center justify-between rounded-[6px] border border-border px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
                  aria-pressed={showTitle}
                  data-testid="story-card-toggle-title"
                >
                  <span>Exibir título e autor</span>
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

                {book.status === "finished" &&
                  (bookHasRatingOrFav ? (
                    <button
                      type="button"
                      onClick={() => setShowRating((value) => !value)}
                      className="flex w-full items-center justify-between rounded-[6px] border border-border px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-secondary"
                      aria-pressed={showRating}
                      data-testid="story-card-toggle-rating"
                    >
                      <span>Exibir avaliação</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {showRating ? (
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
                  ) : (
                    <p className="rounded-[6px] border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                      Dê uma nota de 1 a 5 estrelas ou favorite este livro para exibir a avaliação no card.
                    </p>
                  ))}
              </div>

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
                          "line-clamp-2 w-full rounded-[6px] border px-3 py-2 text-left font-serif text-sm italic transition hover:bg-secondary",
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
                onClick={downloadBookCard}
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
