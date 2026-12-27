import { after } from "next/server";
import { atende } from "@/lib/api";
import { assinar, cancelar, Recusa } from "@/lib/assinar";
import { rodaDepois } from "@/lib/avisos";
import { banco, pega, type Assinatura, type Plano } from "@/lib/banco";
import { enderecoDoSite } from "@/lib/site";

const texto = (v: unknown) => (typeof v === "string" ? v : "");

/** Cria (ou devolve) a assinatura de um cliente e o link da tela de pagamento. */
export const POST = (req: Request) => atende(req, async (s) => {
  const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!texto(c?.ref).trim()) throw new Recusa("Falta o ref: o código do cliente no seu sistema.");
  const plano = await pega<Plano | null>(banco().from("planos").select("*").eq("sistema_id", s.id).eq("codigo", texto(c!.plano)).maybeSingle());
  if (!plano) throw new Recusa("Plano não encontrado.", 404);
  const a = await assinar(s, plano, { ref: texto(c!.ref), nome: texto(c!.nome), email: texto(c!.email), documento: texto(c!.documento), revendedor: texto(c!.revendedor) || null });
  after(rodaDepois);
  return { assinatura: a.id, link: `${enderecoDoSite()}/pagar/${a.id}` };
});

/** Cancela pelo ref. O período já pago continua valendo. */
export const DELETE = (req: Request) => atende(req, async (s) => {
  const ref = new URL(req.url).searchParams.get("ref") ?? "";
  const a = ref && await pega<Assinatura | null>(banco().from("assinaturas").select("*").eq("sistema_id", s.id).eq("ref", ref).eq("cancelada", false).maybeSingle());
  if (!a) throw new Recusa("Assinatura não encontrada.", 404);
  await cancelar(a);
  after(rodaDepois);
  return { cancelada: true, pago_ate: a.pago_ate };
});
