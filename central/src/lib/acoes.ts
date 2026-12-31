"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { resumo } from "@/lib/api";
import { asaas, asaasLigado, confereAssinatura, EVENTOS } from "@/lib/asaas";
import { cancelar } from "@/lib/assinar";
import { rodaDepois, rodaTarefas } from "@/lib/avisos";
import { banco, config, pega, type Assinatura } from "@/lib/banco";
import { centavos } from "@/lib/formato";
import { Aviso, codigo, endereco, id, marca, preco, t, tenta, type Estado } from "@/lib/formulario";
import { cofreLigado, guarda } from "@/lib/cofre";
import { confereChave, contaDoDono, sacar } from "@/lib/saque";
import { carteira, convida, salvaProduto } from "@/lib/revenda";
import { exigeDono, login } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

/** Confere o dono antes de qualquer ação do painel. */
async function comoDono(faz: () => Promise<Estado>): Promise<Estado> {
  await exigeDono();
  return tenta("/painel", faz);
}
const chaveNova = () => `cp_${randomBytes(32).toString("base64url")}`;

export async function entrar(_: Estado, f: FormData): Promise<Estado> {
  const { error } = await (await login()).auth.signInWithPassword({ email: t(f, "email"), password: String(f.get("senha") ?? "") });
  if (error) return { erro: error.code === "email_not_confirmed" ? "Confirme o seu e-mail pelo link que mandamos." : error.code === "invalid_credentials" ? "E-mail ou senha incorretos." : "Não consegui entrar agora. Tente de novo." };
  redirect("/painel");
}
export async function sair() { await (await login()).auth.signOut(); redirect("/entrar"); }

export const criarSistema = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 60), chave = chaveNova();
  if (!nome) throw new Aviso("Escreva o nome do sistema.");
  await pega(banco().from("sistemas").insert({ nome, slug: codigo(nome), chave_hash: resumo(chave), avisos_segredo: `cs_${randomBytes(32).toString("base64url")}` }));
  return { certo: `${nome} foi criado. Abra o sistema para cadastrar os planos.`, segredo: chave };
});
export const salvarSistema = async (_: Estado, f: FormData) => comoDono(async () => {
  const propria = f.get("propria") === "on", m = marca(f);
  await pega(banco().from("sistemas").update({ nome: m.nome, cor: propria ? m.cor || "#0c1510" : "", logo: propria ? m.logo : "" }).eq("id", id(f)));
  return { certo: "Salvo." };
});
export const salvarLigacao = async (_: Estado, f: FormData) => comoDono(async () => {
  await pega(banco().from("sistemas").update({ avisos_url: endereco(t(f, "avisos_url")), volta_url: endereco(t(f, "volta_url")) }).eq("id", id(f)));
  return { certo: "Salvo." };
});
export const trocarChave = async (_: Estado, f: FormData) => comoDono(async () => {
  const chave = chaveNova();
  await pega(banco().from("sistemas").update({ chave_hash: resumo(chave) }).eq("id", id(f)));
  return { certo: "A chave antiga parou de funcionar.", segredo: chave };
});
export const ligarSistema = async (_: Estado, f: FormData) => comoDono(async () => {
  const ativo = f.get("ativo") === "1";
  await pega(banco().from("sistemas").update({ ativo }).eq("id", id(f)));
  return { certo: ativo ? "Vendas abertas." : "Vendas pausadas. Quem já assina continua." };
});

/** Comissão vazia = o produto não aparece para quem quer revender. */
function revenda(f: FormData) {
  const c = t(f, "comissao"), comissao = c ? centavos(c) / 100 : null, vagas = Number(t(f, "vagas") || 0);
  if (comissao !== null && !(comissao >= 1 && comissao <= 90)) throw new Aviso("A comissão do parceiro vai de 1 a 90%.");
  if (!Number.isInteger(vagas) || vagas < 0 || vagas > 1000) throw new Aviso("Use de 0 a 1000 sistemas.");
  return { comissao, vagas };
}
export const criarPlano = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 60), centavos = preco(f);
  if (!nome) throw new Aviso("Escreva o nome do produto.");
  await pega(banco().from("planos").insert({ sistema_id: id(f, "sistema"), nome, codigo: codigo(nome), centavos, ...revenda(f) }));
  return { certo: "Produto cadastrado. O link de venda já está na lista." };
});
export const salvarPlano = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 60), centavos = preco(f);
  if (!nome) throw new Aviso("Escreva o nome do produto.");
  await pega(banco().from("planos").update({ nome, centavos, ativo: f.get("ativo") === "on", ...revenda(f) }).eq("id", id(f)).is("revendedor_id", null));
  return { certo: "Salvo. Preço e comissão novos valem para quem assinar a partir de agora." };
});

