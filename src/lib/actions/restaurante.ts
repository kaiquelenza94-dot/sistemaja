"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOnePayment, AsaasError } from "@/lib/asaas";
import { date, dec, done, friendly, int, opt, str } from "@/lib/form";
import { parseMoney, todayBR } from "@/lib/format";
import { APPS, FOOD_PAY, JOBS, STATIONS, UNITS } from "@/lib/restaurante";

/**
 * As regras de quem pode o quê estão no banco (RLS e funções food_*). Aqui só se confere o login e, no cadastro, se é o dono.
 */
async function staff(form: FormData, ownerOnly = false) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar");
  const systemId = str(form, "system_id");
  if (ownerOnly) {
    const { data: role } = await supabase.rpc("system_role", { sid: systemId });
    if (role !== "admin") throw new Error("Sem permissão");
  }
  return { supabase, user, systemId };
}
const money = (f: FormData, k: string) => (str(f, k) ? Math.max(0, parseMoney(f.get(k))) : null);
const on = (f: FormData, k: string) => f.get(k) === "on";
const pick = (list: string[][], v: string, def: string) => (list.some(([k]) => k === v) ? v : def);
type Result = { error?: string; ok?: string };

/* ---------- Pedidos ---------- */

export type PlacePayload = Record<string, unknown> & { channel: string; items: unknown[] };
/** Pedido do site, do QR code, do garçom e do PDV. Preço, desconto e estoque são calculados no banco. */
export async function placeOrder(systemId: string, payload: PlacePayload): Promise<{ error?: string; token?: string; id?: string; number?: number; tabId?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("food_place_order", { p_system: systemId, p: payload });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/s/[slug]", "layout");
  const r = data as { id: string; token: string; number: number; tab_id: string | null };
  return { token: r.token, id: r.id, number: r.number, tabId: r.tab_id ?? undefined };
}

export async function checkCoupon(systemId: string, code: string, subtotal: number, fee: number): Promise<{ error?: string; discount?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("food_check_coupon", { p_system: systemId, p_code: code.slice(0, 20), p_subtotal: Math.round(subtotal), p_fee: Math.round(fee) });
  return error ? { error: friendly(error.message) } : { discount: data as number };
}

/** Venda no PDV: cria o pedido, recebe e, se já foi entregue no balcão, conclui. */
export async function pdvSale(systemId: string, payload: PlacePayload, pay: { method: string; now: boolean; finish: boolean }) {
  const r = await placeOrder(systemId, { ...payload, as_staff: true, pdv: true, payment_method: pay.method });
  if (r.error || !r.id) return r;
  const { supabase } = await getUser();
  if (pay.now) {
    const { error } = await supabase.rpc("food_pay", { p_order: r.id, p_tab: null, p_method: pay.method, p_amount: null });
    if (error && !/tudo pago/.test(error.message)) return { ...r, error: `Pedido #${r.number} criado, mas o pagamento não foi lançado: ${friendly(error.message)}` };
  }
  if (pay.finish) {
    const { error } = await supabase.rpc("food_set_status", { p_order: r.id, p_status: "done", p_reason: null, p_method: pay.method });
    if (error) return { ...r, error: friendly(error.message) };
  }
  revalidatePath("/s/[slug]", "layout");
  return r;
}

const OK_STATUS: Record<string, string> = { preparing: "Pedido aceito e enviado para a cozinha.", ready: "Pedido pronto.", out: "Pedido saiu para entrega.", done: "Pedido concluído.", canceled: "Pedido cancelado. Estoque e pagamentos foram estornados." };
export async function setOrderStatus(form: FormData) {
  const { supabase } = await staff(form);
  const status = str(form, "status");
  const { error } = await supabase.rpc("food_set_status", { p_order: str(form, "id"), p_status: status, p_reason: opt(form, "reason", 160), p_method: opt(form, "method", 20) });
  done(form, error, OK_STATUS[status]);
}
export async function toggleItem(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_item_ready", { p_item: str(form, "id"), p_on: on(form, "on") });
  done(form, error);
}
export async function setAvailable(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_set_available", { p_product: str(form, "id"), p_on: on(form, "on") });
  done(form, error, on(form, "on") ? "Produto voltou para o cardápio." : "Produto marcado como esgotado.");
}
export async function assignDriver(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_assign_driver", { p_order: str(form, "id"), p_driver: opt(form, "driver_id") });
  done(form, error, "Entregador definido.");
}
export async function settleDriver(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.rpc("food_settle_driver", { p_system: systemId, p_driver: str(form, "driver_id") });
  done(form, error, "Acerto feito.");
}
export async function markPrinted(id: string) {
  const { supabase, user } = await getUser();
  if (user) await supabase.rpc("food_mark_printed", { p_order: id });
}

