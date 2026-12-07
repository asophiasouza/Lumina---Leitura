import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { apiGetBlob } from "@/lib/api";
import { blobToDataUrl, DEFAULT_PALETTE, extractPalette, type CoverPalette } from "@/lib/coverColors";
import type { Book } from "@/lib/types";

// One shelf holds 10–15 spines before breaking to the next shelf; spine width scales
// with the page count inside those bounds.
const SHELF_CAPACITY = 12;
const SPINE_MIN_W = 30;
const SPINE_MAX_W = 60;
const SPINE_H = 172;

async function loadPalette(url: string): Promise<CoverPalette> {
  const dataUrl = await blobToDataUrl(await apiGetBlob(`/covers?url=${encodeURIComponent(url)}`));
  return extractPalette(dataUrl);
}

function Spine({ book, palette, onOpen }: { book: Book; palette: CoverPalette; onOpen: (book: Book) => void }) {
  const pages = book.pages > 0 ? book.pages : 300;
  const width = SPINE_MIN_W + ((pages - 100) / 900) * (SPINE_MAX_W - SPINE_MIN_W);
  const reading = book.status === "reading";
  return (
    <button
      type="button"
      onClick={() => onOpen(book)}
      title={`${book.title} — ${book.author}`}
      aria-label={`Abrir detalhes de ${book.title}`}
      className="group relative flex cursor-pointer flex-col items-center justify-between overflow-hidden rounded-t-[3px] transition-transform duration-200 hover:-translate-y-1.5 hover:z-10 focus-visible:-translate-y-1.5"
      style={{ width: Math.max(SPINE_MIN_W, Math.min(SPINE_MAX_W, width)), height: SPINE_H, background: `linear-gradient(180deg, ${palette.from}, ${palette.to})`, color: palette.text }}
      data-testid={`book-spine-${book.id}`}
    >
      <span className="pointer-events-none absolute inset-y-0 left-1 w-px bg-white/25" />
      <span className="pointer-events-none absolute inset-y-0 right-1 w-px bg-black/20" />
      <span
        className="mt-2 max-h-[132px] w-6 overflow-hidden text-center font-serif text-[11px] font-bold whitespace-nowrap"
        style={{ writingMode: "vertical-rl", textOrientation: "mixed" }}
        data-testid={`book-spine-title-${book.id}`}
      >
        {book.title}
      </span>
      {reading && (
        <span className="mb-1.5 rounded-full bg-background/85 p-0.5 text-foreground shadow-sm" data-testid={`book-spine-reading-${book.id}`}>
          <Bookmark size={9} fill="currentColor" />
        </span>
      )}
      {!reading && <span className="mb-1.5 h-1 w-1.5 rounded-full" style={{ background: palette.text, opacity: 0.35 }} />}
    </button>
  );
}

export default function BookshelfView({ books, onOpen }: { books: Book[]; onOpen: (book: Book) => void }) {
  const shelves = useMemo(() => {
    const chunks: Book[][] = [];
    for (let i = 0; i < books.length; i += SHELF_CAPACITY) chunks.push(books.slice(i, i + SHELF_CAPACITY));
    return chunks;
  }, [books]);

  // Palettes resolve per cover; spines start on the default tone and repaint as each loads.
  const [palettes, setPalettes] = useState<Record<string, CoverPalette>>({});
  useEffect(() => {
    let active = true;
    books.forEach((book) => {
      if (palettes[book.id] || !book.cover_url) return;
      loadPalette(book.cover_url)
        .then((palette) => { if (active) setPalettes((prev) => ({ ...prev, [book.id]: palette })); })
        .catch(() => { if (active) setPalettes((prev) => ({ ...prev, [book.id]: DEFAULT_PALETTE })); });
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books]);

  return (
    <div className="space-y-8" data-testid="library-shelf-view">
      {shelves.map((shelfBooks, index) => (
        <div key={index} className="relative" data-testid={`library-shelf-${index}`}>
          <div className="flex min-h-[188px] items-end gap-[6px] overflow-x-auto px-3 pb-0">
            {shelfBooks.map((book) => <Spine key={book.id} book={book} palette={palettes[book.id] ?? DEFAULT_PALETTE} onOpen={onOpen} />)}
          </div>
          <div className="h-2.5 rounded-b-md bg-gradient-to-b from-[#a0714f] to-[#7d5233] shadow-[0_6px_12px_rgba(0,0,0,0.25)]" />
          <div className="h-1.5 rounded-b-xl bg-[#5c3a20]/60" />
        </div>
      ))}
    </div>
  );
}
