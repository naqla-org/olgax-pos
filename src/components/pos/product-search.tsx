"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Search, Plus, AlertTriangle, Image as ImageIcon } from "lucide-react";
import { useCartStore } from "@/store/cart";
import { cn } from "@/lib/utils";
import { useFormatCurrency } from "@/contexts/settings-context";
import { toast } from "sonner";
import { getDeviceSettings, playErrorBeep } from "@/hooks/use-device-settings";
import { fuzzyRankProducts } from "@/lib/fuzzy";

interface ProductResult {
  id: string;
  name: string;
  price: number;
  stock: number;
  barcode?: string | null;
  sku?: string | null;
  category?: string | null;
  imageUrl?: string | null;
}

export function ProductSearch() {
  const t = useTranslations("pos");
  const formatCurrency = useFormatCurrency();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductResult[]>([]);
  const [allProducts, setAllProducts] = useState<ProductResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [gridLoading, setGridLoading] = useState(true);
  const addItem = useCartStore((s) => s.addItem);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastKeypressRef = useRef<number>(0);

  // Load all products on mount for the quick-add grid
  useEffect(() => {
    async function loadGrid() {
      setGridLoading(true);
      try {
        const res = await fetch("/api/products/search?q=&limit=60", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setAllProducts(data);
        }
      } catch {
        // ignore — grid is optional
      } finally {
        setGridLoading(false);
      }
    }
    loadGrid();
  }, []);

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const { searchProductsOffline } = await import("@/lib/pglite");
        const data = await searchProductsOffline(q);
        setResults(data);
      } else {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        setResults(Array.isArray(data) ? data : []);
      }
    } catch {
      // Fallback to client-side fuzzy matching on loaded products
      setResults(fuzzyRankProducts(q, allProducts).slice(0, 20));
    } finally {
      setLoading(false);
    }
  }, [allProducts]);

  // Show toast when barcode scan returns no result
  const prevResultsRef = useRef<ProductResult[]>([]);
  useEffect(() => {
    const isBarcodeLike =
      /^[A-Za-z0-9]{6,20}$/.test(query.trim()) &&
      results.length === 0 &&
      prevResultsRef.current !== results &&
      !loading &&
      query.trim().length > 0;
    if (isBarcodeLike) {
      toast.error(`${t("product_not_found")}: "${query.trim()}"`, {
        id: "barcode-not-found",
        duration: 3000,
      });
      const deviceSettings = getDeviceSettings();
      if (deviceSettings.scannerBeepEnabled) playErrorBeep();
    }
    prevResultsRef.current = results;
  }, [results, query, loading, t]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setQuery(val);
    // Provide instant fuzzy matches from already-loaded grid items while server query runs
    if (val.trim()) {
      setResults(fuzzyRankProducts(val, allProducts).slice(0, 20));
    } else {
      setResults([]);
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const now = Date.now();
    const timeSinceLast = now - lastKeypressRef.current;
    lastKeypressRef.current = now;
    const delay = timeSinceLast < 30 ? 50 : 200;
    debounceRef.current = setTimeout(() => search(val), delay);
  }

  function handleSelect(product: ProductResult) {
    addItem({
      productId: product.id,
      name: product.name,
      price: product.price,
      stock: product.stock,
      imageUrl: product.imageUrl ?? null,
    });
    setQuery("");
    setResults([]);
  }

  const showSearchResults = Boolean(query.trim());

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Search bar */}
      <div className="relative shrink-0">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          id="pos-search-input"
          type="text"
          value={query}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results.length > 0) {
              e.preventDefault();
              handleSelect(results[0]);
            } else if (e.key === "Escape") {
              setQuery("");
              setResults([]);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder={t("search_placeholder")}
          className="border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-11 w-full rounded-md border ps-9 pe-4 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          autoFocus
        />
      </div>

      {/* Search results */}
      {showSearchResults && (
        <div className="shrink-0">
          {loading && results.length === 0 && (
            <p className="text-xs text-muted-foreground px-1 py-2">{t("searching")}</p>
          )}
          {!loading && results.length === 0 && (
            <div className="rounded-md border border-dashed bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
              {t("no_products_matching", { query: query.trim() })}
            </div>
          )}
          {results.length > 0 && (
            <div className="rounded-md border bg-card divide-y overflow-hidden">
              {results.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSelect(p)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-accent transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-12 w-12 shrink-0 rounded-md border object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border bg-muted">
                        <ImageIcon className="h-5 w-5 text-muted-foreground/50" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{p.name}</p>
                      {p.sku && (
                        <p className="text-xs text-muted-foreground">
                          {t("sku_label")}: {p.sku}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-sm font-semibold">{formatCurrency(p.price)}</p>
                    <p className="text-xs text-muted-foreground">
                      {t("stock_label")}: {p.stock}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick-add product grid (when no active search) */}
      {!showSearchResults && (
        <div className="flex-1 overflow-y-auto">
          {gridLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="aspect-square rounded-lg border bg-muted animate-pulse" />
              ))}
            </div>
          ) : allProducts.length === 0 ? (
            <div className="flex h-40 items-center justify-center text-muted-foreground text-sm">
              {t("no_products_catalog")}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {allProducts.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSelect(p)}
                  disabled={p.stock === 0}
                  className={cn(
                    "relative flex flex-col justify-between rounded-lg border p-2.5 text-start transition-all",
                    p.stock === 0
                      ? "opacity-50 cursor-not-allowed bg-muted"
                      : "hover:bg-accent hover:border-primary/30 active:scale-[0.98] cursor-pointer bg-card"
                  )}
                >
                  <div className="aspect-square w-full overflow-hidden rounded-md bg-muted flex items-center justify-center">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="h-10 w-10 text-muted-foreground/30" />
                    )}
                  </div>
                  <div className="flex w-full items-start justify-between gap-1 mt-2">
                    <p className="text-xs font-semibold leading-tight line-clamp-2 flex-1">
                      {p.name}
                    </p>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground mt-0.5" />
                  </div>
                  <div className="flex w-full items-end justify-between mt-1.5">
                    <span className="text-sm font-bold text-primary">
                      {formatCurrency(p.price)}
                    </span>
                    {p.stock > 0 && p.stock <= 5 && (
                      <span className="flex items-center gap-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {p.stock}
                      </span>
                    )}
                    {p.stock === 0 && (
                      <span className="text-[10px] text-destructive font-medium">{t("out")}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
