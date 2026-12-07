"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AnimatePresence, motion } from "framer-motion";
import { useCartStore, type CartItem } from "@/store/cart";
import { cn } from "@/lib/utils";
import { useSettings, useFormatCurrency } from "@/contexts/settings-context";
import { ClipboardList, MessageSquarePlus, X } from "lucide-react";
import { ProductSearch } from "./product-search";
import { PaymentPanel, type CompletedSalePayload } from "./payment-panel";
import { CartItemRow } from "./cart-item-row";
import { CustomerCapture, type CustomerSummary } from "./customer-capture";
import { HeldOrdersModal } from "./held-orders-modal";
import { VoidItemModal } from "./void-item-modal";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { NumericKeypad } from "@/components/ui/numeric-keypad";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import { KeyboardShortcutsModal } from "./keyboard-shortcuts-modal";
import { usePosKeyboardShortcuts } from "@/hooks/use-pos-keyboard-shortcuts";
import type { ReceiptData } from "@/components/receipt/receipt";

export function POSScreen() {
  const t = useTranslations("pos");
  const tc = useTranslations("common");
  const tr = useTranslations("receipt");
  const locale = useLocale();
  const { settings: businessSettings } = useSettings();
  const formatCurrency = useFormatCurrency();
  const taxRate = businessSettings.taxRate;
  const [showHeldOrders, setShowHeldOrders] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [voidTargetId, setVoidTargetId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"search" | "cart">("search");
  const [keypad, setKeypad] = useState<{ open: boolean; itemId: string; value: string }>({
    open: false,
    itemId: "",
    value: "1",
  });
  const [noteModal, setNoteModal] = useState<{ open: boolean; itemId: string; itemName: string; value: string }>({
    open: false,
    itemId: "",
    itemName: "",
    value: "",
  });
  const prevItemsLenRef = useRef(0);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [customer, setCustomer] = useState<CustomerSummary | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const focusSearch = useCallback(() => {
    const el = document.getElementById("pos-search-input") as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }, []);

  usePosKeyboardShortcuts({
    onFocusSearch: focusSearch,
    onOpenPayment: () => {
      const btn = document.querySelector<HTMLButtonElement>("[data-charge-btn]");
      btn?.focus();
    },
    onHoldOrders: () => setShowHeldOrders(true),
    onShowHelp: () => setShowShortcuts((v) => !v),
    onEscape: () => {
      setShowShortcuts(false);
      setShowHeldOrders(false);
    },
  });

  const {
    items,
    removeItem,
    updateQuantity,
    updateItemNotes,
    clearCart,
  } = useCartStore();

  useEffect(() => {
    if (items.length > prevItemsLenRef.current && items.length > 0) {
      setMobileTab("cart");
    }
    prevItemsLenRef.current = items.length;
  }, [items.length]);

  function openNoteDialog(item: CartItem) {
    setNoteModal({
      open: true,
      itemId: item.productId,
      itemName: item.name,
      value: item.notes ?? "",
    });
  }

  if (!isClient) {
    return (
      <div className="flex flex-col h-full bg-background rounded-lg border shadow-sm items-center justify-center space-y-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted animate-pulse">
        </div>
        <div className="text-muted-foreground text-sm font-medium animate-pulse">{t("initializing")}</div>
      </div>
    );
  }

  function handleSaleComplete(sale: CompletedSalePayload) {
    const tip = Number(sale.tipAmount ?? 0);
    const data: ReceiptData = {
      saleId: sale.id,
      customerName: customer?.name || undefined,
      items: sale.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: Number(i.price),
        total: Number(i.total),
        notes: i.notes || undefined,
      })),
      subtotal: Number(sale.subtotal),
      discountAmount: Number(sale.discountAmount),
      taxAmount: Number(sale.taxAmount),
      tipAmount: tip > 0 ? tip : undefined,
      total: Number(sale.total),
      paymentMethod: sale.paymentMethod,
      paymentLines: sale.paymentLines && sale.paymentLines.length > 0 ? sale.paymentLines : undefined,
      amountTendered: sale.amountTendered != null ? Number(sale.amountTendered) : 0,
      changeDue: sale.changeDue != null ? Number(sale.changeDue) : 0,
      createdAt: sale.createdAt ? new Date(sale.createdAt) : new Date(),
    };
    setReceiptData(data);
    clearCart();
    setCustomer(null);
  }

  function handleVoidItem(productId: string) {
    setVoidTargetId(productId);
  }

  function handleVoidConfirm(_reason?: string) {
    if (voidTargetId) removeItem(voidTargetId);
    setVoidTargetId(null);
  }

  const voidTargetItem = items.find((i) => i.productId === voidTargetId);

  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Mobile tab bar */}
      <div className="flex shrink-0 border-b lg:hidden">
        <button
          onClick={() => setMobileTab("search")}
          className={cn(
            "flex-1 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
            mobileTab === "search"
              ? "text-primary border-primary"
              : "text-muted-foreground border-transparent"
          )}
        >
          {t("products_tab")}
        </button>
        <button
          onClick={() => setMobileTab("cart")}
          className={cn(
            "flex-1 py-3 text-sm font-medium transition-colors border-b-2 -mb-px",
            mobileTab === "cart"
              ? "text-primary border-primary"
              : "text-muted-foreground border-transparent"
          )}
        >
          {t("cart")}
          {items.length > 0 && (
            <span className="ms-1.5 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {items.length}
            </span>
          )}
        </button>
      </div>

      {/* Left: product search */}
      <div className={cn("overflow-y-auto p-4 lg:flex-1 lg:border-e", mobileTab === "cart" ? "hidden lg:block" : "flex-1")}>
        <ProductSearch />
      </div>

      {/* Right: cart + payment */}
      <div className={cn("flex flex-col min-h-0 overflow-y-auto lg:w-[26rem] lg:flex-none lg:shrink-0", mobileTab === "search" ? "hidden lg:flex" : "flex flex-1")}>
        {/* Cart toolbar */}
        <div className="shrink-0 flex items-center justify-between border-b px-4 py-2">
          <span className="text-sm font-semibold text-muted-foreground">
            {t("cart")} {items.length > 0 ? `(${items.length})` : ""}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowHeldOrders(true)}
              className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-accent transition-colors"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              {t("held_orders")}
            </button>
            <button
              onClick={() => setShowShortcuts(true)}
              title={t("shortcuts_title")}
              className="flex h-6 w-6 items-center justify-center rounded border text-xs hover:bg-accent transition-colors text-muted-foreground"
            >
              ?
            </button>
          </div>
        </div>

        {/* Customer capture */}
        <div className="relative z-10 shrink-0 border-b border-border bg-background px-4 py-2.5">
          <CustomerCapture value={customer} onChange={setCustomer} />
        </div>

        {/* Cart items */}
        <div className="flex-1 min-h-[10rem] overflow-y-auto px-3 py-2.5 space-y-2">
          {items.length === 0 ? (
            <div className="flex h-36 items-center justify-center text-muted-foreground text-sm">
              {t("cart_empty")}
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.div
                  key={item.productId}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                >
                  <CartItemRow
                    item={item}
                    unitPriceFormatted={formatCurrency(item.price)}
                    lineTotalFormatted={formatCurrency(item.price * item.quantity)}
                    eachLabel={t("each")}
                    swipeHintTitle={t("cart_item_swipe_hint")}
                    onOpenKeypad={(picked) =>
                      setKeypad({
                        open: true,
                        itemId: picked.productId,
                        value: String(picked.quantity),
                      })
                    }
                    onSwipeRemove={handleVoidItem}
                    onSwipeNote={openNoteDialog}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {/* Payment & Totals */}
        <PaymentPanel
          taxRate={taxRate}
          onClear={() => {
            if (items.length > 0) setConfirmClear(true);
          }}
          onSaleComplete={handleSaleComplete}
          onHoldOrders={() => setShowHeldOrders(true)}
          customerId={customer?.id}
        />
      </div>

      {/* Held orders modal */}
      <HeldOrdersModal
        open={showHeldOrders}
        onClose={() => setShowHeldOrders(false)}
      />

      {/* Void item modal */}
      <VoidItemModal
        open={!!voidTargetId}
        itemName={voidTargetItem?.name ?? ""}
        onConfirm={handleVoidConfirm}
        onCancel={() => setVoidTargetId(null)}
      />

      {/* Receipt modal */}
      {receiptData && (
        <ReceiptModal
          open={true}
          onClose={() => setReceiptData(null)}
          data={receiptData}
          settings={businessSettings}
          locale={locale}
          labels={{
            previewTitle: tr("preview_title"),
            refundReceiptTitle: tr("refund_receipt"),
            refundStamp: tr("refund"),
            thermal: tr("thermal"),
            thermalTitle: tr("thermal_title"),
            print: tr("print"),
            close: tr("close"),
            saleNumber: tr("sale_number"),
            forCustomer: tr("for_customer"),
            reasonPrefix: tr("reason_prefix"),
            subtotal: tr("subtotal"),
            discount: tr("discount"),
            tip: tr("tip"),
            total: tr("total"),
            payment: tr("payment"),
            tendered: tr("tendered"),
            change: tr("change"),
            cash: tr("cash"),
            card: tr("card"),
            other: tr("other"),
          }}
        />
      )}

      {/* Clear cart confirmation */}
      <AlertDialog
        open={confirmClear}
        title={t("clear_cart_title")}
        description={t("clear_cart_desc")}
        confirmLabel={t("clear")}
        cancelLabel={t("keep")}
        variant="destructive"
        onConfirm={() => { clearCart(); setConfirmClear(false); }}
        onCancel={() => setConfirmClear(false)}
      />

      {/* Numeric keypad calculator dialog */}
      <NumericKeypad
        open={keypad.open}
        value={keypad.value}
        label={items.find((i) => i.productId === keypad.itemId)?.name}
        cancelLabel={tc("cancel")}
        confirmLabel={tc("confirm")}
        onValueChange={(v) => setKeypad((k) => ({ ...k, value: v }))}
        onConfirm={() => {
          const val = parseFloat(keypad.value);
          if (!isNaN(val) && val > 0) updateQuantity(keypad.itemId, val);
          setKeypad({ open: false, itemId: "", value: "1" });
        }}
        onCancel={() => setKeypad({ open: false, itemId: "", value: "1" })}
      />

      {/* Item comment/note dialog */}
      {noteModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm rounded-xl border bg-background p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquarePlus className="h-4 w-4 text-primary shrink-0" />
                <h3 className="text-sm font-semibold truncate">{noteModal.itemName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setNoteModal({ open: false, itemId: "", itemName: "", value: "" })}
                className="text-muted-foreground hover:text-foreground"
                aria-label={tc("close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              autoFocus
              rows={3}
              value={noteModal.value}
              onChange={(e) => setNoteModal((m) => ({ ...m, value: e.target.value }))}
              placeholder={t("add_note_placeholder")}
              className="w-full rounded-lg border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  updateItemNotes(noteModal.itemId, noteModal.value.trim());
                  setNoteModal({ open: false, itemId: "", itemName: "", value: "" });
                } else if (e.key === "Escape") {
                  setNoteModal({ open: false, itemId: "", itemName: "", value: "" });
                }
              }}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal({ open: false, itemId: "", itemName: "", value: "" })}
                className="rounded-lg border px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent transition-colors"
              >
                {tc("cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  updateItemNotes(noteModal.itemId, noteModal.value.trim());
                  setNoteModal({ open: false, itemId: "", itemName: "", value: "" });
                }}
                className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                {tc("save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keyboard shortcuts modal */}
      {showShortcuts && (
        <KeyboardShortcutsModal onClose={() => setShowShortcuts(false)} />
      )}
    </div>
  );
}
