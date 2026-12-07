import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isLoopbackHost } from "@/lib/network";

function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, "");
}

export async function POST(request: NextRequest) {
  const host = request.headers.get("host");
  if (!isLoopbackHost(host)) {
    const settings = await prisma.businessSettings
      .findUnique({ where: { id: "singleton" }, select: { wifiAccessEnabled: true } })
      .catch(() => null);
    if (!settings?.wifiAccessEnabled) {
      return NextResponse.json(
        { error: { message: "Shop Wi-Fi access is disabled by administrator" } },
        { status: 403 }
      );
    }
  }
  let body: { identifier?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { message: "Invalid JSON body" } }, { status: 400 });
  }

  const identifier = (body.identifier ?? body.email ?? "").trim();
  const password = (body.password ?? "").trim();

  if (!identifier || !password) {
    return NextResponse.json(
      { error: { message: "Email/phone and password are required" } },
      { status: 400 }
    );
  }

  let resolvedEmail: string | null = null;

  if (identifier.includes("@")) {
    const byEmail = await prisma.user.findFirst({
      where: { email: { equals: identifier, mode: "insensitive" } },
      select: { email: true },
    });
    resolvedEmail = byEmail?.email ?? identifier;
  } else {
    const normalized = normalizePhone(identifier);
    const byPhone = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: identifier },
          ...(normalized ? [{ phone: normalized }] : []),
        ],
      },
      select: { email: true },
    });
    if (!byPhone) {
      return NextResponse.json(
        { error: { message: "Invalid email, phone, or password" } },
        { status: 401 }
      );
    }
    resolvedEmail = byPhone.email;
  }

  try {
    const authRes = await auth.api.signInEmail({
      body: { email: resolvedEmail, password },
      headers: request.headers,
      asResponse: true,
    });
    return authRes;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sign-in failed";
    return NextResponse.json({ error: { message: msg } }, { status: 401 });
  }
}