/* ---------- Mesas e comandas ---------- */

export async function openTab(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { data, error } = await supabase.rpc("food_open_tab", { p_system: systemId, p_table: opt(form, "table_id"), p_name: opt(form, "name", 60), p_people: int(form, "people", 1, 100, 1) });
  if (data) form.set("back", `${str(form, "list")}?c=${data}`);
  done(form, error, "Comanda aberta.");
}
export async function editTab(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_edit_tab", {
    p_tab: str(form, "id"), p_table: opt(form, "table_id"), p_name: opt(form, "name", 60), p_people: int(form, "people", 1, 100, 1), p_service: on(form, "service"),
    p_discount: money(form, "discount") ?? 0, p_waiter: opt(form, "waiter_id"),
  });
  done(form, error, "Comanda atualizada.");
}
export async function payTab(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_pay", { p_order: null, p_tab: str(form, "id"), p_method: str(form, "method"), p_amount: money(form, "amount") });
  done(form, error, "Pagamento recebido.");
}
export async function closeTab(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_close_tab", { p_tab: str(form, "id") });
  if (!error) form.set("back", str(form, "list"));
  done(form, error, "Comanda fechada e mesa liberada.");
}
export async function tabCustomer(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_tab_customer", { p_tab: str(form, "id"), p_phone: str(form, "phone"), p_name: str(form, "name") });
  done(form, error, "Cliente ligado à comanda. Ele ganha o selo quando a conta fechar.");
}
export async function clearCall(form: FormData) {
  const { supabase } = await staff(form);
  const { error } = await supabase.rpc("food_clear_call", { p_table: str(form, "id") });
  done(form, error);
}
export async function callWaiter(token: string, kind: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("food_call", { p_token: token, p_kind: kind });
  return error ? { error: friendly(error.message) } : { ok: kind === "conta" ? "Pedimos a sua conta. Já vamos levar." : "O garçom já está vindo." };
}
export async function saveTable(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), n = int(form, "count", 1, 60, 1);
  if (id) {
    const { error } = await supabase.from("food_tables").update({ name: str(form, "name").slice(0, 20), seats: int(form, "seats", 1, 100, 4), area: opt(form, "area", 40), active: form.get("active") !== "off" }).eq("id", id).eq("system_id", systemId);
    done(form, error, "Mesa salva.");
  }
  const { data: cur } = await supabase.from("food_tables").select("name, sort").eq("system_id", systemId);
  const used = new Set((cur ?? []).map((t) => t.name)), rows = [];
  const base = str(form, "name").slice(0, 20);
  let next = Math.max(0, ...(cur ?? []).map((t) => Number(t.name) || 0)), sort = Math.max(0, ...(cur ?? []).map((t) => t.sort));
  for (let i = 0; i < (base ? 1 : n); i++) {
    let name = base;
    if (!base) do name = String(++next); while (used.has(name));
    rows.push({ system_id: systemId, name, seats: int(form, "seats", 1, 100, 4), area: opt(form, "area", 40), sort: ++sort });
  }
  const { error } = await supabase.from("food_tables").insert(rows);
  done(form, error?.code === "23505" ? { message: "Já existe uma mesa com esse nome." } : error, rows.length > 1 ? `${rows.length} mesas criadas.` : "Mesa criada.");
}
export async function renewTableQr(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_tables").update({ token: crypto.randomUUID().replace(/-/g, "") }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "QR code novo criado. O antigo parou de funcionar: imprima de novo.");
}

