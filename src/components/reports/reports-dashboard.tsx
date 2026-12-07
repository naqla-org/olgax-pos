"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useFormatCurrency } from "@/contexts/settings-context";
import { escapeCsvCell } from "@/lib/csv";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  Loader2,
  AlertTriangle,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingBag,
  Percent,
  Package,
  Users,
  RotateCcw,
  Clock,
  Layers,
  UserCheck,
  Filter,
} from "lucide-react";

type Range = "today" | "week" | "30d" | "month" | "lastMonth" | "year" | "custom";
type Tab = "overview" | "lowStock";
type TrendChartMode = "area" | "bar" | "line";

interface Summary {
  revenue: number;
  previousRevenue: number;
  revenueChangePct: number | null;
  grossProfit: number;
  previousGrossProfit: number;
  profitChangePct: number | null;
  grossMarginPct: number;
  transactions: number;
  previousTransactions: number;
  transactionsChangePct: number | null;
  avgTransaction: number;
  previousAvgTransaction: number;
  aovChangePct: number | null;
  itemsSold: number;
  avgBasketSize: number;
  discounts: number;
  tips: number;
  voidedCount: number;
  refundCount: number;
  refundTotal: number;
  tax: number;
  refundTax: number;
  customerVisits: number;
  repeatCustomerVisits: number;
  inventoryRetailValue: number;
  inventoryCostValue: number;
  totalActiveSkus: number;
  outOfStockCount: number;
  lowStockCount: number;
}

interface RevenueDay {
  date: string;
  revenue: number;
  profit: number;
  tax: number;
  transactions: number;
}

interface HourSlice {
  hour: string;
  hourNum: number;
  revenue: number;
  profit: number;
  transactions: number;
}

interface PieSlice {
  method: string;
  value: number;
  count: number;
}

interface CategorySlice {
  category: string;
  revenue: number;
  profit: number;
  qty: number;
}

interface CashierSlice {
  id: string;
  name: string;
  revenue: number;
  profit: number;
  transactions: number;
  avgTicket: number;
}

interface TopProduct {
  id: string | null;
  name: string;
  category: string;
  qty: number;
  revenue: number;
  profit: number;
  marginPct: number;
}

interface LowStockProduct {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  lowStockThreshold: number;
  category: string | null;
  price: number;
}

