/** Nicho "Delivery próprio" (slug "restaurante"): textos, tipos e contas usados nas telas (servidor e navegador). */
import { TZ } from "@/lib/format";

/** Cardápios de exemplo (os itens ficam no banco, em food_samples). */
export const MENU_KINDS: [string, string][] = [["lanches", "Lanchonete e pizzaria"], ["pastelaria", "Pastelaria"], ["acai", "Açaí"], ["doceria", "Doceria e doces em casa"], ["zero", "Outro: começar sem exemplos"]];
export const isMenuKind = (k: unknown): k is string => MENU_KINDS.some(([x]) => x === k);

export const isFood = (niche: string) => niche === "restaurante";

export type FoodSettings = {
  system_id: string; hours: Record<string, [string, string][]>; paused: boolean; accept_delivery: boolean; accept_pickup: boolean; accept_table: boolean; auto_accept: boolean;
  min_order_cents: number; free_over_cents: number | null; prep_min: number; service_pct: number; half_rule: "maior" | "media"; block_no_stock: boolean;
  pix_key: string | null; pix_name: string | null; pix_city: string | null;
  loyalty_on: boolean; loyalty_every: number; loyalty_min_cents: number; loyalty_reward_cents: number; print_width: 58 | 80; auto_print: boolean;
  cover_url: string | null; about: string | null;
};

export type MenuOption = { id: string; name: string; price: number };
export type MenuGroup = { id: string; productId: string | null; categoryId: string | null; name: string; min: number; max: number; options: MenuOption[] };
export type MenuProduct = {
  id: string; categoryId: string; name: string; description: string | null; photo: string | null; price: number; promo: number | null; code: string | null;
  byWeight: boolean; featured: boolean; available: boolean; sizes: { id: string; name: string; price: number; maxFlavors: number | null }[];
  removables: string[]; combo: MenuStep[] | null;
};
/** Etapa do combo: "Escolha o lanche", com as opções e quantas o cliente leva. */
export type MenuStep = { id: string; name: string; pick: number; items: { productId: string; sizeId: string | null; extra: number }[] };
export type MenuCategory = { id: string; name: string; emoji: string | null; maxFlavors: number; mix: boolean; suggest: boolean };
export type Menu = { categories: MenuCategory[]; products: MenuProduct[]; groups: MenuGroup[]; halfRule: "maior" | "media" };

