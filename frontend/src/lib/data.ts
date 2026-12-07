import { supabase } from "./supabase";
import type { Book, BookStatus, ChallengeOverview, ChallengeTheme, Quote } from "./types";

// ---- Books -------------------------------------------------------------

const bookColumns = "id, user_id, title, author, cover_url, pages, genre, status, current_page, rating, challenge_tags, created_at, updated_at";

type BookRow = {
  id: string;
  user_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page: number;
  rating: number | null;
  challenge_tags: string[];
  created_at: string;
  updated_at: string;
};

// progress is computed, never stored — same contract the old backend exposed.
function withProgress(row: BookRow): Book {
  const pages = row.pages || 0;
  const page = pages ? Math.min(row.current_page, pages) : row.current_page;
  let status = row.status;
  if (pages && page >= pages) status = "finished";
  else if (page > 0 && status === "unread") status = "reading";
  return { ...row, current_page: page, status, progress: pages ? Math.round((page / pages) * 1000) / 10 : 0 };
}

export async function listBooks(status?: BookStatus | "all"): Promise<Book[]> {
  let query = supabase.from("books").select(bookColumns).order("updated_at", { ascending: false }).limit(200);
  if (status && status !== "all") query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw error;
  return (data as BookRow[]).map(withProgress);
}

export interface BookDraft {
  title: string;
  author: string;
  cover_url?: string;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page?: number;
  rating?: number | null;
  challenge_tags: string[];
}

export async function createBook(draft: BookDraft): Promise<Book> {
  const { data, error } = await supabase.from("books").insert(draft).select(bookColumns).single();
  if (error) throw error;
  return withProgress(data as BookRow);
}

export async function updateBook(id: string, patch: Partial<BookDraft>): Promise<Book> {
  const { data, error } = await supabase
    .from("books")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(bookColumns)
    .single();
  if (error) throw error;
  return withProgress(data as BookRow);
}

export async function deleteBook(id: string): Promise<void> {
  const { error } = await supabase.from("books").delete().eq("id", id);
  if (error) throw error;
}

// ---- Quotes -------------------------------------------------------------

const quoteColumns = "id, user_id, book_id, book_title, text, page, tags, favorite, created_at";

export async function listQuotes(): Promise<Quote[]> {
  const { data, error } = await supabase
    .from("quotes")
    .select(quoteColumns)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Quote[];
}

export interface QuoteDraft {
  book_id: string;
  text: string;
  page?: number;
  tags: string[];
  favorite?: boolean;
}

export async function createQuote(draft: QuoteDraft, bookTitle: string): Promise<Quote> {
  const { data, error } = await supabase
    .from("quotes")
    .insert({ ...draft, book_title: bookTitle })
    .select(quoteColumns)
    .single();
  if (error) throw error;
  return data as Quote;
}

export async function updateQuote(id: string, patch: { favorite?: boolean; text?: string; page?: number | null }): Promise<Quote> {
  const { data, error } = await supabase.from("quotes").update(patch).eq("id", id).select(quoteColumns).single();
  if (error) throw error;
  return data as Quote;
}

export async function deleteQuote(id: string): Promise<void> {
  const { error } = await supabase.from("quotes").delete().eq("id", id);
  if (error) throw error;
}

// ---- Challenges ----------------------------------------------------------

// Built-in themes mirror the old backend's FIXED_THEMES; ids are stored on books.
const FIXED_THEMES: [string, string, string][] = [
  ["latino-americana", "Literatura Latino-Americana", "#E05A47"],
  ["autores-negros", "Autores Negros", "#B45309"],
  ["escrito-por-mulheres", "Escrito por Mulheres", "#DB2777"],
  ["lgbtqia", "Leituras LGBTQIA+", "#7C3AED"],
  ["romances", "Romances", "#E11D48"],
  ["distopias", "Distopias", "#475569"],
  ["ficcao-cientifica-fantasia", "Ficção Científica & Fantasia", "#0D9488"],
  ["terror-suspense", "Terror & Suspense", "#4C1D95"],
  ["classicos", "Clássicos", "#A16207"],
  ["nao-ficcao", "Não-Ficção", "#2563EB"],
];

const LEVEL_THRESHOLDS = [1, 3, 7, 12, 20];

