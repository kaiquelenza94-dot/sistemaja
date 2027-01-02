import { notFound, redirect } from "next/navigation";
import { shopAccess, type Ctx } from "@/lib/comercio-dados";
import { SCREENS } from "@/lib/comercio-menu";
import Flash from "@/components/estudio/Flash";
import type { Sp } from "@/components/comercio/bits";
import { Categories, Labels, ProductImport, ProductNew, ProductPage, Products, Stock } from "@/components/comercio/Products";
import { CountPage, Counts, Moves } from "@/components/comercio/StockLog";
import { PdvPage, RegisterPage, Registers, SalePage, Sales } from "@/components/comercio/Sales";
import { CustomerPage, Customers, Receivables, Relations } from "@/components/comercio/Customers";
import { Bills, Finance, Flow } from "@/components/comercio/Finance";
import { PurchaseNew, PurchasePage, Purchases, QuotePage, Quotes, Suppliers } from "@/components/comercio/Buy";
import { Bonuses, Commissions, Goals, Performance, Ranking, SellersPage } from "@/components/comercio/Growth";
import { Reports } from "@/components/comercio/Reports";
import { Audit, Fiscal, Integrations, Promos, Staff, Units } from "@/components/comercio/Manage";
import { Alerts, Setup } from "@/components/comercio/Home";

type View = (x: { c: Ctx; sp: Sp; id: string }) => React.ReactNode | Promise<React.ReactNode>;
/** tela: [lista, ficha]. A ficha recebe o endereço do cadastro. */
const VIEWS: Record<string, [View, View?]> = {
  pdv: [PdvPage], vendas: [Sales, SalePage], caixas: [Registers, RegisterPage], clientes: [Customers, CustomerPage], relacionamento: [Relations],
  produtos: [Products, ProductPage], categorias: [Categories], estoque: [Stock], movimentacoes: [Moves], inventario: [Counts, CountPage], promocoes: [Promos],
  fornecedores: [Suppliers], cotacoes: [Quotes, QuotePage], compras: [Purchases, PurchasePage], financeiro: [Finance], pagar: [Bills], receber: [Receivables], fluxo: [Flow], crediario: [({ c, sp }) => Receivables({ c, sp, credit: true })], fiscal: [Fiscal],
  desempenho: [({ c, sp }) => Performance({ c, sp })], vendedores: [SellersPage, ({ c, sp, id }) => Performance({ c, sp, pro: id })], metas: [Goals], comissoes: [Commissions], bonificacoes: [Bonuses], ranking: [Ranking], funcionarios: [Staff], relatorios: [Reports], filiais: [Units], integracoes: [Integrations], historico: [Audit], inicio: [Setup], avisos: [Alerts],
};
const SUB: Record<string, View> = { "produtos/novo": ProductNew, "produtos/importar": ProductImport, "produtos/etiquetas": Labels, "compras/novo": PurchaseNew };

export default async function Loja({ params, searchParams }: PageProps<"/s/[slug]/admin/loja/[[...p]]">) {
  const { slug, p = [] } = await params, sp = await searchParams, key = p[0] ?? "", id = p[1] ?? "", v = VIEWS[key];
  if (p.length > 2) notFound();
  const c = await shopAccess(slug, SCREENS.find(([k]) => k === key)?.[4] ?? (key === "inicio" ? "dono" : ""));
  if (!key) redirect(c.a || "/");
  if (!v) notFound();
  const view = !id ? v[0] : SUB[`${key}/${id}`] ?? (/^[0-9a-f-]{36}$/.test(id) ? v[1] : undefined);
  if (!view) notFound();
  return <div className="space-y-4"><Flash sp={sp} />{await view({ c, sp, id })}</div>;
}