/** Escolhas de um produto: tamanho, outros sabores, adicionais e o que tirar. */
export type Choice = { productId: string; sizeId: string | null; flavors: string[]; options: string[]; removed: string[] };
export type ComboChoice = Choice & { stepId: string };
/** Item no carrinho: guarda só escolhas. O banco refaz a conta com o preço do cardápio. */
export type CartItem = Choice & { combo: ComboChoice[]; qty: number; notes: string };
export const newItem = (productId: string, v: Partial<CartItem> = {}): CartItem => ({ productId, sizeId: null, flavors: [], options: [], removed: [], combo: [], qty: 1, notes: "", ...v });

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const productOf = (m: Menu, id: string) => m.products.find((x) => x.id === id);
export const sizeOf = (p: MenuProduct, id: string | null) => p.sizes.find((s) => s.id === id) ?? null;
export const groupsFor = (m: Menu, p: MenuProduct) => m.groups.filter((g) => g.productId === p.id || g.categoryId === p.categoryId);
export const fromPrice = (p: MenuProduct) => (p.sizes.length ? Math.min(...p.sizes.map((s) => s.price)) : p.promo ?? p.price);
/** Até quantos sabores: o tamanho pode ter um limite menor que o da categoria (Broto 1, Grande 4). */
export const maxFlavors = (m: Menu, p: MenuProduct, sizeId: string | null) => { const c = m.categories.find((x) => x.id === p.categoryId)?.maxFlavors ?? 1; return p.combo || p.byWeight ? 1 : Math.min(c, sizeOf(p, sizeId)?.maxFlavors ?? c); };
/** Sabores que podem dividir o item: mesma categoria ou outra que também divide, no mesmo tamanho. */
export function flavorsFor(m: Menu, p: MenuProduct, sizeId: string | null) {
  const size = sizeOf(p, sizeId), cat = m.categories.find((c) => c.id === p.categoryId);
  if (!cat || maxFlavors(m, p, sizeId) < 2 || (p.sizes.length && !size)) return [];
  return m.products.filter((x) => {
    const c = m.categories.find((k) => k.id === x.categoryId);
    if (!c || x.id === p.id || !x.available || x.combo || x.byWeight || (c.id !== cat.id && !(cat.mix && c.mix && c.maxFlavors > 1))) return false;
    return size ? x.sizes.some((s) => same(s.name, size.name)) : !x.sizes.length;
  });
}
/** O que dá para tirar, somando os sabores escolhidos. */
export const removablesFor = (m: Menu, c: Pick<Choice, "productId" | "flavors">) => [...new Map([c.productId, ...c.flavors].flatMap((id) => productOf(m, id)?.removables ?? []).map((x) => [x.toLowerCase(), x])).values()];
/** Tem algo para escolher além da quantidade? */
export const hasChoices = (m: Menu, p: MenuProduct) => !!p.combo || p.byWeight || p.sizes.length > 0 || p.removables.length > 0 || groupsFor(m, p).length > 0 || flavorsFor(m, p, null).length > 0;
/** Bebidas e sobremesas que entram com um toque, para oferecer junto do pedido. */
export const suggestions = (m: Menu) => { const on = new Set(m.categories.filter((c) => c.suggest).map((c) => c.id)); return m.products.filter((p) => on.has(p.categoryId) && p.available && !p.byWeight && !p.combo && !p.sizes.length && !groupsFor(m, p).some((g) => g.min > 0)).slice(0, 8); };

const optionsOf = (m: Menu, c: Choice) => { const p = productOf(m, c.productId); return p ? groupsFor(m, p).flatMap((g) => g.options).filter((o) => c.options.includes(o.id)) : []; };
const split = (m: Menu, prices: number[]) => (m.halfRule === "media" ? Math.round(prices.reduce((t, v) => t + v, 0) / prices.length) : Math.max(...prices));
/** O que uma parte do combo soma ao preço fechado: a diferença da opção escolhida e os adicionais. */
export function comboExtra(m: Menu, step: MenuStep, c: Choice) {
  const extra = (id: string) => step.items.find((i) => i.productId === id)?.extra ?? 0;
  return split(m, [c.productId, ...c.flavors.filter(Boolean)].map(extra)) + optionsOf(m, c).reduce((t, o) => t + o.price, 0);
}
/** Preço de uma unidade: tamanho, regra dos sabores, adicionais e combo. Igual à conta do banco. */
export function unitPrice(m: Menu, i: CartItem) {
  const p = productOf(m, i.productId);
  if (!p) return 0;
  const size = sizeOf(p, i.sizeId);
  const priceOf = (x: MenuProduct) => (size ? x.sizes.find((s) => same(s.name, size.name))?.price ?? 0 : x.promo ?? x.price);
  const base = split(m, [priceOf(p), ...i.flavors.flatMap((f) => { const x = productOf(m, f); return x ? [priceOf(x)] : []; })]);
  return base + optionsOf(m, i).reduce((t, o) => t + o.price, 0) + i.combo.reduce((t, c) => { const st = p.combo?.find((x) => x.id === c.stepId); return t + (st ? comboExtra(m, st, c) : 0); }, 0);
}
export const lineTotal = (m: Menu, i: CartItem) => Math.round(unitPrice(m, i) * i.qty);

