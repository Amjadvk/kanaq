import { AnimatePresence, motion, useDragControls, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Shown beside the title, e.g. a save state. */
  aside?: ReactNode;
}

/** A page slipped over the book: drags down to dismiss, Escape closes. */
export function Sheet({ open, onClose, title, children, aside }: Props) {
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const ref = useRef<HTMLDivElement>(null);

  // Keep the latest onClose without re-running the open/close effect: re-running it on every
  // keystroke pulled focus out of the text box and closed the iOS keyboard.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    document.documentElement.classList.add("has-sheet");
    requestAnimationFrame(() => {
      // Don't steal focus from a field that focused itself (e.g. the amount box).
      if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("has-sheet");
      prev?.focus?.({ preventScroll: true });
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <div className="sheet-layer">
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className="sheet"
            initial={reduce ? { opacity: 0 } : { y: "100%" }}
            animate={reduce ? { opacity: 1 } : { y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: "100%" }}
            transition={{ type: "spring", damping: 34, stiffness: 340, mass: 0.9 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.9 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 600) closeRef.current();
            }}
          >
            <div className="sheet__grip" onPointerDown={(e) => drag.start(e)}>
              <span className="sheet__handle" />
              <div className="sheet__head">
                <h2 className="sheet__title">{title}</h2>
                {aside}
                <button className="icon-btn" onClick={onClose} aria-label="Close">
                  <Icon name="close" />
                </button>
              </div>
            </div>
            <div className="sheet__body">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
