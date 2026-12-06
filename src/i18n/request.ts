import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

const SUPPORTED_LOCALES = ["en", "si", "ta", "fr", "es", "de", "ar", "zh", "hi", "pt", "ja", "ko", "id", "ru"] as const;
type Locale = (typeof SUPPORTED_LOCALES)[number];

function isValidLocale(value: string | undefined): value is Locale {
  return SUPPORTED_LOCALES.includes(value as Locale);
}

function deepMerge(
  base: Record<string, unknown>,
  override: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  for (const [key, val] of Object.entries(override)) {
    if (
      val &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      base[key] &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      result[key] = deepMerge(
        base[key] as Record<string, unknown>,
        val as Record<string, unknown>
      );
    } else {
      result[key] = val;
    }
  }
  return result;
}

async function loadMessages(locale: Locale) {
  const enMessages = (await import("../../messages/en.json")).default;
  if (locale === "en") return enMessages;
  const localeMessages = (await import(`../../messages/${locale}.json`)).default;
  return deepMerge(enMessages, localeMessages);
}

export default getRequestConfig(async () => {
  // Try cookie first (fast path — no DB needed on most requests)
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get("olgax_locale")?.value;
  if (cookieLocale && isValidLocale(cookieLocale)) {
    const messages = await loadMessages(cookieLocale);
    return { locale: cookieLocale, messages };
  }

  // Fallback: read from DB business settings
  let locale: Locale = "en";
  try {
    const settings = await prisma.businessSettings.findUnique({
      where: { id: "singleton" },
      select: { language: true },
    });
    const lang = settings?.language ?? "en";
    if (isValidLocale(lang)) locale = lang;
  } catch {
    // DB not available — use English
  }

  const messages = await loadMessages(locale);
  return { locale, messages };
});
