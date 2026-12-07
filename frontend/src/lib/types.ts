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
  created_at: string;
  updated_at: string;
}

export interface BookDraft {
  title: string;
  author: string;
  cover_url?: string;
  pages: number;
  genre: string;
  status: BookStatus;
  current_page?: number;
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

export interface Challenge {
  id: string;
  user_id: string;
  month: string;
  theme: string;
  target_pages: number;
  pages_read: number;
  accent: string;
  created_at: string;
  updated_at: string;
}