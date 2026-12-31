import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { asaas, asaasLigado, ErroAsaas } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";
import { banco, config, pega, type Plano, type Revendedor, type Sistema } from "@/lib/banco";
import { cofreLigado, guarda } from "@/lib/cofre";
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

/** Quanto o revendedor recebe por mês de um plano do dono, estimado pela tarifa do Pix. Sem ele, vale a comissão do plano. */
export function suaParte(p: Pick<Plano, "centavos" | "comissao">, r?: Pick<Revendedor, "tipo" | "valor">) {
  if (r && Number(r.valor) > 0 && r.tipo === "fixo") return Number(r.valor);
  return Math.round(((p.centavos - 199) * (Number(r?.valor) || Number(p.comissao))) / 100);
}
/** O que um sistema oferece a quem quer revender: planos com comissão e planos que deixam vender sistemas próprios. */
export async function ofertas(slug?: string) {
  const q = banco().from("sistemas").select("*, planos(*)").eq("ativo", true), l = await pega<(Sistema & { planos: Plano[] })[]>((slug ? q.eq("slug", slug) : q).order("nome"));
  return l.map((s) => { const p = s.planos.filter((x) => x.ativo && !x.revendedor_id).sort((a, b) => a.centavos - b.centavos); return { s, comComissao: p.filter((x) => x.comissao), deRevenda: p.filter((x) => x.vagas > 0) }; }).filter((x) => x.comComissao.length || x.deRevenda.length);
}

export type Dados = { nome: string; documento: string; nascimento: string; tipo: string; celular: string; renda: number; cep: string; rua: string; numero: string; bairro: string };
/** Cadastro sem convite: abre a conta de recebimento no nome da pessoa e já deixa o saque ligado. Documento e endereço vão só para o Asaas. */
export async function novoRevendedor(user: { id: string; email: string }, d: Dados) {
  const db = banco(), email = user.email.toLowerCase(), doc = d.documento.replace(/\D/g, ""), celular = d.celular.replace(/\D/g, ""), cep = d.cep.replace(/\D/g, ""), pessoa = doc.length === 11;
  if (d.nome.length < 3) throw new Recusa("Escreva o nome completo.");
  if (!pessoa && doc.length !== 14) throw new Recusa("Confira o CPF ou CNPJ.");
  if (pessoa && !(/^\d{4}-\d{2}-\d{2}$/.test(d.nascimento) && d.nascimento < new Date(Date.now() - 18 * 365.25 * 864e5).toISOString().slice(0, 10))) throw new Recusa("Confira a data de nascimento. É preciso ter 18 anos.");
  if (!pessoa && !["MEI", "LIMITED", "INDIVIDUAL", "ASSOCIATION"].includes(d.tipo)) throw new Recusa("Escolha o tipo da empresa.");
  if (celular.length !== 11) throw new Recusa("Escreva o celular com DDD.");
  if (cep.length !== 8 || !d.rua || !d.numero || !d.bairro) throw new Recusa("Complete o endereço.");
  if (!(d.renda >= 100)) throw new Recusa("Escreva a renda ou o faturamento por mês.");
  if (!asaasLigado() || !cofreLigado() || !(await ofertas()).length) throw new Recusa("As inscrições ainda não estão abertas.", 503);
  // Quem já foi cadastrado pelo dono entra pelo convite: assim ninguém assume o cadastro de outra pessoa
  if ((await pega<unknown[]>(db.from("revendedores").select("id").ilike("email", email.replace(/[%_\\]/g, "\\$&")).limit(1))).length) throw new Recusa("Este e-mail já tem cadastro de revendedor. Use o convite que você recebeu ou peça um novo.", 409);
  const id = randomUUID();
  let conta: { walletId: string; apiKey?: string };
  // Uma tentativa anterior pode ter aberto a conta e caído antes de gravar aqui. A chave só aparece na criação: nesse caso o dono liga o saque depois
  const ja = (await asaas<{ data: { walletId: string; email: string; cpfCnpj: string }[] }>(`/accounts?cpfCnpj=${doc}&limit=10`)).data.find((x) => x.cpfCnpj.replace(/\D/g, "") === doc);
  if (ja) {
    if (ja.email.toLowerCase() !== email) throw new Recusa("Este CPF ou CNPJ já tem cadastro com outro e-mail.", 409);
    conta = { walletId: ja.walletId };
  } else {
    try {
      conta = await asaas("/accounts", { corpo: { name: d.nome, email, cpfCnpj: doc, ...(pessoa ? { birthDate: d.nascimento } : { companyType: d.tipo }), mobilePhone: celular, incomeValue: d.renda / 100, address: d.rua, addressNumber: d.numero, province: d.bairro, postalCode: cep } });
    } catch (e) {
      if (!(e instanceof ErroAsaas) || e.status !== 400) throw e;
      console.error("conta de revendedor recusada", e.message);
      throw new Recusa(/asaas/i.test(e.message) ? "Não consegui abrir a sua conta de recebimento. Confira os dados ou fale com o suporte." : e.message);
    }
  }
  const codigo = `${paraCodigo(d.nome).slice(0, 30).replace(/-$/, "")}-${randomBytes(2).toString("hex")}`;
  await pega(db.from("revendedores").insert({ id, codigo, nome: d.nome.slice(0, 80), email, carteira: conta.walletId, tipo: "percentual", valor: 0, taxa: (await config()).taxa, user_id: user.id, conta_chave: conta.apiKey ? guarda(conta.apiKey, id) : "" }));
}
