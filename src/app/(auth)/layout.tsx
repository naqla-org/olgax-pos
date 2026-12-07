import { headers } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/lib/db";
import { isLoopbackHost } from "@/lib/network";

export const dynamic = "force-dynamic";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  noStore();
  const reqHeaders = await headers();
  const host = reqHeaders.get("host");

  if (!isLoopbackHost(host)) {
    const settings = await prisma.businessSettings
      .findUnique({ where: { id: "singleton" }, select: { wifiAccessEnabled: true } })
      .catch(() => null);

    if (!settings?.wifiAccessEnabled) {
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
  }

  return <>{children}</>;
}
