import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

function resolveDateRange(range: string, fromParam: string | null, toParam: string | null) {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);
  end.setHours(23, 59, 59, 999);

  switch (range) {
    case "week": {
      start = new Date(now);
      start.setDate(now.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      break;
    }
    case "30d": {
      start = new Date(now);
      start.setDate(now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      break;
    }
    case "month": {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      start.setHours(0, 0, 0, 0);
      break;
    }
    case "lastMonth": {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start.setHours(0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0);
      end.setHours(23, 59, 59, 999);
      break;
    }
    case "year": {
      start = new Date(now.getFullYear(), 0, 1);
      start.setHours(0, 0, 0, 0);
      break;
    }
    case "custom": {
      start = fromParam ? new Date(fromParam) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      const customEnd = toParam ? new Date(toParam) : new Date();
      customEnd.setHours(23, 59, 59, 999);
      end = customEnd;
      break;
    }
    default: {
      start = new Date(now);
      start.setHours(0, 0, 0, 0);
    }
  }

  const durationMs = Math.max(86_400_000, end.getTime() - start.getTime() + 1);
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs + 1);
  return { start, end, prevStart, prevEnd };
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0 && current <= 0) return 0;
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = req.nextUrl;
  const range = searchParams.get("range") ?? "today";
  const paymentFilter = (searchParams.get("paymentMethod") ?? "ALL").toUpperCase();
  const categoryFilter = searchParams.get("category") ?? "ALL";
  const cashierFilter = searchParams.get("cashierId") ?? "ALL";

  const { start, end, prevStart, prevEnd } = resolveDateRange(
    range,
    searchParams.get("from"),
    searchParams.get("to")
  );

  const saleWhereBase = {
    status: "COMPLETED" as const,
    ...(cashierFilter !== "ALL" ? { userId: cashierFilter } : {}),
  };

  const [sales, prevSales, voidedCount, refundSummary, allProducts, allUsers] = await Promise.all([
    prisma.sale.findMany({
      where: { ...saleWhereBase, createdAt: { gte: start, lte: end } },
      select: {
        id: true,
        userId: true,
        user: { select: { id: true, name: true } },
        total: true,
        subtotal: true,
        taxAmount: true,
        discountAmount: true,
        tipAmount: true,
        paymentMethod: true,
        paymentLines: true,
        createdAt: true,
        items: {
          select: {
            productId: true,
            name: true,
            price: true,
            quantity: true,
            total: true,
            product: { select: { cost: true, category: true } },
          },
        },
        customer: { select: { id: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.sale.findMany({
      where: { ...saleWhereBase, createdAt: { gte: prevStart, lte: prevEnd } },
      select: {
        id: true,
        total: true,
        paymentMethod: true,
        paymentLines: true,
        items: {
          select: {
            quantity: true,
            total: true,
            product: { select: { cost: true, category: true } },
          },
        },
      },
    }),
    prisma.sale.count({
      where: {
        createdAt: { gte: start, lte: end },
        status: "VOIDED",
        ...(cashierFilter !== "ALL" ? { userId: cashierFilter } : {}),
      },
    }),
    prisma.refund.aggregate({
      where: {
        createdAt: { gte: start, lte: end },
        ...(cashierFilter !== "ALL" ? { userId: cashierFilter } : {}),
      },
      _count: { id: true },
      _sum: { amount: true, taxAmount: true },
    }),
    prisma.product.findMany({
      where: { active: true },
      select: {
        id: true,
        name: true,
        stock: true,
        lowStockThreshold: true,
        sku: true,
        category: true,
        price: true,
        cost: true,
      },
      orderBy: { stock: "asc" },
      take: 500,
    }),
    prisma.user.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  // Inventory metrics
  let inventoryRetailValue = 0;
  let inventoryCostValue = 0;
  let outOfStockCount = 0;
  const categorySet = new Set<string>();
  const lowStock: Array<{
    id: string;
    name: string;
    sku: string | null;
    category: string | null;
    stock: number;
    lowStockThreshold: number;
    price: number;
  }> = [];

  for (const p of allProducts) {
    if (p.category) categorySet.add(p.category);
    const unitPrice = parseFloat(p.price.toString());
    const unitCost = p.cost ? parseFloat(p.cost.toString()) : 0;
    inventoryRetailValue += unitPrice * p.stock;
    inventoryCostValue += unitCost * p.stock;
    if (p.stock === 0) outOfStockCount++;
    if (p.stock <= p.lowStockThreshold) {
      lowStock.push({
        id: p.id,
        name: p.name,
        sku: p.sku,
        category: p.category,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold,
        price: unitPrice,
      });
    }
  }

  // Filter helper for payment method + category
  const matchesPayment = (
    method: string,
    lines: Array<{ method: string; amount: number }> | null
  ): boolean => {
    if (paymentFilter === "ALL") return true;
    if (lines && lines.length > 0) {
      return lines.some((l) => l.method.toUpperCase() === paymentFilter);
    }
    return method.toUpperCase() === paymentFilter;
  };

  const byDay: Record<string, { revenue: number; profit: number; tax: number; transactions: number }> = {};
  const byHourMap: Record<number, { revenue: number; profit: number; transactions: number }> = {};
  for (let h = 0; h < 24; h++) byHourMap[h] = { revenue: 0, profit: 0, transactions: 0 };

  const paymentBreakdown: Record<string, { value: number; count: number }> = {
    CASH: { value: 0, count: 0 },
    CARD: { value: 0, count: 0 },
    OTHER: { value: 0, count: 0 },
  };
  const categoryStats: Record<string, { revenue: number; profit: number; qty: number }> = {};
  const cashierStats: Record<string, { id: string; name: string; revenue: number; profit: number; transactions: number }> = {};
  const productStats: Record<
    string,
    { id: string | null; name: string; category: string; qty: number; revenue: number; profit: number }
  > = {};

  const customerVisitCounts: Record<string, number> = {};
  let totalRevenue = 0;
  let totalTax = 0;
  let totalDiscounts = 0;
  let totalTips = 0;
  let totalGrossProfit = 0;
  let totalItemsSold = 0;
  let matchedTransactions = 0;

  for (const sale of sales) {
    const lines = sale.paymentLines as Array<{ method: string; amount: number }> | null;
    if (!matchesPayment(sale.paymentMethod, lines)) continue;

    // Filter items by category if categoryFilter !== "ALL"
    const matchingItems =
      categoryFilter === "ALL"
        ? sale.items
        : sale.items.filter((i) => (i.product?.category ?? "Uncategorized") === categoryFilter);

    if (categoryFilter !== "ALL" && matchingItems.length === 0) continue;

    matchedTransactions++;
    const saleSubtotal = parseFloat(sale.subtotal.toString());
    const saleTotal = parseFloat(sale.total.toString());
    const saleTax = parseFloat(sale.taxAmount.toString());
    const saleDiscount = parseFloat(sale.discountAmount.toString());
    const saleTip = parseFloat((sale.tipAmount ?? 0).toString());

    const itemsRevenueSum = matchingItems.reduce((s, i) => s + parseFloat(i.total.toString()), 0);
    const ratio =
      categoryFilter === "ALL"
        ? 1
        : saleSubtotal > 0
          ? Math.min(1, itemsRevenueSum / saleSubtotal)
          : 0;

    // Payment-line filter share
    let paymentShare = 1;
    if (paymentFilter !== "ALL" && lines && lines.length > 0 && saleTotal > 0) {
      const matchedAmt = lines
        .filter((l) => l.method.toUpperCase() === paymentFilter)
        .reduce((s, l) => s + l.amount, 0);
      paymentShare = Math.min(1, matchedAmt / saleTotal);
    }

    const rev = (categoryFilter === "ALL" ? saleTotal : itemsRevenueSum) * paymentShare;
    const tax = saleTax * ratio * paymentShare;
    const discount = saleDiscount * ratio * paymentShare;
    const tip = saleTip * ratio * paymentShare;

    let saleProfit = 0;
    let saleQty = 0;
    for (const item of matchingItems) {
      const itemRev = parseFloat(item.total.toString()) * paymentShare;
      const unitCost = item.product?.cost ? parseFloat(item.product.cost.toString()) : 0;
      const itemProfit = itemRev - unitCost * item.quantity * paymentShare;
      saleProfit += itemProfit;
      saleQty += item.quantity;

      const catName = item.product?.category || "Uncategorized";
      if (!categoryStats[catName]) categoryStats[catName] = { revenue: 0, profit: 0, qty: 0 };
      categoryStats[catName].revenue += itemRev;
      categoryStats[catName].profit += itemProfit;
      categoryStats[catName].qty += item.quantity;

      const pKey = `${item.productId ?? "none"}::${item.name}`;
      if (!productStats[pKey]) {
        productStats[pKey] = {
          id: item.productId,
          name: item.name,
          category: catName,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
      }
      productStats[pKey].qty += item.quantity;
      productStats[pKey].revenue += itemRev;
      productStats[pKey].profit += itemProfit;
    }

    totalRevenue += rev;
    totalTax += tax;
    totalDiscounts += discount;
    totalTips += tip;
    totalGrossProfit += saleProfit;
    totalItemsSold += saleQty;

    if (sale.customer?.id) {
      customerVisitCounts[sale.customer.id] = (customerVisitCounts[sale.customer.id] ?? 0) + 1;
    }

    const dayKey = sale.createdAt.toISOString().slice(0, 10);
    if (!byDay[dayKey]) byDay[dayKey] = { revenue: 0, profit: 0, tax: 0, transactions: 0 };
    byDay[dayKey].revenue += rev;
    byDay[dayKey].profit += saleProfit;
    byDay[dayKey].tax += tax;
    byDay[dayKey].transactions += 1;

    const hour = sale.createdAt.getHours();
    byHourMap[hour].revenue += rev;
    byHourMap[hour].profit += saleProfit;
    byHourMap[hour].transactions += 1;

    const cashierName = sale.user?.name || "Unknown";
    if (!cashierStats[sale.userId]) {
      cashierStats[sale.userId] = {
        id: sale.userId,
        name: cashierName,
        revenue: 0,
        profit: 0,
        transactions: 0,
      };
    }
    cashierStats[sale.userId].revenue += rev;
    cashierStats[sale.userId].profit += saleProfit;
    cashierStats[sale.userId].transactions += 1;

    if (lines && lines.length > 0) {
      for (const line of lines) {
        const m = line.method.toUpperCase();
        if (paymentFilter !== "ALL" && m !== paymentFilter) continue;
        if (!paymentBreakdown[m]) paymentBreakdown[m] = { value: 0, count: 0 };
        paymentBreakdown[m].value += line.amount * ratio;
        paymentBreakdown[m].count += 1;
      }
    } else {
      const m = sale.paymentMethod.toUpperCase();
      if (!paymentBreakdown[m]) paymentBreakdown[m] = { value: 0, count: 0 };
      paymentBreakdown[m].value += rev;
      paymentBreakdown[m].count += 1;
    }
  }

  // Previous period summary for growth comparison
  let prevRevenue = 0;
  let prevProfit = 0;
  let prevTransactions = 0;
  for (const ps of prevSales) {
    const lines = ps.paymentLines as Array<{ method: string; amount: number }> | null;
    if (!matchesPayment(ps.paymentMethod, lines)) continue;
    const matchingItems =
      categoryFilter === "ALL"
        ? ps.items
        : ps.items.filter((i) => (i.product?.category ?? "Uncategorized") === categoryFilter);
    if (categoryFilter !== "ALL" && matchingItems.length === 0) continue;

    prevTransactions++;
    const psTotal = parseFloat(ps.total.toString());
    const itemsRev = matchingItems.reduce((s, i) => s + parseFloat(i.total.toString()), 0);
    prevRevenue += categoryFilter === "ALL" ? psTotal : itemsRev;
    for (const item of matchingItems) {
      const itemRev = parseFloat(item.total.toString());
      const unitCost = item.product?.cost ? parseFloat(item.product.cost.toString()) : 0;
      prevProfit += itemRev - unitCost * item.quantity;
    }
  }

  const avgTransaction = matchedTransactions > 0 ? totalRevenue / matchedTransactions : 0;
  const prevAvgTransaction = prevTransactions > 0 ? prevRevenue / prevTransactions : 0;
  const grossMarginPct = totalRevenue > 0 ? Math.round((totalGrossProfit / totalRevenue) * 1000) / 10 : 0;
  const avgBasketSize = matchedTransactions > 0 ? Math.round((totalItemsSold / matchedTransactions) * 10) / 10 : 0;
  const uniqueCustomerCount = Object.keys(customerVisitCounts).length;
  const repeatCustomerVisits = Object.values(customerVisitCounts).filter((c) => c > 1).length;

  const isSingleDay = range === "today" || start.toISOString().slice(0, 10) === end.toISOString().slice(0, 10);

  const revenueByDay = Object.entries(byDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      revenue: Math.round(data.revenue * 100) / 100,
      profit: Math.round(data.profit * 100) / 100,
      tax: Math.round(data.tax * 100) / 100,
      transactions: data.transactions,
    }));

  const byHour = Object.entries(byHourMap).map(([h, data]) => ({
    hour: `${String(h).padStart(2, "0")}:00`,
    hourNum: Number(h),
    revenue: Math.round(data.revenue * 100) / 100,
    profit: Math.round(data.profit * 100) / 100,
    transactions: data.transactions,
  }));

  const pieData = Object.entries(paymentBreakdown)
    .filter(([, v]) => v.value > 0)
    .map(([method, data]) => ({
      method,
      value: Math.round(data.value * 100) / 100,
      count: data.count,
    }));

  const byCategory = Object.entries(categoryStats)
    .map(([category, data]) => ({
      category,
      revenue: Math.round(data.revenue * 100) / 100,
      profit: Math.round(data.profit * 100) / 100,
      qty: data.qty,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  const byCashier = Object.values(cashierStats)
    .map((c) => ({
      ...c,
      revenue: Math.round(c.revenue * 100) / 100,
      profit: Math.round(c.profit * 100) / 100,
      avgTicket: c.transactions > 0 ? Math.round((c.revenue / c.transactions) * 100) / 100 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const topProducts = Object.values(productStats)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10)
    .map((p) => ({
      ...p,
      revenue: Math.round(p.revenue * 100) / 100,
      profit: Math.round(p.profit * 100) / 100,
      marginPct: p.revenue > 0 ? Math.round((p.profit / p.revenue) * 1000) / 10 : 0,
    }));

  return NextResponse.json({
    isSingleDay,
    summary: {
      revenue: Math.round(totalRevenue * 100) / 100,
      previousRevenue: Math.round(prevRevenue * 100) / 100,
      revenueChangePct: pctChange(totalRevenue, prevRevenue),
      grossProfit: Math.round(totalGrossProfit * 100) / 100,
      previousGrossProfit: Math.round(prevProfit * 100) / 100,
      profitChangePct: pctChange(totalGrossProfit, prevProfit),
      grossMarginPct,
      transactions: matchedTransactions,
      previousTransactions: prevTransactions,
      transactionsChangePct: pctChange(matchedTransactions, prevTransactions),
      avgTransaction: Math.round(avgTransaction * 100) / 100,
      previousAvgTransaction: Math.round(prevAvgTransaction * 100) / 100,
      aovChangePct: pctChange(avgTransaction, prevAvgTransaction),
      itemsSold: totalItemsSold,
      avgBasketSize,
      discounts: Math.round(totalDiscounts * 100) / 100,
      tips: Math.round(totalTips * 100) / 100,
      voidedCount,
      refundCount: refundSummary._count.id,
      refundTotal: parseFloat((refundSummary._sum.amount ?? 0).toString()),
      tax: Math.round(totalTax * 100) / 100,
      refundTax: parseFloat((refundSummary._sum.taxAmount ?? 0).toString()),
      customerVisits: uniqueCustomerCount,
      repeatCustomerVisits,
      inventoryRetailValue: Math.round(inventoryRetailValue * 100) / 100,
      inventoryCostValue: Math.round(inventoryCostValue * 100) / 100,
      totalActiveSkus: allProducts.length,
      outOfStockCount,
      lowStockCount: lowStock.length,
    },
    revenueByDay,
    byHour,
    pieData,
    byCategory,
    byCashier,
    topProducts,
    lowStock,
    filters: {
      categories: Array.from(categorySet).sort(),
      cashiers: allUsers,
    },
  });
}