function levelFor(completed: number): { level: number; floor: number; next: number | null } {
  const level = LEVEL_THRESHOLDS.filter((threshold) => completed >= threshold).length;
  const floor = level ? LEVEL_THRESHOLDS[level - 1] : 0;
  const next = level < LEVEL_THRESHOLDS.length ? LEVEL_THRESHOLDS[level] : null;
  return { level, floor, next };
}

export async function getChallengeOverview(): Promise<ChallengeOverview> {
  const [customThemes, prefs, finishedBooks] = await Promise.all([
    supabase.from("challenge_themes").select("id, name, accent, created_at").order("created_at", { ascending: true }).limit(100),
    supabase.from("challenge_prefs").select("featured_theme_id").maybeSingle(),
    supabase.from("books").select("id, title, challenge_tags, status, updated_at").eq("status", "finished").order("updated_at", { ascending: false }).limit(2000),
  ]);
  for (const result of [customThemes, prefs, finishedBooks]) if (result.error) throw result.error;

  const custom = (customThemes.data ?? []) as { id: string; name: string; accent: string }[];
  const themes: ChallengeTheme[] = [
    ...FIXED_THEMES.map(([id, name, accent]): ChallengeTheme => ({ id, name, accent, custom: false, completed: 0, level: 0, level_floor: 0, next_target: LEVEL_THRESHOLDS[0], books: [] })),
    ...custom.map((theme): ChallengeTheme => ({ id: theme.id, name: theme.name, accent: theme.accent, custom: true, completed: 0, level: 0, level_floor: 0, next_target: LEVEL_THRESHOLDS[0], books: [] })),
  ];
  const byId = new Map(themes.map((theme) => [theme.id, theme]));

  for (const row of (finishedBooks.data ?? []) as { id: string; title: string; challenge_tags: string[] }[]) {
    for (const tag of new Set(row.challenge_tags ?? [])) {
      const theme = byId.get(tag);
      if (theme) {
        theme.books.push({ id: row.id, title: row.title });
      }
    }
  }
  for (const theme of themes) {
    const { level, floor, next } = levelFor(theme.completed);
    theme.completed = theme.books.length;
    theme.books = theme.books.slice(0, 20);
    const resolved = levelFor(theme.completed);
    theme.level = resolved.level;
    theme.level_floor = resolved.floor;
    theme.next_target = resolved.next;
    void level;
  }

  const validIds = new Set(themes.map((theme) => theme.id));
  const featuredFromDb = prefs.data?.featured_theme_id;
  const featured_id = featuredFromDb && validIds.has(featuredFromDb) ? featuredFromDb : FIXED_THEMES[0][0];
  return { levels: LEVEL_THRESHOLDS, featured_id, themes };
}

export async function setFeaturedTheme(themeId: string): Promise<ChallengeOverview> {
  // challenge_prefs.user_id is the pk and defaults to auth.uid(); upsert on conflict user_id.
  const { error } = await supabase.from("challenge_prefs").upsert({ featured_theme_id: themeId }, { onConflict: "user_id" });
  if (error) throw error;
  return getChallengeOverview();
}

export async function createCustomTheme(name: string, accent: string): Promise<ChallengeOverview> {
  const id = `custom-${crypto.randomUUID()}`;
  const { error } = await supabase.from("challenge_themes").insert({ id, name: name.trim(), accent });
  if (error) {
    if ((error as { code?: string }).code === "23505") throw new DuplicateThemeError();
    throw error;
  }
  return getChallengeOverview();
}

export class DuplicateThemeError extends Error {
  constructor() {
    super("duplicate theme name");
    this.name = "DuplicateThemeError";
  }
}

export async function deleteCustomTheme(themeId: string): Promise<ChallengeOverview> {
  // Drop the tag from every owned book, then delete the theme itself.
  const books = await supabase.from("books").select("id, challenge_tags").contains("challenge_tags", [themeId]);
  if (books.error) throw books.error;
  for (const book of (books.data ?? []) as { id: string; challenge_tags: string[] }[]) {
    const next = book.challenge_tags.filter((tag) => tag !== themeId);
    const { error } = await supabase.from("books").update({ challenge_tags: next }).eq("id", book.id);
    if (error) throw error;
  }
  const { error } = await supabase.from("challenge_themes").delete().eq("id", themeId);
  if (error) throw error;
  return getChallengeOverview();
}

// ---- Google Books / Open Library search -----------------------------------

export interface GoogleBookResult {
  provider: "google" | "openlibrary" | "saved";
  volume_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  pages: number;
  genre: string;
  description: string | null;
  info_link: string | null;
}

