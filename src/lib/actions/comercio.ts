"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { validCpf } from "@/lib/clinica";
import { validCnpj } from "@/lib/imobiliaria";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { parseMoney } from "@/lib/format";
import { BONUS_CRITERIA, CONTACT_KINDS, FIELD_KINDS, INVOICE_KINDS, INVOICE_STATUS, JOBS, METHOD_KINDS, METRICS, MODULES, PROMO_KINDS, SEGMENTS, TAX_REGIMES, ACCOUNT_KINDS, type Opts } from "@/lib/comercio";
import { SCREENS, FIXED_SCREENS } from "@/lib/comercio-menu";
import { getUser } from "@/lib/supabase/server";

const uuid = (f: FormData, k: string) => (/^[0-9a-f-]{36}$/.test(str(f, k)) ? str(f, k) : null);
const on = (f: FormData, k: string) => ["on", "1"].includes(str(f, k));
const has = (l: readonly (readonly unknown[])[], v: string) => l.some(([k]) => k === v);
const money = (f: FormData, k: string) => (str(f, k) ? parseMoney(str(f, k).replace(/[^\d,.-]/g, "")) : null);
const num = (f: FormData, k: string) => Number(str(f, k).replace(/\./g, "").replace(",", ".")) || 0;
const lines = (f: FormData, k: string) => str(f, k).split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
const json = <T,>(f: FormData, k: string, def: T): T => { try { return JSON.parse(str(f, k)) as T; } catch { return def; } };
const fail = (f: FormData, message: string): never => done(f, { message });

/** Só confere que a pessoa entrou: quem decide o que cada função pode é o banco, em toda gravação. */
async function ctx(f: FormData) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const sid = uuid(f, "system_id");
  if (!sid) fail(f, "Atualize a página e tente de novo.");
  return { supabase, sid: sid as string };
}
async function call(f: FormData, fn: string, args: (sid: string) => Record<string, unknown>, ok: string) {
  const { supabase, sid } = await ctx(f), { error } = await supabase.rpc(fn, args(sid));
  done(f, error, ok);
}
/** Grava em uma tabela simples. Linha que o banco não deixa mudar volta vazia, e a pessoa fica sabendo. */
async function save(f: FormData, table: string, row: Record<string, unknown>, dup = "Já existe um cadastro igual.") {
  const { supabase, sid } = await ctx(f), id = uuid(f, "id"), t = supabase.from(table);
  const { data, error } = id ? await t.update(row).eq("id", id).eq("system_id", sid).select("id") : await t.insert({ ...row, system_id: sid }).select("id");
  if (error?.code === "23505") fail(f, dup);
  if (!error && !data?.length) fail(f, "Sua função não permite fazer isso.");
  if (error) done(f, error);
  return { supabase, sid, id: data![0].id as string, isNew: !id };
}
/** Exclui; se já foi usado em outro lugar, avisa em vez de dar erro. */
export async function dropRow(f: FormData) {
  const tables = ["shop_categories", "shop_suppliers", "shop_fields", "shop_promos", "shop_coupons", "shop_goals", "shop_bonuses", "shop_quotes", "shop_contacts", "shop_accounts", "shop_methods", "shop_units"], t = str(f, "table"), { supabase, sid } = await ctx(f);
  if (!tables.includes(t)) fail(f, "Ação inválida.");
  const { data, error } = await supabase.from(t).delete().eq("id", str(f, "id")).eq("system_id", sid).select("id");
  if (error?.code === "23503") fail(f, "Esse cadastro já tem movimento. Deixe inativo em vez de excluir.");
  if (!error && !data?.length) fail(f, "Sua função não permite fazer isso.");
  done(f, error, "Excluído.");
}
export async function pickUnit(f: FormData) {
  const { sid } = await ctx(f);
  (await cookies()).set(`loja-${sid.slice(0, 8)}`, str(f, "unit_id"), { path: "/", maxAge: 31536000, httpOnly: true, sameSite: "lax" });
  done(f);
}

// ===== Produtos =====
export type ProductInput = { id?: string | null; name: string; sku?: string; description?: string; category_id?: string | null; supplier_id?: string | null; brand?: string; maker?: string; photo_url?: string; unit: string; location?: string; notes?: string; extra: Record<string, string>; track: string; stock_on: boolean; warranty_months?: number | null; ncm?: string; cest?: string; cfop?: string; cst?: string; origin?: string; on_site: boolean; active: boolean; unit_id?: string | null; variants: { id?: string | null; label: string; attrs: Record<string, string>; sku?: string; barcode?: string; price: number; cost?: number; promo?: number | null; promo_until?: string | null; min?: number; max?: number | null; qty?: number; active: boolean }[] };
/** Chamadas que a tela espera a resposta em vez de mudar de página. */
export async function saveProduct(systemId: string, p: ProductInput): Promise<{ id?: string; error?: string }> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Entre de novo para salvar." };
  const { data, error } = await supabase.rpc("shop_save_product", { sid: systemId, p });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/s/[slug]", "layout");
  return { id: data as string };
}
export async function importProducts(systemId: string, rows: ProductInput[]): Promise<{ ok: number; errors: string[] }> {
  const { supabase, user } = await getUser(), errors: string[] = [];
  let ok = 0;
  if (!user) return { ok, errors: ["Entre de novo para importar."] };
  for (const p of rows.slice(0, 50)) { const { error } = await supabase.rpc("shop_save_product", { sid: systemId, p }); if (error) errors.push(`${p.name || "Linha sem nome"}: ${friendly(error.message)}`); else ok++; }
  return { ok, errors };
}
/** Cria as categorias que vieram na planilha e devolve o endereço de cada uma. */
export async function ensureCategories(systemId: string, names: string[]): Promise<Record<string, string>> {
  const { supabase, user } = await getUser();
  if (!user) return {};
  const { data } = await supabase.from("shop_categories").select("id, name").eq("system_id", systemId), by: Record<string, string> = {};
  for (const c of data ?? []) by[String(c.name).toLowerCase()] = c.id;
  const miss = [...new Map(names.map((n) => n.trim().slice(0, 60)).filter(Boolean).map((n) => [n.toLowerCase(), n])).entries()].filter(([k]) => !by[k]).slice(0, 200);
  if (miss.length) { const { data: made } = await supabase.from("shop_categories").insert(miss.map(([, name]) => ({ system_id: systemId, name }))).select("id, name"); for (const c of made ?? []) by[String(c.name).toLowerCase()] = c.id; }
  return by;
}
export async function dropProduct(f: FormData) {
  const { supabase } = await ctx(f), { data, error } = await supabase.rpc("shop_drop_product", { p_id: str(f, "id") });
  done(f, error, data as string);
}
export async function saveCategory(f: FormData) {
  if (!str(f, "name")) fail(f, "Dê um nome para a categoria.");
  const id = uuid(f, "id"), parent = uuid(f, "parent_id");
  if (id && parent) {
    const { supabase, sid } = await ctx(f), { data } = await supabase.from("shop_categories").select("id, parent_id").eq("system_id", sid), up = new Map((data ?? []).map((x) => [x.id, x.parent_id]));
    for (let p: string | null = parent, n = 0; p && n < 20; p = up.get(p) ?? null, n++) if (p === id) fail(f, "Uma categoria não pode ficar dentro dela mesma.");
  }
  await save(f, "shop_categories", { name: str(f, "name").slice(0, 60), parent_id: parent, sort: int(f, "sort", 0, 999, 0), active: str(f, "active") !== "off" });
  done(f, null, "Categoria salva.");
}

