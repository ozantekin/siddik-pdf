import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { engine } from "../../engine-instance";
import type { NoteObj } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

/** Not modunda: boş yere tıkla → yeni not; simgeye tıkla → notu düzenle / sil. */
export function NoteLayer({ page }: { page: number }) {
  const { zoom, version, noteEdit, set } = useStore();
  const [notes, setNotes] = useState<NoteObj[]>([]);
  const [text, setText] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const mine = noteEdit?.page === page ? noteEdit : null;

  useEffect(() => {
    let dead = false;
    void engine.getNotes(page).then((n) => !dead && setNotes(n));
    return () => {
      dead = true;
    };
  }, [page, version]);

  // düzenleme açılınca metni yükle
  useEffect(() => {
    if (!mine) return;
    setText(mine.index >= 0 ? (notes.find((n) => n.index === mine.index)?.text ?? "") : "");
    requestAnimationFrame(() => taRef.current?.focus());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine?.index, mine?.x, mine?.y, mine?.page]);

  const bump = async () => {
    set({ version: useStore.getState().version + 1 });
    await refreshHistory();
  };
  const commit = async () => {
    if (!mine) return;
    const old = mine.index >= 0 ? (notes.find((n) => n.index === mine.index)?.text ?? "") : "";
    set({ noteEdit: null });
    if (mine.index < 0) {
      if (!text.trim()) return;
      await engine.addNote(page, mine.x, mine.y, text);
      await bump();
    } else if (text !== old) {
      await engine.setNoteText(page, mine.index, text);
      await bump();
    }
  };
  const remove = async () => {
    if (!mine) return;
    set({ noteEdit: null });
    if (mine.index >= 0) {
      await engine.deleteNote(page, mine.index);
      await bump();
    }
  };

  const NOTE = 22;
  return (
    <div
      ref={ref}
      className="nlayer"
      data-testid="nlayer"
      onPointerDown={(e) => {
        if (mine) return void commit();
        const r = ref.current!.getBoundingClientRect();
        set({ noteEdit: { page, index: -1, x: (e.clientX - r.left) / zoom - 4, y: (e.clientY - r.top) / zoom - 4 } });
      }}
    >
      {notes.map((n) => (
        <div
          key={n.index}
          className="nhit"
          data-testid="note"
          title={n.text}
          style={{ left: n.rect[0] * zoom, top: n.rect[1] * zoom, width: NOTE * zoom, height: NOTE * zoom }}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (mine) void commit();
            set({ noteEdit: { page, index: n.index, x: n.rect[0], y: n.rect[1] } });
          }}
        />
      ))}
      {mine && (
        <div className="npop" data-testid="notepop" style={{ left: (mine.x + NOTE + 4) * zoom, top: mine.y * zoom }} onPointerDown={(e) => e.stopPropagation()}>
          <textarea
            ref={taRef}
            data-testid="notetext"
            value={text}
            placeholder="Notunuzu yazın…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") set({ noteEdit: null });
              else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void commit();
              e.stopPropagation();
            }}
          />
          <div className="row">
            <button onClick={() => void remove()} title="Notu sil" data-testid="notedel"><Trash2 size={14} /></button>
            <button className="primary" onClick={() => void commit()} data-testid="notesave">Tamam</button>
          </div>
        </div>
      )}
    </div>
  );
}