export interface GoogleBooksSearchResponse {
  items: GoogleBookResult[];
  total_items: number;
  provider: "google" | "openlibrary" | "saved";
  fallback: boolean;
}

const GOOGLE_URL = "https://www.googleapis.com/books/v1/volumes";
const OPEN_LIBRARY_URL = "https://openlibrary.org/search.json";
const MIN_PREFERRED_RESULTS = 3;
const SEARCH_LIMIT = 8;

interface GoogleVolumeInfo {
  title?: string;
  authors?: string[];
  pageCount?: number;
  categories?: string[];
  imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  infoLink?: string;
  description?: string;
}

interface GoogleVolume {
  id: string;
  volumeInfo: GoogleVolumeInfo;
}

function normalizeGoogleVolume(volume: GoogleVolume): GoogleBookResult {
  const info = volume.volumeInfo || {};
  const cover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
  return {
    provider: "google",
    volume_id: volume.id,
    title: info.title || "Livro sem título",
    author: (info.authors || []).join(", ") || "Autor desconhecado",
    cover_url: cover ? cover.replace(/^http:/, "https:") : null,
    pages: info.pageCount || 0,
    genre: (info.categories || ["Ficção"])[0],
    description: info.description || null,
    info_link: info.infoLink || null,
  };
}

interface OpenLibraryDoc {
  key: string;
  title?: string;
  author_name?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  subject?: string[];
  first_publish_year?: number;
}

function normalizeOpenLibraryDoc(doc: OpenLibraryDoc): GoogleBookResult {
  const subjects = doc.subject || [];
  return {
    provider: "openlibrary",
    volume_id: doc.key,
    title: doc.title || "Livro sem título",
    author: (doc.author_name || []).join(", ") || "Autor desconhecado",
    cover_url: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
    pages: doc.number_of_pages_median || 0,
    genre: subjects[0] || "Ficção",
    description: null,
    info_link: doc.key ? `https://openlibrary.org${doc.key}` : null,
  };
}

async function googleSearchPage(query: string, langRestrict: boolean): Promise<GoogleVolume[]> {
  const params = new URLSearchParams({ q: query.trim(), printType: "books", maxResults: String(SEARCH_LIMIT), country: "BR" });
  const key = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY as string | undefined;
  if (key) params.set("key", key);
  if (langRestrict) params.set("langRestrict", "pt");
  const res = await fetch(`${GOOGLE_URL}?${params.toString()}`);
  if (!res.ok) throw new Error(`Google Books request failed with ${res.status}`);
  const body = (await res.json()) as { items?: GoogleVolume[] };
  return body.items ?? [];
}

async function openLibrarySearch(query: string): Promise<GoogleBookResult[]> {
  const params = new URLSearchParams({
    q: query.trim(),
    limit: String(SEARCH_LIMIT),
    fields: "key,title,author_name,cover_i,number_of_pages_median,subject,description",
  });
  const res = await fetch(`${OPEN_LIBRARY_URL}?${params.toString()}`);
  if (!res.ok) throw new Error(`Open Library request failed with ${res.status}`);
  const body = (await res.json()) as { docs?: OpenLibraryDoc[] };
  return (body.docs ?? []).map(normalizeOpenLibraryDoc);
}

export async function searchBooks(query: string): Promise<GoogleBooksSearchResponse> {
  if (!query.trim() || query.trim().length < 2) return { items: [], total_items: 0, provider: "google", fallback: false };
  let preferred: GoogleVolume[] = [];
  try {
    preferred = await googleSearchPage(query, true);
  } catch {
    preferred = [];
  }
  let items = preferred.map(normalizeGoogleVolume);
  if (items.length < MIN_PREFERRED_RESULTS) {
    try {
      const extra = await googleSearchPage(query, false);
      const seen = new Set(items.map((item) => item.volume_id));
      for (const volume of extra) {
        if (!seen.has(volume.id) && items.length < SEARCH_LIMIT) {
          seen.add(volume.id);
          items.push(normalizeGoogleVolume(volume));
        }
      }
    } catch {
      // fall through to Open Library below
    }
  }
  if (items.length === 0) {
    try {
      const fallback = await openLibrarySearch(query);
      if (fallback.length > 0) {
        return { items: fallback, total_items: fallback.length, provider: "openlibrary", fallback: true };
      }
    } catch {
      // both providers down
    }
  }
  return { items, total_items: items.length, provider: "google", fallback: false };
}