/* ---------- Cardápio ---------- */

export async function saveCategory(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id");
  const row = {
    name: str(form, "name").slice(0, 60), emoji: opt(form, "emoji", 8), station: pick(STATIONS, str(form, "station"), "cozinha"),
    max_flavors: int(form, "max_flavors", 1, 4, 1), mix_flavors: str(form, "mix_flavors") !== "off", suggest: str(form, "suggest") === "on", sort: int(form, "sort", 0, 999, 0), active: form.get("active") !== "off",
  };
  if (!row.name) done(form, { message: "Digite o nome da categoria." });
  const { error } = id ? await supabase.from("food_categories").update(row).eq("id", id).eq("system_id", systemId)
    : await supabase.from("food_categories").insert({ ...row, system_id: systemId });
  done(form, error, id ? "Categoria salva." : "Categoria criada.");
}
/** Troca o cardápio inteiro por um de exemplo. O banco recusa se a loja já tiver pedidos. */
export async function startMenu(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.rpc("food_start_menu", { p_system: systemId, p_kind: str(form, "menu_kind") });
  done(form, error, "Cardápio de exemplo pronto. Agora troque pelos seus produtos.");
}
export async function deleteCategory(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_categories").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error?.code === "23503" ? { message: "Mova ou apague os produtos dessa categoria antes." } : error, "Categoria apagada.");
}
export async function saveProduct(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), photo = str(form, "photo_url");
  const row = {
    category_id: str(form, "category_id"), name: str(form, "name").slice(0, 80), description: opt(form, "description", 400), price_cents: money(form, "price") ?? 0, promo_cents: money(form, "promo"),
    code: opt(form, "code", 30), by_weight: on(form, "by_weight"), featured: on(form, "featured"), available: form.get("available") !== "off", active: form.get("active") !== "off", sort: int(form, "sort", 0, 9999, 0),
    ...(form.has("removables") ? { removables: [...new Map(str(form, "removables").split(/[,;\n]/).map((x) => x.trim().replace(/^sem /i, "").slice(0, 40)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].slice(0, 30) } : {}),
    photo_url: /^https?:\/\//.test(photo) ? photo.slice(0, 500) : null,
  };
  if (!row.name || !row.category_id) done(form, { message: "Preencha o nome e a categoria." });
  const dup = (e: { code?: string; message: string } | null) => (e?.code === "23505" ? { message: "Já existe um produto com esse código." } : e);
  if (id) {
    const { error } = await supabase.from("food_products").update(row).eq("id", id).eq("system_id", systemId);
    done(form, dup(error), "Produto salvo.");
  }
  const combo = on(form, "is_combo");
  const { data, error } = await supabase.from("food_products").insert({ ...row, is_combo: combo, system_id: systemId }).select("id").single();
  if (data) form.set("back", `${str(form, "list")}/${data.id}`);
  done(form, dup(error), combo ? "Combo criado. Agora escolha o que vem nele." : "Produto criado. Complete com foto, o que dá para tirar, adicionais e ficha técnica.");
}
export async function deleteProduct(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_products").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  if (!error) form.set("back", str(form, "list"));
  done(form, error, "Produto apagado. Os pedidos antigos continuam no histórico.");
}
export async function saveSize(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), product = str(form, "product_id");
  const row = { name: str(form, "name").slice(0, 30), price_cents: money(form, "price") ?? 0, sort: int(form, "sort", 0, 99, 0), max_flavors: int(form, "max_flavors", 1, 4, 0) || null };
  const { error } = id ? await supabase.from("food_sizes").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("food_sizes").insert({ ...row, system_id: systemId, product_id: product });
  done(form, error?.code === "23505" ? { message: "Esse tamanho já existe." } : error, "Tamanho salvo.");
}
export async function deleteSize(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_sizes").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Tamanho apagado.");
}
/** Etapa do combo ("Escolha o lanche") e os produtos que entram nela. */
export async function saveStep(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), row = { name: str(form, "name").slice(0, 60), pick: int(form, "pick", 1, 10, 1), sort: int(form, "sort", 0, 99, 0) };
  if (!row.name) done(form, { message: "Dê um nome para a etapa (ex.: Escolha o lanche)." });
  const { error } = id ? await supabase.from("food_combo_steps").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("food_combo_steps").insert({ ...row, system_id: systemId, product_id: str(form, "product_id") });
  done(form, error, id ? "Etapa salva." : "Etapa criada. Agora coloque os produtos dela.");
}
export async function deleteStep(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_combo_steps").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Etapa apagada.");
}
export async function addComboItem(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const [product, size] = str(form, "item").split("|");
  if (!product) done(form, { message: "Escolha o produto." });
  const { error } = await supabase.from("food_combo_items").upsert({ system_id: systemId, step_id: str(form, "step_id"), product_id: product, size_id: size || null, extra_cents: money(form, "extra") ?? 0, sort: int(form, "sort", 0, 99, 0) }, { onConflict: "step_id,product_id" });
  done(form, error, "Produto colocado no combo.");
}
export async function removeComboItem(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_combo_items").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Produto tirado do combo.");
}
/** Grupo de adicionais. Opções em texto, uma por linha: "Bacon = 5,00". Opções que já existem mantêm a ligação com o estoque. */
export async function saveGroup(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const max = int(form, "max_pick", 1, 20, 1), min = Math.min(int(form, "min_pick", 0, 20, 0), max);
  let id = str(form, "id");
  const base = { name: str(form, "name").slice(0, 60), min_pick: min, max_pick: max };
  if (!base.name) done(form, { message: "Dê um nome para o grupo (ex.: Adicionais)." });
  const lines = str(form, "options").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 40).map((l, i) => {
    const [n, p] = l.split(/\s*[=;]\s*/);
    return { name: n.slice(0, 60), price_cents: p ? Math.max(0, parseMoney(p.replace(/[^\d.,]/g, ""))) : 0, sort: i };
  }).filter((l) => l.name);
  if (!lines.length) done(form, { message: "Escreva pelo menos uma opção." });
  if (id) {
    const { error } = await supabase.from("food_option_groups").update(base).eq("id", id).eq("system_id", systemId);
    if (error) done(form, error);
  } else {
    const { data, error } = await supabase.from("food_option_groups").insert({ ...base, system_id: systemId, product_id: opt(form, "product_id"), category_id: str(form, "product_id") ? null : opt(form, "category_id") }).select("id").single();
    if (error) done(form, error);
    id = data!.id;
  }
  const { data: cur } = await supabase.from("food_options").select("id, name").eq("group_id", id);
  const by = new Map((cur ?? []).map((o) => [o.name.toLowerCase(), o.id]));
  const keep = new Set(lines.map((l) => l.name.toLowerCase()));
  for (const l of lines) {
    const old = by.get(l.name.toLowerCase());
    const { error } = old ? await supabase.from("food_options").update({ ...l, active: true }).eq("id", old) : await supabase.from("food_options").insert({ ...l, system_id: systemId, group_id: id });
    if (error) done(form, error);
  }
  const gone = (cur ?? []).filter((o) => !keep.has(o.name.toLowerCase())).map((o) => o.id);
  const { error } = gone.length ? await supabase.from("food_options").delete().in("id", gone) : { error: null };
  done(form, error, "Adicionais salvos.");
}
export async function deleteGroup(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_option_groups").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Grupo apagado.");
}
export async function linkOptionStock(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const ing = opt(form, "ingredient_id");
  const { error } = await supabase.from("food_options").update({ ingredient_id: ing, ingredient_qty: ing ? Math.max(0, dec(form, "qty") ?? 0) : 0 }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Ligação com o estoque salva.");
}

/* ---------- Estoque e ficha técnica ---------- */

export async function saveIngredient(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), stock = Math.max(0, dec(form, "stock") ?? 0);
  const row = { name: str(form, "name").slice(0, 60), unit: pick(UNITS, str(form, "unit"), "un"), min_stock: Math.max(0, dec(form, "min_stock") ?? 0), supplier: opt(form, "supplier", 80), active: form.get("active") !== "off" };
  if (!row.name) done(form, { message: "Digite o nome do ingrediente." });
  if (id) {
    const { error } = await supabase.from("food_ingredients").update(row).eq("id", id).eq("system_id", systemId);
    done(form, error, "Ingrediente salvo.");
  }
  const cost = money(form, "cost") ?? 0;
  const { data, error } = await supabase.from("food_ingredients").insert({ ...row, system_id: systemId, unit_cost_cents: cost }).select("id").single();
  if (error || !data) done(form, error);
  const { error: e2 } = stock > 0 ? await supabase.rpc("food_stock_move", { p_ingredient: data!.id, p_kind: "ajuste", p_qty: stock, p_cost: 0, p_note: "Estoque inicial", p_pay: null }) : { error: null };
  done(form, e2, "Ingrediente cadastrado.");
}
export async function moveStock(form: FormData) {
  const { supabase } = await staff(form, true);
  const kind = str(form, "kind");
  const { error } = await supabase.rpc("food_stock_move", { p_ingredient: str(form, "id"), p_kind: kind, p_qty: dec(form, "qty"), p_cost: money(form, "cost") ?? 0, p_note: opt(form, "note", 120), p_pay: opt(form, "pay", 20) });
  done(form, error, kind === "compra" ? "Compra lançada e custo médio atualizado." : kind === "perda" ? "Perda registrada." : "Estoque ajustado.");
}
export async function addRecipe(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const q = dec(form, "qty");
  if (!q || q <= 0) done(form, { message: "Digite a quantidade usada na receita." });
  const { error } = await supabase.from("food_recipes").upsert({ system_id: systemId, product_id: str(form, "product_id"), size_id: opt(form, "size_id"), ingredient_id: str(form, "ingredient_id"), qty: q }, { onConflict: "product_id,size_id,ingredient_id" });
  done(form, error, "Ficha técnica atualizada.");
}
export async function removeRecipe(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_recipes").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Ingrediente tirado da ficha.");
}

