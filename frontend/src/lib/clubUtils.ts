export const CLUB_MILESTONES = [25, 50, 75, 100] as const;

export const READER_COLORS = [
  "#F59E0B", // âmbar
  "#A78BFA", // violeta
  "#34D399", // esmeralda
  "#FB7185", // rosa queimado
  "#38BDF8", // azul céu
  "#FB923C", // laranja quente
  "#818CF8", // índigo
  "#2DD4BF", // turquesa
] as const;

export const FEELINGS = [
  { id: "alegria", label: "Alegria" },
  { id: "felicidade", label: "Felicidade" },
  { id: "extase", label: "Êxtase" },
  { id: "ternura", label: "Ternura" },
  { id: "confusao", label: "Confusão" },
  { id: "medo", label: "Medo" },
  { id: "tristeza", label: "Tristeza" },
  { id: "nojo", label: "Nojo" },
  { id: "choque", label: "Choque" },
  { id: "raiva", label: "Raiva" },
] as const;

export interface AestheticImage {
  id: string;
  image_url: string;
  caption?: string | null;
}

export interface SoundtrackItem {
  id: string;
  title: string;
  url: string;
  note?: string | null;
}

export interface ClubMemberView {
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
  color: string;
  current_page: number;
  progress: number;
  marked_milestones: number[];
  milestone_feelings: Record<string, string[]>;
  joined_at: string;
  updated_at: string;
}

export interface ClubNoteView {
  id: string;
  user_id: string;
  author_name: string;
  author_color: string;
  page: number;
  content?: string | null;
  locked: boolean;
  created_at: string;
}

export interface ClubSummary {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  book_title: string;
  book_author: string;
  book_cover_url?: string | null;
  book_pages: number;
  member_count: number;
  member_colors: string[];
  my_progress: number;
  updated_at: string;
}

export interface ClubDetail {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  book_title: string;
  book_author: string;
  book_cover_url?: string | null;
  book_pages: number;
  members: ClubMemberView[];
  notes: ClubNoteView[];
  aesthetics: AestheticImage[];
  soundtrack: SoundtrackItem[];
  my_user_id: string;
  my_current_page: number;
  my_progress: number;
  created_at: string;
  updated_at: string;
}

export function makeId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const MAX_BASE64_LENGTH = 430_000;

export async function compressImageFile(file: File): Promise<string> {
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

export function getEmbedInfo(rawUrl: string): { embedUrl: string; height: number } | null {
  const url = rawUrl.trim();

  const spotifyMatch = url.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]+)/i,
  );
  if (spotifyMatch) {
    const kind = spotifyMatch[1].toLowerCase();
    const id = spotifyMatch[2];
    return {
      embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`,
      height: kind === "playlist" || kind === "album" ? 352 : 152,
    };
  }

  const ytVideoMatch = url.match(
    /(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
  );
  if (ytVideoMatch) {
    return {
      embedUrl: `https://www.youtube.com/embed/${ytVideoMatch[1]}`,
      height: 210,
    };
  }

  const ytPlaylistMatch = url.match(/youtube\.com\/playlist\?.*?list=([a-zA-Z0-9_-]+)/i);
  if (ytPlaylistMatch) {
    return {
      embedUrl: `https://www.youtube.com/embed/videoseries?list=${ytPlaylistMatch[1]}`,
      height: 210,
    };
  }

  return null;
}
