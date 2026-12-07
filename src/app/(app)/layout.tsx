import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/layout/app-shell";
import { SettingsProvider, DEFAULT_BUSINESS_SETTINGS } from "@/contexts/settings-context";
import { isLoopbackHost } from "@/lib/network";
import { getTranslations } from "next-intl/server";
import {
  buildBrandingStylesheet,
  computeThemeTokens,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_PRIMARY_COLOR,
} from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  noStore();
  const reqHeaders = await headers();
  const host = reqHeaders.get("host");
  const session = await auth.api.getSession({ headers: reqHeaders });

  const settings = await prisma.businessSettings
    .findUnique({ where: { id: "singleton" } })
    .catch(() => null);

  if (!isLoopbackHost(host) && !settings?.wifiAccessEnabled) {
    const t = await getTranslations("settings");
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
        <div className="max-w-md rounded-2xl border bg-white p-8 shadow-sm space-y-3">
          <h1 className="text-xl font-bold text-slate-900">{t("wifi_access_blocked_title")}</h1>
          <p className="text-sm text-slate-600">{t("wifi_access_blocked_desc")}</p>
        </div>
      </div>
    );
  }

  if (!session) {
    redirect("/login");
  }

  const primary = settings?.primaryColor ?? DEFAULT_PRIMARY_COLOR;
  const accent = settings?.accentColor ?? DEFAULT_ACCENT_COLOR;

  const brandingCSS = buildBrandingStylesheet(primary, accent);
  const cssVars: React.CSSProperties = {};

  const businessSettings = {
    name: settings?.name ?? DEFAULT_BUSINESS_SETTINGS.name,
    logoUrl: settings?.logoUrl ?? DEFAULT_BUSINESS_SETTINGS.logoUrl,
    currency: settings?.currency ?? DEFAULT_BUSINESS_SETTINGS.currency,
    currencyDecimals: settings?.currencyDecimals ?? DEFAULT_BUSINESS_SETTINGS.currencyDecimals,
    taxName: settings?.taxName ?? DEFAULT_BUSINESS_SETTINGS.taxName,
    taxRate: settings?.taxRate != null
      ? Number(settings.taxRate)
      : DEFAULT_BUSINESS_SETTINGS.taxRate,
    receiptFooter: settings?.receiptFooter ?? DEFAULT_BUSINESS_SETTINGS.receiptFooter,
  };

  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <style id="olgax-branding-style" dangerouslySetInnerHTML={{ __html: brandingCSS }} />
      <SettingsProvider initialSettings={businessSettings}>
        <AppShell user={session.user} cssVars={cssVars}>
          {children}
        </AppShell>
      </SettingsProvider>
    </>
  );
}