/* ---------- Entregas, cupons, clientes e equipe ---------- */

export async function saveZone(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), row = { name: str(form, "name").slice(0, 60), fee_cents: money(form, "fee") ?? 0, eta_min: int(form, "eta_min", 5, 240, 40), active: form.get("active") !== "off" };
  if (!row.name) done(form, { message: "Digite o nome do bairro." });
  const { error } = id ? await supabase.from("food_zones").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("food_zones").insert({ ...row, system_id: systemId });
  done(form, error, "Bairro salvo.");
}
export async function saveCoupon(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const id = str(form, "id"), kind = pick([["percent"], ["valor"], ["frete"]], str(form, "kind"), "percent");
  const row = {
    code: str(form, "code").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20), kind, value: kind === "percent" ? int(form, "value", 1, 100, 10) : kind === "valor" ? money(form, "value") ?? 0 : 0,
    min_order_cents: money(form, "min_order") ?? 0, max_uses: int(form, "max_uses", 1, 100000, 0) || null, once_per_customer: on(form, "once"), first_order: on(form, "first"), ends_on: date(form, "ends_on"), active: form.get("active") !== "off",
  };
  if (row.code.length < 2) done(form, { message: "O código do cupom precisa de 2 letras ou números, pelo menos." });
  const { error } = id ? await supabase.from("food_coupons").update(row).eq("id", id).eq("system_id", systemId) : await supabase.from("food_coupons").insert({ ...row, system_id: systemId });
  done(form, error?.code === "23505" ? { message: "Já existe um cupom com esse código." } : error, "Cupom salvo.");
}
export async function deleteCoupon(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_coupons").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Cupom apagado.");
}
export async function saveLoyalty(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_settings").update({
    loyalty_on: on(form, "loyalty_on"), loyalty_every: int(form, "loyalty_every", 2, 50, 10), loyalty_min_cents: money(form, "loyalty_min") ?? 0, loyalty_reward_cents: Math.max(100, money(form, "loyalty_reward") ?? 3000),
  }).eq("system_id", systemId);
  done(form, error, "Programa de fidelidade salvo.");
}
export async function saveCustomer(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const id = str(form, "id"), phone = str(form, "phone").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  const row = { name: str(form, "name").slice(0, 80), phone: phone || null, email: opt(form, "email", 120), birthday: date(form, "birthday"), notes: opt(form, "notes", 1000),
    address: str(form, "street") ? { street: str(form, "street").slice(0, 120), number: str(form, "number").slice(0, 20), complement: str(form, "complement").slice(0, 80), reference: str(form, "reference").slice(0, 120), zone_id: opt(form, "zone_id") } : null };
  if (!row.name) done(form, { message: "Digite o nome do cliente." });
  if (phone && (phone.length < 10 || phone.length > 11)) done(form, { message: "Confira o WhatsApp com DDD." });
  if (id) {
    const { error } = await supabase.from("food_customers").update(row).eq("id", id).eq("system_id", systemId);
    done(form, error?.code === "23505" ? { message: "Outro cliente já usa esse WhatsApp." } : error, "Cadastro salvo.");
  }
  const { data, error } = await supabase.from("food_customers").insert({ ...row, system_id: systemId }).select("id").single();
  if (data) form.set("back", `${str(form, "list")}/${data.id}`);
  done(form, error?.code === "23505" ? { message: "Esse WhatsApp já está cadastrado. Procure na lista." } : error, "Cliente cadastrado.");
}
export async function adjustLoyalty(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.from("food_customers").update({ stamps: int(form, "stamps", 0, 50, 0), rewards: int(form, "rewards", 0, 50, 0) }).eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Fidelidade ajustada.");
}
export async function saveJob(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_staff").upsert({ professional_id: str(form, "id"), system_id: systemId, job: pick(JOBS, str(form, "job"), "garcom") }, { onConflict: "professional_id" });
  done(form, error, "Função salva.");
}

