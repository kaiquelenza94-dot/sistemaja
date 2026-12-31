import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fillClinic } from "@/lib/clinica";
import { systemUrl } from "@/lib/tenant";

/**
 * Fila do WhatsApp automático da clínica (para n8n, Z-API, Evolution ou API oficial). Fica desligada até o dono ligar em Configurações.
 * GET  /api/clinica/mensagens  cabeçalho "x-chave: <chave da clínica>"  -> {"mensagens":[{"id","tipo","telefone","texto"}]}
 * POST /api/clinica/mensagens  mesmo cabeçalho, corpo {"id":"...","tipo":"confirmacao"|"lembrete"}  -> marca como enviada
 * As mensagens nunca trazem profissional, especialidade ou motivo da consulta.
 */
type Row = { slug: string; clinic: string; confirm_text: string; remind_text: string; appointment_id: string; kind: string; name: string; phone: string | null; starts_at: string; unit: string | null; address: string | null; token: string };
const badKey = () => NextResponse.json({ erro: "Chave inválida" }, { status: 401 });

export async function GET(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "";
  if (key.length < 20) return badKey();
  const db = createAdminClient(), { data: k } = await db.from("clinic_keys").select("enabled").eq("outbox_key", key).maybeSingle();
  if (!k?.enabled) return badKey();
  const { data, error } = await db.rpc("clinic_outbox", { p_key: key });
  if (error) return NextResponse.json({ erro: "Falha ao consultar" }, { status: 500 });
  const mensagens = (data as Row[]).filter((m) => (m.phone ?? "").replace(/\D/g, "").length >= 10).map((m) => {
    const tel = m.phone!.replace(/\D/g, "");
    return { id: m.appointment_id, tipo: m.kind, telefone: tel.length <= 11 ? `55${tel}` : tel, texto: fillClinic(m.kind === "confirmacao" ? m.confirm_text : m.remind_text, { name: m.name, clinic: m.clinic, starts_at: m.starts_at, place: m.address || m.unit, link: `${systemUrl(m.slug)}/confirmar/${m.token}` }) };
  });
  return NextResponse.json({ mensagens }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "", b = (await req.json().catch(() => null)) as { id?: unknown; tipo?: unknown } | null;
  if (key.length < 20) return badKey();
  if (typeof b?.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id) || typeof b.tipo !== "string") return NextResponse.json({ ok: false, erro: "Pedido inválido" }, { status: 400 });
  const { data, error } = await createAdminClient().rpc("clinic_outbox_sent", { p_key: key, p_appt: b.id, p_kind: b.tipo });
  if (error) return NextResponse.json({ ok: false, erro: "Falha ao gravar" }, { status: 500 });
  return NextResponse.json({ ok: !!data }, { status: data ? 200 : 404 });
}
