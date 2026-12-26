import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CATALOGO, creditos } from "@/lib/ia/catalogo";
import { verMidia, type Trabalho } from "@/lib/ia/midia";

const NOMES = { imagem: "Imagem", video: "Vídeo", voz: "Áudio", musica: "Música" };

/** A tela pergunta aqui se a imagem, o vídeo ou o áudio ficou pronto. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user } = await getUser();
  const { id } = await params;
  if (!user) return Response.json({ erro: "Entre na sua conta para continuar." }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ erro: "Pedido não encontrado." }, { status: 404 });
  const db = createAdminClient();
  const ler = async () => (await db.rpc("ai_get_job", { p_user: user.id, p_usage: id })).data as
    { model: string; status: string; job: Trabalho | null; credits: number; message: unknown } | null;
  const g = await ler();
  const m = CATALOGO.find((x) => x.id === g?.model);
  if (!g?.job || !m || m.tipo === "texto") return Response.json({ erro: "Pedido não encontrado." }, { status: 404 });

  if (g.status === "reserved") {
    const r = await verMidia(m, g.job).catch((e) => { console.error("fal", e instanceof Error ? e.message : e); return null; });
    if (!r) return Response.json({ estado: "fazendo" });
    if (r === "falhou") await db.rpc("ai_fail", { p_usage: id });
    else await db.rpc("ai_finish", {
      p_usage: id, p_credits: creditos(g.job.usd), p_cost_micros: Math.round(g.job.usd * 1e6),
      p_content: `${NOMES[m.tipo]}: ${g.job.pedido.slice(0, 200)}`, p_media: r,
    });
  }
  const f = await ler();
  if (f?.status === "done") return Response.json({ estado: "pronto", creditos: f.credits, mensagem: f.message });
  if (f?.status === "failed") return Response.json({ estado: "falhou", creditos: f.credits });
  return Response.json({ estado: "fazendo" });
}