/** Cadastra ou edita o entregador: cria a pessoa na equipe com a função Entregador e guarda como ele recebe. */
export async function saveRider(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  let id = str(form, "id");
  const name = str(form, "name").slice(0, 80), kind = pick([["fixo"], ["diarista"], ["parceiro"]], str(form, "kind"), "fixo"), fresh = !id;
  if (!name) done(form, { message: "Digite o nome do entregador." });
  if (fresh) {
    const { data, error } = await supabase.from("professionals").insert({ system_id: systemId, name, active: true }).select("id").single();
    if (error || !data) done(form, error);
    id = data!.id;
    const { error: e2 } = await supabase.from("food_staff").insert({ professional_id: id, system_id: systemId, job: "entregador" });
    if (e2) done(form, e2);
  } else {
    const { error } = await supabase.from("professionals").update({ name, active: form.get("active") !== "off" }).eq("id", id).eq("system_id", systemId);
    if (error) done(form, error);
  }
  const { error } = await supabase.from("food_riders").upsert({ professional_id: id, system_id: systemId, kind, phone: str(form, "phone").replace(/\D/g, "").slice(0, 13) || null, day_cents: money(form, "day") ?? 0, per_delivery_cents: money(form, "per_delivery") ?? 0, keeps_fee: on(form, "keeps_fee") }, { onConflict: "professional_id" });
  if (!error && fresh && kind === "diarista") await supabase.from("food_rider_days").insert({ professional_id: id, system_id: systemId });
  done(form, error, fresh ? "Entregador cadastrado. Já dá para escolher ele nas entregas." : "Entregador salvo.");
}
export async function riderDay(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const id = str(form, "id"), t = supabase.from("food_rider_days");
  const { error } = on(form, "on") ? await t.upsert({ professional_id: id, system_id: systemId }, { onConflict: "professional_id,day", ignoreDuplicates: true }) : await t.delete().eq("professional_id", id).eq("system_id", systemId).eq("day", todayBR());
  done(form, error, on(form, "on") ? "Dia de trabalho marcado." : "Dia desmarcado.");
}
export async function payRider(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.rpc("food_pay_rider", { p_system: systemId, p_rider: str(form, "id"), p_amount: money(form, "amount") ?? 0, p_method: str(form, "method") });
  done(form, error, "Pagamento do entregador lançado no caixa.");
}
/** Total do dia de um aplicativo. Lançar de novo o mesmo app no mesmo dia corrige o valor. */
export async function saveAppSale(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const row = { system_id: systemId, day: date(form, "day") ?? todayBR(), source: pick(APPS.map((k) => [k]), str(form, "source"), "outro"), orders: int(form, "orders", 0, 10000, 1), total_cents: money(form, "total") ?? 0 };
  if (row.total_cents <= 0) done(form, { message: "Digite o valor vendido no aplicativo." });
  if (row.day > todayBR()) done(form, { message: "O dia não pode ser no futuro." });
  const { error } = await supabase.from("food_app_sales").upsert(row, { onConflict: "system_id,day,source" });
  done(form, error, "Vendas do aplicativo lançadas.");
}
export async function deleteAppSale(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.from("food_app_sales").delete().eq("id", str(form, "id")).eq("system_id", systemId);
  done(form, error, "Lançamento apagado.");
}

