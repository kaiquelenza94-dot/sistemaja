// Copie este arquivo para o seu sistema. Só no servidor: a chave e o segredo nunca vão para o navegador.
// Variáveis na hospedagem do sistema: CENTRAL_URL, CENTRAL_CHAVE e CENTRAL_SEGREDO.
import { createHmac, timingSafeEqual } from "node:crypto";

async function chama<T>(caminho: string, metodo = "GET", corpo?: unknown): Promise<T> {
  const r = await fetch(`${process.env.CENTRAL_URL}/api/v1${caminho}`, { method: metodo, cache: "no-store", signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${process.env.CENTRAL_CHAVE}`, "content-type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { erro?: string }).erro ?? `A central respondeu ${r.status}`);
  return d as T;
}

/** Cria a assinatura e devolve o link da tela de pagamento. `ref` é o código do cliente no seu sistema; repetir devolve a mesma. */
export const criarAssinatura = (p: { ref: string; nome: string; email: string; documento: string; plano: string; revendedor?: string }) =>
  chama<{ assinatura: string; link: string }>("/assinaturas", "POST", p);
/** Cadastra quem revende. Repetir com a mesma carteira não muda o cadastro. `carteira` é o walletId da conta Asaas dele.
 *  `limite` é quantos sistemas o plano dele permite vender: chame de novo quando ele mudar de plano (0 = parou de pagar).
 *  `painel` é o link para ele criar a senha e ver as vendas: mostre só para ele. Depois que entrou, vira o link de entrar. */
export const cadastrarRevendedor = (p: { codigo: string; nome: string; email?: string; carteira: string; limite?: number }) => chama<{ codigo: string; taxa: number; painel: string }>("/revendedores", "POST", p);
/** Sistema que o revendedor criou e vende pelo preço dele (`preco` em centavos). Repetir o mesmo `codigo` atualiza. */
export const salvarSistemaDoRevendedor = (p: { revendedor: string; codigo: string; nome: string; preco: number; ativo?: boolean }) => chama<{ plano: string; link: string }>("/planos", "POST", p);
/** Para as cobranças. O período já pago continua valendo. */
export const cancelarAssinatura = (ref: string) => chama<{ cancelada: true; pago_ate: string | null }>(`/assinaturas?ref=${encodeURIComponent(ref)}`, "DELETE");
/** Situação na hora. Quem comprou pelo link de venda não tem `ref`: consulte pelo e-mail. */
export const acesso = (quem: { ref: string } | { email: string }) =>
  chama<{ liberado: boolean; pago_ate: string | null; cancelada: boolean; link: string | null }>(`/acesso?${new URLSearchParams(quem as Record<string, string>)}`);

export type AvisoDaCentral = {
  id: string; evento: "acesso.liberado" | "acesso.bloqueado" | "cobranca.lembrete"; quando: string; assinatura: string;
  ref: string | null; nome: string; email: string; plano: string; revendedor: string | null; pago_ate: string | null; link: string; vence?: string; centavos?: number;
};
/** Confere se o aviso veio mesmo da central (até 5 minutos atrás) e devolve o conteúdo; null = recuse com 401. */
export async function lerAviso(req: Request): Promise<AvisoDaCentral | null> {
  const corpo = await req.text(), m = req.headers.get("x-central-assinatura")?.match(/^t=(\d+),v1=([0-9a-f]{64})$/), segredo = process.env.CENTRAL_SEGREDO;
  if (!m || !segredo || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return null;
  const certo = createHmac("sha256", segredo).update(`${m[1]}.${corpo}`).digest();
  return timingSafeEqual(certo, Buffer.from(m[2], "hex")) ? (JSON.parse(corpo) as AvisoDaCentral) : null;
}

/* Exemplo do endereço que recebe os avisos (Next.js, src/app/api/central/route.ts):

export async function POST(req: Request) {
  const a = await lerAviso(req);
  if (!a) return new Response(null, { status: 401 });
  if (a.evento === "acesso.liberado") await liberar(a.ref ?? a.email);
  if (a.evento === "acesso.bloqueado") await bloquear(a.ref ?? a.email);
  if (a.evento === "cobranca.lembrete") await lembrar(a.email, a.link);
  return Response.json({ ok: true }); // qualquer outra resposta faz a central tentar de novo
}
*/
