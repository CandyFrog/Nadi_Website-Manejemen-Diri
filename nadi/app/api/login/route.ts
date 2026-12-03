import { NextResponse } from "next/server";
import { COOKIE, USER_COOKIE, createSessionToken, safeEqual } from "@/lib/auth";
import { findUserByEmailOrName, verifyPassword } from "@/lib/users";

// Simple in-memory rate limit per IP
const attempts = new Map<string, { count: number; until: number }>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 60_000;

export async function GET() {
  const hasPassword = Boolean(process.env.APP_PASSWORD);
  const hasUsername = Boolean(process.env.APP_USERNAME);
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  return NextResponse.json({
    mode: hasPassword ? "protected" : googleEnabled ? "oauth" : "local",
    requireUsername: hasUsername,
    googleEnabled,
  });
}

export async function POST(req: Request) {
  const expectedPassword = process.env.APP_PASSWORD;
  const expectedUser = process.env.APP_USERNAME;

  const body = (await req.json().catch(() => ({}))) as {
    username?: string;
    password?: string;
    remember?: boolean;
  };

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && rec.until > now) {
    const waitSec = Math.ceil((rec.until - now) / 1000);
    return NextResponse.json(
      { ok: false, error: `Terlalu banyak percobaan. Coba lagi dalam ${waitSec} detik.` },
      { status: 429 },
    );
  }

  // 1. Cek akun yang terdaftar lewat Register (data/users.json)
  const identifier = (body.username ?? "").trim();
  const registered = identifier ? findUserByEmailOrName(identifier) : undefined;
  if (registered && body.password && verifyPassword(body.password, registered.passwordHash)) {
    attempts.delete(ip);
    const maxAge = body.remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
    const token = await createSessionToken(registered.name, maxAge);
    const res = NextResponse.json({ ok: true, username: registered.name });
    res.cookies.set(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      ...(body.remember ? { maxAge } : {}),
    });
    res.cookies.set(
      USER_COOKIE,
      JSON.stringify({ name: registered.name, email: registered.email, picture: "" }),
      {
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        ...(body.remember ? { maxAge } : {}),
      },
    );
    return res;
  }

  // 2. Fallback ke APP_PASSWORD di .env.local (single-user)
  if (!expectedPassword) {
    return NextResponse.json({ ok: true, mode: "local" });
  }

  const userOk = !expectedUser || safeEqual(identifier, expectedUser);
  const passOk = Boolean(body.password) && safeEqual(body.password!, expectedPassword);

  if (!userOk || !passOk) {
    const nextCount = (rec && rec.until <= now ? 0 : rec?.count ?? 0) + 1;
    if (nextCount >= MAX_ATTEMPTS) {
      attempts.set(ip, { count: nextCount, until: now + LOCK_MS });
    } else {
      attempts.set(ip, { count: nextCount, until: 0 });
    }
    const remaining = Math.max(0, MAX_ATTEMPTS - nextCount);
    return NextResponse.json(
      {
        ok: false,
        error: remaining > 0
          ? `Email/username atau password salah. Sisa percobaan: ${remaining}.`
          : "Terlalu banyak percobaan. Tunggu 1 menit.",
      },
      { status: 401 },
    );
  }

  attempts.delete(ip);
  const maxAge = body.remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  const displayUser = (identifier || expectedUser || "Pengguna").trim() || "Pengguna";
  const token = await createSessionToken(displayUser, maxAge);

  const res = NextResponse.json({ ok: true, username: displayUser });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(body.remember ? { maxAge } : {}),
  });
  return res;
}
