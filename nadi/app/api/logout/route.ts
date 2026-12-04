import { NextResponse } from "next/server";
import { COOKIE, USER_COOKIE } from "@/lib/auth";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServer();
  if (supabase) {
    await supabase.auth.signOut();
  }

  const res = NextResponse.redirect(new URL("/login", req.url), 303);
  res.cookies.delete(COOKIE);
  res.cookies.delete(USER_COOKIE);
  return res;
}
