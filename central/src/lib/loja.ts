import "server-only";
import { banco, config, pega, type Assinatura, type Pagamento, type Plano, type Sistema } from "@/lib/banco";
import { hojeSP } from "@/lib/formato";

/** A marca que o cliente vê: no produto de um revendedor, a dele; nos outros, a do sistema, ou a da central quando o sistema não tem a própria. */
export async function marcaDe(s: Sistema, p: Plano) {
  const c = await config();
  if (p.revendedor_id) return { nome: p.nome, cor: p.cor || c.cor, logo: p.logo, recebedor: c.recebedor, lembrete: c.lembrete, produto: p.nome, volta: p.volta_url, destino: p.nome };
  return { nome: s.logo || s.cor ? s.nome : c.nome, cor: s.cor || c.cor, logo: s.logo || (s.cor ? "" : c.logo), recebedor: c.recebedor, lembrete: c.lembrete, produto: `${s.nome}: ${p.nome}`, volta: s.volta_url, destino: s.nome };
}
export async function contaDe(id: string) {
  const a = await pega<(Assinatura & { sistemas: Sistema; planos: Plano; pagamentos: Pagamento[] }) | null>(banco().from("assinaturas").select("*, sistemas(*), planos(*), pagamentos(*)").eq("id", id).maybeSingle());
  if (!a) return null;
  // O que pagar: a vencida mais nova (quem ficou meses bloqueado não paga os meses sem uso); sem vencida, a próxima
  const abertas = a.pagamentos.filter((p) => p.estado === "aberta").sort((x, y) => x.vence.localeCompare(y.vence)), vencidas = abertas.filter((p) => p.vence < hojeSP());
  const cobranca = vencidas.at(-1) ?? abertas[0] ?? null;
  return { a, cobranca, vencida: vencidas.length > 0 };
}