type Part = { name: string; size?: string | null; flavors: { name: string }[]; options: { name: string }[]; removed?: string[] };
/** "½ Mussarela + ½ Calabresa (Grande)": quem prepara vê quanto vai de cada sabor. */
const partTitle = (p: Part) => { const n = p.flavors.length + 1, k = ["", "", "½\u00a0", "⅓\u00a0", "¼\u00a0"][n] ?? ""; return `${[p.name, ...p.flavors.map((f) => f.name)].map((x) => (n > 1 ? k + x : x)).join(" + ")}${p.size ? ` · ${p.size}` : ""}`; };
const partLines = (p: Part) => [...p.options.map((o) => `+ ${o.name}`), ...(p.removed ?? []).map((x) => `sem ${x}`)];
/** Linhas abaixo do nome do item: adicionais, o que tirar e o que vem no combo. */
export const itemLines = (i: { options: { name: string }[]; removed?: string[] | null; combo?: Part[] | null }) => [
  ...partLines({ name: "", flavors: [], options: i.options, removed: i.removed ?? [] }),
  ...(i.combo ?? []).flatMap((c) => [`• ${partTitle(c)}`, ...partLines(c)]),
];
const toPart = (m: Menu, c: Choice): Part => { const p = productOf(m, c.productId); return { name: p?.name ?? "", size: p && sizeOf(p, c.sizeId)?.name, flavors: c.flavors.flatMap((f) => { const x = productOf(m, f); return x ? [{ name: x.name }] : []; }), options: optionsOf(m, c), removed: c.removed }; };
export function describe(m: Menu, i: CartItem) {
  if (!productOf(m, i.productId)) return { title: "Item indisponível", lines: [] as string[] };
  const p = toPart(m, i);
  return { title: partTitle(p), lines: itemLines({ ...p, combo: i.combo.map((c) => toPart(m, c)) }) };
}
const raw = (c: Choice) => ({ product_id: c.productId, size_id: c.sizeId, flavors: c.flavors, options: c.options, removed: c.removed });
export const toPayload = (items: CartItem[]) => items.map((i) => ({ ...raw(i), combo: i.combo.map((c) => ({ ...raw(c), step_id: c.stepId })), qty: i.qty, notes: i.notes }));
/** Tira do carrinho guardado o que não existe mais no cardápio. */
export function keepValid(m: Menu, list: unknown): CartItem[] {
  if (!Array.isArray(list)) return [];
  const ok = (c: Choice) => { const p = productOf(m, c.productId); return !!p?.available && (!p.sizes.length || p.combo !== null || !!sizeOf(p, c.sizeId)) && c.flavors.every((f) => productOf(m, f)?.available); };
  return (list as Partial<CartItem>[]).flatMap((x) => (typeof x?.productId === "string" ? [newItem(x.productId, x)] : [])).filter((i) => ok(i) && i.combo.every(ok) && (productOf(m, i.productId)!.combo ?? []).every((s) => i.combo.filter((c) => c.stepId === s.id).length === s.pick));
}

/* ---------- Pedidos ---------- */
export type Address = { street?: string; number?: string; complement?: string; reference?: string; zone?: string; zone_id?: string };
export type OrderItem = { id: string; name: string; size_name: string | null; flavors: { id?: string; name: string }[]; options: { id?: string; name: string; price: number }[]; removed: string[]; combo: Part[]; qty: number; unit_cents: number; total_cents: number; notes: string | null; station: string; ready: boolean; sort: number };
export type Order = {
  id: string; number: number; token: string; channel: string; source: string; status: string; tab_id: string | null; table_id: string | null; customer_id: string | null; customer_name: string | null; phone: string | null;
  address: Address | null; app_courier: boolean; driver_id: string | null; waiter_id: string | null; subtotal_cents: number; fee_cents: number; discount_cents: number; total_cents: number; coupon_code: string | null; reward_used: boolean;
  payment_method: string | null; change_for_cents: number | null; paid_at: string | null; notes: string | null; cancel_reason: string | null; created_at: string; accepted_at: string | null; ready_at: string | null; out_at: string | null; done_at: string | null; printed_at: string | null;
  food_order_items: OrderItem[]; food_tables: { name: string } | null; food_tabs?: { number: number; name: string | null } | null;
};
export const ORDER_COLS = "id, number, token, channel, source, status, tab_id, table_id, customer_id, customer_name, phone, address, app_courier, driver_id, waiter_id, subtotal_cents, fee_cents, discount_cents, total_cents, coupon_code, reward_used, payment_method, change_for_cents, paid_at, notes, cancel_reason, created_at, accepted_at, ready_at, out_at, done_at, printed_at, food_tables(name), food_tabs(number, name), food_order_items(id, name, size_name, flavors, options, removed, combo, qty, unit_cents, total_cents, notes, station, ready, sort)";

