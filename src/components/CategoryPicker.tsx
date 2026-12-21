import { motion } from "motion/react";
import { useRef, useState } from "react";
import type { Category } from "../../shared/types";
import { api } from "../api";
import { useStore } from "../lib/store";
import { Icon } from "./Icon";

interface Props {
  kind: Category["kind"];
  value: string | null;
  onPick: (id: string) => void;
}

/** Category chips for one kind of entry, ending in "+ New category" for anything the list lacks. */
export function CategoryPicker({ kind, value, onPick }: Props) {
  const { categories, setBoot, toast } = useStore();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cats = categories.filter((c) => c.kind === kind);

  const create = async () => {
    const clean = name.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const r = await api.post<{ categories: Category[]; id: string }>("/api/categories", { name: clean, kind });
      setBoot((b) => ({ ...b, categories: r.categories }));
      onPick(r.id);
      setName("");
      setAdding(false);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cat-pick">
      {cats.map((c) => (
        <motion.button key={c.id} whileTap={{ scale: 0.96 }} className={`chip${value === c.id ? " is-on" : ""}`} onClick={() => onPick(c.id)}>
          {c.name}
        </motion.button>
      ))}
      {adding ? (
          <motion.form
            key="form"
            className="cat-new"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <input
              ref={input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New category"
              maxLength={30}
              aria-label="New category name"
              enterKeyHint="done"
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            />
            <button type="submit" className="chip is-on" disabled={!name.trim() || busy}>
              Add
            </button>
            <button type="button" className="icon-btn icon-btn--small" onClick={() => setAdding(false)} aria-label="Cancel new category">
              <Icon name="close" size={16} />
            </button>
          </motion.form>
        ) : (
          <motion.button
            key="add"
            className="chip chip--add"
            onClick={() => {
              setAdding(true);
              requestAnimationFrame(() => input.current?.focus());
            }}
          >
            <Icon name="plus" size={14} /> New category
          </motion.button>
        )}
    </div>
  );
}
