/** Regras e textos do nicho Comércio (loja de qualquer ramo). Sem acesso ao banco: serve para tela e servidor. */
export const isShop = (niche: string | null | undefined) => niche === "comercio";
export type Opts = [string, string][];
export const labelOf = (l: Opts, k: string | null | undefined) => l.find(([x]) => x === k)?.[1] ?? k ?? "";

export type Job = "gerente" | "vendedor" | "caixa" | "estoque";
export const JOBS: [Job, string, string][] = [
  ["gerente", "Gerente", "Vê e faz tudo da loja e libera descontos"], ["vendedor", "Vendedor", "Vende, atende clientes e acompanha a própria comissão"],
  ["caixa", "Caixa", "Vende, recebe crediário e consulta as vendas"], ["estoque", "Estoquista", "Cuida de produtos, estoque e compras"],
];
export const jobLabel = (j: string) => JOBS.find(([k]) => k === j)?.[1] ?? j;
export const MODULES: [string, string, string][] = [
  ["vender", "Vender no PDV", "Frente de caixa, orçamento guardado e abertura do próprio caixa"], ["produtos", "Produtos", "Cadastrar produtos, categorias e preços, e ver o custo"],
  ["estoque", "Estoque", "Entradas, perdas, transferências e inventário"], ["clientes", "Clientes", "Cadastro, histórico e relacionamento"],
  ["compras", "Compras", "Fornecedores, cotações e pedidos de compra"], ["vendas", "Todas as vendas", "Ver as vendas e os caixas de todos e fazer devolução"],
  ["financeiro", "Financeiro", "Contas, fluxo de caixa, lucro e bancos"], ["crediario", "Crediário", "Parcelas, recebimentos, cobrança e acordos"],
  ["metas", "Metas e comissões", "Regras, bonificações, fechamento e ganhos de todos"], ["relatorios", "Relatórios", "Resultados da loja inteira"],
  ["fiscal", "Fiscal", "Notas e dados de impostos"], ["promocoes", "Promoções", "Ofertas, combos e cupons"],
];
export const JOB_MODULES: Record<Job, string[]> = { gerente: MODULES.map(([k]) => k), caixa: ["vender", "clientes", "vendas", "crediario"], estoque: ["produtos", "estoque", "compras"], vendedor: ["vender", "clientes"] };

