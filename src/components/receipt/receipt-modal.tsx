"use client";

import { Printer } from "lucide-react";
import { Receipt, DEFAULT_RECEIPT_LABELS, type ReceiptLabels } from "./receipt";
import { ReceiptModalShell } from "./receipt-modal-shell";
import { printReceipt } from "@/lib/thermal-print";

interface ReceiptSettings {
  name: string;
  logoUrl: string | null;
  currency: string;
  currencyDecimals: number;
  taxName: string;
  receiptFooter: string;
}

interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  data: {
    saleId?: string;
    items: ReceiptItem[];
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    total: number;
    paymentMethod: string;
    amountTendered?: number;
    changeDue?: number;
  };
  settings: ReceiptSettings;
  labels?: Partial<ReceiptLabels>;
  locale?: string;
}

export function ReceiptModal({ open, onClose, data, settings, labels: customLabels, locale }: ReceiptModalProps) {
  const l: ReceiptLabels = { ...DEFAULT_RECEIPT_LABELS, ...customLabels };

  function handleBrowserPrint() {
    window.print();
  }

  async function handleThermalPrint() {
    await printReceipt({ data, settings });
  }

  return (
    <ReceiptModalShell
      open={open}
      overlayId="receipt-print-overlay"
      title={l.previewTitle}
      printLabel={l.print}
      closeLabel={l.close}
      onPrint={handleBrowserPrint}
      onClose={onClose}
      extraActions={
        <button
          onClick={handleThermalPrint}
          title={l.thermalTitle}
          className="rounded border px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 hover:bg-accent transition-colors"
        >
          <Printer className="h-3.5 w-3.5" />
          {l.thermal}
        </button>
      }
    >
      <Receipt data={data} settings={settings} labels={l} locale={locale} />
    </ReceiptModalShell>
  );
}
