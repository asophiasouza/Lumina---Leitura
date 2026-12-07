import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeleteBookDialogProps {
  book: { title: string } | null;
  pending: boolean;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}

export default function DeleteBookDialog({ book, pending, onConfirm, onOpenChange }: DeleteBookDialogProps) {
  return (
    <Dialog open={book !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="delete-book-dialog">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl" data-testid="delete-book-dialog-title">Excluir livro</DialogTitle>
          <DialogDescription data-testid="delete-book-dialog-message">Tem certeza que deseja excluir este livro?</DialogDescription>
        </DialogHeader>
        {book && <p className="font-serif text-lg font-bold" data-testid="delete-book-dialog-book">{book.title}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)} data-testid="delete-book-cancel-button">Cancelar</Button>
          <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm} data-testid="delete-book-confirm-button">
            <Trash2 size={15} /> Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