/* ---------- Caixa ---------- */

export async function openRegister(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.rpc("food_open_register", { p_system: systemId, p_opening: money(form, "opening") ?? 0 });
  done(form, error, "Caixa aberto. Boas vendas!");
}
export async function closeRegister(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.rpc("food_close_register", { p_system: systemId, p_counted: money(form, "counted") ?? 0, p_notes: str(form, "notes") });
  done(form, error, "Caixa fechado.");
}
export async function cashMove(form: FormData) {
  const { supabase, systemId } = await staff(form);
  const { error } = await supabase.rpc("food_cash_move", { p_system: systemId, p_kind: str(form, "kind"), p_amount: money(form, "amount") ?? 0, p_note: str(form, "note") });
  done(form, error, str(form, "kind") === "sangria" ? "Sangria registrada." : "Reforço registrado.");
}
export async function addExpense(form: FormData) {
  const { supabase, user, systemId } = await staff(form);
  const amount = money(form, "amount") ?? 0;
  if (amount <= 0) done(form, { message: "Digite o valor." });
  const { error } = await supabase.from("cash_entries").insert({ system_id: systemId, kind: str(form, "kind") === "in" ? "in" : "out", amount_cents: amount, method: pick([...FOOD_PAY, ["outro"]], str(form, "method"), "outro"), description: opt(form, "description", 120), created_by: user.id });
  done(form, error, "Lançamento feito.");
}

