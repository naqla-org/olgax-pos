"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { TrendingUp, TrendingDown, X } from "lucide-react";

type StockAdjReason = "RECEIVED" | "DAMAGED" | "THEFT" | "CORRECTION" | "OPENING_COUNT";

interface StockAdjustModalProps {
  productId: string;
  productName: string;
  currentStock: number;
  onClose: () => void;
}

export function StockAdjustModal({
  productId,
  productName,
  currentStock,
  onClose,
}: StockAdjustModalProps) {
  const t = useTranslations("products");
  const tc = useTranslations("common");
  const router = useRouter();
  const [reason, setReason] = useState<StockAdjReason>("RECEIVED");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const REASONS: { value: StockAdjReason; label: string; sign: 1 | -1 }[] = [
    { value: "RECEIVED", label: t("reason_received"), sign: 1 },
    { value: "CORRECTION", label: t("reason_correction"), sign: 1 },
    { value: "OPENING_COUNT", label: t("reason_opening"), sign: 1 },
    { value: "DAMAGED", label: t("reason_damaged"), sign: -1 },
    { value: "THEFT", label: t("reason_theft"), sign: -1 },
  ];

  const selectedReason = REASONS.find((r) => r.value === reason)!;
  const delta = selectedReason.sign * (parseInt(qty) || 0);
  const newStock = currentStock + delta;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const quantity = parseInt(qty);
    if (!quantity || quantity <= 0) { setError(t("quantity_positive_error")); return; }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/stock-adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, quantity: delta, reason, note: note || undefined }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error ?? t("adjustment_failed"));
      }
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("adjustment_failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-xl border bg-background shadow-2xl">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 className="font-semibold">{t("adjust_stock")}</h2>
            <p className="text-xs text-muted-foreground">{productName}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
          )}

          {/* Current stock display */}
          <div className="rounded-lg bg-muted/50 px-4 py-3 text-center">
            <p className="text-xs text-muted-foreground mb-1">{t("current_stock")}</p>
            <p className="text-3xl font-bold">{currentStock}</p>
          </div>

          {/* Reason */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">{t("reason")}</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as StockAdjReason)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>

          {/* Quantity */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">{t("quantity")}</label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder={t("quantity_placeholder")}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              required
            />
          </div>

          {/* Preview */}
          {qty && parseInt(qty) > 0 && (
            <div className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${delta > 0 ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300" : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"}`}>
              {delta > 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              {currentStock} → {newStock}
              <span className="ms-auto font-normal text-xs opacity-70">
                ({delta > 0 ? "+" : ""}{delta})
              </span>
            </div>
          )}

          {/* Note */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium">{t("note")} <span className="text-muted-foreground font-normal">{t("optional")}</span></label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("note_placeholder")}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border px-4 py-2 text-sm hover:bg-accent transition-colors"
            >
              {tc("cancel")}
            </button>
            <button
              type="submit"
              disabled={saving || !qty}
              className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60 transition-colors"
            >
              {saving ? t("saving") : t("apply")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
