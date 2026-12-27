import "server-only";
import { asaas, asaasLigado, ErroAsaas } from "@/lib/asaas";
import { Recusa } from "@/lib/assinar";
import { banco, pega, type Revendedor } from "@/lib/banco";
import { abre } from "@/lib/cofre";
import { brl } from "@/lib/formato";

type Transferencia = { id: string; dateCreated: string; value: number; status: string; externalReference?: string | null };
export type Pendente = { total: number; dias: { dia: string | null; forma: string; antecipada: boolean; vendas: number; valor: number }[] };
export type Saque = { id: string; dia: string; centavos: number; estado: string };
/** De quem é o dinheiro: a conta Asaas do dono (id vazio) ou a de um revendedor. Sem chave = saque ainda não ligado. */
export type Conta = { id: string | null; quem: string; chave: () => string | null };
export const contaDoDono = (): Conta => ({ id: null, quem: "dono", chave: () => (asaasLigado() ? process.env.ASAAS_API_KEY! : null) });
export const contaDoRevendedor = (r: Revendedor): Conta => ({ id: r.id, quem: r.codigo, chave: () => (r.conta_chave ? abre(r.conta_chave, r.id) : null) });
const cent = (v: number) => Math.round(v * 100);
const transferencias = (chave: string) => asaas<{ data: Transferencia[] }>("/transfers?limit=50", { chave }).then((r) => r.data);

/** Confere que a chave é mesmo da conta que recebe a parte do revendedor. */
export async function confereChave(chave: string, carteira: string) {
  const l = await asaas<{ data: { id: string }[] }>("/wallets/", { chave }).catch((e) => { if (e instanceof ErroAsaas && [401, 403].includes(e.status)) throw new Recusa("O Asaas não aceitou esta chave. Confira se copiou inteira."); throw e; });
  if (!l.data.some((w) => w.id === carteira)) throw new Recusa("Esta chave é de outra conta. Use a chave da conta que tem a carteira deste cadastro.");
}

/** Saldo e saques vêm na hora da conta de quem pergunta; o pendente vem das vendas que ainda não liberaram. */
export async function financeiro(c: Conta) {
  const pendente = await pega<Pendente>(banco().rpc("pendente", { p_rev: c.id }));
  try {
    const chave = c.chave();
    if (!chave) return { pendente, conta: null, falha: false };
    const [saldo, l] = await Promise.all([asaas<{ balance: number }>("/finance/balance", { chave }), transferencias(chave)]);
    return { pendente, falha: false, conta: { disponivel: cent(saldo.balance), saques: l.map((t): Saque => ({ id: t.id, dia: t.dateCreated, centavos: cent(t.value), estado: t.status })) } };
  } catch (e) { console.error("saldo", c.quem, e instanceof Error ? e.message : e); return { pendente, conta: null, falha: true }; }
}

/** Manda o saldo para o Pix do próprio titular. O destino é sempre o CPF ou CNPJ da conta: quem descobrir a senha do painel não consegue desviar. */
export async function sacar(c: Conta, pedido: string, centavos: number) {
  const db = banco(), chave = c.chave(), saiu = (id: string, asaas_id: string) => pega(db.from("saques").update({ estado: "enviado", asaas_id }).eq("id", id)), naoSaiu = (id: string) => pega(db.from("saques").delete().eq("id", id));
  if (!chave) throw new Recusa("O saque ainda não foi ligado para você.");
  if (!(centavos >= 100)) throw new Recusa("O saque começa em R$ 1,00.");
  try {
    // Um pedido sem resposta pode ter saído: primeiro confere lá, para nunca sacar duas vezes
    const abertos = db.from("saques").select("id, criado_em").eq("estado", "enviando");
    const aberto = await pega<{ id: string; criado_em: string } | null>((c.id ? abertos.eq("revendedor_id", c.id) : abertos.is("revendedor_id", null)).maybeSingle());
    if (aberto) {
      const foi = (await transferencias(chave)).find((t) => t.externalReference === aberto.id);
      if (!foi && Date.now() - new Date(aberto.criado_em).getTime() < 180_000) throw new Recusa("Um saque ainda está sendo enviado. Espere alguns minutos.");
      if (foi) { await saiu(aberto.id, foi.id); throw new Recusa("O saque anterior já saiu. Confira na lista antes de pedir outro."); }
      await naoSaiu(aberto.id);
    }
    const [{ balance }, dados] = await Promise.all([asaas<{ balance: number }>("/finance/balance", { chave }), asaas<{ cpfCnpj?: string }>("/myAccount/commercialInfo/", { chave })]);
    if (centavos > cent(balance)) throw new Recusa(`Você tem ${brl(cent(balance))} disponível para sacar.`);
    const doc = (dados.cpfCnpj ?? "").replace(/\D/g, "");
    if (doc.length !== 11 && doc.length !== 14) throw new Error("conta sem CPF ou CNPJ");
    try { await pega(db.from("saques").insert({ id: pedido, revendedor_id: c.id, centavos })); } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new Recusa("Este saque já foi pedido. Confira na lista.");
      throw e;
    }
    let t: Transferencia;
    try {
      t = await asaas<Transferencia>("/transfers", { chave, corpo: { value: centavos / 100, operationType: "PIX", pixAddressKey: doc, pixAddressKeyType: doc.length === 11 ? "CPF" : "CNPJ", description: "Saque PagLiber", externalReference: pedido } });
    } catch (e) {
      if (e instanceof ErroAsaas && e.status >= 400 && e.status < 500) { await naoSaiu(pedido); console.error("saque recusado", c.quem, e.message); throw new Recusa("O saque não foi aceito e nada saiu do seu saldo. Confira se o seu CPF ou CNPJ é uma chave Pix no seu banco."); }
      throw e;
    }
    await saiu(pedido, t.id);
  } catch (e) {
    if (e instanceof Recusa) throw e;
    console.error("saque", c.quem, e instanceof Error ? e.message : e);
    throw new Recusa("Não tive resposta agora. Confira a lista de saques antes de pedir de novo.");
  }
}
