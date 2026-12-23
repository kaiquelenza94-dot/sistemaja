import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Entrada de publicações de um serviço de recortes ou de um e-mail encaminhado (n8n, Zapier).
 * POST cabeçalho "x-chave: <chave>", corpo {"publicacoes":[{"texto","data":"AAAA-MM-DD","tribunal","orgao","tipo","processo","oab","uf","link","id"}]}
 * Repetida não entra duas vezes.
 */
export async function POST(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "", b = (await req.json().catch(() => null)) as { publicacoes?: unknown } | null;
  if (key.length < 20) return NextResponse.json({ erro: "Chave inválida" }, { status: 401 });
  if (!Array.isArray(b?.publicacoes) || !b.publicacoes.length || b.publicacoes.length > 200) return NextResponse.json({ erro: "Envie de 1 a 200 publicações" }, { status: 400 });
  const items = (b.publicacoes as Record<string, unknown>[]).map((p) => ({ body: p?.texto, available_on: p?.data, court: p?.tribunal, organ: p?.orgao, kind: p?.tipo, number: p?.processo, oab: p?.oab, oab_uf: p?.uf, url: p?.link, ext_id: p?.id ? `ext:${p.id}` : "" }));
  const { data, error } = await createAdminClient().rpc("law_pub_key", { p_key: key, p_items: items });
  if (error) return NextResponse.json({ erro: "Falha ao gravar" }, { status: 500 });
  if (data === null) return NextResponse.json({ erro: "Chave inválida" }, { status: 401 });
  return NextResponse.json({ novas: data });
}