export const CHANNEL: Record<string, [string, string]> = { mesa: ["Mesa", "🍽️"], balcao: ["Balcão", "🧾"], retirada: ["Retirada", "🛍️"], delivery: ["Entrega", "🛵"] };
export const SOURCE: Record<string, string> = { site: "Site", qr: "QR code", garcom: "Garçom", pdv: "PDV", ifood: "iFood", "99food": "99Food", keeta: "Keeta", rappi: "Rappi", outro: "Outro app" };
export const STATUS: Record<string, [string, string]> = {
  new: ["Novo", "bg-red-100 text-red-700"], preparing: ["Em preparo", "bg-amber-100 text-amber-700"], ready: ["Pronto", "bg-green-100 text-green-700"],
  out: ["Saiu para entrega", "bg-blue-100 text-blue-700"], done: ["Concluído", "bg-slate-100 text-slate-600"], canceled: ["Cancelado", "bg-slate-100 text-slate-500"],
};
export const where = (o: Pick<Order, "channel" | "food_tables" | "food_tabs" | "customer_name">) =>
  o.channel === "mesa" ? (o.food_tables ? `Mesa ${o.food_tables.name}` : `Comanda ${o.food_tabs?.name ?? `#${o.food_tabs?.number ?? ""}`}`) : o.customer_name || CHANNEL[o.channel][0];
export const itemTitle = (i: Pick<OrderItem, "name" | "size_name" | "flavors">) => partTitle({ ...i, size: i.size_name, options: [] });
export const qty = (n: number) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const fullAddress = (a: Address | null) => (a ? [`${a.street ?? ""}${a.number ? `, ${a.number}` : ""}`, a.complement, a.zone].filter(Boolean).join(" · ") : "");
export const mapsUrl = (a: Address | null) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a?.street, a?.number, a?.zone].filter(Boolean).join(", "))}`;
export const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));

export const JOBS: [string, string, string][] = [
  ["garcom", "Garçom", "Mesas, comandas e pedidos"], ["cozinha", "Cozinha", "Painel da cozinha e itens esgotados"], ["caixa", "Caixa", "PDV, pedidos, entregas e caixa"], ["entregador", "Entregador", "Entregas dele e acerto do dinheiro"],
];
export const jobLabel = (j: string) => JOBS.find(([k]) => k === j)?.[1] ?? "Garçom";
export const STATIONS: [string, string][] = [["cozinha", "Cozinha"], ["bar", "Bar"], ["pronto", "Já sai pronto (não vai para a cozinha)"]];
export const UNITS: [string, string][] = [["un", "unidade"], ["kg", "kg"], ["g", "g"], ["l", "litro"], ["ml", "ml"]];
export const FOOD_PAY: [string, string][] = [["pix", "Pix"], ["dinheiro", "Dinheiro"], ["credito", "Crédito"], ["debito", "Débito"]];
export const payName = (m: string | null) => (m === "online" ? "Pago no site" : m === "outro" ? "Outro" : FOOD_PAY.find(([k]) => k === m)?.[1] ?? "A combinar");

/* ---------- Horário ---------- */
/** Mensagem de aberto ou fechado. A regra que vale para aceitar pedido fica no banco (food_is_open). */
export function nextOpening(c: Pick<FoodSettings, "hours" | "paused">, now = new Date()) {
  if (c.paused) return "Voltamos em breve";
  const local = new Date(now.toLocaleString("en-US", { timeZone: TZ })), t = `${String(local.getHours()).padStart(2, "0")}:${String(local.getMinutes()).padStart(2, "0")}`;
  const names = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  for (let i = 0; i < 8; i++) {
    const wd = (local.getDay() + i) % 7, next = (c.hours[wd] ?? []).map((r) => r[0]).filter((h) => i > 0 || h > t).sort()[0];
    if (next) return `Abre ${i === 0 ? "hoje" : i === 1 ? "amanhã" : names[wd]} às ${next}`;
  }
  return "Fechado no momento";
}

/** Função da pessoa na equipe; aceita o vínculo como objeto ou como lista, do jeito que a API devolver. */
export const staffJob = (v: unknown): string => ((Array.isArray(v) ? v[0] : v) as { job?: string } | null | undefined)?.job ?? "garcom";

/** Mensagem de WhatsApp para cada etapa do pedido. */
export function orderMessage(o: Pick<Order, "number" | "status" | "channel" | "customer_name">, store: string, link: string) {
  const n = (o.customer_name ?? "").split(" ")[0], hi = `Oi${n ? `, ${n}` : ""}! Aqui é da ${store}.`;
  const t = o.status === "new" ? `Recebemos o seu pedido #${o.number}.` : o.status === "preparing" ? `Seu pedido #${o.number} já está sendo preparado 👨‍🍳` : o.status === "ready" ? (o.channel === "delivery" ? `Seu pedido #${o.number} está pronto e sai já para entrega.` : `Seu pedido #${o.number} está pronto. Pode vir buscar! 🛍️`)
    : o.status === "out" ? `Seu pedido #${o.number} saiu para entrega 🛵` : o.status === "canceled" ? `Infelizmente não conseguimos atender o pedido #${o.number}. Me chama aqui que a gente resolve.` : `Obrigado pelo pedido #${o.number}! Se puder, conta pra gente o que achou 😊`;
  return `${hi} ${t}${["done", "canceled"].includes(o.status) ? "" : ` Acompanhe por aqui: ${link}`}`;
}

