import "server-only";
import { asaas, asaasLigado, cancelaNoAsaas, confereAssinatura, ErroAsaas } from "@/lib/asaas";
import { banco, config, pega, type Assinatura, type Plano, type Revendedor, type Sistema } from "@/lib/banco";
import { hojeSP } from "@/lib/formato";

/** Erro que pode ser mostrado a quem pediu. */
export class Recusa extends Error { constructor(m: string, public status = 400) { super(m); } }
export type Pedido = { nome: string; email: string; documento: string; ref?: string | null; revendedor?: string | null; origem?: string | null };

/** Cria a assinatura mensal aqui e no Asaas, já com a parte do revendedor. Repetir o mesmo pedido devolve a mesma assinatura. */
export async function assinar(sistema: Sistema, plano: Plano, p: Pedido): Promise<Assinatura> {
  if (!asaasLigado()) throw new Recusa("O pagamento ainda não foi ligado.", 503);
  if (!sistema.ativo || !plano.ativo) throw new Recusa("Este plano não está mais à venda.", 410);
  const nome = p.nome.trim().slice(0, 100), email = p.email.trim().toLowerCase(), doc = p.documento.replace(/\D/g, ""), ref = p.ref?.trim() || null, db = banco();
  if (nome.length < 2) throw new Recusa("Escreva o nome completo.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new Recusa("Confira o e-mail.");
  if (doc.length !== 11 && doc.length !== 14) throw new Recusa("Confira o CPF ou CNPJ.");
  if (ref && ref.length > 200) throw new Recusa("O código do cliente é longo demais.");

  if (ref) {
    const ja = await pega<Assinatura | null>(db.from("assinaturas").select("*").eq("sistema_id", sistema.id).eq("ref", ref).eq("cancelada", false).maybeSingle());
    if (ja) return retoma(ja, plano, doc);
  }
  let rev: Revendedor | null = null;
  // Sistema do próprio revendedor: a venda é sempre dele, e a parte do dono é a taxa
  const dele = !!plano.revendedor_id;
  if (dele || p.revendedor) {
    const q = db.from("revendedores").select("*").eq("ativo", true);
    rev = await pega<Revendedor | null>((dele ? q.eq("id", plano.revendedor_id!) : q.eq("codigo", p.revendedor!)).maybeSingle());
    if (rev && dele && p.revendedor && p.revendedor !== rev.codigo) throw new Recusa("Este sistema é de outro revendedor.", 409);
    // A comissão combinada com ele vale antes da do plano
    if (rev && !dele && !Number(rev.valor) && plano.comissao) rev = { ...rev, tipo: "percentual", valor: Number(plano.comissao) };
    if (rev && !dele && !Number(rev.valor)) throw new Recusa("Este revendedor não vende este plano.", 409);
    if (!rev) throw new Recusa("Este link de revenda não está mais ativo.", 404);
    if (!dele && rev.tipo === "fixo" && rev.valor > plano.centavos * 0.8) throw new Recusa("A comissão deste revendedor é maior do que este plano permite.", 409);
  }
  // CPF não é guardado aqui: quem reconhece a pessoa é o Asaas
  const cliente = (await asaas<{ data: { id: string }[] }>(`/customers?cpfCnpj=${doc}&email=${encodeURIComponent(email)}&limit=1`)).data[0]?.id ?? null;
  if (!ref && cliente) {
    const ja = await pega<Assinatura[]>(db.from("assinaturas").select("*").eq("asaas_cliente", cliente).eq("plano_id", plano.id).is("ref", null).eq("cancelada", false).limit(1));
    if (ja[0]) return ja[0];
  }
  if (p.origem) {
    const { count, error } = await db.from("assinaturas").select("id", { count: "exact", head: true }).eq("origem", p.origem).is("pago_ate", null).gt("criado_em", new Date(Date.now() - 3600_000).toISOString());
    if (error) throw new Error(error.message);
    if ((count ?? 0) >= 8) throw new Recusa("Muitas tentativas seguidas. Tente de novo em uma hora.", 429);
  }
  let nova: Assinatura;
  try {
    nova = await pega<Assinatura>(db.from("assinaturas").insert({
      sistema_id: sistema.id, plano_id: plano.id, revendedor_id: rev?.id ?? null, ref, nome, email, centavos: plano.centavos,
      comissao_tipo: dele ? "percentual" : rev?.tipo ?? null, comissao_valor: dele ? 100 - Number(rev!.taxa) : rev?.valor ?? null, origem: p.origem ?? null,
    }).select("*").single());
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Recusa("Este pedido já está em andamento. Tente de novo em instantes.", 409);
    throw e;
  }
  return leva(nova, plano, sistema, rev?.carteira ?? null, doc, cliente);
}

/** O cliente já tem assinatura: devolve a mesma, terminando a criação se ela parou no meio. */
async function retoma(a: Assinatura, plano: Plano, doc: string) {
  if (a.plano_id !== plano.id) throw new Recusa("Este cliente já tem uma assinatura em outro plano. Cancele a atual antes.", 409);
  if (a.asaas_assinatura) return a;
  if (Date.now() - new Date(a.criado_em).getTime() < 60_000) throw new Recusa("Este pedido já está em andamento. Tente de novo em instantes.", 409);
  const db = banco();
  const sistema = await pega<Sistema>(db.from("sistemas").select("*").eq("id", a.sistema_id).single());
  const rev = a.revendedor_id ? await pega<Revendedor>(db.from("revendedores").select("*").eq("id", a.revendedor_id).single()) : null;
  return leva(a, plano, sistema, rev?.carteira ?? null, doc, null);
}

async function leva(a: Assinatura, plano: Plano, sistema: Sistema, carteira: string | null, doc: string, cliente: string | null): Promise<Assinatura> {
  const db = banco();
  try {
    // Se uma tentativa anterior chegou a criar lá e caiu antes de gravar aqui, aproveita
    let feita = (await asaas<{ data: { id: string; customer: string; deleted?: boolean }[] }>(`/subscriptions?externalReference=${a.id}&limit=1`)).data.find((x) => !x.deleted);
    if (!feita) {
      cliente ??= (await asaas<{ id: string }>("/customers", { corpo: { name: a.nome, email: a.email, cpfCnpj: doc, notificationDisabled: !(await config()).emails_asaas } })).id;
      feita = { customer: cliente, ...(await asaas<{ id: string }>("/subscriptions", { corpo: {
        customer: cliente, billingType: "UNDEFINED", value: a.centavos / 100, nextDueDate: await primeiroVencimento(a), cycle: "MONTHLY",
        description: plano.revendedor_id ? plano.nome : `${sistema.nome}: ${plano.nome}`, externalReference: a.id,
        ...(carteira ? { split: [{ walletId: carteira, ...(a.comissao_tipo === "fixo" ? { fixedValue: Number(a.comissao_valor) / 100 } : { percentualValue: Number(a.comissao_valor) }) }] } : {}),
      } })) };
    }
    if (!(await pega<boolean>(db.rpc("liga_assinatura", { p_id: a.id, p_cliente: feita.customer, p_assinatura: feita.id })))) {
      const atual = await pega<Assinatura>(db.from("assinaturas").select("*").eq("id", a.id).single());
      if (atual.asaas_assinatura !== feita.id) await cancelaNoAsaas(feita.id);
      return atual;
    }
    await confereAssinatura(feita.id).catch((e) => console.error("primeira cobrança", e)); // o aviso do Asaas também traz
    return { ...a, asaas_cliente: feita.customer, asaas_assinatura: feita.id };
  } catch (e) {
    // O Asaas recusou os dados: não fica nada pela metade. Queda de rede fica para retomar.
    if (e instanceof ErroAsaas && e.status >= 400 && e.status < 500) {
      await db.from("assinaturas").delete().eq("id", a.id).is("asaas_assinatura", null);
      throw new Recusa(e.message);
    }
    throw e;
  }
}

/** Quem cancelou e voltou antes do fim do período pago só paga de novo quando ele acabar. */
async function primeiroVencimento(a: Assinatura) {
  if (!a.ref) return hojeSP();
  const [antes] = await pega<{ pago_ate: string }[]>(banco().from("assinaturas").select("pago_ate").eq("sistema_id", a.sistema_id).eq("ref", a.ref).eq("cancelada", true)
    .gt("pago_ate", new Date().toISOString()).order("pago_ate", { ascending: false }).limit(1));
  return hojeSP(antes ? new Date(antes.pago_ate).getTime() - 1 : Date.now());
}

export async function cancelar(a: Assinatura) {
  if (a.cancelada) return;
  if (!a.asaas_assinatura) { await pega(banco().from("assinaturas").update({ cancelada: true, cancelada_em: new Date().toISOString() }).eq("id", a.id).is("asaas_assinatura", null)); return; }
  await cancelaNoAsaas(a.asaas_assinatura);
  await pega(banco().rpc("encerra", { p_assinatura: a.asaas_assinatura }));
}
