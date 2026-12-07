import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { fuzzyRankProducts } from "@/lib/fuzzy";

// Explicit field allow-list — never expose cost, supplierId, or timestamps
// to this client-facing endpoint.
const PRODUCT_SELECT = {
  id: true,
  name: true,
  price: true,
  stock: true,
  sku: true,
  barcode: true,
  category: true,
  imageUrl: true,
} as const;

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 200;

function parseLimit(req: NextRequest): number {
  const raw = Number(req.nextUrl.searchParams.get("limit"));
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_LIMIT;
  return Math.min(raw, MAX_LIMIT);
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const take = parseLimit(req);

  if (!q.trim()) {
    const products = await prisma.product.findMany({
      where: { active: true },
      select: PRODUCT_SELECT,
      orderBy: { name: "asc" },
      take,
    });
    return NextResponse.json(
      products.map((p: typeof products[number]) => ({ ...p, price: parseFloat(p.price.toString()) }))
    );
  }

  // Fetch active catalog and rank with fuzzy matching so minor typos
  // (e.g. "cofe" -> "Coffee", "mufin" -> "Muffin") still match accurately.
  const allActive = await prisma.product.findMany({
    where: { active: true },
    select: PRODUCT_SELECT,
    orderBy: { name: "asc" },
    take: 500,
  });

  const ranked = fuzzyRankProducts(q, allActive).slice(0, take);

  return NextResponse.json(
    ranked.map((p: typeof ranked[number]) => ({ ...p, price: parseFloat(p.price.toString()) }))
  );
}