/* ---------- Vendas por canal ---------- */
export const APPS = ["ifood", "99food", "keeta", "rappi", "outro"] as const;
export const isApp = (source: string) => (APPS as readonly string[]).includes(source);
export type Sale = { source: string; channel: string; total_cents: number; status?: string };
export type AppSale = { source: string; orders: number; total_cents: number };
export type ChannelSum = { key: string; label: string; orders: number; total: number; fee: number };
/** Junta pedidos e totais de aplicativo lançados à mão: "Venda da casa" primeiro, depois cada app que vendeu ou está ligado. */
export function byChannel(orders: Sale[], extra: AppSale[], fees: { provider: string; fee_pct: number; enabled?: boolean }[] = []): ChannelSum[] {
  const sum = (key: string, label: string, l: Sale[], more: AppSale[]) => {
    const total = l.reduce((t, o) => t + o.total_cents, 0) + more.reduce((t, a) => t + a.total_cents, 0);
    return { key, label, orders: l.length + more.reduce((t, a) => t + a.orders, 0), total, fee: Math.round((total * Number(fees.find((f) => f.provider === key)?.fee_pct ?? 0)) / 100) };
  };
  const ok = orders.filter((o) => o.status !== "canceled");
  return [sum("casa", "Venda da casa", ok.filter((o) => !isApp(o.source)), []), ...APPS.map((k) => sum(k, SOURCE[k], ok.filter((o) => o.source === k), extra.filter((a) => a.source === k))).filter((c) => c.total || c.orders || c.key === "ifood" || c.key === "99food" || fees.some((f) => f.provider === c.key && f.enabled))];
}
export const RIDER_KIND: Record<string, string> = { fixo: "Fixo", diarista: "Diarista", parceiro: "Parceiro" };
export type Rider = { professional_id: string; name: string; active: boolean; kind: string; phone: string | null; day_cents: number; per_delivery_cents: number; keeps_fee: boolean; deliveries: number; sales_cents: number; fees_cents: number; days: number; today: boolean; earned_cents: number; paid_cents: number };