export const salvarRevendedor = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 80), tipo = t(f, "tipo") === "fixo" ? "fixo" : "percentual", v = centavos(f.get("valor")), taxa = centavos(f.get("taxa")) / 100;
  if (!nome) throw new Aviso("Escreva o nome do revendedor.");
  if (!(v >= 0) || (tipo === "percentual" && v > 9000)) throw new Aviso(tipo === "percentual" ? "A comissão vai até 90%." : "Escreva o valor da comissão.");
  if (!(taxa >= 1 && taxa <= 90)) throw new Aviso("Sua taxa vai de 1 a 90%.");
  const dados = { nome, email: t(f, "email").slice(0, 200), carteira: await carteira(t(f, "carteira")), tipo, valor: tipo === "percentual" ? v / 100 : v, taxa, ativo: f.get("ativo") !== null || !f.get("id") };
  const db = banco(), chave = t(f, "conta_chave");
  if (chave) {
    if (!cofreLigado()) throw new Aviso("Falta configurar o COFRE_SEGREDO no servidor para guardar a chave com segurança.");
    await confereChave(chave, dados.carteira);
  }
  if (f.get("id")) {
    const antes = await pega<{ carteira: string }>(db.from("revendedores").select("carteira").eq("id", id(f)).single());
    // Mudou a carteira: a chave antiga é de outra conta e não serve mais
    if (chave || antes.carteira !== dados.carteira) Object.assign(dados, { conta_chave: chave ? guarda(chave, id(f)) : "" });
  }
  await pega(f.get("id") ? db.from("revendedores").update(dados).eq("id", id(f)) : db.from("revendedores").insert({ ...dados, codigo: codigo(nome) }));
  return { certo: f.get("id") ? "Salvo. Vale para as próximas vendas." : "Revendedor cadastrado." };
});
export const salvarLimites = async (_: Estado, f: FormData) => comoDono(async () => {
  const eu = id(f), linhas = [...f.entries()].filter(([k]) => k.startsWith("limite-")).map(([k, v]) => ({ revendedor_id: eu, sistema_id: k.slice(7), quantos: Number(v || 0) }));
  if (linhas.some((x) => !Number.isInteger(x.quantos) || x.quantos < 0 || x.quantos > 1000)) throw new Aviso("Use de 0 a 1000 sistemas.");
  await pega(banco().from("limites").upsert(linhas));
  return { certo: "Salvo. O que ele já vende continua." };
});
export const convidarRevendedor = async (_: Estado, f: FormData) => comoDono(async () => {
  const r = await pega<{ id: string; nome: string; email: string }>(banco().from("revendedores").select("id, nome, email").eq("id", id(f)).single());
  if (!r.email) throw new Aviso("Escreva o e-mail do revendedor no cadastro. É com ele que a pessoa entra.");
  return { certo: `Mande este link só para ${r.nome}. Vale por 30 dias e serve uma vez.`, link: await convida(r.id) };
});
export const tirarAcesso = async (_: Estado, f: FormData) => comoDono(async () => {
  await pega(banco().from("revendedores").update({ user_id: null, convite: null, convite_ate: null }).eq("id", id(f)));
  return { certo: "Este revendedor não entra mais no painel." };
});
export const criarProduto = async (_: Estado, f: FormData) => comoDono(async () => {
  const revendedor = await pega<{ id: string; codigo: string }>(banco().from("revendedores").select("id, codigo").eq("id", id(f)).single());
  await salvaProduto({ sistema: id(f, "sistema"), revendedor, nome: t(f, "nome"), centavos: centavos(f.get("preco")) });
  return { certo: "Sistema cadastrado. O link de venda está na lista." };
});

const assinatura = (f: FormData) => pega<Assinatura>(banco().from("assinaturas").select("*").eq("id", id(f)).single());
export const cancelarAssinatura = async (_: Estado, f: FormData) => comoDono(async () => {
  await cancelar(await assinatura(f));
  after(rodaDepois);
  return { certo: "Cancelada. O acesso vai até o fim do período pago." };
});
export const conferirAssinatura = async (_: Estado, f: FormData) => comoDono(async () => {
  const a = await assinatura(f);
  if (!a.asaas_assinatura) throw new Aviso("A cobrança desta assinatura ainda não foi criada.");
  await confereAssinatura(a.asaas_assinatura);
  after(rodaDepois);
  return { certo: "Conferido com o Asaas." };
});
export const reenviarAviso = async (_: Estado, f: FormData) => comoDono(async () => {
  await pega(banco().from("avisos").update({ proxima: new Date().toISOString(), tentativas: 0 }).eq("id", id(f)).is("entregue_em", null));
  const r = await rodaTarefas();
  return r.falhas ? { erro: "O sistema ainda não aceitou o aviso." } : { certo: "Aviso entregue." };
});