export const UNITS: Opts = [["un", "Unidade"], ["kg", "Quilo"], ["g", "Grama"], ["l", "Litro"], ["ml", "Mililitro"], ["m", "Metro"], ["m2", "Metro quadrado"], ["m3", "Metro cúbico"], ["cx", "Caixa"], ["pc", "Pacote"], ["par", "Par"], ["kit", "Kit"]];
/** Unidades que só aceitam número inteiro. */
export const WHOLE = ["un", "cx", "pc", "par", "kit"];
export const TRACKS: Opts = [["nenhum", "Só a quantidade"], ["lote", "Lote e validade"], ["serie", "Número de série ou IMEI"]];
export const METHOD_KINDS: Opts = [["dinheiro", "Dinheiro"], ["pix", "Pix"], ["debito", "Cartão de débito"], ["credito", "Cartão de crédito"], ["transferencia", "Transferência"], ["boleto", "Boleto"], ["fiado", "Fiado (uma data)"], ["crediario", "Crediário (parcelas)"], ["vale", "Vale-presente ou troca"], ["outro", "Outra forma"]];
/** Formas em que o dinheiro entra na hora: servem para receber parcela. */
export const MONEY_KINDS = ["dinheiro", "pix", "debito", "credito", "transferencia", "outro"];
export const ACCOUNT_KINDS: Opts = [["caixa", "Dinheiro na loja"], ["banco", "Conta no banco"], ["carteira", "Carteira digital ou maquininha"]];
export const MOVE_KINDS: Opts = [["entrada", "Entrada"], ["saida", "Saída"], ["ajuste", "Acertar saldo"], ["perda", "Perda"], ["avaria", "Avaria"], ["vencido", "Vencido"], ["dev_fornecedor", "Devolver ao fornecedor"]];
export const ALL_MOVES: Opts = [...MOVE_KINDS, ["compra", "Compra"], ["venda", "Venda"], ["devolucao", "Devolução"], ["transf_saida", "Enviado para outra loja"], ["transf_entrada", "Recebido de outra loja"], ["inventario", "Inventário"]];
export const STOCK_FILTERS: Opts = [["estoque", "Todos"], ["zerado", "Sem estoque"], ["baixo", "Estoque baixo"], ["repor", "Comprar"], ["excesso", "Em excesso"], ["parado", "Parados há 60 dias"]];
export const SALE_STATUS: Record<string, [string, string]> = { pendente: ["Guardada", "bg-amber-100 text-amber-700"], concluida: ["Concluída", "bg-green-100 text-green-700"], cancelada: ["Cancelada", "bg-red-100 text-red-700"] };
export const RECV_KINDS: Opts = [["fiado", "Fiado"], ["crediario", "Crediário"], ["boleto", "Boleto"], ["acordo", "Acordo"], ["outro", "Outro"]];
export const PURCHASE_STATUS: Record<string, [string, string]> = { rascunho: ["Esperando aprovação", "bg-amber-100 text-amber-700"], aprovado: ["Aprovado", "bg-sky-100 text-sky-700"], parcial: ["Recebido em parte", "bg-violet-100 text-violet-700"], recebido: ["Recebido", "bg-green-100 text-green-700"], cancelado: ["Cancelado", "bg-red-100 text-red-700"] };
export const CLOSING_STATUS: Record<string, [string, string]> = { pendente: ["Esperando aprovação", "bg-amber-100 text-amber-700"], aprovada: ["Aprovada, a pagar", "bg-sky-100 text-sky-700"], paga: ["Paga", "bg-green-100 text-green-700"], cancelada: ["Cancelada", "bg-red-100 text-red-700"] };
export const INVOICE_KINDS: Opts = [["nfce", "NFC-e (consumidor)"], ["nfe", "NF-e"], ["devolucao", "NF-e de devolução"]];
export const INVOICE_STATUS: Record<string, [string, string]> = { a_emitir: ["A emitir", "bg-amber-100 text-amber-700"], emitida: ["Emitida", "bg-green-100 text-green-700"], cancelada: ["Cancelada", "bg-red-100 text-red-700"], inutilizada: ["Inutilizada", "bg-slate-100 text-slate-600"] };
export const CONTACT_KINDS: Opts = [["atendimento", "Atendimento"], ["contato", "Contato feito"], ["solicitacao", "Pedido do cliente"], ["reclamacao", "Reclamação"], ["lembrete", "Retorno"], ["cobranca", "Cobrança"]];
export const METRICS: Opts = [["faturamento", "Faturamento (R$)"], ["vendas", "Número de vendas"], ["itens", "Itens vendidos"], ["ticket", "Ticket médio (R$)"], ["lucro", "Lucro bruto (R$)"], ["clientes", "Clientes novos atendidos"]];
export const METRIC_MONEY = ["faturamento", "ticket", "lucro"];
export const RULE_KINDS: [string, string, string][] = [["percent", "Percentual", "Uma porcentagem do que foi vendido"], ["unidade", "Valor por unidade", "Um valor fixo por item vendido"], ["venda", "Valor por venda", "Um valor fixo por venda fechada"], ["faixas", "Por faixa", "O percentual muda conforme o total do mês"], ["meta", "Por meta batida", "Só ganha quando bate a meta de faturamento"]];
export const RULE_BASES: Opts = [["liquido", "Valor líquido (depois dos descontos)"], ["bruto", "Valor bruto (preço cheio)"], ["margem", "Margem (venda menos custo)"], ["recebido", "Só o que já foi recebido"]];
export const BONUS_CRITERIA: Opts = [["faturamento", "Vender a partir de um valor"], ["vendas", "Fazer um número de vendas"], ["itens", "Vender uma quantidade de itens"], ["ticket", "Atingir um ticket médio"], ["primeiro", "Ser o primeiro do ranking"], ["equipe", "A equipe bater o valor"], ["livre", "Prêmio para uma pessoa"]];
export const PROMO_KINDS: [string, string, string][] = [["percent", "Desconto em %", "Ex.: 20% em toda a categoria"], ["valor", "Desconto em R$", "Ex.: R$ 10 a menos por unidade"], ["preco", "Preço especial", "Ex.: tudo por R$ 49,90"], ["quantidade", "Por quantidade", "Ex.: 10% levando 5 ou mais"], ["leve_pague", "Leve e pague", "Ex.: leve 3 e pague 2"], ["combo", "Combo", "Ex.: camiseta e boné por R$ 99"]];
export const BILL_CATEGORIES = ["Aluguel", "Água", "Luz", "Internet e telefone", "Salários", "Impostos", "Contador", "Marketing", "Manutenção", "Frete", "Sistema", "Embalagens", "Mercadorias", "Outras"];
export const TAX_REGIMES: Opts = [["mei", "MEI"], ["simples", "Simples Nacional"], ["presumido", "Lucro Presumido"], ["real", "Lucro Real"]];
export const FIELD_KINDS: Opts = [["texto", "Texto"], ["numero", "Número"], ["data", "Data"], ["lista", "Lista de opções"], ["simnao", "Sim ou não"]];

