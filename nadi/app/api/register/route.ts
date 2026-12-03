import { NextResponse } from "next/server";
import { COOKIE, USER_COOKIE, createSessionToken } from "@/lib/auth";
import { createUser } from "@/lib/users";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    password?: string;
  };

  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim();
  const password = body.password ?? "";

  if (!name || !email || !email.includes("@")) {
    return NextResponse.json({ ok: false, error: "Nama dan email valid wajib diisi." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ ok: false, error: "Password minimal 6 karakter." }, { status: 400 });
  }

  const created = createUser(name, email, password);
  if (!created.ok) {
    return NextResponse.json({ ok: false, error: created.error }, { status: 409 });
  }

  const maxAge = 60 * 60 * 24 * 30;
  const token = await createSessionToken(created.user.name, maxAge);
  const res = NextResponse.json({ ok: true, username: created.user.name });

  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });

  res.cookies.set(
    USER_COOKIE,
    JSON.stringify({ name: created.user.name, email: created.user.email, picture: "" }),
    {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge,
    },
  );

  return res;
}
