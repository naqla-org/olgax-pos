import os from "os";

/**
 * Return true if the HTTP Host header refers to local loopback rather than a remote/LAN client.
 */
export function isLoopbackHost(hostHeader: string | null | undefined): boolean {
  if (!hostHeader) return true;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return true;

  // Strip IPv6 brackets or :port
  const hostname = trimmed.startsWith("[")
    ? trimmed.slice(1, trimmed.indexOf("]") > -1 ? trimmed.indexOf("]") : undefined)
    : trimmed.split(":")[0];

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "0.0.0.0" ||
    hostname.endsWith(".localhost")
  );
}

function isPrivateLanIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/**
 * Detect private LAN URLs suitable for shop workers to scan/access over Wi-Fi.
 */
export function detectLanUrls(requestHost?: string | null, defaultPort = 3000): {
  detectedUrl: string;
  candidates: string[];
} {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const addCandidate = (url: string) => {
    const clean = url.replace(/\/+$/, "");
    if (!seen.has(clean)) {
      seen.add(clean);
      candidates.push(clean);
    }
  };

  // Explicit host LAN IP passed into container (e.g., HOST_LAN_IP=192.168.100.8)
  const envIp = (process.env.HOST_LAN_IP ?? "").trim();
  if (envIp) {
    if (envIp.startsWith("http://") || envIp.startsWith("https://")) {
      addCandidate(envIp);
    } else {
      const hasPort = envIp.includes(":");
      addCandidate(`http://${envIp}${hasPort ? "" : `:${defaultPort}`}`);
    }
  }

  // If current request arrived via a non-loopback host, prefer/include it too
  if (requestHost && !isLoopbackHost(requestHost)) {
    addCandidate(`http://${requestHost}`);
  }

  // Fallback: inspect OS network interfaces
  const interfaces = os.networkInterfaces();
  const preferred: string[] = [];
  const secondary: string[] = [];

  for (const entries of Object.values(interfaces)) {
    for (const iface of entries ?? []) {
      if (iface.family !== "IPv4" || iface.internal) continue;
      if (!isPrivateLanIpv4(iface.address)) continue;
      const url = `http://${iface.address}:${defaultPort}`;
      if (iface.address.startsWith("192.168.") || iface.address.startsWith("10.")) {
        preferred.push(url);
      } else {
        secondary.push(url);
      }
    }
  }

  preferred.forEach(addCandidate);
  secondary.forEach(addCandidate);

  const detectedUrl = candidates[0] ?? `http://localhost:${defaultPort}`;
  return { detectedUrl, candidates };
}
