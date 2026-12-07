"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, MessageSquarePlus, Trash2 } from "lucide-react";
import type { CartItem } from "@/store/cart";

interface CartItemRowProps {
  item: CartItem;
  unitPriceFormatted: string;
  lineTotalFormatted: string;
  eachLabel: string;
  swipeHintTitle?: string;
  onOpenKeypad: (item: CartItem) => void;
  onSwipeRemove: (productId: string) => void;
  onSwipeNote: (item: CartItem) => void;
}

const SWIPE_THRESHOLD = 60;
const MAX_SWIPE_OFFSET = 110;
const DRAG_ACTIVATION_PX = 8;

/**
 * Compact POS cart item card supporting tap/click to edit quantity via keypad,
 * swipe left to remove/void, and swipe right to open the item note dialog.
 */
export function CartItemRow({
  item,
  unitPriceFormatted,
  lineTotalFormatted,
  eachLabel,
  swipeHintTitle,
  onOpenKeypad,
  onSwipeRemove,
  onSwipeNote,
}: CartItemRowProps) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, moved: false });
  const suppressClickRef = useRef(false);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;

    if (!g.moved && Math.abs(dx) > DRAG_ACTIVATION_PX && Math.abs(dx) > Math.abs(dy)) {
      g.moved = true;
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    }

    if (g.moved) {
      const clamped = Math.max(-MAX_SWIPE_OFFSET, Math.min(MAX_SWIPE_OFFSET, dx));
      setDragX(clamped);
    }
  }

  function finishGesture(e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId) return;

    const dx = e.clientX - g.startX;
    const wasMoved = g.moved;
    g.active = false;
    g.moved = false;
    setIsDragging(false);
    setDragX(0);

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (wasMoved) {
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);

      if (!cancelled) {
        if (dx <= -SWIPE_THRESHOLD) {
          onSwipeRemove(item.productId);
        } else if (dx >= SWIPE_THRESHOLD) {
          onSwipeNote(item);
        }
      }
    }
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onOpenKeypad(item);
  }

  return (
    <div
      className="relative overflow-hidden rounded-lg border bg-card select-none touch-pan-y"
      data-cart-item={item.productId}
    >
      {/* Revealed background actions during swipe (dir="ltr" keeps physical left/right pinned identically in LTR & RTL) */}
      <div
        aria-hidden="true"
        dir="ltr"
        className={`pointer-events-none absolute inset-0 transition-opacity ${
          dragX === 0 ? "opacity-0" : "opacity-100"
        } ${
          dragX < -10
            ? "bg-destructive/15"
            : dragX > 10
              ? "bg-primary/15"
              : ""
        }`}
      >
        {/* Uncovered on Left edge when swiping Right (dx > 0) -> Note/Comment */}
        {dragX > 0 && (
          <div
            className={`absolute left-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs font-semibold ${
              dragX >= SWIPE_THRESHOLD ? "text-primary scale-110" : "text-primary/70"
            } transition-transform`}
          >
            <MessageSquarePlus className="h-4 w-4" />
          </div>
        )}
        {/* Uncovered on Right edge when swiping Left (dx < 0) -> Remove/Void */}
        {dragX < 0 && (
          <div
            className={`absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs font-semibold ${
              dragX <= -SWIPE_THRESHOLD ? "text-destructive scale-110" : "text-destructive/70"
            } transition-transform`}
          >
            <Trash2 className="h-4 w-4" />
          </div>
        )}
      </div>

      {/* Main row */}
      <div
        role="button"
        tabIndex={0}
        title={swipeHintTitle}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishGesture(e, false)}
        onPointerCancel={(e) => finishGesture(e, true)}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenKeypad(item);
          }
        }}
        style={{
          transform: `translateX(${dragX}px)`,
          transition: isDragging ? "none" : "transform 160ms ease-out",
        }}
        className={`relative flex items-center justify-between gap-2.5 px-2.5 py-2 bg-card cursor-pointer hover:bg-accent/40 ${
          dragX <= -15
            ? "bg-destructive/5"
            : dragX >= 15
              ? "bg-primary/5"
              : ""
        }`}
      >
        {/* Start: square preview image + name + unit price */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="h-10 w-10 shrink-0 rounded-md border bg-muted overflow-hidden flex items-center justify-center">
            {item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.imageUrl}
                alt={item.name}
                draggable={false}
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-4 w-4 text-muted-foreground/50" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold truncate">{item.name}</p>
            <p className="text-xs text-muted-foreground truncate">
              {unitPriceFormatted} {eachLabel}
            </p>
            {item.notes && (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-primary truncate">
                <MessageSquarePlus className="h-3 w-3 shrink-0" />
                <span className="truncate">{item.notes}</span>
              </p>
            )}
          </div>
        </div>

        {/* End: qty pill + line total amount */}
        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <span className="text-sm font-bold tabular-nums">{lineTotalFormatted}</span>
          <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
            ×{item.quantity}
          </span>
        </div>
      </div>
    </div>
  );
}