// ===== Estoque =====
type Item = { v: string; qty: number; cost?: number; serials?: string; lot?: string; exp?: string };
export async function moveStock(f: FormData) {
  const { supabase, sid } = await ctx(f), items = json<Item[]>(f, "items", []), unit = uuid(f, "unit_id"), to = uuid(f, "to_id"), kind = str(f, "kind");
  if (!items.length) fail(f, "Escolha pelo menos um produto.");
  let n = 0;
  for (const i of items.slice(0, 100)) {
    const serials = (i.serials ?? "").split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
    const { error } = kind === "transferir" ? await supabase.rpc("shop_transfer", { sid, v: i.v, a: unit, b: to, q: i.qty, p_serials: serials })
      : await supabase.rpc("shop_move", { sid, v: i.v, u: unit, k: kind, q: i.qty, p_cost: i.cost ?? null, p_note: opt(f, "note", 200), p_lot: i.lot || null, p_exp: i.exp || null, p_serials: serials, p_supplier: uuid(f, "supplier_id") });
    if (error) fail(f, `${n ? `${n} já ${n === 1 ? "foi gravado" : "foram gravados"}. ` : ""}${friendly(error.message)}`);
    n++;
  }
  done(f, null, kind === "transferir" ? "Transferência feita." : "Estoque atualizado.");
}
export async function openCount(f: FormData) {
  const { supabase, sid } = await ctx(f), { data, error } = await supabase.rpc("shop_count_open", { sid, u: uuid(f, "unit_id"), p_title: str(f, "title"), c: uuid(f, "category_id") });
  if (error) done(f, error);
  f.set("back", `${str(f, "back")}/${data}`); done(f);
}
export async function saveCount(id: string, rows: { v: string; n: number | null }[]): Promise<{ error?: string }> {
  const { supabase, user } = await getUser();
  if (!user) return { error: "Entre de novo para salvar." };
  const { error } = await supabase.rpc("shop_count_save", { p_id: id, p_rows: rows.slice(0, 2000) });
  return error ? { error: friendly(error.message) } : {};
}
export async function closeCount(f: FormData) {
  const { supabase } = await ctx(f), apply = str(f, "apply") === "1", { data, error } = await supabase.rpc("shop_count_close", { p_id: str(f, "id"), p_apply: apply });
  done(f, error, apply ? `Contagem fechada. ${data} ${data === 1 ? "saldo acertado" : "saldos acertados"}.` : "Contagem cancelada. Nada mudou no estoque.");
}

// ===== Clientes =====
type Address = { label: string; street: string; city: string; zip: string };
export async function saveCustomer(f: FormData) {
  const doc = str(f, "doc").replace(/\D/g, "");
  if (str(f, "name").length < 2) fail(f, "Informe o nome do cliente.");
  if (doc && !(doc.length === 14 ? validCnpj(doc) : validCpf(doc))) fail(f, "Confira o CPF ou CNPJ.");
  const addresses: Address[] = [0, 1, 2].map((i) => ({ label: str(f, `a${i}_label`).slice(0, 40), street: str(f, `a${i}_street`).slice(0, 200), city: str(f, `a${i}_city`).slice(0, 80), zip: str(f, `a${i}_zip`).slice(0, 10) })).filter((a) => a.street);
  const row: Record<string, unknown> = { name: str(f, "name").slice(0, 120), doc: doc || null, whatsapp: opt(f, "whatsapp", 30), email: opt(f, "email", 120), birthday: date(f, "birthday") };
  if (str(f, "full")) Object.assign(row, { phone: opt(f, "phone", 30), addresses, tag: opt(f, "tag", 40), notes: opt(f, "notes", 2000), seller_id: uuid(f, "seller_id"), active: str(f, "active") !== "off" });
  if (str(f, "credit")) Object.assign(row, { limit_cents: money(f, "limit"), blocked: on(f, "blocked") });
  const r = await save(f, "shop_customers", row, "Já existe um cliente com esse CPF ou CNPJ.");
  if (r.isNew) f.set("back", `${str(f, "back").split("?")[0]}/${r.id}`);
  done(f, null, "Cliente salvo.");
}
export async function saveContact(f: FormData) {
  const { supabase, sid } = await ctx(f);
  if (!str(f, "body")) fail(f, "Escreva o que aconteceu.");
  const kind = has(CONTACT_KINDS, str(f, "kind")) ? str(f, "kind") : "atendimento", customer = uuid(f, "customer_id"), { data: who } = await supabase.rpc("shop_me", { sid }), { data: p } = who ? await supabase.from("professionals").select("name").eq("id", who).maybeSingle() : { data: null };
  const { error } = await supabase.from("shop_contacts").insert({ system_id: sid, customer_id: customer, kind, body: str(f, "body").slice(0, 1000), remind_on: date(f, "remind_on"), by_name: p?.name ?? "Administrador" });
  if (!error) await supabase.from("shop_customers").update({ contacted_at: new Date().toISOString() }).eq("id", customer).eq("system_id", sid);
  done(f, error, "Anotado no histórico.");
}
export async function finishContact(f: FormData) {
  const { supabase, sid } = await ctx(f), { error } = await supabase.from("shop_contacts").update({ done_at: new Date().toISOString() }).eq("id", str(f, "id")).eq("system_id", sid);
  done(f, error, "Retorno concluído.");
}

