import { timingSafeEqual } from "node:crypto";
import { buscaCobranca, gravaCobranca, gravaSaldo, SALDO, type Cobranca } from "@/lib/asaas";
import { createAdminClient } from "@/lib/supabase/admin";

/** Avisos do Asaas. O aviso só diz que algo mudou: a situação verdadeira é buscada lá. Erro 500 faz o Asaas tentar de novo. */
export async function POST(req: Request) {
  const senha = Buffer.from(process.env.ASAAS_WEBHOOK_TOKEN ?? ""), veio = Buffer.from(req.headers.get("asaas-access-token") ?? "");
  if (senha.length < 32 || senha.length !== veio.length || !timingSafeEqual(senha, veio)) return Response.json({ erro: "sem acesso" }, { status: 401 });
  const a = (await req.json().catch(() => null)) as { event?: string; payment?: Cobranca; subscription?: { id: string } } | null;
  try {
    if (a?.subscription && ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"].includes(a.event ?? "")) {
      const { error } = await createAdminClient().rpc("sub_end", { p_subscription: a.subscription.id });
      if (error) throw new Error(error.message);
    } else if (a?.payment?.id && a.payment.subscription) {
      await gravaCobranca(await buscaCobranca(a.payment));
    } else if (a?.payment?.id && a.payment.externalReference === SALDO) await gravaSaldo(await buscaCobranca(a.payment));
    return Response.json({ ok: true });
  } catch (e) {
    console.error("aviso do Asaas", e instanceof Error ? e.message : e);
    return Response.json({ erro: "tente de novo" }, { status: 500 });
  }
}
