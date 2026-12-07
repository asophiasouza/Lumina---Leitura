import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiPatch, apiPost } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ThemeTagPicker from "@/components/books/ThemeTagPicker";
import type { Book, BookDraft, BookStatus } from "@/lib/types";

const EMPTY: BookDraft = { title: "", author: "", pages: 0, genre: "Ficção", status: "unread", challenge_tags: [] };

// Create (no `book`) or edit an existing book, including its challenge tags.
export default function BookForm({ book, onDone }: { book?: Book; onDone: () => void }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState<BookDraft>(
    book ? { title: book.title, author: book.author, cover_url: book.cover_url ?? undefined, pages: book.pages, genre: book.genre, status: book.status, challenge_tags: book.challenge_tags ?? [] } : EMPTY,
  );
  const prefix = book ? "edit" : "manual";
  const mutation = useMutation({
    mutationFn: () => (book ? apiPatch<Book>(`/books/${book.id}`, draft) : apiPost<Book>("/books", draft)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["books"] });
      void client.invalidateQueries({ queryKey: ["challenges"] });
      toast.success(book ? "Livro atualizado" : "Livro adicionado à sua estante");
      onDone();
    },
    onError: () => toast.error("Não foi possível salvar o livro."),
  });

  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }} data-testid={`${prefix}-book-form`}>
      <label className="block text-sm font-bold">Título<Input required value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="O nome do livro" data-testid={`${prefix}-title-input`} /></label>
      <label className="block text-sm font-bold">Autor<Input required value={draft.author} onChange={(event) => setDraft({ ...draft, author: event.target.value })} placeholder="Quem escreveu?" data-testid={`${prefix}-author-input`} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">Páginas<Input type="number" min="0" value={draft.pages} onChange={(event) => setDraft({ ...draft, pages: Number(event.target.value) })} data-testid={`${prefix}-pages-input`} /></label>
        <label className="block text-sm font-bold">Gênero<Input value={draft.genre} onChange={(event) => setDraft({ ...draft, genre: event.target.value })} data-testid={`${prefix}-genre-input`} /></label>
      </div>
      <label className="block text-sm font-bold">Status
        <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as BookStatus })} className="mt-1 h-9 w-full rounded-lg border border-input bg-background px-3 text-sm" data-testid={`${prefix}-status-select`}>
          <option value="unread">Quero ler</option>
          <option value="reading">Lendo agora</option>
          <option value="finished">Concluído</option>
        </select>
      </label>
      <ThemeTagPicker value={draft.challenge_tags} onChange={(challenge_tags) => setDraft({ ...draft, challenge_tags })} />
      <Button type="submit" disabled={mutation.isPending} className="w-full" data-testid="book-form-submit-button">{mutation.isPending ? "Salvando..." : book ? "Salvar alterações" : "Adicionar à estante"}</Button>
    </form>
  );
}
