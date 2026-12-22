import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PORTALS } from "@/lib/imobiliaria";
import { vrsync, type Feed } from "@/lib/imobiliaria-feed";
import { systemUrl } from "@/lib/tenant";

/** Arquivo XML que os portais leem. Só sai imóvel disponível, publicado, marcado para o portal e completo. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params, want = req.nextUrl.searchParams.get("portal") ?? "zap", portal = PORTALS.some(([k]) => k === want) ? want : "zap";
  if (!/^[0-9a-f]{32}$/.test(key)) return new Response("Endereço inválido", { status: 404 });
  const { data, error } = await createAdminClient().rpc("realty_feed", { p_key: key, p_portal: portal });
  if (error) return new Response("Falha ao montar o arquivo", { status: 500 });
  if (!data) return new Response("Endereço inválido", { status: 404 });
  const f = data as Feed;
  return new Response(vrsync(f, systemUrl(f.slug)), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}
