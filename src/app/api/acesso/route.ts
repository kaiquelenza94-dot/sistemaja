import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Porta de entrada para catracas e leitores (integração futura).
 * POST /api/acesso  cabeçalho "x-chave: <chave do estúdio>"  corpo {"codigo":"<código do aluno>"}
 * Resposta: {"liberado":true|false,"aluno":"Nome","motivo":null|"Mensalidade atrasada"}
 */
export async function POST(req: NextRequest) {
  const key = req.headers.get("x-chave") ?? "";
  const body = (await req.json().catch(() => null)) as { codigo?: unknown } | null;
  if (key.length < 20 || typeof body?.codigo !== "string") return NextResponse.json({ liberado: false, motivo: "Pedido inválido" }, { status: 400 });
  const { data, error } = await createAdminClient().rpc("gate_checkin", { p_key: key, p_code: body.codigo.slice(0, 40) });
  if (error) {
    const bad = error.message.includes("Chave inválida");
    return NextResponse.json({ liberado: false, motivo: bad ? "Chave inválida" : "Falha ao consultar" }, { status: bad ? 401 : 500 });
  }
  const r = (data as { ok: boolean; reason: string | null; student_name: string | null }[])[0];
  return NextResponse.json({ liberado: r.ok, aluno: r.student_name, motivo: r.ok ? null : r.reason });
}
