import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  Lock,
  LogOut,
  Music,
  Palette,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";
import {
  CLUB_MILESTONES,
  FEELINGS,
  READER_COLORS,
  compressImageFile,
  getEmbedInfo,
  makeId,
  type AestheticImage,
  type ClubDetail,
  type SoundtrackItem,
} from "@/lib/clubUtils";
import AppShell from "@/components/layout/AppShell";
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

const MAX_AESTHETICS = 16;
const MAX_SOUNDTRACK = 12;

export default function ClubRoom() {
  const { clubId = "" } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [pageInput, setPageInput] = useState("0");
  const [copied, setCopied] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  const [notePage, setNotePage] = useState("0");
  const [noteContent, setNoteContent] = useState("");

  const [uploading, setUploading] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [trackTitle, setTrackTitle] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [trackNote, setTrackNote] = useState("");

  const [changeBookOpen, setChangeBookOpen] = useState(false);
  const [nextBookTitle, setNextBookTitle] = useState("");
  const [nextBookAuthor, setNextBookAuthor] = useState("");
  const [nextBookCover, setNextBookCover] = useState("");
  const [nextBookPages, setNextBookPages] = useState("300");

  const clubQuery = useQuery({
    queryKey: ["club", clubId],
    queryFn: () => apiGet<ClubDetail>(`/clubs/${clubId}`),
    enabled: Boolean(clubId),
    refetchInterval: 8000,
  });

  const club = clubQuery.data;

  useEffect(() => {
    if (!club) return;
    setPageInput(String(club.my_current_page));
    setNotePage((prev) => (prev === "0" ? String(club.my_current_page) : prev));
  }, [club?.my_current_page]);

  const updateMeMutation = useMutation({
    mutationFn: (payload: {
      current_page?: number;
      color?: string;
      milestone_feelings?: Record<string, string[]>;
    }) => apiPatch<ClubDetail>(`/clubs/${clubId}/me`, payload),
    onSuccess: (updated) => {
      client.setQueryData(["club", clubId], updated);
      void client.invalidateQueries({ queryKey: ["clubs"] });
    },
    onError: () => toast.error("Não foi possível atualizar seu progresso no clube."),
  });

  const addNoteMutation = useMutation({
    mutationFn: () =>
      apiPost<ClubDetail>(`/clubs/${clubId}/notes`, {
        page: Math.max(0, Number(notePage) || 0),
        content: noteContent.trim(),
      }),
    onSuccess: (updated) => {
      client.setQueryData(["club", clubId], updated);
      setNoteContent("");
      toast.success("Nota publicada com proteção de spoiler");
    },
    onError: () => toast.error("Não foi possível enviar sua nota."),
  });

  const deleteNoteMutation = useMutation({
    mutationFn: (noteId: string) => apiDelete<ClubDetail>(`/clubs/${clubId}/notes/${noteId}`),
    onSuccess: (updated) => {
      client.setQueryData(["club", clubId], updated);
      toast.success("Nota removida");
    },
  });

  const universeMutation = useMutation({
    mutationFn: (payload: { aesthetics: AestheticImage[]; soundtrack: SoundtrackItem[] }) =>
      apiPut<ClubDetail>(`/clubs/${clubId}/universe`, payload),
    onSuccess: (updated) => {
      client.setQueryData(["club", clubId], updated);
    },
    onError: () => toast.error("Não foi possível salvar o mural do clube."),
  });

  const changeBookMutation = useMutation({
    mutationFn: () =>
      apiPatch<ClubDetail>(`/clubs/${clubId}/book`, {
        book_title: nextBookTitle.trim(),
        book_author: nextBookAuthor.trim() || "Autor desconhecido",
        book_cover_url: nextBookCover.trim() || null,
        book_pages: Math.max(1, Number(nextBookPages) || 300),
        reset_progress: true,
      }),
    onSuccess: (updated) => {
      client.setQueryData(["club", clubId], updated);
      void client.invalidateQueries({ queryKey: ["clubs"] });
      setChangeBookOpen(false);
      toast.success("Novo livro do mês definido!");
    },
    onError: () => toast.error("Não foi possível trocar o livro do mês."),
  });

  const leaveMutation = useMutation({
    mutationFn: () => apiPost<void>(`/clubs/${clubId}/leave`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["clubs"] });
      toast.success("Você saiu do clube");
      navigate("/clubs");
    },
  });

  const handleCopyCode = async () => {
    if (!club) return;
    try {
      await navigator.clipboard.writeText(club.invite_code);
      setCopied(true);
      toast.success(`Código ${club.invite_code} copiado!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(`Código do clube: ${club.invite_code}`);
    }
  };

  const handleSavePage = (event: React.FormEvent) => {
    event.preventDefault();
    if (!club) return;
    const clamped = Math.max(0, Math.min(Number(pageInput) || 0, club.book_pages));
    setPageInput(String(clamped));
    setNotePage(String(clamped));
    updateMeMutation.mutate(
      { current_page: clamped },
      { onSuccess: () => toast.success(`Progresso atualizado para pág. ${clamped}`) },
    );
  };

  const handleToggleFeeling = (milestone: number, feelingId: string) => {
    if (!club) return;
    const me = club.members.find((m) => m.user_id === club.my_user_id);
    if (!me || club.my_progress < milestone) return;

    const key = String(milestone);
    const current = me.milestone_feelings[key] || [];
    let next: string[];
    if (current.includes(feelingId)) {
      next = current.filter((item) => item !== feelingId);
    } else {
      if (current.length >= 3) {
        toast.info("Você pode marcar até 3 sentimentos em cada estação de 25%.");
        return;
      }
      next = [...current, feelingId];
    }

    updateMeMutation.mutate({ milestone_feelings: { [key]: next } });
  };

  const handleUploadAesthetics = async (files: FileList | null) => {
    if (!club || !files || files.length === 0) return;
    const remaining = MAX_AESTHETICS - club.aesthetics.length;
    if (remaining <= 0) {
      toast.info(`Limite de ${MAX_AESTHETICS} imagens no mural do clube.`);
      return;
    }

    setUploading(true);
    try {
      const added: AestheticImage[] = [];
      for (const file of Array.from(files).slice(0, remaining)) {
        if (!file.type.startsWith("image/")) continue;
        try {
          const compressed = await compressImageFile(file);
          added.push({ id: makeId(), image_url: compressed, caption: null });
        } catch {
          toast.error(`Não foi possível otimizar "${file.name}".`);
        }
      }
      if (added.length > 0) {
        universeMutation.mutate(
          { aesthetics: [...club.aesthetics, ...added], soundtrack: club.soundtrack },
          { onSuccess: () => toast.success("Moodboard do clube atualizado") },
        );
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAddTrack = (event: React.FormEvent) => {
    event.preventDefault();
    if (!club || !trackTitle.trim() || !trackUrl.trim()) return;
    const next: SoundtrackItem[] = [
      ...club.soundtrack,
      {
        id: makeId(),
        title: trackTitle.trim(),
        url: trackUrl.trim(),
        note: trackNote.trim() || null,
      },
    ];
    universeMutation.mutate(
      { aesthetics: club.aesthetics, soundtrack: next },
      {
        onSuccess: () => {
          toast.success("Música adicionada à trilha do clube");
          setTrackTitle("");
          setTrackUrl("");
          setTrackNote("");
          setTrackOpen(false);
        },
      },
    );
  };

  const me = club?.members.find((m) => m.user_id === club.my_user_id);
  const isOwner = club?.owner_id === club?.my_user_id;

  return (
    <AppShell>
      <div className="space-y-8 pb-12" data-testid="club-room-page">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/clubs"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5 hover:bg-secondary"
          >
            <ArrowLeft size={15} /> Meus clubes
          </Link>

          {club && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 font-mono text-xs font-bold transition hover:border-primary"
              >
                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                {club.invite_code}
              </button>

              {isOwner && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setNextBookTitle("");
                    setNextBookAuthor("");
                    setNextBookCover("");
                    setNextBookPages("300");
                    setChangeBookOpen(true);
                  }}
                >
                  <RefreshCw size={13} /> Trocar livro
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (window.confirm("Tem certeza que deseja sair deste clube?")) {
                    leaveMutation.mutate();
                  }
                }}
                aria-label="Sair do clube"
              >
                <LogOut size={14} />
              </Button>
            </div>
          )}
        </div>

        {clubQuery.isLoading ? (
          <div className="flex items-center gap-2 py-16 text-muted-foreground">
            <LoaderCircle size={18} className="animate-spin" /> Abrindo sala do clube...
          </div>
        ) : !club ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
              <BookOpen size={30} className="text-primary" />
              <h1 className="font-serif text-2xl font-bold">Clube não encontrado</h1>
              <Link
                to="/clubs"
                className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
              >
                Voltar para Clubes
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {/* 1. Topo com a capa do Livro do Mês + progresso rápido */}
            <section className="relative overflow-hidden rounded-[2rem] border border-border/80 bg-card shadow-lg">
              {club.book_cover_url && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-20 blur-3xl saturate-125"
                  style={{ backgroundImage: `url(${club.book_cover_url})` }}
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card via-card/85 to-card/55"
              />

              <div className="relative grid gap-6 p-6 sm:grid-cols-[165px_1fr] sm:items-end sm:p-8">
                <div className="mx-auto w-36 shrink-0 sm:mx-0 sm:w-full">
                  {club.book_cover_url ? (
                    <img
                      src={club.book_cover_url}
                      alt={`Capa de ${club.book_title}`}
                      referrerPolicy="no-referrer"
                      className="aspect-[2/3] w-full rounded-2xl object-cover shadow-2xl ring-1 ring-white/10"
                    />
                  ) : (
                    <div className="grid aspect-[2/3] w-full place-items-center rounded-2xl bg-secondary p-4 text-center font-serif text-lg font-bold shadow-xl">
                      {club.book_title}
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
                      Livro do mês · {club.name}
                    </p>
                    <h1 className="mt-1 font-serif text-3xl font-black leading-tight sm:text-5xl">
                      {club.book_title}
                    </h1>
                    <p className="mt-1 text-base text-muted-foreground">
                      {club.book_author} · {club.book_pages} páginas
                    </p>
                  </div>

                  {/* Legenda dos leitores e suas cores */}
                  <div className="flex flex-wrap items-center gap-2">
                    {club.members.map((member) => (
                      <span
                        key={member.user_id}
                        className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/75 px-3 py-1 text-xs font-semibold backdrop-blur"
                      >
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: member.color }}
                        />
                        {member.display_name}
                        {member.user_id === club.my_user_id && " (você)"}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setColorPickerOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1 text-xs font-semibold text-muted-foreground transition hover:border-primary hover:text-foreground"
                    >
                      <Palette size={12} /> Minha cor
                    </button>
                  </div>

                  {colorPickerOpen && me && (
                    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-background/90 p-3 backdrop-blur">
                      <span className="mr-1 text-xs font-semibold text-muted-foreground">
                        Cor da sua bolinha:
                      </span>
                      {READER_COLORS.map((color) => (
                        <button
                          type="button"
                          key={color}
                          onClick={() => {
                            updateMeMutation.mutate({ color });
                            setColorPickerOpen(false);
                          }}
                          className={`size-6 rounded-full transition ${
                            me.color.toUpperCase() === color
                              ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background"
                              : "opacity-80 hover:opacity-100"
                          }`}
                          style={{ backgroundColor: color }}
                          aria-label={`Trocar minha cor para ${color}`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Atualização rápida da minha página */}
                  <form onSubmit={handleSavePage} className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Estou na pág.
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={club.book_pages}
                      value={pageInput}
                      onChange={(e) => setPageInput(e.target.value)}
                      className="h-9 w-24 bg-background/85 text-center font-bold"
                    />
                    <span className="text-xs text-muted-foreground">
                      de {club.book_pages} ({Math.round(club.my_progress)}%)
                    </span>
                    <Button type="submit" size="sm" disabled={updateMeMutation.isPending}>
                      Atualizar
                    </Button>
                  </form>
                </div>
              </div>
            </section>

            {/* 2. Linha emocional a cada 25% — bolinhas com a cor de cada leitor */}
            <section className="space-y-4">
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                  Termômetro do livro
                </p>
                <h2 className="mt-1 font-serif text-3xl font-black">Sentimentos a cada 25%</h2>
                <p className="text-sm text-muted-foreground">
                  Cada bolinha tem a cor de um leitor. Nos marcos que você ainda não alcançou, aparecem só as cores de quem já passou por lá — sem spoiler.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {CLUB_MILESTONES.map((milestone) => {
                  const unlocked = club.my_progress >= milestone;
                  const targetPage = Math.round((club.book_pages * milestone) / 100);
                  const myFeelings = me?.milestone_feelings[String(milestone)] || [];
                  const reactedMembers = club.members.filter((m) =>
                    m.marked_milestones.includes(milestone),
                  );

                  return (
                    <Card
                      key={milestone}
                      className={`border-border/70 bg-card transition ${
                        unlocked ? "" : "opacity-90"
                      }`}
                    >
                      <CardContent className="space-y-4 p-5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-serif text-2xl font-black">{milestone}%</span>
                              <span className="text-xs text-muted-foreground">
                                ~pág. {targetPage}
                              </span>
                            </div>
                          </div>

                          {!unlocked ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                              <Lock size={11} /> Desbloqueia nos {milestone}%
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-muted-foreground">
                              {myFeelings.length}/3 selecionados
                            </span>
                          )}
                        </div>

                        {!unlocked ? (
                          <div className="rounded-2xl border border-dashed border-border/80 bg-secondary/25 p-4">
                            {reactedMembers.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Ninguém marcou sentimentos nesta etapa ainda.
                              </p>
                            ) : (
                              <div className="space-y-2.5">
                                <p className="text-xs text-muted-foreground">
                                  Quem já reagiu aos {milestone}% (sentimentos ocultos até você chegar aqui):
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                  {reactedMembers.map((member) => (
                                    <span
                                      key={member.user_id}
                                      title={`${member.display_name} já reagiu aos ${milestone}%`}
                                      className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-xs font-medium"
                                    >
                                      <span
                                        className="size-3 rounded-full shadow-sm"
                                        style={{ backgroundColor: member.color }}
                                      />
                                      {member.display_name}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {FEELINGS.map((feeling) => {
                              const pickedByMe = myFeelings.includes(feeling.id);
                              const voters = club.members.filter((m) =>
                                (m.milestone_feelings[String(milestone)] || []).includes(feeling.id),
                              );

                              return (
                                <button
                                  type="button"
                                  key={feeling.id}
                                  onClick={() => handleToggleFeeling(milestone, feeling.id)}
                                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                    pickedByMe
                                      ? "border-primary bg-primary/15 text-foreground"
                                      : "border-border/80 bg-background/60 text-muted-foreground hover:border-primary/50 hover:text-foreground"
                                  }`}
                                >
                                  <span>{feeling.label}</span>
                                  {voters.length > 0 && (
                                    <span className="flex items-center -space-x-1">
                                      {voters.map((voter) => (
                                        <span
                                          key={voter.user_id}
                                          title={voter.display_name}
                                          className="size-3 rounded-full ring-2 ring-card"
                                          style={{ backgroundColor: voter.color }}
                                        />
                                      ))}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>

            {/* 3. Progresso lado a lado + Notas com trava de spoiler */}
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                      Ritmo do grupo
                    </p>
                    <h2 className="mt-1 font-serif text-3xl font-black">Leitores</h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users size={14} /> {club.members.length}
                  </span>
                </div>

                <Card className="border-border/70 bg-card">
                  <CardContent className="space-y-4 p-5">
                    {club.members.map((member) => (
                      <div key={member.user_id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="size-3 shrink-0 rounded-full"
                              style={{ backgroundColor: member.color }}
                            />
                            {member.avatar_url && (
                              <img
                                src={member.avatar_url}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="size-6 shrink-0 rounded-full object-cover"
                              />
                            )}
                            <span className="truncate font-semibold">
                              {member.display_name}
                              {member.user_id === club.my_user_id && (
                                <span className="ml-1 text-xs font-normal text-muted-foreground">
                                  (você)
                                </span>
                              )}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">
                            pág. {member.current_page} · {Math.round(member.progress)}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-secondary">
                          <div
                            className="h-2 rounded-full transition-all duration-500"
                            style={{
                              width: `${member.progress}%`,
                              backgroundColor: member.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </section>

              <section className="space-y-4">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Sem spoilers
                  </p>
                  <h2 className="mt-1 font-serif text-3xl font-black">Notas por página</h2>
                </div>

                <Card className="border-border/70 bg-card">
                  <CardContent className="space-y-4 p-5">
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!noteContent.trim()) return;
                        addNoteMutation.mutate();
                      }}
                      className="space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                          Página da nota
                        </label>
                        <Input
                          type="number"
                          min={0}
                          max={club.book_pages}
                          value={notePage}
                          onChange={(e) => setNotePage(e.target.value)}
                          className="h-8 w-24 text-center text-xs font-bold"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                          maxLength={500}
                          placeholder="Escreva uma reação ou teoria sobre esta página..."
                        />
                        <Button
                          type="submit"
                          disabled={addNoteMutation.isPending || !noteContent.trim()}
                        >
                          <Send size={14} />
                        </Button>
                      </div>
                    </form>

                    {club.notes.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted-foreground">
                        Nenhuma nota ainda. Deixe a primeira reação vinculada à página que você está lendo.
                      </p>
                    ) : (
                      <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                        {club.notes.map((note) => (
                          <div
                            key={note.id}
                            className="rounded-2xl border border-border/70 bg-background/60 p-3.5"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-semibold">
                                <span
                                  className="size-2.5 rounded-full"
                                  style={{ backgroundColor: note.author_color }}
                                />
                                <span>{note.author_name}</span>
                                <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  pág. {note.page}
                                </span>
                              </div>
                              {(note.user_id === club.my_user_id || isOwner) && (
                                <button
                                  type="button"
                                  onClick={() => deleteNoteMutation.mutate(note.id)}
                                  className="text-muted-foreground transition hover:text-destructive"
                                  aria-label="Remover nota"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>

                            {note.locked ? (
                              <p className="flex items-center gap-2 text-xs italic text-muted-foreground">
                                <Lock size={12} /> Nota protegida — desbloqueia quando você chegar na pág. {note.page}.
                              </p>
                            ) : (
                              <p className="text-sm leading-relaxed text-foreground/95">
                                {note.content}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </section>
            </div>

            {/* 4. Moodboard & Trilha Coletivos */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Universo compartilhado
                  </p>
                  <h2 className="mt-1 font-serif text-3xl font-black">Moodboard do clube</h2>
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleUploadAesthetics(e.target.files)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading || club.aesthetics.length >= MAX_AESTHETICS}
                  >
                    {uploading ? (
                      <>
                        <LoaderCircle size={14} className="animate-spin" /> Enviando...
                      </>
                    ) : (
                      <>
                        <ImagePlus size={14} /> Subir imagens ({club.aesthetics.length}/{MAX_AESTHETICS})
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {club.aesthetics.length === 0 ? (
                <Card className="border-dashed bg-card/60">
                  <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                    <Sparkles size={24} className="text-primary" />
                    <p className="text-sm text-muted-foreground">
                      Subam juntos referências visuais e cenários deste livro.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="columns-2 gap-4 space-y-4 sm:columns-3 lg:columns-4">
                  {club.aesthetics.map((item) => (
                    <figure
                      key={item.id}
                      className="group relative break-inside-avoid overflow-hidden rounded-2xl border border-border/70 bg-card"
                    >
                      <img
                        src={item.image_url}
                        alt={item.caption || `Moodboard de ${club.book_title}`}
                        className="w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          universeMutation.mutate({
                            aesthetics: club.aesthetics.filter((a) => a.id !== item.id),
                            soundtrack: club.soundtrack,
                          })
                        }
                        className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-background/90 text-destructive opacity-90 shadow-md backdrop-blur transition sm:opacity-0 sm:group-hover:opacity-100"
                        aria-label="Remover imagem"
                      >
                        <Trash2 size={14} />
                      </button>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
                    Trilha coletiva
                  </p>
                  <h2 className="mt-1 font-serif text-3xl font-black">Músicas &amp; playlists</h2>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTrackOpen(true)}
                  disabled={club.soundtrack.length >= MAX_SOUNDTRACK}
                >
                  <Plus size={14} /> Adicionar música
                </Button>
              </div>

              {club.soundtrack.length === 0 ? (
                <Card className="border-dashed bg-card/60">
                  <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                    <Music size={24} className="text-primary" />
                    <p className="text-sm text-muted-foreground">
                      Cole links do Spotify ou YouTube para montar a trilha sonora do grupo.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {club.soundtrack.map((item) => {
                    const embed = getEmbedInfo(item.url);
                    return (
                      <Card key={item.id} className="overflow-hidden border-border/70 bg-card">
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-serif text-lg font-bold">{item.title}</h3>
                              {item.note && (
                                <p className="text-xs text-muted-foreground">{item.note}</p>
                              )}
                            </div>
                            <div className="flex shrink-0 gap-1.5">
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="grid size-8 place-items-center rounded-full border border-border bg-background hover:bg-secondary"
                                aria-label={`Abrir ${item.title}`}
                              >
                                <ExternalLink size={13} />
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  universeMutation.mutate({
                                    aesthetics: club.aesthetics,
                                    soundtrack: club.soundtrack.filter((s) => s.id !== item.id),
                                  })
                                }
                                className="grid size-8 place-items-center rounded-full border border-border bg-background text-destructive hover:bg-secondary"
                                aria-label={`Remover ${item.title}`}
                              >
                                <Trash2 size={13} />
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
                              className="flex items-center justify-between rounded-xl border border-border bg-secondary/50 px-3 py-2 text-xs font-semibold"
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
          </>
        )}

        {/* Modal Adicionar Música */}
        <Dialog open={trackOpen} onOpenChange={setTrackOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Adicionar à trilha do clube</DialogTitle>
              <DialogDescription>Cole um link do Spotify ou YouTube.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddTrack} className="space-y-4">
              <Input
                value={trackTitle}
                onChange={(e) => setTrackTitle(e.target.value)}
                placeholder="Nome da música ou playlist"
                maxLength={120}
                required
              />
              <Input
                value={trackUrl}
                onChange={(e) => setTrackUrl(e.target.value)}
                placeholder="https://open.spotify.com/..."
                maxLength={500}
                required
              />
              <Input
                value={trackNote}
                onChange={(e) => setTrackNote(e.target.value)}
                placeholder="Nota opcional (ex.: combina com o final)"
                maxLength={160}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setTrackOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={universeMutation.isPending}>
                  Salvar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal Trocar Livro do Mês */}
        <Dialog open={changeBookOpen} onOpenChange={setChangeBookOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Novo livro do mês</DialogTitle>
              <DialogDescription>
                Ao trocar o livro, o progresso, os sentimentos e o mural reiniciam para a nova leitura.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!nextBookTitle.trim()) return;
                changeBookMutation.mutate();
              }}
              className="space-y-3"
            >
              <Input
                value={nextBookTitle}
                onChange={(e) => setNextBookTitle(e.target.value)}
                placeholder="Título do novo livro"
                required
              />
              <Input
                value={nextBookAuthor}
                onChange={(e) => setNextBookAuthor(e.target.value)}
                placeholder="Autor(a)"
              />
              <Input
                type="number"
                min={1}
                value={nextBookPages}
                onChange={(e) => setNextBookPages(e.target.value)}
                placeholder="Total de páginas"
                required
              />
              <Input
                value={nextBookCover}
                onChange={(e) => setNextBookCover(e.target.value)}
                placeholder="Link da capa (opcional)"
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setChangeBookOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={changeBookMutation.isPending}>
                  Definir livro
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
