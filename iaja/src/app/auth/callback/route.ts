import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { caminho } from "@/lib/marca";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) await (await createClient()).auth.exchangeCodeForSession(code);
  const site = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  return NextResponse.redirect(new URL(caminho(req.nextUrl.searchParams.get("next"), "/painel"), site));
}
