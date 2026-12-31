import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { chave, type IaTexto } from "./catalogo";

export type Foto = { mime: string; dados: string };
export type Fala = { role: "user" | "assistant"; content: string; fotos?: Foto[] };
export type Uso = { entrada: number; saida: number };
/** Máximo que cada resposta pode escrever, contando o raciocínio interno da IA. Também é a base da reserva de créditos. */
export const MAX_SAIDA = 8000;

/** Endereço do fornecedor. IA_TESTE_URL troca todos por um servidor de mentira, para testar sem gastar. */
export const endereco = (nome: string, oficial: string) => (process.env.IA_TESTE_URL ? `${process.env.IA_TESTE_URL}/${nome}` : oficial);

const COMPATIVEIS = {
  openai: { url: "https://api.openai.com/v1", limite: "max_completion_tokens", extra: { reasoning_effort: "low" } },
  google: { url: "https://generativelanguage.googleapis.com/v1beta/openai", limite: "max_tokens", extra: { reasoning_effort: "low" } },
  xai: { url: "https://api.x.ai/v1", limite: "max_completion_tokens", extra: {} },
  deepseek: { url: "https://api.deepseek.com", limite: "max_tokens", extra: {} },
} as const;

/** Vai entregando o texto aos poucos e, no fim, devolve quanto foi usado. */
export async function* responder(m: IaTexto, sistema: string, falas: Fala[]): AsyncGenerator<string, Uso> {
  return yield* m.fornecedor === "anthropic" ? claude(m, sistema, falas) : compativel(m, m.fornecedor, sistema, falas);
}

async function* claude(m: IaTexto, system: string, falas: Fala[]): AsyncGenerator<string, Uso> {
  const client = new Anthropic({ apiKey: chave("anthropic"), baseURL: endereco("anthropic", "https://api.anthropic.com") });
  const messages = falas.map(({ role, content, fotos }) => ({
    role, content: fotos?.length ? [...fotos.map((x) => ({ type: "image" as const, source: { type: "base64" as const, media_type: x.mime as "image/jpeg", data: x.dados } })), { type: "text" as const, text: content }] : content,
  }));
  const pedido = { model: m.modelo, max_tokens: MAX_SAIDA, system, messages, output_config: { effort: "low" as const } };
  // Se o modelo recusar por segurança, a própria Anthropic tenta outro modelo dela. O Haiku não tem essa opção.
  const stream = m.modelo.startsWith("claude-haiku")
    ? client.messages.stream(pedido)
    : client.beta.messages.stream({ ...pedido, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
  let escreveu = false;
  for await (const e of stream) {
    if (e.type === "content_block_delta" && e.delta.type === "text_delta") { escreveu = true; yield e.delta.text; }
  }
  const fim = await stream.finalMessage();
  if (fim.stop_reason === "refusal") yield `${escreveu ? "\n\n" : ""}Esta IA preferiu não responder a esse pedido. Tente escrever de outro jeito ou escolha outra IA.`;
  const u = fim.usage;
  return { entrada: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), saida: u.output_tokens };
}

type Pedaco = {
  choices?: { delta?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null;
  error?: { message?: string };
};

async function* compativel(m: IaTexto, f: keyof typeof COMPATIVEIS, sistema: string, falas: Fala[]): AsyncGenerator<string, Uso> {
  const c = COMPATIVEIS[f];
  const r = await fetch(`${endereco(f, c.url)}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${chave(f)}` },
    body: JSON.stringify({
      model: m.modelo, messages: [{ role: "system", content: sistema }, ...falas.map(({ role, content, fotos }) => ({
        role, content: fotos?.length ? [{ type: "text", text: content }, ...fotos.map((x) => ({ type: "image_url", image_url: { url: `data:${x.mime};base64,${x.dados}` } }))] : content,
      }))],
      stream: true, stream_options: { include_usage: true }, [c.limite]: MAX_SAIDA, ...c.extra,
    }),
    signal: AbortSignal.timeout(280_000),
  });
  if (!r.ok || !r.body) throw new Error(`${f} ${r.status}: ${(await r.text().catch(() => "")).slice(0, 300)}`);

  let uso: Uso | null = null, letras = 0, resto = "";
  const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    const linhas = (resto + value).split("\n");
    resto = linhas.pop() ?? "";
    for (const linha of linhas) {
      if (!linha.startsWith("data:")) continue;
      const dado = linha.slice(5).trim();
      if (!dado || dado === "[DONE]") continue;
      const p = JSON.parse(dado) as Pedaco;
      if (p.error) throw new Error(`${f}: ${p.error.message ?? "erro"}`);
      const t = p.choices?.[0]?.delta?.content;
      if (t) { letras += t.length; yield t; }
      if (p.usage) {
        const entrada = p.usage.prompt_tokens ?? 0;
        // Google e xAI contam o raciocínio só no total
        uso = { entrada, saida: Math.max(p.usage.completion_tokens ?? 0, (p.usage.total_tokens ?? 0) - entrada) };
      }
    }
  }
  return uso ?? { entrada: estimar(sistema + falas.map((x) => x.content).join("")) + falas.reduce((n, x) => n + (x.fotos?.length ?? 0), 0) * TOKENS_FOTO, saida: Math.ceil(letras / 3) };
}

/** Quanto uma foto costuma pesar na conta, com folga. */
export const TOKENS_FOTO = 3000;

/** Conta aproximada, com folga, de quantos tokens um texto tem. */
export const estimar = (t: string) => Math.ceil(t.length / 3) + 50;
