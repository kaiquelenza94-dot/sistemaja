import { banco, pega } from "@/lib/banco";
import { ehUuid } from "@/lib/formato";

/** A tela de pagamento pergunta aqui, de tempos em tempos, se aquela cobrança já foi paga. */
export async function GET(req: Request, { params }: RouteContext<"/api/pagar/[id]">) {
  const { id } = await params, cobranca = new URL(req.url).searchParams.get("cobranca") ?? "";
  if (!ehUuid(id)) return Response.json({ paga: false }, { status: 404 });
  const p = await pega<{ estado: string } | null>(banco().from("pagamentos").select("estado").eq("assinatura_id", id).eq("id", cobranca).maybeSingle());
  return Response.json({ paga: p?.estado === "paga" });
}
