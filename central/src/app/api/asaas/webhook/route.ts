import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { asaas, ErroAsaas, gravaCobranca, type Cobranca } from "@/lib/asaas";
import { rodaDepois } from "@/lib/avisos";
import { banco, pega } from "@/lib/banco";

/** Avisos do Asaas. O aviso só diz que algo mudou: a situação verdadeira é buscada lá. Erro 500 faz o Asaas tentar de novo. */
export async function POST(req: Request) {
  const senha = Buffer.from(process.env.ASAAS_WEBHOOK_TOKEN ?? ""), veio = Buffer.from(req.headers.get("asaas-access-token") ?? "");
  if (senha.length < 32 || senha.length !== veio.length || !timingSafeEqual(senha, veio)) return Response.json({ erro: "sem acesso" }, { status: 401 });
  const a = (await req.json().catch(() => null)) as { event?: string; payment?: Cobranca; subscription?: { id: string }; anticipation?: { payment?: string | null } } | null;
  try {
    const db = banco(), ev = a?.event ?? "";
    if (a?.subscription?.id && ev.startsWith("SUBSCRIPTION_SPLIT_DIVERGENCE")) {
      await pega(db.from("assinaturas").update({ alerta: ev.endsWith("FINISHED") ? "" : "A parte do revendedor passou do valor líquido e o Asaas parou de gerar cobranças." }).eq("asaas_assinatura", a.subscription.id));
    } else if (a?.subscription?.id && ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"].includes(ev)) {
      await pega(db.rpc("encerra", { p_assinatura: a.subscription.id }));
    } else if (a?.anticipation?.payment) {
      const nossa = await pega(db.from("pagamentos").select("id").eq("id", a.anticipation.payment).maybeSingle());
      if (nossa) await gravaCobranca(await asaas<Cobranca>(`/payments/${encodeURIComponent(a.anticipation.payment)}`));
    } else if (a?.payment?.id && a.payment.subscription) {
      // A mesma conta pode ter cobranças de outros programas: essas nem são consultadas
      const nossa = await pega(db.from("assinaturas").select("id").eq("asaas_assinatura", a.payment.subscription).maybeSingle());
      if (nossa) await gravaCobranca(await asaas<Cobranca>(`/payments/${encodeURIComponent(a.payment.id)}`)
        .catch((e) => { if (e instanceof ErroAsaas && e.status === 404) return { ...a.payment!, deleted: true }; throw e; }));
    }
    after(rodaDepois);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("aviso do Asaas", e instanceof Error ? e.message : e);
    return Response.json({ erro: "tente de novo" }, { status: 500 });
  }
}
