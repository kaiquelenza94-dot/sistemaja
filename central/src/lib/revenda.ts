import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { asaas, asaasLigado } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";
import { banco, pega, type Plano } from "@/lib/banco";
import { ehUuid, paraCodigo } from "@/lib/formato";
import { enderecoDoSite } from "@/lib/site";

/** Confere o código da carteira de quem vai receber parte das vendas. */
export async function carteira(v: string) {
  const c = v.trim().toLowerCase();
  if (!ehUuid(c)) throw new Recusa("Confira o código da carteira. Ele tem este formato: 1a2b3c4d-1a2b-1a2b-1a2b-1a2b3c4d5e6f.");
  if (asaasLigado() && (await asaas<{ data: { id: string }[] }>("/wallets/")).data.some((w) => w.id === c)) throw new Recusa("Esta carteira é a da sua própria conta. Use a carteira da conta Asaas do revendedor.");
  return c;
}
/** Cria ou atualiza um sistema que o revendedor vende. O código nunca passa de um revendedor para outro. */
export async function salvaProduto(p: { sistema: string; revendedor: { id: string; codigo: string }; codigo?: string; nome: string; centavos: number; ativo?: boolean }) {
  const db = banco(), nome = p.nome.trim().slice(0, 60), codigo = p.codigo ? paraCodigo(p.codigo) : paraCodigo(`${paraCodigo(nome)}-${p.revendedor.codigo}`);
  if (!nome || !codigo) throw new Recusa("Escreva o nome do sistema.");
  if (!(Number.isInteger(p.centavos) && p.centavos >= 500 && p.centavos <= 5_000_000)) throw new Recusa("O preço vai de R$ 5,00 a R$ 50.000,00.");
  const dados = { nome, centavos: p.centavos, ativo: p.ativo ?? true };
  const ja = await pega<Plano | null>(db.from("planos").select("*").eq("sistema_id", p.sistema).eq("codigo", codigo).maybeSingle());
  if (ja && ja.revendedor_id !== p.revendedor.id) throw new Recusa("Este código já é de outro plano.", 409);
  return pega<Plano>(ja ? db.from("planos").update(dados).eq("id", ja.id).select("*").single() : db.from("planos").insert({ ...dados, sistema_id: p.sistema, revendedor_id: p.revendedor.id, codigo }).select("*").single());
}

export const resumoDoConvite = (c: string) => createHash("sha256").update(c).digest("hex");
/** Link para o revendedor criar a senha do painel. Vale 30 dias e uma vez só; um convite novo cancela o anterior. */
export async function convida(id: string) {
  const codigo = randomBytes(24).toString("base64url");
  await pega(banco().from("revendedores").update({ convite: resumoDoConvite(codigo), convite_ate: new Date(Date.now() + 30 * 864e5).toISOString() }).eq("id", id));
  return `${enderecoDoSite()}/convite/${codigo}`;
}
