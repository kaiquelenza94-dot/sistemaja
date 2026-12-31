import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { acharIa, creditos, micros, usdMidia, usdTexto } from "@/lib/ia/catalogo";
import { estimar, MAX_SAIDA, responder, TOKENS_FOTO, type Fala } from "@/lib/ia/texto";
import { baixarFoto, FOTOS, guardarAnexo, lerAnexo, LETRAS, type Anexo } from "@/lib/anexo";
import { pedirMidia } from "@/lib/ia/midia";

export const maxDuration = 300;

const ERROS: Record<string, string> = {
  access: "Seu acesso não está liberado. Fale com quem vendeu a assinatura.",
  model: "Esta IA não está disponível. Escolha outra.",
  conversation: "Conversa não encontrada.",
  rate: "Muitos pedidos em pouco tempo. Espere um pouco e tente de novo.",
  credits: "Créditos insuficientes para esta IA. Use uma ilimitada ou espere a renovação.",
  balance: "As IAs desta plataforma estão em pausa no momento. Fale com quem vendeu a assinatura.",
  balance_client: "Seu saldo não cobre este pedido. Coloque saldo em Assinatura.",
  balance_mine: "Seu saldo não cobre este pedido. Coloque saldo em Saldo das IAs, no seu painel.",
};
const erro = (msg: string, status: number) => Response.json({ erro: msg }, { status });

export async function POST(req: Request) {
  const { user } = await getUser();
  if (!user) return erro("Entre na sua conta para continuar.", 401);
  const b = (await req.json().catch(() => null)) as { marca?: unknown; conversa?: unknown; ia?: unknown; texto?: unknown; anexo?: unknown } | null;
  const texto = typeof b?.texto === "string" ? b.texto.trim() : "";
  if (!b || !texto || typeof b.marca !== "string" || (b.conversa != null && typeof b.conversa !== "string")) return erro("Escreva sua mensagem.", 400);
  const m = acharIa(b.ia);
  if (!m) return erro(ERROS.model, 400);
  const limite = m.tipo === "texto" ? 20000 : m.tipo === "voz" ? 5000 : 3000;
  if (texto.length < 3 && m.tipo !== "texto") return erro("Descreva melhor o que você quer.", 400);
  if (texto.length > limite) return erro(`Texto muito longo. O máximo aqui é ${limite.toLocaleString("pt-BR")} letras.`, 400);

  if (b.anexo && m.tipo !== "texto") return erro("Para anexar um arquivo, escolha uma IA de conversa.", 400);
  const lido = b.anexo ? await lerAnexo(b.anexo) : null;
  if (typeof lido === "string") return erro(lido, 400);
  if (lido?.foto && m.tipo === "texto" && m.semVisao) return erro("Esta IA não vê fotos. Escolha outra para enviar a imagem.", 400);

  const db = createAdminClient();
  // Conversa que já tem anexos: eles vão de novo a cada pergunta, para a IA lembrar
  const { data: comAnexos } = b.conversa && m.tipo === "texto" ? await db.rpc("ai_files", { p_user: user.id, p_conversation: b.conversa }) : { data: false };
  const anexos = comAnexos ? LETRAS / 3 + FOTOS * TOKENS_FOTO : lido ? (lido.foto ? TOKENS_FOTO : estimar(lido.texto!)) : 0;

  // Reserva o pior caso: histórico de até 24.000 letras + anexos + a resposta mais longa possível
  const usd = m.tipo === "texto" ? usdTexto(m, estimar(texto) + HISTORICO / 3 + 200 + anexos, MAX_SAIDA) : usdMidia(m, texto);
  const ilimitada = m.tipo === "texto" && !!m.ilimitada;
  const { data: ini, error } = await db.rpc("ai_begin", {
    p_user: user.id, p_slug: b.marca, p_conversation: b.conversa ?? null, p_model: m.id, p_content: texto,
    p_reserve: ilimitada ? 0 : creditos(usd), p_cost_max: micros(usd), p_unlimited: ilimitada, p_history: 20,
  });
  if (error) { console.error("ai_begin", error.message); return erro("Não consegui enviar agora. Tente de novo.", 500); }
  if (ini.error) return erro(ERROS[ini.error] ?? "Não foi possível enviar.", ini.error.startsWith("balance") || ini.error === "credits" ? 402 : ini.error === "rate" ? 429 : 403);

  const falhar = async (e: unknown) => {
    console.error("ia", m.id, e instanceof Error ? e.message : e);
    const { data } = await db.rpc("ai_fail", { p_usage: ini.usage });
    return { t: "erro", erro: "Esta IA não respondeu agora. Nada foi cobrado. Tente de novo ou escolha outra.", creditos: data };
  };
  const inicio = { t: "inicio", conversa: ini.conversation, creditos: ini.credits };

  if (m.tipo !== "texto") {
    try {
      const { error: e } = await db.rpc("ai_job", { p_usage: ini.usage, p_job: await pedirMidia(m, texto, usd) });
      if (e) throw new Error(e.message);
      return linhas([inicio, { t: "pedido", id: ini.usage }]);
    } catch (e) { return linhas([inicio, await falhar(e)]); }
  }

  const cod = new TextEncoder();
  const corpo = new ReadableStream({
    async start(c) {
      // Se a pessoa fechar a tela, a resposta continua até o fim para ficar salva e com a conta certa
      const manda = (o: unknown) => { try { c.enqueue(cod.encode(JSON.stringify(o) + "\n")); } catch {} };
      manda(inicio);
      let resposta = "", uso = null;
      try {
        const anexo = lido && (await guardarAnexo(user.id, lido));
        if (anexo) {
          const { error: e } = await db.rpc("ai_attach", { p_usage: ini.usage, p_media: anexo });
          if (e) throw new Error(e.message);
        }
        const falas = await montar(juntar([...(ini.history as Passada[]), { role: "user", content: texto, anexo }]), !m.semVisao);
        const it = responder(m, SISTEMA, falas);
        for (;;) {
          const p = await it.next();
          if (p.done) { uso = p.value; break; }
          resposta += p.value;
          manda({ t: "texto", v: p.value });
        }
        if (!resposta.trim()) throw new Error("resposta vazia");
      } catch (e) {
        if (!resposta.trim()) { manda(await falhar(e)); try { c.close(); } catch {} return; }
        // Caiu no meio: guarda o que veio e cobra só por isso
        console.error("ia", m.id, "parou no meio", e instanceof Error ? e.message : e);
        uso = { entrada: estimar(texto), saida: estimar(resposta) };
      }
      const custo = usdTexto(m, uso.entrada, uso.saida);
      const { data, error: e } = await db.rpc("ai_finish", {
        p_usage: ini.usage, p_credits: ilimitada ? 0 : creditos(custo), p_cost_micros: micros(custo), p_content: resposta, p_media: null,
      });
      if (e) console.error("ai_finish", e.message);
      manda({ t: "fim", creditos: data ?? ini.credits });
      try { c.close(); } catch {}
    },
  });
  return new Response(corpo, { headers: CABECALHO });
}