/* ---------- Regras da casa e integrações ---------- */

export async function saveHoursFood(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const hours: Record<string, [string, string][]> = {}, ok = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  for (let d = 0; d < 7; d++) {
    const list: [string, string][] = [];
    for (const n of [1, 2]) { const a = str(form, `a${n}_${d}`), b = str(form, `b${n}_${d}`); if (on(form, `open_${d}`) && ok(a) && ok(b) && a !== b) list.push([a, b]); }
    if (list.length) hours[d] = list;
  }
  const { error } = await supabase.from("food_settings").update({ hours }).eq("system_id", systemId);
  done(form, error, "Horários salvos.");
}
export async function savePage(form: FormData) {
  const { supabase, systemId } = await staff(form, true), cover = str(form, "cover_url");
  const { error } = await supabase.from("food_settings").update({ cover_url: /^https?:\/\//.test(cover) ? cover.slice(0, 500) : null, about: opt(form, "about", 400) }).eq("system_id", systemId);
  done(form, error, "Página salva. Seus clientes já veem assim.");
}
export async function togglePause(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_settings").update({ paused: on(form, "paused") }).eq("system_id", systemId);
  done(form, error, on(form, "paused") ? "Loja pausada: o site não recebe pedidos até você reabrir." : "Loja reaberta.");
}
export async function saveRules(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_settings").update({
    accept_delivery: on(form, "accept_delivery"), accept_pickup: on(form, "accept_pickup"), accept_table: on(form, "accept_table"), auto_accept: on(form, "auto_accept"), min_order_cents: money(form, "min_order") ?? 0, free_over_cents: money(form, "free_over") || null,
    prep_min: int(form, "prep_min", 0, 240, 30), service_pct: Math.min(20, Math.max(0, dec(form, "service_pct") ?? 0)), half_rule: str(form, "half_rule") === "media" ? "media" : "maior", block_no_stock: on(form, "block_no_stock"),
  }).eq("system_id", systemId);
  done(form, error, "Regras salvas.");
}
export async function savePix(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_settings").update({ pix_key: opt(form, "pix_key", 77), pix_name: opt(form, "pix_name", 25), pix_city: opt(form, "pix_city", 15) }).eq("system_id", systemId);
  done(form, error, "Pix salvo. Os clientes já veem o QR code do valor certo.");
}
export async function savePrint(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const { error } = await supabase.from("food_settings").update({ print_width: str(form, "print_width") === "58" ? 58 : 80, auto_print: on(form, "auto_print") }).eq("system_id", systemId);
  done(form, error, "Impressão configurada.");
}
export async function saveMarketplace(form: FormData) {
  const { supabase, systemId } = await staff(form, true);
  const provider = pick([["ifood"], ["99food"], ["keeta"], ["rappi"], ["outro"]], str(form, "provider"), "outro");
  const { error } = await supabase.from("food_marketplaces").upsert({ system_id: systemId, provider, enabled: on(form, "enabled"), merchant_id: opt(form, "merchant_id", 80), fee_pct: Math.min(60, Math.max(0, dec(form, "fee_pct") ?? 0)) }, { onConflict: "system_id,provider" });
  done(form, error, "Integração salva.");
}

