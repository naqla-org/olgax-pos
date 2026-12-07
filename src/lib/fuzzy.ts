/**
 * Fuzzy string matching utilities for POS product search.
 * Handles exact/prefix/substring matches, out-of-order subsequence matches,
 * and typo-tolerant Damerau-Levenshtein distance for product names.
 */

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return dp[m][n];
}

function maxAllowedEdits(len: number): number {
  if (len <= 2) return 0;
  if (len <= 5) return 1;
  if (len <= 9) return 2;
  return 3;
}

function subsequenceScore(query: string, target: string): number {
  let qi = 0;
  let gaps = 0;
  let lastMatch = -1;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) {
      if (lastMatch !== -1) gaps += ti - lastMatch - 1;
      lastMatch = ti;
      qi++;
    }
  }
  if (qi < query.length) return 0;
  if (query.length >= 2 && gaps > target.length) return 0;
  return Math.max(100, 400 - gaps * 12);
}

/** Exact / prefix / substring score for identifiers like SKU and barcode. */
function exactOrSubstringScore(rawQuery: string, rawTarget: string | null | undefined): number {
  if (!rawTarget) return 0;
  const query = rawQuery.trim().toLowerCase();
  const target = rawTarget.trim().toLowerCase();
  if (!query || !target) return 0;
  if (target === query) return 1200;
  if (target.startsWith(query)) return 950;
  const idx = target.indexOf(query);
  if (idx !== -1) return Math.max(700, 850 - idx * 4);
  return 0;
}

/** Returns a relevance score (> 0 if matched, 0 if no fuzzy match). */
export function fuzzyScoreText(rawQuery: string, rawTarget: string | null | undefined): number {
  if (!rawTarget) return 0;
  const query = rawQuery.trim().toLowerCase();
  const target = rawTarget.trim().toLowerCase();
  if (!query || !target) return 0;

  if (target === query) return 1000;
  if (target.startsWith(query)) return 900;

  const subIdx = target.indexOf(query);
  if (subIdx !== -1) return Math.max(650, 820 - subIdx * 4);

  const queryTokens = query.split(/\s+/).filter(Boolean);
  const targetTokens = target.split(/[\s\-_/]+/).filter(Boolean);

  if (queryTokens.length > 1) {
    let tokenScoreSum = 0;
    for (const qt of queryTokens) {
      let bestToken = 0;
      for (const tt of targetTokens) {
        bestToken = Math.max(bestToken, fuzzyScoreText(qt, tt));
      }
      if (bestToken === 0) {
        tokenScoreSum = 0;
        break;
      }
      tokenScoreSum += bestToken;
    }
    if (tokenScoreSum > 0) return Math.round(tokenScoreSum / queryTokens.length);
  }

  // Fuzzy edit-distance match against individual words and full target
  let bestEditScore = 0;
  const candidates = targetTokens.length > 1 ? [target, ...targetTokens] : [target];
  for (const cand of candidates) {
    const allowed = maxAllowedEdits(Math.max(query.length, cand.length));
    if (allowed === 0) continue;
    const dist = damerauLevenshtein(query, cand);
    if (dist <= allowed) {
      const sameFirst = cand[0] === query[0] ? 40 : 0;
      const score = 550 + sameFirst - dist * 110 - Math.abs(cand.length - query.length) * 5;
      if (score > bestEditScore) bestEditScore = score;
    }
    if (query.length >= 3 && cand.length > query.length) {
      const prefix = cand.slice(0, query.length + 1);
      const prefixDist = damerauLevenshtein(query, prefix);
      if (prefixDist <= maxAllowedEdits(query.length)) {
        const sameFirst = cand[0] === query[0] ? 40 : 0;
        const score = 500 + sameFirst - prefixDist * 110;
        if (score > bestEditScore) bestEditScore = score;
      }
    }
  }
  if (bestEditScore > 0) return bestEditScore;

  if (query.length >= 2) {
    return subsequenceScore(query, target);
  }

  return 0;
}

export interface FuzzyProductLike {
  name: string;
  sku?: string | null;
  barcode?: string | null;
  category?: string | null;
}

export function fuzzyRankProducts<T extends FuzzyProductLike>(query: string, products: T[]): T[] {
  const q = query.trim();
  if (!q) return products;

  const scored: { item: T; score: number }[] = [];
  for (const item of products) {
    const barcodeScore = exactOrSubstringScore(q, item.barcode);
    const skuScore = exactOrSubstringScore(q, item.sku) * 0.95;
    const nameScore = fuzzyScoreText(q, item.name);
    const catScore = fuzzyScoreText(q, item.category) * 0.55;
    const best = Math.max(barcodeScore, skuScore, nameScore, catScore);
    if (best > 0) {
      scored.push({ item, score: best });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.map((s) => s.item);
}
