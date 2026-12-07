"use server";

import { cookies } from "next/headers";

const SUPPORTED_LOCALES = ["en", "fr", "ar"];

export async function setLocale(locale: string) {
  if (!SUPPORTED_LOCALES.includes(locale)) return;
  const cookieStore = await cookies();
  const isHttps = (process.env.BETTER_AUTH_URL ?? "").startsWith("https://");
  cookieStore.set("olgax_locale", locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: "lax",
    secure: isHttps,
  });
}
