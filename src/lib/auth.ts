import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./db";

/** Check if an origin belongs to a private LAN / localhost network. */
export function isPrivateNetworkOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) {
      return true;
    }
    const parts = host.split(".").map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      if (parts[0] === 10) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET!,
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  trustedOrigins: async (request) => {
    const origins = new Set<string>([
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ]);

    if (process.env.BETTER_AUTH_URL) origins.add(process.env.BETTER_AUTH_URL);
    if (process.env.NEXT_PUBLIC_APP_URL) origins.add(process.env.NEXT_PUBLIC_APP_URL);
    if (process.env.BETTER_AUTH_TRUSTED_ORIGINS) {
      for (const o of process.env.BETTER_AUTH_TRUSTED_ORIGINS.split(",")) {
        const trimmed = o.trim();
        if (trimmed) origins.add(trimmed);
      }
    }

    const reqOrigin = request?.headers.get("origin");
    const hostHeader = request?.headers.get("host");
    const derivedOrigin = hostHeader ? `http://${hostHeader}` : null;

    const candidateOrigins = [reqOrigin, derivedOrigin].filter(
      (v): v is string => Boolean(v)
    );

    const needsLanCheck = candidateOrigins.some((o) => isPrivateNetworkOrigin(o));
    if (needsLanCheck) {
      try {
        const settings = await prisma.businessSettings.findUnique({
          where: { id: "singleton" },
          select: { wifiAccessEnabled: true, wifiNetworkUrl: true },
        });
        if (settings?.wifiAccessEnabled || process.env.NODE_ENV !== "production") {
          if (settings?.wifiAccessEnabled && settings?.wifiNetworkUrl) {
            try {
              origins.add(new URL(settings.wifiNetworkUrl).origin);
            } catch {
              // ignore malformed custom url
            }
          }
          for (const o of candidateOrigins) {
            if (isPrivateNetworkOrigin(o)) origins.add(o);
          }
        }
      } catch {
        if (process.env.NODE_ENV !== "production") {
          for (const o of candidateOrigins) {
            if (isPrivateNetworkOrigin(o)) origins.add(o);
          }
        }
      }
    }

    return Array.from(origins);
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "CASHIER",
        input: false,
      },
      phone: {
        type: "string",
        required: false,
        input: true,
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  },
  advanced: {
    useSecureCookies: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
  },
});

export type Session = typeof auth.$Infer.Session;
export type AuthUser = typeof auth.$Infer.Session.user;
