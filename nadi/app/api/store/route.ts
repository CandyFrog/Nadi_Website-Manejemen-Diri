import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySessionToken } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

async function getSessionEmail(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;
  return (session.email || session.u || "").trim().toLowerCase() || null;
}

export async function GET(req: NextRequest) {
  const admin = createSupabaseAdmin();
  if (!admin) return NextResponse.json({ cloud: false });

  const userEmail = await getSessionEmail(req);
  if (!userEmail) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const key = req.nextUrl.searchParams.get("key");
  if (!key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

  const { data } = await admin
    .from("app_store")
    .select("value")
    .eq("user_email", userEmail)
    .eq("key", key)
    .maybeSingle();

  if (!data) return NextResponse.json({ cloud: true, found: false });
  return NextResponse.json({ cloud: true, found: true, value: data.value });
}

export async function POST(req: NextRequest) {
  const admin = createSupabaseAdmin();
  if (!admin) return NextResponse.json({ cloud: false });

  const userEmail = await getSessionEmail(req);
  if (!userEmail) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { key?: string; value?: unknown };
  if (!body.key) return NextResponse.json({ error: "Missing key" }, { status: 400 });

  await admin.from("app_store").upsert(
    {
      user_email: userEmail,
      key: body.key,
      value: body.value ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_email,key" },
  );

  if (body.key === "profile_name" && typeof body.value === "string" && body.value.trim()) {
    await admin
      .from("app_profiles")
      .update({ display_name: body.value.trim(), updated_at: new Date().toISOString() })
      .eq("email", userEmail);
  }

  return NextResponse.json({ cloud: true, ok: true });
}
