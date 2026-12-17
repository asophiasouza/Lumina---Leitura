export type BookStatus = "unread" | "reading" | "finished";

export interface Book {
  id: string;
  user_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page: number;
  progress: number;
  challenge_tags: string[];
  created_at: string;
  updated_at: string;
  review?: string | null;
  reading_year?: number | null;
  shelf?: string | null;
  shelf_order?: number;
}

export interface BookDraft {
  title: string;
  author: string;
  cover_url?: string;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page?: number;
  challenge_tags: string[];
  reading_year?: number | null;
  shelf?: string | null;
}

export interface CustomShelf {
  id: string;
  user_id: string;
  name: string;
  order: number;
  created_at: string;
}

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

export interface Quote {
  id: string;
  user_id: string;
  book_id: string;
  book_title: string;
  text: string;
  page: number | null;
  tags: string[];
  favorite: boolean;
  created_at: string;
}

export interface ChallengeBook {
  id: string;
  title: string;
}

export interface ChallengeTheme {
  id: string;
  name: string;
  accent: string;
  custom: boolean;
  completed: number;
  level: number;
  next_target: number | null;
  level_floor: number;
  books: ChallengeBook[];
}

export interface ChallengeOverview {
  levels: number[];
  featured_id: string;
  themes: ChallengeTheme[];
}
export interface BookDraft {
  title: string;
  author: string;
  cover_url?: string;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page?: number;
  challenge_tags: string[];
  review?: string;
  reading_year?: number | null;
  shelf?: string | null;
}