/* ---------- Pagamento online ---------- */

/** O cliente paga o pedido pelo Asaas do restaurante. O link do pedido (token secreto) é a chave de acesso. */
export async function payOrder(_: Result, form: FormData): Promise<Result> {
  const token = str(form, "token"), cpf = str(form, "cpf_cnpj").replace(/\D/g, "");
  if (token.length < 30) return { error: "Pedido não encontrado." };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: "O pagamento online ainda não está ligado. Combine com a loja." };
  const db = createAdminClient();
  const { data: o } = await db.from("food_orders").select("id, system_id, number, status, total_cents, paid_at, tab_id, payment_url, customer_name, phone, customer_id").eq("token", token).maybeSingle();
  if (!o || o.tab_id || o.paid_at || o.status === "canceled" || o.total_cents <= 0) return { error: "Esse pedido não está aguardando pagamento." };
  if (o.payment_url) redirect(o.payment_url);
  if (cpf.length !== 11 && cpf.length !== 14) return { error: "Digite um CPF válido." };
  const [{ data: sys }, { data: secret }, { data: k }] = await Promise.all([
    db.from("systems").select("name, payments_enabled").eq("id", o.system_id).single(),
    db.from("system_secrets").select("asaas_api_key").eq("system_id", o.system_id).maybeSingle(),
    o.customer_id ? db.from("food_customers").select("email").eq("id", o.customer_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!sys?.payments_enabled || !secret?.asaas_api_key) return { error: "A loja ainda não ativou o pagamento online. Combine pelo WhatsApp." };
  let url: string | null = null;
  try {
    const r = await createOnePayment({
      apiKey: secret.asaas_api_key, customer: { name: o.customer_name ?? "Cliente", email: k?.email ?? undefined, cpfCnpj: cpf, mobilePhone: o.phone },
      valueCents: o.total_cents, description: `${sys.name} - Pedido #${o.number}`, externalReference: `ped:${o.id}`,
    });
    url = r.paymentUrl;
    await db.from("food_orders").update({ asaas_payment_id: r.paymentId, payment_url: url }).eq("id", o.id);
  } catch (e) {
    if (e instanceof AsaasError) return { error: e.message };
    throw e;
  }
  if (url) redirect(url);
  return { error: "Não foi possível abrir o pagamento. Tente de novo." };
}
