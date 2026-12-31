import { after } from "next/server";
import { atende } from "@/lib/api";
import { Recusa } from "@/lib/assinar";
import { rodaDepois } from "@/lib/avisos";
import { banco, pega, type Assinatura } from "@/lib/banco";
import { enderecoDoSite } from "@/lib/site";

/** Situação de um cliente na hora, por ref ou por e-mail (quem comprou pelo link de venda). */
export const GET = (req: Request) => atende(req, async (s) => {
  const q = new URL(req.url).searchParams, ref = q.get("ref"), email = q.get("email")?.trim().toLowerCase();
  if (!ref && !email) throw new Recusa("Mande ref ou email.");
  const db = banco();
  await pega(db.rpc("passa_o_tempo")); // o bloqueio por data vale mesmo que a tarefa agendada atrase
  after(rodaDepois);
  const base = db.from("assinaturas").select("*").eq("sistema_id", s.id);
  const l = await pega<Assinatura[]>((ref ? base.eq("ref", ref) : base.is("ref", null).eq("email", email!)).order("criado_em", { ascending: false }).limit(20));
  const vale = l.find((a) => a.liberado), atual = l.find((a) => !a.cancelada) ?? vale ?? l[0];
  return { liberado: !!vale, pago_ate: vale?.pago_ate ?? null, cancelada: atual?.cancelada ?? false, link: atual && !atual.cancelada ? `${enderecoDoSite()}/pagar/${atual.id}` : null };
});