// ===== Caixa e vendas =====
export const openRegister = async (f: FormData) => call(f, "shop_open_register", (sid) => ({ sid, u: uuid(f, "unit_id"), p_opening: money(f, "opening") ?? 0 }), "Caixa aberto. Boas vendas!");
export const moveRegister = async (f: FormData) => call(f, "shop_register_move", () => ({ p_id: str(f, "id"), k: str(f, "kind"), c: money(f, "amount"), t: str(f, "note") }), str(f, "kind") === "sangria" ? "Sangria registrada." : "Suprimento registrado.");
export async function closeRegister(f: FormData) {
  const { supabase } = await ctx(f), { data, error } = await supabase.rpc("shop_close_register", { p_id: str(f, "id"), p_counted: money(f, "counted") ?? 0, p_notes: str(f, "notes") }), d = Number(data ?? 0);
  if (!error) f.set("back", str(f, "to") || str(f, "back"));
  done(f, error, d === 0 ? "Caixa fechado e certinho." : `Caixa fechado. ${d > 0 ? "Sobrou" : "Faltou"} ${(Math.abs(d) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`);
}
export async function answerDiscount(f: FormData) { await call(f, "shop_answer_discount", () => ({ p_id: str(f, "id"), p_ok: str(f, "ok") === "1" }), str(f, "ok") === "1" ? "Desconto liberado." : "Desconto recusado."); }
export async function returnSale(f: FormData) {
  const { supabase, sid } = await ctx(f), kind = str(f, "kind"), items = [...f.entries()].filter(([k, v]) => k.startsWith("q_") && Number(String(v).replace(",", ".")) > 0).map(([k, v]) => ({ id: k.slice(2), qty: Number(String(v).replace(",", ".")) }));
  let ok: string | null = null;
  if (str(f, "pin")) {
    const { data } = await supabase.rpc("shop_check_pin", { sid, u: uuid(f, "unit_id"), p_pin: str(f, "pin") }), r = data as { id?: string; error?: string } | null;
    if (!r?.id) fail(f, r?.error ?? "Senha do gerente incorreta."); ok = r!.id!;
  }
  const { data, error } = await supabase.rpc("shop_return", { p_sale: str(f, "id"), p_kind: kind, p_items: kind === "cancelamento" ? null : items, p_refund: str(f, "refund") || "vale", p_restock: on(f, "restock"), p_reason: opt(f, "reason", 200), p_ok: ok });
  if (error) fail(f, error.message.replace(/^LIBERAR: ?/, "Precisa da senha do gerente: "));
  const r = data as { amount: number; abated: number; rest: number; code: string | null }, v = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  done(f, null, [`${kind === "cancelamento" ? "Venda cancelada" : kind === "troca" ? "Troca registrada" : "Devolução registrada"}: ${v(r.amount)}.`, r.abated ? `${v(r.abated)} saíram do que o cliente devia.` : "", r.code ? `Vale de ${v(r.rest)}: código ${r.code}.` : ""].filter(Boolean).join(" "));
}
export async function sellGift(f: FormData) {
  const { supabase, sid } = await ctx(f), { data, error } = await supabase.rpc("shop_gift_sell", { sid, u: uuid(f, "unit_id"), p_method: uuid(f, "method_id"), c: money(f, "amount"), p_customer: uuid(f, "customer_id"), p_exp: date(f, "expires_on") });
  done(f, error, `Vale criado: código ${data}.`);
}

