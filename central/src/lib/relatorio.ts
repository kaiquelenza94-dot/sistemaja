import "server-only";
import { banco, pega, type Pagamento } from "@/lib/banco";
import { ehUuid, hojeSP } from "@/lib/formato";

type Soma = { vendas: number; vendido: number; tarifa: number; parte: number; fica: number };
type Linha = { vendas: number; vendido: number; fica: number };
export type Relatorio = {
  margem: number; minhas: Soma; parceiro: Soma; revenda: Soma; dias: number[]; dias_parte: number[]; meses: (Linha & { mes: string; parte: number })[]; sistemas: (Linha & { id: string; nome: string })[];
  produtos: (Linha & { id: string; nome: string; sistema: string; revendedor: string | null; parte: number })[]; revendedores: (Linha & { id: string; nome: string; parte: number })[];
  formas: { forma: string; vendas: number; vendido: number; tarifa: number }[]; reembolsos: number; contestacoes: number; geradas: { todas: number; pagas: number }; novos: number; cancelados: number; em_dia: number; atrasadas: number; mensal: number; a_receber: number; atrasado: number;
};
/** Soma dos três tipos de venda: do dono, de parceiros (planos do dono) e de revendedores (sistemas deles). */
export const soma = (r: Relatorio, k: keyof Soma) => r.minhas[k] + r.parceiro[k] + r.revenda[k];
export type Venda = Pagamento & { assinaturas: { nome: string; email: string; sistemas: { nome: string }; planos: { nome: string; revendedor_id: string | null }; revendedores: { nome: string } | null } };
export type Filtro = { de: string; ate: string; tipo: "" | "minhas" | "parceiro" | "revenda"; sistema: string; revendedor: string; produto: string };

type Busca = Record<string, string | string[] | undefined>;
const dia = (v: unknown) => (typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : "");
const codigo = (v: unknown) => (typeof v === "string" && ehUuid(v) ? v : "");
/** Lê o filtro do endereço. Sem datas: do dia 1 até hoje. No máximo dois anos. */
export function filtroDe(q: Busca): Filtro {
  const hoje = hojeSP();
  let de = dia(q.de) || `${hoje.slice(0, 7)}-01`, ate = dia(q.ate) || hoje;
  if (de > ate) [de, ate] = [ate, de];
  const limite = new Date(Date.parse(ate) - 731 * 864e5).toISOString().slice(0, 10);
  return { de: de < limite ? limite : de, ate, tipo: q.tipo === "minhas" || q.tipo === "parceiro" || q.tipo === "revenda" ? q.tipo : "", sistema: codigo(q.sistema), revendedor: codigo(q.revendedor), produto: codigo(q.produto) };
}
export const relatorio = (f: Filtro) => pega<Relatorio>(banco().rpc("relatorio", { p_de: f.de, p_ate: f.ate, p_tipo: f.tipo || null, p_sistema: f.sistema || null, p_revendedor: f.revendedor || null, p_produto: f.produto || null }));
/** Os pagamentos do período, do mais novo para o mais antigo. */
export function vendasDe(f: Filtro, inicio = 0, quantos = 100) {
  let c = banco().from("pagamentos").select("*, assinaturas!inner(nome, email, sistema_id, revendedor_id, plano_id, sistemas(nome), planos!inner(nome, revendedor_id), revendedores(nome))").eq("estado", "paga").gte("pago_em", f.de).lte("pago_em", f.ate);
  if (f.sistema) c = c.eq("assinaturas.sistema_id", f.sistema);
  if (f.revendedor) c = c.eq("assinaturas.revendedor_id", f.revendedor);
  if (f.produto) c = c.eq("assinaturas.plano_id", f.produto);
  if (f.tipo === "minhas") c = c.is("assinaturas.revendedor_id", null);
  if (f.tipo === "parceiro") c = c.not("assinaturas.revendedor_id", "is", null).is("assinaturas.planos.revendedor_id", null);
  if (f.tipo === "revenda") c = c.not("assinaturas.planos.revendedor_id", "is", null);
  return pega<Venda[]>(c.order("pago_em", { ascending: false }).order("id").range(inicio, inicio + quantos - 1));
}
