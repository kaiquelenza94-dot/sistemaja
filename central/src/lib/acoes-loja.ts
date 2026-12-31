"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { Estado } from "@/lib/formulario";
import { confereAssinatura } from "@/lib/asaas";
import { assinar, Recusa } from "@/lib/assinar";
import { rodaDepois } from "@/lib/avisos";
import { banco, pega, type Assinatura, type Plano, type Sistema } from "@/lib/banco";
import { ehUuid } from "@/lib/formato";

/** Busca no Asaas na hora, para quando um aviso se perdeu. */
export async function conferirPagamento(id: string): Promise<string> {
  try {
    const a = ehUuid(id) && await pega<Assinatura | null>(banco().from("assinaturas").select("*").eq("id", id).maybeSingle());
    if (!a || !a.asaas_assinatura) return "Não encontrei esta cobrança.";
    await confereAssinatura(a.asaas_assinatura);
    after(rodaDepois);
    return "Conferido. Se você acabou de pagar, a confirmação do banco pode levar alguns minutos.";
  } catch (e) { console.error("conferir", e); return "Não consegui conferir agora. Tente de novo em instantes."; }
}

/** Compra pelo link de venda, com ou sem revendedor. */
export async function comprar(_: Estado, f: FormData): Promise<Estado> {
  const t = (k: string) => String(f.get(k) ?? "");
  let destino: string;
  try {
    const db = banco(), sistema = await pega<Sistema | null>(db.from("sistemas").select("*").eq("slug", t("sistema")).maybeSingle());
    const plano = sistema && await pega<Plano | null>(db.from("planos").select("*").eq("sistema_id", sistema.id).eq("codigo", t("plano")).maybeSingle());
    if (!sistema || !plano) return { erro: "Este plano não está mais à venda." };
    const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",")[0].trim();
    const a = await assinar(sistema, plano, { nome: t("nome"), email: t("email"), documento: t("documento"), revendedor: t("r") || null,
      origem: ip ? createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(ip).digest("hex").slice(0, 32) : null });
    destino = `/pagar/${a.id}`;
  } catch (e) {
    if (e instanceof Recusa) return { erro: e.message };
    console.error("comprar", e);
    return { erro: "Não consegui falar com o pagamento agora. Tente de novo em instantes." };
  }
  redirect(destino);
}