// ===== Crediário e financeiro =====
export const receive = async (f: FormData) => call(f, "shop_receive", () => ({ p_id: str(f, "id"), p_amount: money(f, "amount"), p_method: uuid(f, "method_id"), p_forgive: on(f, "forgive") }), "Recebimento registrado.");
export const receiveAll = async (f: FormData) => call(f, "shop_receive_all", (sid) => ({ sid, p_customer: uuid(f, "customer_id"), p_amount: money(f, "amount"), p_method: uuid(f, "method_id") }), "Recebimento registrado nas parcelas mais antigas.");
export const makeDeal = async (f: FormData) => call(f, "shop_deal", (sid) => ({ sid, p_customer: uuid(f, "customer_id"), p_ids: f.getAll("ids").map(String), p_total: money(f, "total"), p_parts: int(f, "parts", 1, 48, 1), p_due: date(f, "due"), p_notes: opt(f, "notes", 300) }), "Acordo feito. As parcelas antigas foram substituídas.");
export const addReceivable = async (f: FormData) => call(f, "shop_add_receivable", (sid) => ({ sid, u: uuid(f, "unit_id"), p_customer: uuid(f, "customer_id"), p_desc: str(f, "description"), p_total: money(f, "amount"), p_parts: int(f, "parts", 1, 48, 1), p_due: date(f, "due") }), "Conta a receber lançada.");
export const addBill = async (f: FormData) => call(f, "shop_add_bill", (sid) => ({ sid, p: { description: str(f, "description"), amount: money(f, "amount"), due: date(f, "due"), n: int(f, "n", 1, 60, 1), repeat: str(f, "mode") === "repete", fixed: on(f, "fixed"), category: str(f, "category"), unit_id: uuid(f, "unit_id"), supplier_id: uuid(f, "supplier_id"), notes: opt(f, "notes", 300), file: str(f, "file").startsWith(`${sid}/`) ? str(f, "file") : null } }), "Conta lançada.");
export const billStep = async (f: FormData) => call(f, "shop_bill_step", () => ({ p_id: str(f, "id"), p_do: str(f, "do"), p_account: uuid(f, "account_id"), p_date: date(f, "date"), p_amount: money(f, "amount"), p_file: opt(f, "file", 300) }), ({ pagar: "Pagamento registrado.", desfazer: "Pagamento desfeito.", cancelar: "Conta cancelada.", encerrar: "As próximas repetições foram canceladas.", arquivo: "Comprovante guardado." } as Record<string, string>)[str(f, "do")] ?? "Salvo.");
export const addEntry = async (f: FormData) => call(f, "shop_entry", (sid) => ({ sid, u: uuid(f, "unit_id"), p_account: uuid(f, "account_id"), k: str(f, "kind"), c: money(f, "amount"), d: date(f, "date"), t: str(f, "description"), cat: str(f, "category") }), "Lançamento salvo.");
export const dropEntry = async (f: FormData) => call(f, "shop_drop_entry", () => ({ p_id: str(f, "id") }), "Lançamento excluído.");
export const transferMoney = async (f: FormData) => call(f, "shop_account_transfer", (sid) => ({ sid, a: uuid(f, "from_id"), b: uuid(f, "to_id"), c: money(f, "amount"), d: date(f, "date"), t: str(f, "note") }), "Transferência registrada.");
export const reconcile = async (f: FormData) => call(f, "shop_reconcile", (sid) => ({ sid, p_ids: f.getAll("ids").map(String), p_on: str(f, "off") !== "1" }), str(f, "off") === "1" ? "Conferência desfeita." : "Lançamentos conferidos com o extrato.");
export async function saveAccount(f: FormData) {
  if (str(f, "name").length < 2) fail(f, "Dê um nome para a conta.");
  await save(f, "shop_accounts", { name: str(f, "name").slice(0, 60), kind: has(ACCOUNT_KINDS, str(f, "kind")) ? str(f, "kind") : "banco", unit_id: uuid(f, "unit_id"), opening_cents: money(f, "opening") ?? 0, active: str(f, "active") !== "off" });
  done(f, null, "Conta salva.");
}
export async function markCharged(f: FormData) { await call(f, "shop_mark_charged", (sid) => ({ sid, p_ids: lines(f, "ids") }), "Cobrança anotada."); }

// ===== Compras =====
export async function saveSupplier(f: FormData) {
  const doc = str(f, "doc").replace(/\D/g, "");
  if (str(f, "name").length < 2) fail(f, "Informe o nome do fornecedor.");
  if (doc && !(doc.length === 14 ? validCnpj(doc) : validCpf(doc))) fail(f, "Confira o CNPJ ou CPF.");
  await save(f, "shop_suppliers", { name: str(f, "name").slice(0, 120), doc: doc || null, contact_name: opt(f, "contact_name", 80), phone: opt(f, "phone", 30), email: opt(f, "email", 120), address: opt(f, "address", 200), pay_terms: opt(f, "pay_terms", 120), delivery_days: str(f, "delivery_days") ? int(f, "delivery_days", 0, 365, 0) : null, notes: opt(f, "notes", 1000), active: str(f, "active") !== "off" });
  done(f, null, "Fornecedor salvo.");
}
export async function savePurchase(f: FormData) {
  const { supabase, sid } = await ctx(f), items = json<Item[]>(f, "items", []).map((i) => ({ v: i.v, qty: i.qty, cost: i.cost ?? 0 }));
  const { data, error } = await supabase.rpc("shop_save_purchase", { sid, p: { id: uuid(f, "id"), supplier_id: uuid(f, "supplier_id"), unit_id: uuid(f, "unit_id"), expected: date(f, "expected"), freight: money(f, "freight") ?? 0, discount: money(f, "discount") ?? 0, parts: int(f, "parts", 1, 48, 1), first_due: date(f, "first_due"), notes: opt(f, "notes", 500), items } });
  if (error) done(f, error);
  f.set("back", `${str(f, "to")}/${data}`); done(f, null, "Pedido salvo.");
}
export async function purchaseStep(f: FormData) {
  const d = str(f, "do"), items = [...f.entries()].filter(([k]) => k.startsWith("q_")).map(([k, v]) => { const id = k.slice(2); return { id, qty: Number(String(v).replace(",", ".")) || 0, lot: str(f, `l_${id}`) || null, exp: date(f, `e_${id}`), serials: str(f, `s_${id}`) }; });
  await call(f, "shop_purchase_step", () => ({ p_id: str(f, "id"), p_do: d, p: { items, bills: on(f, "bills"), invoice_number: str(f, "invoice_number"), invoice_key: str(f, "invoice_key"), tracking: str(f, "tracking"), expected: date(f, "expected"), notes: str(f, "notes") } }), ({ aprovar: "Pedido aprovado. Já pode mandar para o fornecedor.", cancelar: "Pedido cancelado.", encerrar: "Pedido encerrado com o que chegou.", dados: "Dados salvos.", receber: "Mercadoria recebida: estoque, custo e contas a pagar atualizados." } as Record<string, string>)[d] ?? "Salvo.");
}
export async function saveQuote(f: FormData) {
  const items = json<Item[]>(f, "items", []).map((i) => ({ v: i.v, name: String((i as unknown as { name?: string }).name ?? "").slice(0, 200), qty: i.qty }));
  if (!uuid(f, "id") && !items.length) fail(f, "Escolha os produtos da cotação.");
  const r = await save(f, "shop_quotes", { title: str(f, "title").slice(0, 100) || "Cotação", items });
  f.set("back", `${str(f, "back").split("?")[0]}/${r.id}`); done(f, null, "Cotação criada. Agora coloque os preços de cada fornecedor.");
}
type Offer = { supplier_id: string; name: string; prices: Record<string, number>; freight: number; days: string; terms: string };
export async function saveOffer(f: FormData) {
  const { supabase, sid } = await ctx(f), sup = uuid(f, "supplier_id"), { data: q } = await supabase.from("shop_quotes").select("offers").eq("id", str(f, "id")).eq("system_id", sid).maybeSingle(), { data: s } = await supabase.from("shop_suppliers").select("name").eq("id", sup).eq("system_id", sid).maybeSingle();
  if (!q || !s || !sup) fail(f, "Escolha o fornecedor.");
  const prices: Record<string, number> = {}; for (const [k, v] of f.entries()) if (k.startsWith("p_") && String(v).trim()) prices[k.slice(2)] = parseMoney(v);
  const rest = ((q!.offers ?? []) as Offer[]).filter((o) => o.supplier_id !== sup), offers = str(f, "drop") ? rest : [...rest, { supplier_id: sup!, name: s!.name, prices, freight: money(f, "freight") ?? 0, days: str(f, "days").slice(0, 40), terms: str(f, "terms").slice(0, 80) }];
  const { error } = await supabase.from("shop_quotes").update({ offers }).eq("id", str(f, "id")).eq("system_id", sid);
  done(f, error, str(f, "drop") ? "Proposta retirada." : "Proposta salva.");
}
/** A proposta escolhida vira pedido de compra. */
export async function quoteToPurchase(f: FormData) {
  const { supabase, sid } = await ctx(f), { data: q } = await supabase.from("shop_quotes").select("title, items, offers").eq("id", str(f, "id")).eq("system_id", sid).maybeSingle(), o = ((q?.offers ?? []) as Offer[]).find((x) => x.supplier_id === str(f, "supplier_id"));
  if (!q || !o) fail(f, "Proposta não encontrada.");
  const items = (q!.items as { v: string; qty: number }[]).filter((i) => o!.prices[i.v] !== undefined).map((i) => ({ v: i.v, qty: i.qty, cost: o!.prices[i.v] })), { data, error } = await supabase.rpc("shop_save_purchase", { sid, p: { supplier_id: o!.supplier_id, unit_id: uuid(f, "unit_id"), freight: o!.freight, parts: 1, notes: `Cotação: ${q!.title}`, items } });
  if (error) done(f, error);
  await supabase.from("shop_quotes").update({ status: "fechada" }).eq("id", str(f, "id")).eq("system_id", sid);
  f.set("back", `${str(f, "to")}/${data}`); done(f, null, "Pedido criado com os preços dessa proposta.");
}

