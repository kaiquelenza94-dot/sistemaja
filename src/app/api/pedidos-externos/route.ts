import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Porta de entrada para pedidos de marketplaces (iFood, 99Food, Keeta, Rappi) por um integrador ou n8n.
 * POST /api/pedidos-externos  cabeçalho "x-chave: <chave da integração>"  corpo: pedido no formato Open Delivery (Abrasel).
 * O mesmo pedido enviado de novo não duplica. Resposta: {"ok":true,"numero":123}
 */
export async function POST(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "";
  const text = await req.text();
  if (key.length < 20) return NextResponse.json({ ok: false, erro: "Chave inválida" }, { status: 401 });
  if (text.length > 200_000) return NextResponse.json({ ok: false, erro: "Pedido grande demais" }, { status: 413 });
  let order: unknown = null;
  try { order = JSON.parse(text); } catch { /* tratado abaixo */ }
  if (!order || typeof order !== "object") return NextResponse.json({ ok: false, erro: "JSON inválido" }, { status: 400 });
  const { data, error } = await createAdminClient().rpc("food_external_order", { p_key: key, o: order });
  if (!error) return NextResponse.json({ ok: true, numero: data });
  if (error.message.includes("Chave inválida")) return NextResponse.json({ ok: false, erro: "Chave inválida" }, { status: 401 });
  // 22xxx: valor fora do formato no JSON; P0001: recusa da nossa função
  const bad = error.code === "P0001" || error.code?.startsWith("22");
  return NextResponse.json({ ok: false, erro: bad ? "Pedido fora do formato Open Delivery" : "Falha ao gravar o pedido" }, { status: bad ? 400 : 500 });
}
