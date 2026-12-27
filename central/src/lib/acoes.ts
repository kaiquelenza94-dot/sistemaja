"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { resumo } from "@/lib/api";
import { asaas, asaasLigado, confereAssinatura, ErroAsaas, EVENTOS } from "@/lib/asaas";
import { cancelar, Recusa } from "@/lib/assinar";
import { rodaDepois, rodaTarefas } from "@/lib/avisos";
import { banco, config, pega, type Assinatura } from "@/lib/banco";
import { centavos, ehUuid, paraCodigo } from "@/lib/formato";
import { carteira, convida, salvaProduto } from "@/lib/revenda";
import { exigeDono, login } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

export type Estado = { erro?: string; certo?: string; segredo?: string; link?: string };
class Aviso extends Error {}

/** Confere o dono, roda e transforma o erro em texto. Erro inesperado vai para o registro, não para a tela. */
async function comoDono(faz: () => Promise<Estado>): Promise<Estado> {
  await exigeDono();
  try { const r = await faz(); revalidatePath("/painel", "layout"); return r; } catch (e) {
    if (e instanceof Aviso || e instanceof ErroAsaas || e instanceof Recusa) return { erro: e.message };
    if ((e as { code?: string }).code === "23505") return { erro: "Já existe outro com este endereço ou código." };
    console.error("painel", e);
    return { erro: "Não consegui salvar. Tente de novo." };
  }
}
const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const id = (f: FormData, k = "id") => { const v = t(f, k); if (!ehUuid(v)) throw new Aviso("Não encontrei este item. Atualize a página."); return v; };
const codigo = (v: string) => { const c = paraCodigo(v); if (!c) throw new Aviso("Use letras e números no endereço."); return c; };
/** Só https, para o aviso e o segredo não viajarem abertos. No teste local, vale http para a própria máquina. */
function endereco(v: string) {
  if (!v) return "";
  try { const u = new URL(v); if (u.protocol === "https:" || (u.protocol === "http:" && u.hostname === "localhost" && enderecoDoSite().startsWith("http://localhost"))) return u.toString(); } catch { /* cai no aviso */ }
  throw new Aviso("O endereço precisa começar com https://");
}
function marca(f: FormData) {
  const nome = t(f, "nome").slice(0, 60), cor = t(f, "cor"), logo = t(f, "logo");
  if (!nome) throw new Aviso("Escreva o nome.");
  if (cor && !/^#[0-9a-f]{6}$/.test(cor)) throw new Aviso("Escolha uma cor da lista.");
  if (logo && (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 400_000)) throw new Aviso("Não consegui usar essa logo. Tente outra imagem.");
  return { nome, cor, logo };
}
const chaveNova = () => `cp_${randomBytes(32).toString("base64url")}`;

export async function entrar(_: Estado, f: FormData): Promise<Estado> {
  const { error } = await (await login()).auth.signInWithPassword({ email: t(f, "email"), password: String(f.get("senha") ?? "") });
  if (error) return { erro: error.code === "invalid_credentials" ? "E-mail ou senha incorretos." : "Não consegui entrar agora. Tente de novo." };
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

export const criarPlano = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 60), valor = centavos(f.get("preco"));
  if (!nome) throw new Aviso("Escreva o nome do plano.");
  if (!(valor >= 500 && valor <= 5_000_000)) throw new Aviso("O preço vai de R$ 5,00 a R$ 50.000,00.");
  await pega(banco().from("planos").insert({ sistema_id: id(f), nome, codigo: codigo(nome), centavos: valor }));
  return { certo: "Plano criado." };
});
export const salvarPlano = async (_: Estado, f: FormData) => comoDono(async () => {
  const valor = centavos(f.get("preco"));
  if (!(valor >= 500 && valor <= 5_000_000)) throw new Aviso("O preço vai de R$ 5,00 a R$ 50.000,00.");
  await pega(banco().from("planos").update({ centavos: valor, ativo: f.get("ativo") === "on" }).eq("id", id(f)));
  return { certo: "Salvo. O preço novo vale para quem assinar a partir de agora." };
});

export const salvarRevendedor = async (_: Estado, f: FormData) => comoDono(async () => {
  const nome = t(f, "nome").slice(0, 80), tipo = t(f, "tipo") === "fixo" ? "fixo" : "percentual", v = centavos(f.get("valor")), taxa = centavos(f.get("taxa")) / 100;
  if (!nome) throw new Aviso("Escreva o nome do revendedor.");
  if (!(v >= 0) || (tipo === "percentual" && v > 9000)) throw new Aviso(tipo === "percentual" ? "A comissão vai até 90%." : "Escreva o valor da comissão.");
  if (!(taxa >= 1 && taxa <= 90)) throw new Aviso("Sua taxa vai de 1 a 90%.");
  const dados = { nome, email: t(f, "email").slice(0, 200), carteira: await carteira(t(f, "carteira")), tipo, valor: tipo === "percentual" ? v / 100 : v, taxa, ativo: f.get("ativo") !== null || !f.get("id") };
  const db = banco();
  await pega(f.get("id") ? db.from("revendedores").update(dados).eq("id", id(f)) : db.from("revendedores").insert({ ...dados, codigo: codigo(nome) }));
  return { certo: f.get("id") ? "Salvo. Vale para as próximas vendas." : "Revendedor cadastrado." };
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