// ===== Equipe, metas e comissões =====
export async function saveStaff(f: FormData) {
  const { supabase, sid } = await ctx(f), id = uuid(f, "id"), name = str(f, "name").slice(0, 80);
  if (name.length < 2) fail(f, "Informe o nome.");
  const row = { name, active: str(f, "active") !== "off" }, { data, error } = id ? await supabase.from("professionals").update(row).eq("id", id).eq("system_id", sid).select("id") : await supabase.from("professionals").insert({ ...row, system_id: sid }).select("id");
  if (error || !data?.length) fail(f, error ? friendly(error.message) : "Só o dono muda a equipe.");
  const job = JOBS.some(([k]) => k === str(f, "job")) ? str(f, "job") : "vendedor", mods = str(f, "own") ? f.getAll("modules").map(String).filter((m) => has(MODULES, m)) : null;
  const { error: e2 } = await supabase.from("shop_staff").update({ job, unit_id: uuid(f, "unit_id"), modules: mods, blocked: on(f, "blocked"), phone: opt(f, "phone", 30), notes: opt(f, "notes", 300) }).eq("professional_id", data![0].id).eq("system_id", sid);
  done(f, e2, id ? "Cadastro salvo." : "Pessoa cadastrada. Agora escolha a conta de acesso dela.");
}
export async function setPin(f: FormData) {
  if (!/^\d{4,8}$/.test(str(f, "pin"))) fail(f, "Use de 4 a 8 números.");
  await call(f, "shop_set_pin", (sid) => ({ sid, p_pin: str(f, "pin") }), "Senha do gerente salva.");
}
export async function saveGoal(f: FormData) {
  const metric = has(METRICS, str(f, "metric")) ? str(f, "metric") : "faturamento", a = date(f, "starts_on"), b = date(f, "ends_on"), target = num(f, "target");
  if (!target || target <= 0) fail(f, "Informe o valor da meta.");
  if (!a || !b || b < a) fail(f, "Confira as datas.");
  await save(f, "shop_goals", { name: str(f, "name").slice(0, 80) || "Meta", professional_id: uuid(f, "professional_id"), unit_id: uuid(f, "unit_id"), metric, product_id: uuid(f, "product_id"), category_id: uuid(f, "category_id"), target, starts_on: a, ends_on: b, bonus_cents: money(f, "bonus") ?? 0, over_pct: dec(f, "over_pct") ?? 0 });
  done(f, null, "Meta salva.");
}
/** Repete as metas de um mês no mês seguinte. */
export async function copyGoals(f: FormData) {
  const { supabase, sid } = await ctx(f), m = str(f, "month"), next = new Date(`${m}-15T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
  const y = next.toISOString().slice(0, 7), last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  const { data } = await supabase.from("shop_goals").select("name, professional_id, unit_id, metric, product_id, category_id, target, bonus_cents, over_pct").eq("system_id", sid).gte("starts_on", `${m}-01`).lte("starts_on", `${m}-31`);
  if (!data?.length) fail(f, "Não há metas nesse mês.");
  const { count } = await supabase.from("shop_goals").select("id", { count: "exact", head: true }).eq("system_id", sid).gte("starts_on", `${y}-01`).lte("starts_on", last);
  if (count) fail(f, "O mês seguinte já tem metas.");
  const { error } = await supabase.from("shop_goals").insert(data!.map((g) => ({ ...g, system_id: sid, starts_on: `${y}-01`, ends_on: last })));
  done(f, error, "Metas copiadas para o mês seguinte.");
}
export async function saveRule(f: FormData) {
  const kind = str(f, "kind"), pcts = f.getAll("tier_pct").map(String), ups = f.getAll("tier_upto").map(String);
  const tiers = pcts.map((p, i) => ({ upto: ups[i]?.trim() ? parseMoney(ups[i]) : null, pct: Number(p.replace(",", ".")) })).filter((t, i) => pcts[i].trim() && Number.isFinite(t.pct));
  await call(f, "shop_add_rule", (sid) => ({ sid, p: { name: str(f, "name"), kind, professional_id: uuid(f, "professional_id"), unit_id: uuid(f, "unit_id"), product_id: uuid(f, "product_id"), category_id: uuid(f, "category_id"), base: str(f, "base"), pct: ["percent", "meta"].includes(kind) ? dec(f, "pct") ?? 0 : 0, value: ["unidade", "venda", "meta"].includes(kind) ? money(f, "value") ?? 0 : 0, tiers: kind === "faixas" ? tiers : [], by_slice: on(f, "by_slice"), extra: on(f, "extra"), starts: date(f, "starts"), ends: date(f, "ends"), replace: uuid(f, "replace") } }), "Regra salva. O que já foi vendido continua com a regra antiga.");
}
export const endRule = async (f: FormData) => call(f, "shop_end_rule", () => ({ p_id: str(f, "id") }), "Regra encerrada.");
export async function closeCommission(f: FormData) {
  const { supabase, sid } = await ctx(f), ids = f.getAll("pros").map(String), a = date(f, "de"), b = date(f, "ate"); let n = 0; const errs: string[] = [];
  if (!ids.length) fail(f, "Escolha quem vai ter a comissão fechada.");
  for (const pro of ids.slice(0, 100)) { const { error } = await supabase.rpc("shop_close_commission", { sid, pro, a, b, p_due: date(f, "due") }); if (error) errs.push(friendly(error.message)); else n++; }
  done(f, n ? null : { message: errs[0] }, `${n} ${n === 1 ? "fechamento criado" : "fechamentos criados"}.${errs.length ? ` ${errs.length} não: ${errs[0]}.` : ""}`);
}
export const closingStep = async (f: FormData) => call(f, "shop_closing_step", () => ({ p_id: str(f, "id"), p_do: str(f, "do"), p_account: uuid(f, "account_id"), p_date: date(f, "date"), p_adjust: str(f, "sign") === "-" ? -(money(f, "adjust") ?? 0) : money(f, "adjust"), p_note: opt(f, "note", 200) }), ({ ajustar: "Ajuste salvo.", aprovar: "Comissão aprovada.", pagar: "Pagamento registrado no financeiro.", cancelar: "Fechamento cancelado." } as Record<string, string>)[str(f, "do")] ?? "Salvo.");
export async function saveBonus(f: FormData) {
  const crit = has(BONUS_CRITERIA, str(f, "criterion")) ? str(f, "criterion") : "faturamento", a = date(f, "starts_on"), b = date(f, "ends_on"), v = money(f, "value");
  if (str(f, "name").length < 2) fail(f, "Dê um nome para a bonificação.");
  if (!v || v <= 0) fail(f, "Informe o valor do prêmio.");
  if (!a || !b || b < a) fail(f, "Confira as datas.");
  if (crit === "livre" && !uuid(f, "professional_id")) fail(f, "Escolha quem vai receber o prêmio.");
  await save(f, "shop_bonuses", { name: str(f, "name").slice(0, 80), criterion: crit, professional_id: uuid(f, "professional_id"), unit_id: uuid(f, "unit_id"), product_id: uuid(f, "product_id"), category_id: uuid(f, "category_id"), target: num(f, "target"), value_cents: v, per_item: on(f, "per_item"), starts_on: a, ends_on: b, notes: opt(f, "notes", 300) });
  done(f, null, "Bonificação salva.");
}

// ===== Promoções, fiscal e ajustes =====
export async function savePromo(f: FormData) {
  const kind = PROMO_KINDS.some(([k]) => k === str(f, "kind")) ? str(f, "kind") : "percent", combo = json<{ p: string; qty: number; name?: string }[]>(f, "combo", []).map(({ p, qty }) => ({ p, qty }));
  const pct = dec(f, "pct"), v = money(f, "value"), q = dec(f, "min_qty"), take = int(f, "take", 2, 99, 0), pay = int(f, "pay", 1, 98, 0);
  if (str(f, "name").length < 2) fail(f, "Dê um nome para a promoção.");
  if (["percent", "quantidade"].includes(kind) && !(pct && pct > 0 && pct <= 100)) fail(f, "Informe o desconto em %.");
  if (["valor", "preco", "combo"].includes(kind) && !(v && v > 0)) fail(f, "Informe o valor.");
  if (kind === "quantidade" && !(q && q > 1)) fail(f, "Informe a partir de quantas unidades vale.");
  if (kind === "leve_pague" && !(take > pay && pay >= 1)) fail(f, "Confira o leve e pague. Ex.: leve 3, pague 2.");
  if (kind === "combo" && combo.length < 2) fail(f, "O combo precisa de pelo menos dois produtos diferentes.");
  if (date(f, "ends_on") && date(f, "starts_on") && date(f, "ends_on")! < date(f, "starts_on")!) fail(f, "Confira as datas.");
  await save(f, "shop_promos", { name: str(f, "name").slice(0, 80), kind, product_id: kind === "combo" ? null : uuid(f, "product_id"), category_id: kind === "combo" ? null : uuid(f, "category_id"), unit_id: uuid(f, "unit_id"), customer_id: uuid(f, "customer_id"), customer_tag: opt(f, "customer_tag", 40), pct: ["percent", "quantidade"].includes(kind) ? pct : null, value_cents: ["valor", "preco", "combo"].includes(kind) ? v : null, min_qty: kind === "quantidade" ? q : null, take: kind === "leve_pague" ? take : null, pay: kind === "leve_pague" ? pay : null, combo: kind === "combo" ? combo : [], ...(date(f, "starts_on") ? { starts_on: date(f, "starts_on") } : {}), ends_on: date(f, "ends_on") });
  done(f, null, "Promoção salva. O PDV já aplica sozinho.");
}
export async function toggleRow(f: FormData) {
  const t = str(f, "table"), { supabase, sid } = await ctx(f);
  if (!["shop_promos", "shop_coupons", "shop_fields"].includes(t)) fail(f, "Ação inválida.");
  const { data, error } = await supabase.from(t).update({ active: str(f, "active") === "1" }).eq("id", str(f, "id")).eq("system_id", sid).select("id");
  done(f, error ?? (data?.length ? null : { message: "Sua função não permite fazer isso." }), str(f, "active") === "1" ? "Ativado." : "Desligado.");
}
export async function saveCoupon(f: FormData) {
  const code = str(f, "code").toUpperCase().replace(/\s/g, "").slice(0, 30), pct = dec(f, "pct"), v = money(f, "value");
  if (code.length < 3) fail(f, "O código precisa de pelo menos 3 letras.");
  if (!!pct === !!v) fail(f, "Informe o desconto em % ou em reais, só um dos dois.");
  if (pct && (pct < 0 || pct > 100)) fail(f, "Confira o percentual.");
  await save(f, "shop_coupons", { code, pct: pct || null, value_cents: v || null, min_cents: money(f, "min") ?? 0, customer_id: uuid(f, "customer_id"), starts_on: date(f, "starts_on"), ends_on: date(f, "ends_on"), max_uses: str(f, "max_uses") ? int(f, "max_uses", 1, 1000000, 1) : null }, "Já existe um cupom com esse código.");
  done(f, null, "Cupom salvo.");
}
export async function saveInvoice(f: FormData) {
  const { supabase, sid } = await ctx(f), id = uuid(f, "id"), status = str(f, "status"), key = str(f, "access_key").replace(/\D/g, "");
  if (!(status in INVOICE_STATUS)) fail(f, "Escolha a situação.");
  if (key && key.length !== 44) fail(f, "A chave de acesso tem 44 números.");
  const file = (k: string) => (str(f, k).startsWith(`${sid}/`) ? str(f, k) : null), row = { kind: has(INVOICE_KINDS, str(f, "kind")) ? str(f, "kind") : "nfce", status, number: opt(f, "number", 20), series: opt(f, "series", 5), access_key: key || null, issued_on: date(f, "issued_on"), notes: opt(f, "notes", 300), ...(money(f, "amount") !== null ? { amount_cents: money(f, "amount") } : {}), ...(file("xml_path") ? { xml_path: file("xml_path") } : {}), ...(file("pdf_path") ? { pdf_path: file("pdf_path") } : {}) };
  const { data, error } = id ? await supabase.from("shop_invoices").update(row).eq("id", id).eq("system_id", sid).select("id") : await supabase.from("shop_invoices").insert({ ...row, system_id: sid, sale_id: uuid(f, "sale_id") }).select("id");
  if (error?.code === "23505") fail(f, "Essa venda já está na lista para emitir.");
  done(f, error ?? (data?.length ? null : { message: "Sua função não permite fazer isso." }), "Nota salva.");
}
export async function saveField(f: FormData) {
  if (!str(f, "label")) fail(f, "Dê um nome para o campo.");
  const kind = has(FIELD_KINDS, str(f, "kind")) ? str(f, "kind") : "texto", options = lines(f, "options").slice(0, 50);
  if (kind === "lista" && !options.length) fail(f, "Escreva as opções da lista.");
  await save(f, "shop_fields", { label: str(f, "label").slice(0, 40), kind, options: kind === "lista" ? options : [], sort: int(f, "sort", 0, 99, 0) }, "Já existe um campo com esse nome.");
  done(f, null, "Campo salvo.");
}
export async function saveUnit(f: FormData) {
  const cnpj = str(f, "cnpj").replace(/\D/g, "");
  if (str(f, "name").length < 2) fail(f, "Dê um nome para a loja.");
  if (cnpj && !validCnpj(cnpj)) fail(f, "Confira o CNPJ.");
  const r = await save(f, "shop_units", { name: str(f, "name").slice(0, 80), cnpj: cnpj || null, phone: opt(f, "phone", 30), address: opt(f, "address", 200), active: str(f, "active") !== "off" });
  // Cada loja nova já nasce com a própria gaveta de dinheiro.
  if (r.isNew) await r.supabase.from("shop_accounts").insert({ system_id: r.sid, unit_id: r.id, name: `Dinheiro · ${str(f, "name").slice(0, 50)}`, kind: "caixa" });
  done(f, null, "Loja salva.");
}
export async function saveMethod(f: FormData) {
  if (str(f, "name").length < 2) fail(f, "Dê um nome para a forma de pagamento.");
  await save(f, "shop_methods", { name: str(f, "name").slice(0, 40), ...(str(f, "id") ? {} : { kind: has(METHOD_KINDS, str(f, "kind")) ? str(f, "kind") : "outro" }), fee_pct: Math.min(50, Math.max(0, dec(f, "fee_pct") ?? 0)), days: int(f, "days", 0, 365, 0), max_parts: int(f, "max_parts", 1, 48, 1), account_id: uuid(f, "account_id"), sort: int(f, "sort", 0, 99, 9), active: str(f, "active") !== "off" });
  done(f, null, "Forma de pagamento salva.");
}
async function saveSettings(f: FormData, row: Record<string, unknown>, ok?: string) {
  const { supabase, sid } = await ctx(f), { data, error } = await supabase.from("shop_settings").update({ ...row, updated_at: new Date().toISOString() }).eq("system_id", sid).select("system_id");
  done(f, error ?? (data?.length ? null : { message: "Só o dono muda essas configurações." }), ok);
}
const clampPct = (f: FormData, k: string, max: number, def: number) => Math.min(max, Math.max(0, dec(f, k) ?? def));
const company = (f: FormData) => {
  const cnpj = str(f, "cnpj").replace(/\D/g, "");
  if (cnpj && !(cnpj.length === 11 ? validCpf(cnpj) : validCnpj(cnpj))) fail(f, "Confira o CNPJ.");
  return { trade_name: opt(f, "trade_name", 120), legal_name: opt(f, "legal_name", 120), cnpj: cnpj || null, state_reg: opt(f, "state_reg", 30), phone: opt(f, "phone", 30), address: opt(f, "address", 200), city: opt(f, "city", 80), uf: opt(f, "uf", 2), zip: opt(f, "zip", 10), tax_regime: has(TAX_REGIMES as Opts, str(f, "tax_regime")) ? str(f, "tax_regime") : null };
};
export async function saveCompany(f: FormData) { await saveSettings(f, company(f), "Dados da empresa salvos."); }
export async function saveRules(f: FormData) {
  await saveSettings(f, { require_register: on(f, "require_register"), allow_negative: on(f, "allow_negative"), max_discount_pct: clampPct(f, "max_discount_pct", 100, 10), late_fee_pct: clampPct(f, "late_fee_pct", 20, 2), interest_month_pct: clampPct(f, "interest_month_pct", 20, 1), default_limit_cents: money(f, "default_limit") ?? 0, points_per_real: clampPct(f, "points_per_real", 100, 0), point_cents: Math.min(10000, Math.max(1, money(f, "point_value") ?? 1)), ranking_open: on(f, "ranking_open"), site_on: on(f, "site_on"), receipt_note: opt(f, "receipt_note", 300) }, "Regras da loja salvas.");
}
export async function saveScreens(f: FormData) { const keep = f.getAll("show").map(String); await saveSettings(f, { hidden_modules: SCREENS.map(([k]) => k).filter((k) => !keep.includes(k) && !FIXED_SCREENS.includes(k)) }, "Menu atualizado."); }
export async function saveAttrs(f: FormData) { await saveSettings(f, { attrs: [...new Set(lines(f, "attrs").map((x) => x.slice(0, 30)))].slice(0, 4) }, "Variações salvas."); }

/** Assistente do primeiro acesso: um passo de cada vez, e dá para pular. */
export async function setupStep(f: FormData) {
  const { supabase, sid } = await ctx(f), step = int(f, "step", 1, 7, 1), go = (row: Record<string, unknown> = {}) => saveSettings(f, { ...row, setup_step: Math.max(step, int(f, "was", 0, 7, 0)), ...(step === 7 ? { setup_done: true } : {}) });
  f.set("back", step === 7 ? str(f, "home") : `${str(f, "back").split("?")[0]}?p=${step + 1}`);
  if (str(f, "skip")) return go();
  if (step === 1) {
    const k = str(f, "segment") in SEGMENTS ? str(f, "segment") : "geral", seg = SEGMENTS[k];
    const [{ data: cats }, { data: fields }] = await Promise.all([supabase.from("shop_categories").select("name").eq("system_id", sid).limit(1000), supabase.from("shop_fields").select("label").eq("system_id", sid)]);
    const cat = seg.categories.filter((n) => !cats?.some((c) => c.name === n)), fld = seg.fields.filter(([l]) => !fields?.some((x) => x.label === l));
    // Trocar de ramo não apaga nada: só acrescenta o que ainda não existe.
    if (cat.length) await supabase.from("shop_categories").insert(cat.map((name, i) => ({ system_id: sid, name, sort: i })));
    if (fld.length) await supabase.from("shop_fields").insert(fld.map(([label, kind, options], i) => ({ system_id: sid, label, kind, options: options ?? [], sort: i })));
    return go({ segment: k, attrs: seg.attrs });
  }
  if (step === 2) return go(company(f));
  if (step === 3) {
    const keep = f.getAll("methods").map(String), { data: all } = await supabase.from("shop_methods").select("id").eq("system_id", sid);
    for (const m of all ?? []) await supabase.from("shop_methods").update({ active: keep.includes(m.id), fee_pct: clampPct(f, `fee_${m.id}`, 50, 0) }).eq("id", m.id).eq("system_id", sid);
    return go();
  }
  if (step === 4) {
    const names = lines(f, "names").slice(0, 30);
    // O sistema nasce com um "Vendedor 1" de exemplo: sai quando entra a equipe de verdade.
    if (names.length) await supabase.from("professionals").delete().eq("system_id", sid).eq("name", "Vendedor 1").is("user_id", null);
    for (const n of names) await supabase.from("professionals").insert({ system_id: sid, name: n.slice(0, 80) });
    if (/^\d{4,8}$/.test(str(f, "pin"))) await supabase.rpc("shop_set_pin", { sid, p_pin: str(f, "pin") });
    return go({ max_discount_pct: clampPct(f, "max_discount_pct", 100, 10) });
  }
  if (step === 6) {
    const pct = dec(f, "pct"), { count } = await supabase.from("shop_rules").select("id", { count: "exact", head: true }).eq("system_id", sid);
    if (pct && pct > 0 && !count) { const { error } = await supabase.rpc("shop_add_rule", { sid, p: { name: "Comissão geral", kind: "percent", pct, base: has([["liquido"], ["bruto"], ["margem"], ["recebido"]], str(f, "base")) ? str(f, "base") : "liquido" } }); if (error) fail(f, friendly(error.message)); }
    return go();
  }
  return go();
}
/** Assina os endereços dos arquivos reservados por poucos minutos. */
export async function openFile(f: FormData) {
  const { supabase, sid } = await ctx(f), p = str(f, "path");
  if (!p.startsWith(`${sid}/`)) fail(f, "Arquivo não encontrado.");
  const { data } = await supabase.storage.from("loja-docs").createSignedUrl(p, 120);
  if (!data?.signedUrl) fail(f, "Não foi possível abrir o arquivo.");
  redirect(data!.signedUrl);
}