export type Settings = {
  system_id: string; segment: string; setup_step: number; setup_done: boolean; trade_name: string | null; legal_name: string | null; cnpj: string | null; state_reg: string | null; phone: string | null; address: string | null; city: string | null; uf: string | null; zip: string | null; tax_regime: string | null;
  attrs: string[]; hidden_modules: string[]; require_register: boolean; allow_negative: boolean; max_discount_pct: number; late_fee_pct: number; interest_month_pct: number; default_limit_cents: number; points_per_real: number; point_cents: number; ranking_open: boolean; receipt_note: string | null; site_on: boolean;
};
export type Unit = { id: string; name: string; cnpj: string | null; phone: string | null; address: string | null; is_main: boolean; active: boolean };
export type Field = { id: string; label: string; kind: string; options: string[]; sort: number; active: boolean };
export type Category = { id: string; name: string; parent_id: string | null; active: boolean; sort: number };
export type Method = { id: string; name: string; kind: string; fee_pct: number; days: number; max_parts: number; account_id: string | null; active: boolean; sort: number };
export type Seller = { id: string; name: string; active: boolean; user_id: string | null; job: Job; unit_id: string | null; modules: string[] | null; blocked: boolean; phone: string | null; notes: string | null };
export type Row = { id: string; product_id: string; name: string; label: string; sku: string; barcode: string | null; photo_url: string | null; unit: string; category: string | null; brand: string | null; location: string | null; track: string; stock_on: boolean; active: boolean; price_cents: number; now_cents: number; cost_cents?: number; min_qty: number; max_qty: number | null; qty: number; sold_at: string | null };
export type Listing = { count: number; value: number | null; sale_value: number; rows: Row[] };
/** Produto na busca do PDV. */
export type Found = { id: string; product_id: string; name: string; label: string; sku: string; barcode: string | null; unit: string; photo: string | null; track: string; stock_on: boolean; price: number; now: number; qty: number; category: string | null; location: string | null };
export type Quote = { items: { v: string; name: string; unit: string; qty: number; price: number; gross: number; promo: number; promo_name: string | null; disc: number; net: number; total: number; track: string; serial: string | null; ok: boolean }[]; gross: number; promo: number; coupon: number; coupon_error: string | null; manual: number; manual_pct: number; points: number; points_value: number; surcharge: number; total: number; earn: number; limit_pct: number; customer: { id: string; name: string; points: number; blocked: boolean } | null };
export type Goal = { id: string; name: string; professional_id: string | null; unit_id: string | null; metric: string; product_id: string | null; category_id: string | null; target: number; starts_on: string; ends_on: string; bonus_cents: number; over_pct: number; now: number; who: string | null; unit: string | null; product: string | null; category: string | null };
export type Commission = { commission: number; bonus: number; rules: { name: string; how: string; base?: number; qty?: number; on?: string; value: number }[]; bonuses: { name: string; value: number }[] };
export type Rank = { id: string | null; pos: number; name: string | null; revenue?: number; items?: number; sales?: number; before?: number; goal_pct?: number | null; commission?: number | null };
export type Totals = { revenue: number; gross: number; cost: number; profit: number; net: number; items: number; returned: number; sales: number; discounts: number; expenses: number; fixed: number; fees: number; other: number; commissions: number; interest: number };
type Line = { id?: string; name: string; qty: number; total: number; profit: number; sales?: number };
export type Report = Totals & { days: { d: string; v: number; p: number }[]; months: { d: string; v: number; p: number }[]; products: Line[]; categories: Line[]; sellers: Line[]; units: Line[]; customers: { id: string; name: string; total: number; sales: number }[]; methods: { name: string; kind: string; qty: number; total: number; fee: number }[]; costs: { name: string; total: number; qty: number }[] };
export type Money = { accounts: { id: string; name: string; kind: string; unit_id: string | null; active: boolean; opening: number; balance: number; coming: number }[]; pay: number; pay_late: number; pay_30: number; get: number; get_late: number; get_30: number };
export type CustomerRow = { id: string; name: string; phone: string | null; whatsapp: string | null; doc: string | null; tag: string | null; birthday: string | null; points: number; blocked: boolean; active: boolean; total: number; n: number; last: string | null; open: number; late: number };
export type Receivable = { id: string; unit_id: string; customer_id: string | null; sale_id: string | null; kind: string; description: string; part: number; parts: number; due_on: string; amount_cents: number; paid_cents: number; status: string; charged_at: string | null; shop_customers?: { name: string; phone: string | null; whatsapp: string | null } | null };
export type Receipt = { system_id: string; number: number; at: string; status: string; unit: string; address: string | null; phone: string | null; cnpj: string | null; legal: string | null; seller: string | null; operator: string | null; customer: string | null; gross: number; promo: number; discount: number; surcharge: number; total: number; returned: number; earned: number; note: string | null; items: { name: string; qty: number; unit: string; price: number; gross: number; serial: string | null; warranty: string | null }[] | null; pays: { label: string; amount: number; parts: number }[] | null; due: { due: string; amount: number }[] | null };
export type CatalogProduct = { id: string; name: string; description: string | null; photo: string | null; cat: string | null; brand: string | null; unit: string; vars: { id: string; label: string; price: number; now: number; ok: boolean }[] };
export type Catalog = { categories: { id: string; name: string; parent: string | null }[]; products: CatalogProduct[] };
export type Alert = { k: string; t: string; h: string; hot?: boolean };

