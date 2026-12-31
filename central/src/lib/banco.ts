import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Banco com a chave secreta: ignora as travas de linha. Só no servidor. */
export function banco() {
  const chave = process.env.SUPABASE_SECRET_KEY;
  if (!chave) throw new Error("SUPABASE_SECRET_KEY não configurada");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, chave, { db: { schema: "central" }, auth: { persistSession: false, autoRefreshToken: false } });
}
/** Devolve o dado ou para tudo: erro de banco nunca pode parecer "não encontrei". */
export async function pega<T>(consulta: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T> {
  const { data, error } = await consulta;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

export type Config = { nome: string; cor: string; logo: string; recebedor: string; tolerancia: number; lembrete: number; emails_asaas: boolean; taxa: number; antecipar: boolean; taxa_antecipacao: number; margem_antecipacao: number; suporte: string };
export type Sistema = { id: string; slug: string; nome: string; cor: string; logo: string; avisos_url: string; avisos_segredo: string; volta_url: string; ativo: boolean };
export type Plano = { id: string; sistema_id: string; codigo: string; nome: string; centavos: number; ativo: boolean; comissao: number | null; vagas: number; revendedor_id: string | null; cor: string; logo: string; volta_url: string };
export type Vaga = { sistema_id: string; nome: string; quantos: number; usados: number };
export type Revendedor = { id: string; codigo: string; nome: string; email: string; carteira: string; tipo: "percentual" | "fixo"; valor: number; taxa: number; ativo: boolean; criado_em: string; conta_chave: string; user_id: string | null; convite: string | null; convite_ate: string | null };
export type Assinatura = {
  id: string; sistema_id: string; plano_id: string; revendedor_id: string | null; ref: string | null; nome: string; email: string; centavos: number;
  comissao_tipo: "percentual" | "fixo" | null; comissao_valor: number | null; asaas_cliente: string | null; asaas_assinatura: string | null;
  cancelada: boolean; pago_ate: string | null; liberado: boolean; alerta: string; criado_em: string;
};
export type Pagamento = { id: string; assinatura_id: string; estado: "aberta" | "paga" | "perdida"; centavos: number; liquido: number; comissao: number; forma: string; vence: string; pago_em: string | null; antecipacao: string; url: string };

export const config = () => pega<Config>(banco().from("config").select("*").single());
