import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@clerk/react";
import { ArrowRight, BookOpen, KeyRound, LoaderCircle, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api";
import type { Book } from "@/lib/types";
import { READER_COLORS, type ClubDetail, type ClubSummary } from "@/lib/clubUtils";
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

export default function Clubs() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { user } = useUser();

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  const [clubName, setClubName] = useState("");
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [bookCover, setBookCover] = useState("");
  const [bookPages, setBookPages] = useState("300");
  const [myColor, setMyColor] = useState<string>(READER_COLORS[0]);
  const [inviteCode, setInviteCode] = useState("");

  const displayName = user?.firstName || user?.fullName || "Leitor";
  const avatarUrl = user?.imageUrl || null;

  const clubsQuery = useQuery({
    queryKey: ["clubs"],
    queryFn: () => apiGet<ClubSummary[]>("/clubs"),
    refetchInterval: 15000,
  });

  const shelfBooks = useQuery({
    queryKey: ["books", "all"],
    queryFn: () => apiGet<Book[]>("/books"),
    enabled: createOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiPost<ClubDetail>("/clubs", {
        name: clubName.trim(),
        book_title: bookTitle.trim(),
        book_author: bookAuthor.trim() || "Autor desconhecido",
        book_cover_url: bookCover.trim() || null,
        book_pages: Math.max(1, Number(bookPages) || 300),
        display_name: displayName,
        avatar_url: avatarUrl,
        color: myColor,
      }),
    onSuccess: (created) => {
      void client.invalidateQueries({ queryKey: ["clubs"] });
      toast.success("Clube criado! Compartilhe o código com seus amigos.");
      setCreateOpen(false);
      navigate(`/clubs/${created.id}`);
    },
    onError: () => toast.error("Não foi possível criar o clube. Confira os dados."),
  });

  const joinMutation = useMutation({
    mutationFn: () =>
      apiPost<ClubDetail>("/clubs/join", {
        invite_code: inviteCode.trim().toUpperCase(),
        display_name: displayName,
        avatar_url: avatarUrl,
        color: myColor,
      }),
    onSuccess: (joined) => {
      void client.invalidateQueries({ queryKey: ["clubs"] });
      toast.success(`Bem-vindo ao ${joined.name}!`);
      setJoinOpen(false);
      setInviteCode("");
      navigate(`/clubs/${joined.id}`);
    },
    onError: () => toast.error("Código inválido ou clube não encontrado."),
  });

  const pickShelfBook = (book: Book) => {
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookCover(book.cover_url || "");
    setBookPages(String(book.pages > 0 ? book.pages : 300));
  };

  const clubs = clubsQuery.data || [];

  return (
    <AppShell>
      <div className="space-y-8" data-testid="clubs-page">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-primary">
              Leitura compartilhada
            </p>
            <h1 className="mt-2 font-serif text-4xl font-black">Clubes do livro</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Um cantinho calmo para ler o livro do mês com amigos, marcar sentimentos a cada 25% e comentar sem spoilers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button type="button" variant="outline" onClick={() => setJoinOpen(true)}>
              <KeyRound size={15} /> Entrar com código
            </Button>
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Criar clube
            </Button>
          </div>
        </section>

        {clubsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-muted-foreground">
            <LoaderCircle size={18} className="animate-spin" /> Carregando seus clubes...
          </div>
        ) : clubs.length === 0 ? (
          <Card className="border-dashed bg-card/60">
            <CardContent className="flex flex-col items-center justify-center gap-4 py-20 text-center">
              <Users size={34} className="text-primary" />
              <h2 className="font-serif text-2xl font-bold">Nenhum clube ainda</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                Crie um clube para escolher o livro do mês com seus amigos ou cole um código de convite que você recebeu.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button type="button" variant="outline" onClick={() => setJoinOpen(true)}>
                  <KeyRound size={15} /> Tenho um código
                </Button>
                <Button type="button" onClick={() => setCreateOpen(true)}>
                  <Plus size={15} /> Criar meu primeiro clube
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {clubs.map((club) => (
              <Link key={club.id} to={`/clubs/${club.id}`} className="group block">
                <Card className="h-full border-border/70 bg-card transition duration-200 hover:-translate-y-1 hover:border-primary/50 hover:shadow-xl">
                  <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
                    <div className="flex gap-4">
                      {club.book_cover_url ? (
                        <img
                          src={club.book_cover_url}
                          alt={`Capa de ${club.book_title}`}
                          referrerPolicy="no-referrer"
                          className="h-28 w-20 shrink-0 rounded-xl object-cover shadow-md"
                        />
                      ) : (
                        <div className="grid h-28 w-20 shrink-0 place-items-center rounded-xl bg-secondary p-2 text-center font-serif text-xs font-bold">
                          <BookOpen size={18} className="text-primary" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                          {club.name}
                        </p>
                        <h2 className="line-clamp-2 font-serif text-xl font-bold leading-snug">
                          {club.book_title}
                        </h2>
                        <p className="line-clamp-1 text-xs text-muted-foreground">{club.book_author}</p>
                        <div className="flex items-center gap-2 pt-2">
                          <div className="flex items-center -space-x-1">
                            {club.member_colors.map((color, idx) => (
                              <span
                                key={`${club.id}-dot-${idx}`}
                                className="size-3.5 rounded-full ring-2 ring-card"
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {club.member_count} {club.member_count === 1 ? "leitor" : "leitores"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-border/60 pt-3">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Seu progresso: {Math.round(club.my_progress)}%</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-primary transition group-hover:translate-x-0.5">
                          Entrar <ArrowRight size={13} />
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-secondary">
                        <div
                          className="h-1.5 rounded-full bg-primary transition-all"
                          style={{ width: `${club.my_progress}%` }}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}

        {/* Modal Criar Clube */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Criar novo clube</DialogTitle>
              <DialogDescription>
                Escolha o nome do clube, o livro do mês e a cor da sua bolinha.
              </DialogDescription>
            </DialogHeader>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!clubName.trim() || !bookTitle.trim()) return;
                createMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Nome do clube
                </label>
                <Input
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Ex.: Clube da Madrugada"
                  maxLength={80}
                  required
                />
              </div>

              {(shelfBooks.data || []).length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Puxar um livro da sua estante (opcional)
                  </label>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {(shelfBooks.data || []).slice(0, 12).map((book) => (
                      <button
                        type="button"
                        key={book.id}
                        onClick={() => pickShelfBook(book)}
                        className="flex shrink-0 items-center gap-2 rounded-xl border border-border bg-secondary/40 px-2.5 py-1.5 text-left text-xs transition hover:border-primary"
                      >
                        {book.cover_url && (
                          <img
                            src={book.cover_url}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="h-8 w-6 rounded object-cover"
                          />
                        )}
                        <span className="max-w-[130px] truncate font-semibold">{book.title}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Livro do mês
                  </label>
                  <Input
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    placeholder="Título do livro"
                    maxLength={180}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Autor(a)
                  </label>
                  <Input
                    value={bookAuthor}
                    onChange={(e) => setBookAuthor(e.target.value)}
                    placeholder="Nome do autor"
                    maxLength={180}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Total de páginas
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={100000}
                    value={bookPages}
                    onChange={(e) => setBookPages(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    Link da capa (opcional)
                  </label>
                  <Input
                    value={bookCover}
                    onChange={(e) => setBookCover(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Cor da sua bolinha no clube
                </label>
                <div className="flex flex-wrap gap-2">
                  {READER_COLORS.map((color) => (
                    <button
                      type="button"
                      key={color}
                      onClick={() => setMyColor(color)}
                      aria-label={`Escolher cor ${color}`}
                      className={`size-7 rounded-full transition ${
                        myColor === color ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background" : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Criando..." : "Criar clube"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal Entrar com Código */}
        <Dialog open={joinOpen} onOpenChange={setJoinOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-serif text-2xl">Entrar em um clube</DialogTitle>
              <DialogDescription>
                Cole o código de convite enviado por um amigo e escolha sua cor de bolinha.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!inviteCode.trim()) return;
                joinMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Código do clube
                </label>
                <Input
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Ex.: LUMINA-7K2P9"
                  maxLength={24}
                  className="font-mono uppercase tracking-wider"
                  required
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Cor da sua bolinha
                </label>
                <div className="flex flex-wrap gap-2">
                  {READER_COLORS.map((color) => (
                    <button
                      type="button"
                      key={color}
                      onClick={() => setMyColor(color)}
                      aria-label={`Escolher cor ${color}`}
                      className={`size-7 rounded-full transition ${
                        myColor === color ? "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-background" : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setJoinOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={joinMutation.isPending}>
                  {joinMutation.isPending ? "Entrando..." : "Entrar no clube"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
