import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Recebe leads dos portais. POST /api/imoveis/leads?chave=<chave da imobiliária>
 * Formato do Grupo OLX: {"leadOrigin","originLeadId","clientListingId","name","email","ddd","phone","message","transactionType"}.
 * O mesmo originLeadId nunca entra duas vezes. Com IMOB_GRUPOZAP_SECRET no ambiente, confere também o "Authorization: Basic" que o portal envia.
 */
const text = (v: unknown, max: number) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
const bad = (erro: string, status: number) => NextResponse.json({ ok: false, erro }, { status });

export async function POST(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("chave") ?? req.headers.get("x-chave") ?? "", secret = process.env.IMOB_GRUPOZAP_SECRET;
  if (!/^[0-9a-f]{64}$/.test(key)) return bad("Chave inválida", 401);
  const raw = await req.text();
  if (raw.length > 20000) return bad("Pedido muito grande", 413);
  let b: Record<string, unknown> | null = null;
  try { const j: unknown = JSON.parse(raw); if (j && typeof j === "object" && !Array.isArray(j)) b = j as Record<string, unknown>; } catch { /* corpo inválido */ }
  if (!b) return bad("Pedido inválido", 400);
  const origin = text(b.leadOrigin ?? b.portal, 60), group = /zap|viva|olx/i.test(origin);
  if (secret && group && Buffer.from((req.headers.get("authorization") ?? "").replace(/^Basic /i, ""), "base64").toString().split(":").slice(1).join(":") !== secret) return bad("Não autorizado", 401);
  const name = text(b.name, 120), phone = `${text(b.ddd, 3)}${text(b.phone ?? b.phoneNumber, 20)}`.replace(/\D/g, ""), email = text(b.email, 120);
  if (name.length < 2 || (!phone && !email)) return bad("Faltam nome e telefone ou e-mail", 400);
  const source = /^olx$/i.test(origin) ? "olx" : group ? "zap" : /imovelweb|wimoveis|casa mineira|quinto/i.test(origin) ? "imovelweb" : "outro_portal", id = text(b.originLeadId, 90);
  const { data, error } = await createAdminClient().rpc("realty_portal_lead", { p_key: key, p_source: source, p: { name, phone, email, message: text(b.message, 1500), code: text(b.clientListingId, 50), goal: /rent|alug|loca/i.test(text(b.transactionType, 30)) ? "alugar" : "comprar", origin_id: id ? `${source}:${id}` : "" } });
  if (error) return bad("Falha ao gravar", 500);
  return data ? NextResponse.json({ ok: true }) : bad("Chave inválida", 401);
}
