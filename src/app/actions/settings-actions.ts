"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
  normalizeHexColor,
} from "@/lib/theme";

function parseIntOrDefault(val: unknown, fallback: number, min = 0): number {
  const n = typeof val === "string" && val.trim() !== "" ? Number(val) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.trunc(n));
}

function parseFloatOrDefault(val: unknown, fallback: number, min = 0): number {
  const n = typeof val === "string" && val.trim() !== "" ? Number(val) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

export async function updateSettings(formData: FormData) {
  const raw = Object.fromEntries(formData.entries());
  const taxRatePercent = Number(raw.taxRate ?? 0);
  if (!Number.isFinite(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) {
    throw new Error("Invalid tax rate");
  }

  const rawLanguage = (raw.language as string) || "en";
  const language = ["en", "fr", "ar"].includes(rawLanguage) ? rawLanguage : "en";

  const shared = {
    name: ((raw.name as string) || "").trim() || "My Store",
    logoUrl: ((raw.logoUrl as string) || "").trim() || null,
    primaryColor: normalizeHexColor(raw.primaryColor as string, DEFAULT_PRIMARY_COLOR),
    accentColor: normalizeHexColor(raw.accentColor as string, DEFAULT_ACCENT_COLOR),
    currency: ((raw.currency as string) || "").trim() || "$",
    currencyDecimals: Math.min(4, parseIntOrDefault(raw.currencyDecimals, 2, 0)),
    taxRate: taxRatePercent / 100,
    taxName: ((raw.taxName as string) || "").trim() || "Tax",
    receiptFooter: (raw.receiptFooter as string) ?? "",
    language,
    loyaltyEnabled: raw.loyaltyEnabled === "true",
    loyaltyEarnRate: parseFloatOrDefault(raw.loyaltyEarnRate, 1, 0),
    loyaltyRedeemValue: parseFloatOrDefault(raw.loyaltyRedeemValue, 100, 1),
    lowStockThreshold: parseIntOrDefault(raw.lowStockThreshold, 5, 0),
    // Wi-Fi LAN Access
    wifiAccessEnabled: raw.wifiAccessEnabled === "true",
    wifiNetworkUrl: ((raw.wifiNetworkUrl as string) || "").trim() || null,
    // Storage
    storageProvider: (raw.storageProvider as string) || "local",
    storageRegion: ((raw.storageRegion as string) || "").trim() || null,
    storageBucket: ((raw.storageBucket as string) || "").trim() || null,
    storageEndpoint: ((raw.storageEndpoint as string) || "").trim() || null,
    storageAccessKey: ((raw.storageAccessKey as string) || "").trim() || null,
    storagePublicUrl: ((raw.storagePublicUrl as string) || "").trim() || null,
  };

  // storageSecretKey is never sent back to the client, so only update it when
  // the user explicitly provides a new value (non-empty string).
  const newSecretKey = (raw.storageSecretKey as string) || "";
  const updatePayload = newSecretKey
    ? { ...shared, storageSecretKey: newSecretKey }
    : shared;

  await prisma.businessSettings.upsert({
    where: { id: "singleton" },
    create: { ...shared, storageSecretKey: newSecretKey || null },
    update: updatePayload,
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/pos");
  revalidatePath("/reports");
}