const HISTORICO = 24000;
const CABECALHO = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" };
const SISTEMA = "Você conversa com clientes de uma plataforma brasileira de inteligência artificial. Responda em português do Brasil, a menos que a pessoa escreva em outro idioma ou peça outro. Seja claro e direto. Se perguntarem qual IA você é, diga a verdade.";
const linhas = (l: unknown[]) => new Response(l.map((x) => JSON.stringify(x) + "\n").join(""), { headers: CABECALHO });

/** As IAs exigem que as falas se alternem e comecem pela pessoa. Um pedido que falhou fica sem resposta: vale só o seguinte. */
function juntar(falas: Passada[]): Passada[] {
  let sobra = HISTORICO;
  const usar: Passada[] = [];
  for (const f of falas.slice(0, -1).reverse()) { if ((sobra -= f.content.length) < 0) break; usar.unshift(f); }
  usar.push(falas[falas.length - 1]);
  const r: Passada[] = [];
  for (const f of usar) {
    const u = r[r.length - 1];
    if (u?.role === f.role) { u.content = f.role === "user" ? f.content : `${u.content}\n\n${f.content}`; u.anexo = f.anexo ?? u.anexo; }
    else if (u || f.role === "user") r.push({ role: f.role, content: f.content, anexo: f.anexo });
  }
  return r;
}

type Passada = { role: "user" | "assistant"; content: string; anexo?: Anexo | null };

/** Põe os anexos dentro das falas, do mais novo para o mais velho, até o limite. */
async function montar(falas: Passada[], ve: boolean): Promise<Fala[]> {
  let letras = LETRAS, fotos = FOTOS;
  const r: Fala[] = [];
  for (const { role, content, anexo: a } of [...falas].reverse()) {
    const f: Fala = { role, content };
    if (a?.texto && a.texto.length <= letras) { letras -= a.texto.length; f.content = `${content}\n\nArquivo anexado pela pessoa, "${a.nome}":\n<arquivo>\n${a.texto}\n</arquivo>`; }
    else if (a?.arquivo && ve && fotos > 0) { const foto = await baixarFoto(a.arquivo); if (foto) { fotos--; f.fotos = [foto]; } }
    else if (a) f.content = `${content}\n\n[A pessoa anexou "${a.nome}", que não está disponível agora.]`;
    r.unshift(f);
  }
  return r;
}
