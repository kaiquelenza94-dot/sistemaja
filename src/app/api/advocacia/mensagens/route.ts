import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fillLaw, type Due } from "@/lib/advocacia";
import { systemUrl } from "@/lib/tenant";

/**
 * Fila do WhatsApp automático da escritório de advocacia (para n8n, Z-API, Evolution ou API oficial). Fica desligada até o dono ligar em Mensagens automáticas.
 * GET  cabeçalho "x-chave: <chave>"  -> {"mensagens":[{"id","tipo","telefone","texto"}]}
 * POST mesmo cabeçalho, corpo {"id":"...","tipo":"..."}  -> marca como enviada
 */
type Row = Due & { slug: string; firm: string };
const badKey = () => NextResponse.json({ erro: "Chave inválida" }, { status: 401 });

export async function GET(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "", db = createAdminClient();
  if (key.length < 20) return badKey();
  const { data: k } = await db.from("law_keys").select("outbox_on").eq("outbox_key", key).maybeSingle();
  if (!k?.outbox_on) return badKey();
  const { data, error } = await db.rpc("law_outbox", { p_key: key });
  if (error) return NextResponse.json({ erro: "Falha ao consultar" }, { status: 500 });
  const mensagens = (data as Row[]).flatMap((m) => { const t = (m.phone ?? "").replace(/\D/g, ""); return t.length < 10 ? [] : [{ id: m.ref, tipo: m.kind, telefone: t.length <= 11 ? `55${t}` : t, texto: fillLaw(m, m.firm, systemUrl(m.slug)) }]; });
  return NextResponse.json({ mensagens }, { headers: { "cache-control": "no-store" } });
}
export async function POST(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "", b = (await req.json().catch(() => null)) as { id?: unknown; tipo?: unknown } | null;
  if (key.length < 20) return badKey();
  if (typeof b?.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id) || typeof b.tipo !== "string") return NextResponse.json({ ok: false, erro: "Pedido inválido" }, { status: 400 });
  const { data, error } = await createAdminClient().rpc("law_outbox_sent", { p_key: key, p_kind: b.tipo, p_ref: b.id });
  if (error) return NextResponse.json({ ok: false, erro: "Falha ao gravar" }, { status: 500 });
  return NextResponse.json({ ok: !!data }, { status: data ? 200 : 404 });
}
