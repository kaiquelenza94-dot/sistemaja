import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { caminho } from "@/lib/marca";
import { enderecoDoSite } from "@/lib/site";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) await (await createClient()).auth.exchangeCodeForSession(code);
  return NextResponse.redirect(new URL(caminho(req.nextUrl.searchParams.get("next"), "/painel"), enderecoDoSite()));
}
