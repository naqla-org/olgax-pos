import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { detectLanUrls } from "@/lib/network";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const settings = await prisma.businessSettings.findUnique({
    where: { id: "singleton" },
    select: { wifiAccessEnabled: true, wifiNetworkUrl: true },
  });

  const host = request.headers.get("host");
  const portEnv = Number(process.env.PORT ?? 3000) || 3000;
  const { detectedUrl, candidates } = detectLanUrls(host, portEnv);

  return NextResponse.json({
    wifiAccessEnabled: settings?.wifiAccessEnabled ?? false,
    wifiNetworkUrl: settings?.wifiNetworkUrl ?? "",
    detectedUrl,
    candidates,
  });
}
