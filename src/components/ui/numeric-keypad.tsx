"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Delete, Check, X } from "lucide-react";

interface NumericKeypadProps {
  open: boolean;
  value: string;
  label?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  onValueChange: (val: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

const KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0", "⌫"] as const;

export function NumericKeypad({
  open,
  value,
  label,
  cancelLabel = "Cancel",
  confirmLabel = "Confirm",
  onValueChange,
  onConfirm,
  onCancel,
}: NumericKeypadProps) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Replace initial quantity on first digit tap so tapping "5" over "1" yields "5", not "15"
  const [freshOpen, setFreshOpen] = useState(false);

  useEffect(() => {
    if (open) setFreshOpen(true);
  }, [open]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!open) return;
      if (e.key === "Enter") { e.preventDefault(); onConfirm(); }
      if (e.key === "Escape") { e.preventDefault(); onCancel(); }
      if (e.key === "Backspace") {
        setFreshOpen(false);
        onValueChange(value.length > 1 ? value.slice(0, -1) : "0");
      }
      if (/^[0-9.]$/.test(e.key)) {
        handleTap(e.key);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value, freshOpen]);

  function handleTap(key: string) {
    if (key === "⌫") {
      setFreshOpen(false);
      onValueChange(value.length > 1 ? value.slice(0, -1) : "0");
      return;
    }
    if (key === "C") {
      setFreshOpen(false);
      onValueChange("0");
      return;
    }
    if (key === ".") {
      const base = freshOpen ? "0" : value;
      setFreshOpen(false);
      if (base.includes(".")) return;
      onValueChange(base + ".");
      return;
    }
    const base = freshOpen || value === "0" ? "" : value;
    setFreshOpen(false);
    const next = base + key;
    if (next.length > 8) return;
    onValueChange(next);
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="keypad-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9998] bg-black/50 backdrop-blur-[1px]"
            onClick={onCancel}
          />

          {/* Centered calculator keypad dialog */}
          <motion.div
            key="keypad-dialog"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            role="dialog"
            aria-modal="true"
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[9999] w-[calc(100%-2rem)] max-w-xs bg-background border rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Display */}
            <div className="px-4 pt-3 pb-3 border-b bg-muted/30">
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-xs font-medium text-muted-foreground truncate">
                  {label ?? ""}
                </p>
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-muted-foreground hover:text-foreground p-1 rounded-md"
                  aria-label={cancelLabel}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-3xl font-mono font-bold tracking-tight" data-testid="keypad-display">
                  {value || "0"}
                </span>
                <button
                  type="button"
                  onClick={() => handleTap("C")}
                  className="px-2.5 py-1 rounded-lg border text-xs font-semibold text-muted-foreground hover:bg-accent transition-colors"
                >
                  C
                </button>
              </div>
            </div>

            {/* Key grid */}
            <div className="grid grid-cols-3 gap-2 p-3">
              {KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleTap(key)}
                  className={`flex h-12 items-center justify-center rounded-xl text-lg font-semibold transition-colors active:scale-95
                    ${key === "⌫"
                      ? "bg-muted text-muted-foreground hover:bg-muted/80"
                      : "bg-secondary text-secondary-foreground hover:bg-secondary/80 active:bg-accent"
                    }`}
                >
                  {key === "⌫" ? <Delete className="h-5 w-5" /> : key}
                </button>
              ))}
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2 px-3 pb-3">
              <button
                type="button"
                onClick={onCancel}
                className="flex h-11 items-center justify-center rounded-xl border text-sm font-medium text-muted-foreground hover:bg-accent transition-colors"
              >
                {cancelLabel}
              </button>
              <button
                ref={confirmRef}
                type="button"
                onClick={onConfirm}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold transition-colors hover:bg-primary/90 active:scale-[0.98]"
              >
                <Check className="h-4 w-4" />
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
