// Dipakai di middleware & route handler (Edge runtime) — pakai Web Crypto.
export const COOKIE = "nadi_session";
export const USER_COOKIE = "nadi_user";

function toHex(buf: ArrayBuffer | Uint8Array) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function getAuthSecret() {
  return (
    process.env.AUTH_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    process.env.APP_PASSWORD ||
    ""
  );
}

export function isAuthEnabled() {
  return Boolean(
    process.env.APP_PASSWORD ||
      (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  );
}

async function sign(payload: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return toHex(sig);
}

/** Constant-time string comparison to avoid timing leaks. */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function createSessionToken(username: string, maxAgeSec: number) {
  const secret = getAuthSecret();
  const exp = Math.floor(Date.now() / 1000) + maxAgeSec;
  const payload = btoa(JSON.stringify({ u: username, exp }));
  const sig = await sign(payload, `${secret}::nadi-session-secret`);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<{ u: string } | null> {
  const secret = getAuthSecret();
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = await sign(payload, `${secret}::nadi-session-secret`);
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(atob(payload)) as { u?: string; exp?: number };
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { u: parsed.u || "Pengguna" };
  } catch {
    return null;
  }
}