interface FilterOptions {
  categories: string[];
  cashiers: Array<{ id: string; name: string }>;
}

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function TrendBadge({ pct, label }: { pct: number | null; label: string }) {
  if (pct === null) return null;
  const positive = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
        positive
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
          : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
      }`}
      title={label}
    >
      {positive ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
      {positive ? `+${pct}%` : `${pct}%`}
    </span>
  );
}

export function ReportsDashboard() {
  const t = useTranslations("reports");
  const tp = useTranslations("products");
  const tpos = useTranslations("pos");
  const locale = useLocale();
  const formatCurrency = useFormatCurrency();

  const [range, setRange] = useState<Range>("today");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [cashierId, setCashierId] = useState("ALL");
  const [chartMode, setChartMode] = useState<TrendChartMode>("area");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("overview");
  const [excludeRefunds, setExcludeRefunds] = useState(false);

  const [isSingleDay, setIsSingleDay] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [revenueByDay, setRevenueByDay] = useState<RevenueDay[]>([]);
  const [byHour, setByHour] = useState<HourSlice[]>([]);
  const [pieData, setPieData] = useState<PieSlice[]>([]);
  const [byCategory, setByCategory] = useState<CategorySlice[]>([]);
  const [byCashier, setByCashier] = useState<CashierSlice[]>([]);
  const [topProducts, setTopProducts] = useState<TopProduct[]>([]);
  const [lowStock, setLowStock] = useState<LowStockProduct[]>([]);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    categories: [],
    cashiers: [],
  });

  const translatePayment = useCallback(
    (method: string) => {
      switch (method.toUpperCase()) {
        case "CASH":
          return tpos("cash");
        case "CARD":
          return tpos("card");
        case "OTHER":
          return tpos("other");
        default:
          return method;
      }
    },
    [tpos]
  );

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === "custom" && from && to) {
        params.set("from", from);
        params.set("to", to);
      }
      if (paymentMethod !== "ALL") params.set("paymentMethod", paymentMethod);
      if (category !== "ALL") params.set("category", category);
      if (cashierId !== "ALL") params.set("cashierId", cashierId);

      const res = await fetch(`/api/reports?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setIsSingleDay(Boolean(data.isSingleDay));
      setSummary(data.summary);
      setRevenueByDay(data.revenueByDay || []);
      setByHour(data.byHour || []);
      setPieData(data.pieData || []);
      setByCategory(data.byCategory || []);
      setByCashier(data.byCashier || []);
      setTopProducts(data.topProducts || []);
      setLowStock(data.lowStock || []);
      if (data.filters) setFilterOptions(data.filters);
    } finally {
      setLoading(false);
    }
  }, [range, from, to, paymentMethod, category, cashierId]);

  useEffect(() => {
    if (range === "custom" && (!from || !to)) return;
    fetchData();
  }, [fetchData, range, from, to]);

  function handlePrint() {
    setTimeout(() => window.print(), 100);
  }

  function resetAllFilters() {
    setRange("today");
    setFrom("");
    setTo("");
    setPaymentMethod("ALL");
    setCategory("ALL");
    setCashierId("ALL");
    setExcludeRefunds(false);
  }

  const hasActiveFilters =
    paymentMethod !== "ALL" || category !== "ALL" || cashierId !== "ALL" || excludeRefunds;

  const netRevenue = summary
    ? excludeRefunds
      ? Math.max(0, summary.revenue - (summary.refundTotal ?? 0))
      : summary.revenue
    : 0;
  const netTax = summary
    ? excludeRefunds
      ? Math.max(0, summary.tax - (summary.refundTax ?? 0))
      : summary.tax
    : 0;

  const rangeLabelText = (r: Range) => {
    switch (r) {
      case "today":
        return t("today");
      case "week":
        return t("this_week");
      case "30d":
        return t("last_30_days");
      case "month":
        return t("this_month");
      case "lastMonth":
        return t("last_month");
      case "year":
        return t("this_year");
      case "custom":
        return t("custom");
    }
  };

  function handleExportCSV() {
    if (!summary) return;
    const rangeLabel = range === "custom" ? `${from} to ${to}` : rangeLabelText(range);
    const rows: string[][] = [];

    rows.push(["Olgax POS — Report Export"]);
    rows.push(["Period", rangeLabel]);
    rows.push(["Generated", new Date().toLocaleString(locale)]);
    rows.push([]);

    rows.push(["SUMMARY"]);
    rows.push(["Metric", "Value"]);
    rows.push([excludeRefunds ? t("net_revenue") : t("revenue"), formatCurrency(netRevenue)]);
    rows.push([t("gross_profit"), formatCurrency(summary.grossProfit)]);
    rows.push([t("gross_margin"), `${summary.grossMarginPct}%`]);
    rows.push([excludeRefunds ? t("net_tax") : t("tax"), formatCurrency(netTax)]);
    rows.push([t("transactions"), String(summary.transactions)]);
    rows.push([t("avg_transaction"), formatCurrency(summary.avgTransaction)]);
    rows.push([t("items_sold"), String(summary.itemsSold)]);
    rows.push([t("discounts"), formatCurrency(summary.discounts)]);
    rows.push([t("tips"), formatCurrency(summary.tips)]);
    rows.push([t("refunds"), `${summary.refundCount} / ${formatCurrency(summary.refundTotal)}`]);
    rows.push([t("voided"), String(summary.voidedCount)]);
    rows.push([]);

    rows.push(["TOP SELLING PRODUCTS"]);
    rows.push([t("product"), t("category"), t("units_sold"), t("revenue"), t("profit"), t("margin")]);
    topProducts.forEach((p) =>
      rows.push([
        p.name,
        p.category,
        String(p.qty),
        formatCurrency(p.revenue),
        formatCurrency(p.profit),
        `${p.marginPct}%`,
      ])
    );
    rows.push([]);

    rows.push(["SALES BY CATEGORY"]);
    rows.push([tp("category"), t("units_sold"), t("revenue"), t("profit")]);
    byCategory.forEach((c) =>
      rows.push([c.category, String(c.qty), formatCurrency(c.revenue), formatCurrency(c.profit)])
    );
    rows.push([]);

    rows.push(["PAYMENT METHODS"]);
    rows.push([t("payment_methods"), t("transactions"), t("revenue")]);
    pieData.forEach((d) =>
      rows.push([translatePayment(d.method), String(d.count), formatCurrency(d.value)])
    );

    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `olgax-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Primary trend series: hourly when viewing a single day, daily otherwise
  const trendData = isSingleDay
    ? byHour
        .filter((h) => h.revenue > 0 || h.transactions > 0 || (h.hourNum >= 8 && h.hourNum <= 22))
        .map((h) => ({
          label: h.hour,
          revenue: h.revenue,
          profit: h.profit,
          transactions: h.transactions,
        }))
    : revenueByDay.map((d) => ({
        label: new Date(d.date + "T00:00:00").toLocaleDateString(locale, {
          month: "short",
          day: "2-digit",
        }),
        revenue: d.revenue,
        profit: d.profit,
        transactions: d.transactions,
      }));

  const pieTranslated = pieData.map((d) => ({
    ...d,
    label: translatePayment(d.method),
  }));

  const activeHours = byHour.filter((h) => h.transactions > 0 || (h.hourNum >= 7 && h.hourNum <= 22));

  return (
    <div className="space-y-6">
      {/* Print-only header */}
      <div className="mb-6 hidden print:block">
        <h1 className="text-2xl font-bold">Olgax POS — {t("title")}</h1>
        <p className="mt-1 text-sm text-gray-500">
          {range === "custom" ? `${from} – ${to}` : rangeLabelText(range)}
          {" · "}
          {t(excludeRefunds ? "net_revenue" : "revenue")}
          {" · "}
          {new Date().toLocaleDateString(locale)}
        </p>
        <hr className="mt-3 border-gray-300" />
      </div>

      {/* Top bar: tabs + actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-1 print:hidden">
        <div className="flex gap-1">
          {(["overview", "lowStock"] as Tab[]).map((tabId) => (
            <button
              key={tabId}
              onClick={() => setTab(tabId)}
              className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                tab === tabId
                  ? "border-primary text-primary"
                  : "text-muted-foreground hover:text-foreground border-transparent"
              }`}
            >
              {tabId === "overview" ? (
                t("overview")
              ) : (
                <span className="flex items-center gap-1.5">
                  {t("low_stock")}
                  {lowStock.length > 0 && (
                    <span className="bg-destructive text-destructive-foreground inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold">
                      {lowStock.length}
                    </span>
                  )}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pb-1">
          <button
            onClick={handleExportCSV}
            disabled={!summary}
            className="text-muted-foreground hover:bg-accent hover:text-accent-foreground flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {t("export_csv")}
          </button>
          <button
            onClick={handlePrint}
            className="text-muted-foreground hover:bg-accent hover:text-accent-foreground flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            {t("print")}
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="rounded-xl border bg-card p-3.5 space-y-3 shadow-xs print:hidden">
        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(["today", "week", "30d", "month", "lastMonth", "year", "custom"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                range === r
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {rangeLabelText(r)}
            </button>
          ))}

          {range === "custom" && (
            <div className="flex flex-wrap items-center gap-2 ms-1">
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="border-input bg-background focus:ring-ring h-8 rounded-md border px-2 text-xs focus:ring-2 focus:outline-none"
              />
              <span className="text-muted-foreground text-xs">{t("to")}</span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="border-input bg-background focus:ring-ring h-8 rounded-md border px-2 text-xs focus:ring-2 focus:outline-none"
              />
              <button
                onClick={fetchData}
                disabled={!from || !to}
                className="bg-primary text-primary-foreground h-8 rounded-md px-3 text-xs font-medium disabled:opacity-50"
              >
                {t("apply")}
              </button>
            </div>
          )}

          {loading && <Loader2 className="text-muted-foreground ms-auto h-4 w-4 animate-spin" />}
        </div>

        {/* Dimension Filters */}
        <div className="flex flex-wrap items-center gap-2.5 border-t pt-2.5">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
          </div>

          <select
            aria-label={t("payment_methods")}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="ALL">{t("all_payments")}</option>
            <option value="CASH">{tpos("cash")}</option>
            <option value="CARD">{tpos("card")}</option>
            <option value="OTHER">{tpos("other")}</option>
          </select>

          <select
            aria-label={tp("category")}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="ALL">{t("all_categories")}</option>
            {filterOptions.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label={t("cashier_performance")}
            value={cashierId}
            onChange={(e) => setCashierId(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="ALL">{t("all_cashiers")}</option>
            {filterOptions.cashiers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <label className="text-muted-foreground flex cursor-pointer items-center gap-1.5 text-xs select-none ms-auto">
            <input
              type="checkbox"
              checked={excludeRefunds}
              onChange={(e) => setExcludeRefunds(e.target.checked)}
              className="accent-primary"
            />
            {t("exclude_refunds")}
          </label>

          {hasActiveFilters && (
            <button
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              {t("clear_filters")}
            </button>
          )}
        </div>
      </div>

      {/* ===== LOW STOCK / INVENTORY HEALTH TAB ===== */}
      {tab === "lowStock" && (
        <div className="space-y-4">
          {summary && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-xs text-muted-foreground">{t("active_skus")}</p>
                <p className="text-2xl font-bold">{summary.totalActiveSkus}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-xs text-muted-foreground">{t("inventory_retail")}</p>
                <p className="text-2xl font-bold">{formatCurrency(summary.inventoryRetailValue)}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-xs text-muted-foreground">{t("inventory_cost")}</p>
                <p className="text-2xl font-bold">{formatCurrency(summary.inventoryCostValue)}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-xs text-muted-foreground">{t("low_stock")}</p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                  {summary.lowStockCount}
                </p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-xs text-muted-foreground">{t("out_of_stock_count")}</p>
                <p className="text-2xl font-bold text-destructive">{summary.outOfStockCount}</p>
              </div>
            </div>
          )}

          <div className="bg-card overflow-hidden overflow-x-auto rounded-xl border">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <AlertTriangle className="text-destructive h-4 w-4" />
              <h2 className="text-sm font-semibold">{t("low_stock_products")}</h2>
              <span className="text-muted-foreground text-xs">
                {t("items_below_threshold", { count: lowStock.length })}
              </span>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground text-xs font-medium uppercase">
                  <th className="px-4 py-3 text-start">{t("product")}</th>
                  <th className="px-4 py-3 text-start">{tp("sku")}</th>
                  <th className="px-4 py-3 text-start">{tp("category")}</th>
                  <th className="px-4 py-3 text-end">{tp("price")}</th>
                  <th className="px-4 py-3 text-end">{tp("stock")}</th>
                  <th className="px-4 py-3 text-end">{t("threshold")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {lowStock.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-muted-foreground px-4 py-8 text-center">
                      {t("all_stocked")}
                    </td>
                  </tr>
                ) : (
                  lowStock.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-medium">
                        <Link href={`/products/${p.id}`} className="text-primary hover:underline">
                          {p.name}
                        </Link>
                      </td>
                      <td className="text-muted-foreground px-4 py-3">{p.sku ?? "—"}</td>
                      <td className="text-muted-foreground px-4 py-3">{p.category ?? "—"}</td>
                      <td className="px-4 py-3 text-end">{formatCurrency(p.price)}</td>
                      <td
                        className={`px-4 py-3 text-end font-semibold ${
                          p.stock === 0 ? "text-destructive" : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {p.stock}
                      </td>
                      <td className="text-muted-foreground px-4 py-3 text-end">
                        {p.lowStockThreshold}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===== OVERVIEW TAB ===== */}
      {tab === "overview" && summary && (
        <>
          {/* Hero KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Revenue */}
            <div className="rounded-xl border bg-card p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  {excludeRefunds ? t("net_revenue") : t("revenue")}
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <DollarSign className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight">{formatCurrency(netRevenue)}</p>
                <TrendBadge pct={summary.revenueChangePct} label={t("vs_prev")} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("tax")}: {formatCurrency(netTax)} · {t("discounts")}: {formatCurrency(summary.discounts)}
              </p>
            </div>

            {/* Gross Profit & Margin */}
            <div className="rounded-xl border bg-card p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{t("gross_profit")}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Percent className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight">{formatCurrency(summary.grossProfit)}</p>
                <TrendBadge pct={summary.profitChangePct} label={t("vs_prev")} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("gross_margin")}: <span className="font-semibold text-foreground">{summary.grossMarginPct}%</span>
              </p>
            </div>

            {/* Transactions & Avg Ticket */}
            <div className="rounded-xl border bg-card p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{t("transactions")}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight">{summary.transactions}</p>
                <TrendBadge pct={summary.transactionsChangePct} label={t("vs_prev")} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("avg_transaction")}: <span className="font-semibold text-foreground">{formatCurrency(summary.avgTransaction)}</span>
              </p>
            </div>

            {/* Items Sold & Inventory Snapshot */}
            <div className="rounded-xl border bg-card p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{t("items_sold")}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight">{summary.itemsSold}</p>
                <span className="text-xs font-medium text-muted-foreground">
                  {t("avg_basket")}: {summary.avgBasketSize}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("inventory_retail")}: <span className="font-semibold text-foreground">{formatCurrency(summary.inventoryRetailValue)}</span>
              </p>
            </div>
          </div>

          {/* Secondary KPI Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: excludeRefunds ? t("net_tax") : t("tax"), value: formatCurrency(netTax) },
              { label: t("discounts"), value: formatCurrency(summary.discounts) },
              { label: t("tips"), value: formatCurrency(summary.tips) },
              { label: t("refunds"), value: `${summary.refundCount} / ${formatCurrency(summary.refundTotal)}` },
              { label: t("voided"), value: String(summary.voidedCount) },
              { label: t("customer_visits"), value: String(summary.customerVisits) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border bg-card/60 px-3.5 py-2.5">
                <p className="text-[11px] text-muted-foreground truncate">{item.label}</p>
                <p className="text-base font-semibold mt-0.5">{item.value}</p>
              </div>
            ))}
          </div>

          {/* Row 1: Revenue & Profit Trend (Switchable Area / Bar / Line) + Payment Donut */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="bg-card rounded-xl border p-4 lg:col-span-2 shadow-xs">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">{t("revenue_and_profit_trend")}</h2>
                </div>
                <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 print:hidden">
                  {(["area", "bar", "line"] as TrendChartMode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setChartMode(mode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        chartMode === mode
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t(`chart_${mode}`)}
                    </button>
                  ))}
                </div>
              </div>

              {trendData.length === 0 ? (
                <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">
                  {t("no_data")}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={260} minWidth={260}>
                  {chartMode === "area" ? (
                    <AreaChart data={trendData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                      <defs>
                        <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--chart-3)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--chart-3)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCurrency(v)} width={60} />
                      <Tooltip
                        formatter={(v: number | undefined, name: string | undefined) => [
                          formatCurrency(v ?? 0),
                          name === "profit" ? t("profit") : t("revenue"),
                        ]}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <Legend
                        formatter={(val) => (val === "profit" ? t("profit") : t("revenue"))}
                        wrapperStyle={{ fontSize: 12 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="var(--chart-2)"
                        strokeWidth={2}
                        fill="url(#revGrad)"
                        isAnimationActive={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="profit"
                        stroke="var(--chart-3)"
                        strokeWidth={2}
                        fill="url(#profGrad)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  ) : chartMode === "bar" ? (
                    <BarChart data={trendData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCurrency(v)} width={60} />
                      <Tooltip
                        formatter={(v: number | undefined, name: string | undefined) => [
                          formatCurrency(v ?? 0),
                          name === "profit" ? t("profit") : t("revenue"),
                        ]}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <Legend
                        formatter={(val) => (val === "profit" ? t("profit") : t("revenue"))}
                        wrapperStyle={{ fontSize: 12 }}
                      />
                      <Bar dataKey="revenue" fill="var(--chart-2)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="profit" fill="var(--chart-3)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  ) : (
                    <LineChart data={trendData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCurrency(v)} width={60} />
                      <Tooltip
                        formatter={(v: number | undefined, name: string | undefined) => [
                          formatCurrency(v ?? 0),
                          name === "profit" ? t("profit") : t("revenue"),
                        ]}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <Legend
                        formatter={(val) => (val === "profit" ? t("profit") : t("revenue"))}
                        wrapperStyle={{ fontSize: 12 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        stroke="var(--chart-2)"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="profit"
                        stroke="var(--chart-3)"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              )}
            </div>

            {/* Payment Methods Donut */}
            <div className="bg-card rounded-xl border p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">{t("payment_methods")}</h2>
              </div>
              {pieTranslated.length === 0 ? (
                <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">
                  {t("no_data")}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={260} minWidth={200}>
                  <PieChart>
                    <Pie
                      data={pieTranslated}
                      dataKey="value"
                      nameKey="label"
                      cx="50%"
                      cy="45%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                      label={({ payload, percent }) =>
                        `${payload?.label ?? ""} ${((percent ?? 0) * 100).toFixed(0)}%`
                      }
                      labelLine={false}
                      isAnimationActive={false}
                    >
                      {pieTranslated.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend iconSize={10} wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip
                      formatter={(v: number | undefined, name: string | undefined) => [
                        formatCurrency(v ?? 0),
                        name ?? "",
                      ]}
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Row 2: Peak Sales Hours Bar Chart + Category Performance Horizontal Bar Chart */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Peak Sales Hours */}
            <div className="bg-card rounded-xl border p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">{t("peak_sales_hours")}</h2>
              </div>
              {summary.transactions === 0 ? (
                <div className="text-muted-foreground flex h-56 items-center justify-center text-sm">
                  {t("no_data")}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={230} minWidth={240}>
                  <BarChart data={activeHours} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                    <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatCurrency(v)} width={56} />
                    <Tooltip
                      formatter={(v: number | undefined, name: string | undefined) => [
                        name === "transactions" ? String(v ?? 0) : formatCurrency(v ?? 0),
                        name === "transactions" ? t("transactions") : t("revenue"),
                      ]}
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    />
                    <Bar dataKey="revenue" fill="var(--chart-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Category Performance (Horizontal Bar) */}
            <div className="bg-card rounded-xl border p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Layers className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">{t("category_performance")}</h2>
              </div>
              {byCategory.length === 0 ? (
                <div className="text-muted-foreground flex h-56 items-center justify-center text-sm">
                  {t("no_data")}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={230} minWidth={240}>
                  <BarChart
                    data={byCategory}
                    layout="vertical"
                    margin={{ top: 4, right: 16, bottom: 4, left: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                    <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => formatCurrency(v)} />
                    <YAxis type="category" dataKey="category" tick={{ fontSize: 11 }} width={90} />
                    <Tooltip
                      formatter={(v: number | undefined, name: string | undefined) => [
                        formatCurrency(v ?? 0),
                        name === "profit" ? t("profit") : t("revenue"),
                      ]}
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    />
                    <Legend
                      formatter={(val) => (val === "profit" ? t("profit") : t("revenue"))}
                      wrapperStyle={{ fontSize: 11 }}
                    />
                    <Bar dataKey="revenue" fill="var(--chart-2)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                    <Bar dataKey="profit" fill="var(--chart-3)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Row 3: Staff / Cashier Performance + Top Products Chart */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Staff / Cashier Performance */}
            <div className="bg-card rounded-xl border p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">{t("cashier_performance")}</h2>
              </div>
              {byCashier.length === 0 ? (
                <div className="text-muted-foreground flex h-52 items-center justify-center text-sm">
                  {t("no_data")}
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={200} minWidth={240}>
                    <BarChart data={byCashier} margin={{ top: 6, right: 8, bottom: 4, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatCurrency(v)} width={56} />
                      <Tooltip
                        formatter={(v: number | undefined, name: string | undefined) => [
                          formatCurrency(v ?? 0),
                          name === "profit" ? t("profit") : t("revenue"),
                        ]}
                        contentStyle={{ fontSize: 12, borderRadius: 8 }}
                      />
                      <Bar dataKey="revenue" fill="var(--chart-4)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="profit" fill="var(--chart-3)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                  <div className="overflow-x-auto border-t pt-2">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-muted-foreground">
                          <th className="py-1.5 text-start font-medium">{t("cashier_performance")}</th>
                          <th className="py-1.5 text-end font-medium">{t("transactions")}</th>
                          <th className="py-1.5 text-end font-medium">{t("avg_ticket")}</th>
                          <th className="py-1.5 text-end font-medium">{t("revenue")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {byCashier.map((c) => (
                          <tr key={c.id}>
                            <td className="py-1.5 font-medium">{c.name}</td>
                            <td className="py-1.5 text-end">{c.transactions}</td>
                            <td className="py-1.5 text-end">{formatCurrency(c.avgTicket)}</td>
                            <td className="py-1.5 text-end font-semibold">{formatCurrency(c.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Top Products Bar Chart */}
            <div className="bg-card rounded-xl border p-4 shadow-xs">
              <div className="mb-3 flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">{t("top_products_chart")}</h2>
              </div>
              {topProducts.length === 0 ? (
                <div className="text-muted-foreground flex h-64 items-center justify-center text-sm">
                  {t("no_sales_data")}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={260} minWidth={240}>
                  <BarChart
                    data={topProducts.slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, bottom: 4, left: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.5} />
                    <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => formatCurrency(v)} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={100} />
                    <Tooltip
                      formatter={(v: number | undefined, name: string | undefined) => [
                        formatCurrency(v ?? 0),
                        name === "profit" ? t("profit") : t("revenue"),
                      ]}
                      contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    />
                    <Bar dataKey="revenue" fill="var(--chart-5)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                    <Bar dataKey="profit" fill="var(--chart-3)" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Top Products Detailed Table */}
          <div className="bg-card overflow-hidden overflow-x-auto rounded-xl border shadow-xs">
            <div className="border-b px-4 py-3">
              <h2 className="text-sm font-semibold">{t("top_selling_products")}</h2>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-muted/50 border-b">
                <tr className="text-muted-foreground text-xs font-medium uppercase">
                  <th className="px-4 py-3 text-start">{t("product")}</th>
                  <th className="px-4 py-3 text-start">{tp("category")}</th>
                  <th className="px-4 py-3 text-end">{t("units_sold")}</th>
                  <th className="px-4 py-3 text-end">{t("revenue")}</th>
                  <th className="px-4 py-3 text-end">{t("profit")}</th>
                  <th className="px-4 py-3 text-end">{t("margin")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-muted-foreground px-4 py-8 text-center">
                      {t("no_sales_data")}
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p, i) => (
                    <tr key={`${p.name}-${i}`} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-medium">
                        {p.id ? (
                          <Link href={`/products/${p.id}`} className="text-primary hover:underline">
                            {p.name}
                          </Link>
                        ) : (
                          p.name
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.category}</td>
                      <td className="px-4 py-3 text-end">{p.qty}</td>
                      <td className="px-4 py-3 text-end font-medium">{formatCurrency(p.revenue)}</td>
                      <td className="px-4 py-3 text-end text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(p.profit)}
                      </td>
                      <td className="px-4 py-3 text-end text-muted-foreground">{p.marginPct}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