export const salvarMarca = async (_: Estado, f: FormData) => comoDono(async () => {
  const m = marca(f);
  await pega(banco().from("config").update({ nome: m.nome, cor: m.cor || "#0c1510", logo: m.logo, recebedor: t(f, "recebedor").slice(0, 100) }).eq("id", true));
  return { certo: "Marca salva." };
});
export const salvarRegras = async (_: Estado, f: FormData) => comoDono(async () => {
  const [tolerancia, lembrete] = ["tolerancia", "lembrete"].map((k) => Number(t(f, k)));
  const taxa = centavos(f.get("taxa")) / 100;
  if (!(taxa >= 1 && taxa <= 90)) throw new Aviso("Sua taxa vai de 1 a 90%.");
  if (![tolerancia, lembrete].every((n) => Number.isInteger(n) && n >= 0 && n <= 30)) throw new Aviso("Use de 0 a 30 dias.");
  await pega(banco().from("config").update({ tolerancia, lembrete, emails_asaas: f.get("emails_asaas") === "on", taxa }).eq("id", true));
  after(rodaDepois);
  return { certo: "Salvo." };
});
/** Liga ou desliga a antecipação do cartão e o ganho da central nela. Vale para as vendas seguintes. */
export const salvarAntecipacao = async (_: Estado, f: FormData) => comoDono(async () => {
  const antecipar = f.get("antecipar") === "on", taxa = centavos(f.get("taxa_antecipacao")) / 100, margem = centavos(f.get("margem_antecipacao")) / 100;
  if (!(taxa >= 0 && taxa <= 20)) throw new Aviso("A taxa vai de 0 a 20% ao mês.");
  if (!(margem >= 0 && margem <= 5)) throw new Aviso("O seu ganho vai de 0 a 5%.");
  // Com ganho, a divisão muda antes de antecipar: quem pede é a central, e a automática do Asaas fica desligada para não passar na frente
  await asaas("/anticipations/configurations", { metodo: "PUT", corpo: { creditCardAutomaticEnabled: antecipar && !margem } });
  await pega(banco().from("config").update({ antecipar, taxa_antecipacao: taxa, margem_antecipacao: margem }).eq("id", true));
  return { certo: antecipar ? "Antecipação ligada. Vale para as próximas vendas que o Asaas aprovar." : "Antecipação desligada. O que já foi antecipado não muda." };
});
/** WhatsApp ou e-mail que os revendedores chamam. */
export const salvarSuporte = async (_: Estado, f: FormData) => comoDono(async () => {
  const v = t(f, "suporte").slice(0, 200), n = v.replace(/\D/g, "").replace(/^0+/, ""), email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  if (v && !email && (n.length < 10 || n.length > 13)) throw new Aviso("Escreva o WhatsApp com DDD ou um e-mail.");
  await pega(banco().from("config").update({ suporte: !v || email ? v : n.length <= 11 ? `55${n}` : n }).eq("id", true));
  return { certo: v ? "Salvo. O botão já aparece para os revendedores." : "Salvo. O botão de suporte saiu do painel deles." };
});
/** Cadastra no Asaas o endereço que recebe os avisos de pagamento. */
export const ligarAvisos = async () => comoDono(async () => {
  if (!asaasLigado()) throw new Aviso("Falta a chave do Asaas ou a senha dos avisos na hospedagem.");
  const user = await exigeDono(), url = `${enderecoDoSite()}/api/asaas/webhook`;
  const ja = (await asaas<{ data: { id: string; url: string }[] }>("/webhooks?limit=100")).data.find((w) => w.url === url);
  await asaas(ja ? `/webhooks/${ja.id}` : "/webhooks", { metodo: ja ? "PUT" : "POST", corpo: {
    name: "PagLiber", url, email: user.email, sendType: "SEQUENTIALLY", interrupted: false, enabled: true, apiVersion: 3, authToken: process.env.ASAAS_WEBHOOK_TOKEN, events: EVENTOS } });
  return { certo: "Avisos ligados. O Asaas já conta para a central o que for pago." };
});
/** Põe a logo e a cor na página do Asaas em que o cliente digita o cartão. */
export const levarMarca = async () => comoDono(async () => {
  const c = await config(), corpo = new FormData();
  if (!c.logo) throw new Aviso("Salve a sua logo primeiro.");
  corpo.set("logoBackgroundColor", "#ffffff"); corpo.set("infoBackgroundColor", c.cor); corpo.set("fontColor", "#ffffff"); corpo.set("enabled", "true");
  corpo.set("logoFile", new Blob([Buffer.from(c.logo.split(",")[1], "base64")], { type: "image/png" }), "logo.png");
  await asaas("/myAccount/paymentCheckoutConfig/", { corpo });
  return { certo: "Logo enviada. O Asaas pode analisar antes de mostrar." };
});
/** Saque da conta do dono, sempre para o Pix do CPF ou CNPJ dela. */
export const sacarDoDono = async (_: Estado, f: FormData) => comoDono(async () => { await sacar(contaDoDono(), id(f, "pedido"), centavos(f.get("valor"))); return { certo: "Saque pedido. Ele aparece na lista abaixo." }; });
