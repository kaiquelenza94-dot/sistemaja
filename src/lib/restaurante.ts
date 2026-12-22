/** Nicho "Comida e delivery" (slug "restaurante"): textos, tipos e contas usados nas telas (servidor e navegador). */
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
};

export type MenuOption = { id: string; name: string; price: number };
export type MenuGroup = { id: string; productId: string | null; categoryId: string | null; name: string; min: number; max: number; options: MenuOption[] };
export type MenuProduct = {
  id: string; categoryId: string; name: string; description: string | null; photo: string | null; price: number; promo: number | null; code: string | null;
  byWeight: boolean; featured: boolean; available: boolean; sizes: { id: string; name: string; price: number }[];
};
export type MenuCategory = { id: string; name: string; emoji: string | null; maxFlavors: number };
export type Menu = { categories: MenuCategory[]; products: MenuProduct[]; groups: MenuGroup[]; halfRule: "maior" | "media" };

/** Item no carrinho: guarda só escolhas. O banco refaz a conta com o preço do cardápio. */
export type CartItem = { productId: string; sizeId: string | null; flavors: string[]; options: string[]; qty: number; notes: string };

export const sizeOf = (p: MenuProduct, id: string | null) => p.sizes.find((s) => s.id === id) ?? null;
export const groupsFor = (m: Menu, p: MenuProduct) => m.groups.filter((g) => g.productId === p.id || g.categoryId === p.categoryId);
export const fromPrice = (p: MenuProduct) => (p.sizes.length ? Math.min(...p.sizes.map((s) => s.price)) : p.promo ?? p.price);

/** Preço de uma unidade: tamanho, regra do meio a meio e adicionais. Igual à conta do banco. */
export function unitPrice(m: Menu, i: CartItem) {
  const p = m.products.find((x) => x.id === i.productId);
  if (!p) return 0;
  const size = sizeOf(p, i.sizeId);
  const priceOf = (x: MenuProduct) => (size ? x.sizes.find((s) => s.name.toLowerCase() === size.name.toLowerCase())?.price ?? 0 : x.promo ?? x.price);
  const prices = [size?.price ?? priceOf(p), ...i.flavors.map((f) => m.products.find((x) => x.id === f)).filter((x) => !!x).map((x) => priceOf(x!))];
  const base = m.halfRule === "media" ? Math.round(prices.reduce((t, v) => t + v, 0) / prices.length) : Math.max(...prices);
  return base + groupsFor(m, p).flatMap((g) => g.options).filter((o) => i.options.includes(o.id)).reduce((t, o) => t + o.price, 0);
}
export const lineTotal = (m: Menu, i: CartItem) => Math.round(unitPrice(m, i) * i.qty);

/** "Mussarela (Grande) meia Calabresa" + adicionais, para carrinho e comandas. */
export function describe(m: Menu, i: CartItem) {
  const p = m.products.find((x) => x.id === i.productId);
  if (!p) return { title: "Item indisponível", extra: "" };
  const size = sizeOf(p, i.sizeId), fl = i.flavors.map((f) => m.products.find((x) => x.id === f)?.name).filter(Boolean);
  const names = groupsFor(m, p).flatMap((g) => g.options).filter((o) => i.options.includes(o.id)).map((o) => o.name);
  return { title: `${[p.name, ...fl].join(" / ")}${size ? ` · ${size.name}` : ""}`, extra: names.join(", ") };
}
export const toPayload = (items: CartItem[]) => items.map((i) => ({ product_id: i.productId, size_id: i.sizeId, flavors: i.flavors, options: i.options, qty: i.qty, notes: i.notes }));

/* ---------- Pedidos ---------- */
export type Address = { street?: string; number?: string; complement?: string; reference?: string; zone?: string; zone_id?: string };
export type OrderItem = { id: string; name: string; size_name: string | null; flavors: { id?: string; name: string }[]; options: { id?: string; name: string; price: number }[]; qty: number; unit_cents: number; total_cents: number; notes: string | null; station: string; ready: boolean; sort: number };
export type Order = {
  id: string; number: number; token: string; channel: string; source: string; status: string; tab_id: string | null; table_id: string | null; customer_id: string | null; customer_name: string | null; phone: string | null;
  address: Address | null; driver_id: string | null; waiter_id: string | null; subtotal_cents: number; fee_cents: number; discount_cents: number; total_cents: number; coupon_code: string | null; reward_used: boolean;
  payment_method: string | null; change_for_cents: number | null; paid_at: string | null; notes: string | null; cancel_reason: string | null; created_at: string; accepted_at: string | null; ready_at: string | null; out_at: string | null; done_at: string | null; printed_at: string | null;
  food_order_items: OrderItem[]; food_tables: { name: string } | null; food_tabs?: { number: number; name: string | null } | null;
};
export const ORDER_COLS = "id, number, token, channel, source, status, tab_id, table_id, customer_id, customer_name, phone, address, driver_id, waiter_id, subtotal_cents, fee_cents, discount_cents, total_cents, coupon_code, reward_used, payment_method, change_for_cents, paid_at, notes, cancel_reason, created_at, accepted_at, ready_at, out_at, done_at, printed_at, food_tables(name), food_tabs(number, name), food_order_items(id, name, size_name, flavors, options, qty, unit_cents, total_cents, notes, station, ready, sort)";

export const CHANNEL: Record<string, [string, string]> = { mesa: ["Mesa", "🍽️"], balcao: ["Balcão", "🧾"], retirada: ["Retirada", "🛍️"], delivery: ["Entrega", "🛵"] };
export const SOURCE: Record<string, string> = { site: "Site", qr: "QR code", garcom: "Garçom", pdv: "PDV", ifood: "iFood", "99food": "99Food", keeta: "Keeta", rappi: "Rappi", outro: "Outro app" };
export const STATUS: Record<string, [string, string]> = {
  new: ["Novo", "bg-red-100 text-red-700"], preparing: ["Em preparo", "bg-amber-100 text-amber-700"], ready: ["Pronto", "bg-green-100 text-green-700"],
  out: ["Saiu para entrega", "bg-blue-100 text-blue-700"], done: ["Concluído", "bg-slate-100 text-slate-600"], canceled: ["Cancelado", "bg-slate-100 text-slate-500"],
};
export const where = (o: Pick<Order, "channel" | "food_tables" | "food_tabs" | "customer_name">) =>
  o.channel === "mesa" ? (o.food_tables ? `Mesa ${o.food_tables.name}` : `Comanda ${o.food_tabs?.name ?? `#${o.food_tabs?.number ?? ""}`}`) : o.customer_name || CHANNEL[o.channel][0];
export const itemTitle = (i: Pick<OrderItem, "name" | "size_name" | "flavors">) => `${[i.name, ...i.flavors.map((f) => f.name)].join(" / ")}${i.size_name ? ` · ${i.size_name}` : ""}`;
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