export const qtyText = (n: number | string, unit?: string) => `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}${unit && unit !== "un" ? ` ${unit}` : ""}`;
export const pctText = (n: number) => `${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const full = (p: { name: string; label: string }) => (p.label ? `${p.name} · ${p.label}` : p.name);
/** Margem sobre o preço de venda, em %. */
export const margin = (price: number, cost: number) => (price > 0 ? ((price - cost) / price) * 100 : 0);
export const goalText = (metric: string, v: number) => (METRIC_MONEY.includes(metric) ? (Number(v)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 }));
/** Multa e juros, igual ao banco: multa uma vez e juros por dia de atraso. */
export function late(cents: number, due: string, today: string, cfg: Pick<Settings, "late_fee_pct" | "interest_month_pct">) {
  const d = Math.round((Date.parse(today) - Date.parse(due)) / 86400000);
  return d > 0 ? Math.round((cents * Number(cfg.late_fee_pct)) / 100 + (cents * Number(cfg.interest_month_pct) * d) / 3000) : 0;
}
/** Categorias em ordem de árvore, com o caminho no nome. */
export function catTree(list: Category[]): [string, string][] {
  const out: [string, string][] = [], walk = (p: string | null, pre: string, depth: number) => { if (depth > 6) return; for (const c of list.filter((x) => x.parent_id === p)) { out.push([c.id, pre + c.name]); walk(c.id, `${pre}${c.name} › `, depth + 1); } };
  walk(null, "", 0); return out;
}
/** Etiqueta de balança: 2 + código de 5 números + valor de 6 (em centavos) + dígito. O código é o código interno do produto. */
export function scaleCode(code: string) { return /^2\d{12}$/.test(code) ? { sku: code.slice(1, 6), cents: Number(code.slice(6, 12)) } : null; }

/** Cada ramo começa com as variações, os campos e as categorias que costuma usar. Tudo pode ser mudado depois. */
export type Segment = { name: string; icon: string; attrs: string[]; fields: [string, string, string[]?][]; categories: string[]; unit?: string; track?: string };
export const SEGMENTS: Record<string, Segment> = {
  geral: { name: "Loja variada", icon: "🏬", attrs: ["Modelo", "Cor"], fields: [], categories: ["Novidades", "Mais vendidos", "Presentes", "Utilidades"] },
  roupas: { name: "Roupas e calçados", icon: "👗", attrs: ["Tamanho", "Cor"], fields: [["Gênero", "lista", ["Feminino", "Masculino", "Unissex", "Infantil"]], ["Material", "texto"], ["Coleção", "texto"]], categories: ["Camisetas", "Calças", "Vestidos", "Calçados", "Acessórios", "Infantil"] },
  eletrodomesticos: { name: "Eletrodomésticos", icon: "🧺", attrs: ["Voltagem", "Cor"], fields: [["Potência", "texto"], ["Consumo de energia", "lista", ["A", "B", "C", "D", "E"]], ["Medidas", "texto"]], categories: ["Cozinha", "Lavanderia", "Climatização", "Portáteis"], track: "serie" },
  eletronicos: { name: "Eletrônicos e celulares", icon: "📱", attrs: ["Cor", "Memória"], fields: [["Modelo", "texto"], ["Condição", "lista", ["Novo", "Seminovo", "Vitrine"]]], categories: ["Celulares", "Informática", "Áudio", "Acessórios", "Games"], track: "serie" },
  mercado: { name: "Mercado e mercearia", icon: "🛒", attrs: ["Peso ou volume"], fields: [["Precisa de refrigeração", "simnao"]], categories: ["Mercearia", "Bebidas", "Hortifrúti", "Açougue", "Frios e laticínios", "Padaria", "Limpeza", "Higiene"], track: "lote" },
  construcao: { name: "Material de construção", icon: "🧱", attrs: ["Medida", "Cor"], fields: [["Peso", "texto"], ["Rendimento", "texto"], ["Aplicação", "texto"]], categories: ["Básico", "Hidráulica", "Elétrica", "Ferramentas", "Pisos e revestimentos", "Tintas", "Ferragens"] },
  autopecas: { name: "Autopeças", icon: "🚗", attrs: ["Lado", "Posição"], fields: [["Aplicação (carro e ano)", "texto"], ["Código original", "texto"], ["Código do fabricante", "texto"]], categories: ["Motor", "Freios", "Suspensão", "Elétrica", "Filtros e óleos", "Acessórios"] },
  moveis: { name: "Móveis e decoração", icon: "🛋️", attrs: ["Cor", "Medida"], fields: [["Material", "texto"], ["Precisa de montagem", "simnao"], ["Prazo de entrega", "texto"]], categories: ["Sala", "Quarto", "Cozinha", "Escritório", "Decoração"] },
  cosmeticos: { name: "Cosméticos e perfumaria", icon: "💄", attrs: ["Tom", "Volume"], fields: [["Linha", "texto"], ["Tipo de pele ou cabelo", "texto"]], categories: ["Perfumes", "Maquiagem", "Cabelo", "Pele", "Kits"], track: "lote" },
  petshop: { name: "Produtos para pet", icon: "🐾", attrs: ["Sabor", "Peso"], fields: [["Espécie", "lista", ["Cachorro", "Gato", "Ave", "Outro"]], ["Porte", "lista", ["Pequeno", "Médio", "Grande", "Todos"]]], categories: ["Rações", "Petiscos", "Higiene", "Brinquedos", "Acessórios"], track: "lote" },
  papelaria: { name: "Papelaria e presentes", icon: "📚", attrs: ["Cor", "Modelo"], fields: [], categories: ["Escolar", "Escritório", "Artes", "Presentes", "Embalagens"] },
};
export const segmentOf = (k: string | null | undefined) => SEGMENTS[k ?? ""] ?? SEGMENTS.geral;

/** "1 venda", "3 vendas". */
export const count = (n: number | string, one: string, many: string) => `${qtyText(n)} ${Number(n) === 1 ? one : many}`;
