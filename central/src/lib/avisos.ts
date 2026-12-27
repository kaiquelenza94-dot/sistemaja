import "server-only";
import { createHmac } from "node:crypto";
import { asaasLigado, confereAntecipacoes } from "@/lib/asaas";
import { banco, pega } from "@/lib/banco";
import { enderecoDoSite } from "@/lib/site";

type Aviso = { id: string; url: string; segredo: string; corpo: { evento: string; assinatura: string } & Record<string, unknown> };

/** Assinatura do aviso: "t=<segundos>,v1=<hmac-sha256 de t.corpo>". A conferência está em integracao/central.ts. */
export function assina(corpo: string, segredo: string, t = Math.floor(Date.now() / 1000)) {
  return `t=${t},v1=${createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex")}`;
}

/** Bloqueia quem venceu, separa os lembretes e entrega a fila. Pode rodar à vontade. */
export async function rodaTarefas() {
  const db = banco();
  await pega(db.rpc("passa_o_tempo"));
  if (asaasLigado()) await confereAntecipacoes().catch((e) => console.error("antecipações", e instanceof Error ? e.message : e));
  const fila = await pega<Aviso[]>(db.rpc("pega_avisos", { p_max: 20 }));
  const certos = await Promise.all(fila.map(async (a) => {
    let erro = "";
    try {
      const corpo = JSON.stringify({ ...a.corpo, link: `${enderecoDoSite()}/pagar/${a.corpo.assinatura}` });
      const r = await fetch(a.url, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: corpo, headers: { "content-type": "application/json", "x-central-assinatura": assina(corpo, a.segredo) } });
      if (!r.ok) erro = `O sistema respondeu ${r.status}`;
    } catch { erro = "O sistema não respondeu"; }
    await pega(db.rpc("fecha_aviso", { p_id: a.id, p_ok: !erro, p_erro: erro }));
    return !erro;
  }));
  return { entregues: certos.filter(Boolean).length, falhas: certos.filter((c) => !c).length };
}
/** Para depois da resposta: se falhar, a próxima execução pega. */
export const rodaDepois = () => rodaTarefas().then(() => {}, (e) => console.error("tarefas", e));
