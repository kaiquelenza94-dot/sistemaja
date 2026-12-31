/**
 * Todas as IAs da plataforma. Preços em dólar, conferidos nas páginas dos fornecedores em 26/12/2026.
 * Texto: por milhão de tokens (entrada, saída). Imagem, vídeo e música: por pedido. Voz: por mil letras.
 * Este arquivo só roda no servidor: a tela recebe a lista pronta de `iasPublicas`, sem custo nem código do fornecedor.
 */
import "server-only";

export type Fornecedor = "openai" | "anthropic" | "google" | "xai" | "deepseek" | "fal";
export type Tipo = "texto" | "imagem" | "video" | "voz" | "musica";

type Base = { id: string; nome: string; familia: string };
export type IaTexto = Base & { tipo: "texto"; fornecedor: Exclude<Fornecedor, "fal">; modelo: string; entrada: number; saida: number; ilimitada?: boolean; semVisao?: boolean };
export type IaMidia = Base & { tipo: Exclude<Tipo, "texto">; fornecedor: "fal"; modelo: string; usd: number; pedido: (texto: string) => Record<string, unknown> };
export type Ia = IaTexto | IaMidia;

const texto = (familia: string, fornecedor: IaTexto["fornecedor"], modelo: string, nome: string, entrada: number, saida: number, ilimitada = false, semVisao = false): IaTexto =>
  ({ id: modelo, nome, familia, tipo: "texto", fornecedor, modelo, entrada, saida, ilimitada, semVisao });
const midia = (tipo: IaMidia["tipo"], modelo: string, nome: string, usd: number, extra: Record<string, unknown> = {}, campo = "prompt"): IaMidia =>
  ({ id: modelo, nome, familia: { imagem: "Imagens", video: "Vídeos", voz: "Voz", musica: "Música" }[tipo], tipo, fornecedor: "fal", modelo, usd, pedido: (t) => ({ [campo]: t, ...extra }) });

export const CATALOGO: Ia[] = [
  texto("GPT", "openai", "gpt-6-luna", "GPT-6 Luna", 0.1, 0.5, true),
  texto("GPT", "openai", "gpt-6.3-astra", "GPT-6.3 Astra", 8, 40),
  texto("GPT", "openai", "gpt-6.2-sol", "GPT-6.2 Sol", 2, 10),
  texto("GPT", "openai", "gpt-6.1-terra", "GPT-6.1 Terra", 1, 5),
  texto("GPT", "openai", "gpt-5.5", "GPT-5.5", 5, 30),
  texto("GPT", "openai", "gpt-5.4", "GPT-5.4", 2.5, 15),

  texto("Claude", "anthropic", "claude-haiku-5-5", "Claude Haiku 5.5", 0.1, 0.5, true),
  texto("Claude", "anthropic", "claude-fable-5-2", "Claude Fable 5.2", 8, 40),
  texto("Claude", "anthropic", "claude-opus-5-6", "Claude Opus 5.6", 4, 20),
  texto("Claude", "anthropic", "claude-sonnet-5-6", "Claude Sonnet 5.6", 2, 10),
  texto("Claude", "anthropic", "claude-opus-5-5", "Claude Opus 5.5", 4, 20),
  texto("Claude", "anthropic", "claude-sonnet-5-5", "Claude Sonnet 5.5", 2, 10),

  texto("Gemini", "google", "gemini-4-carbon", "Gemini 4 Carbon", 4, 20),
  texto("Gemini", "google", "gemini-4-neon", "Gemini 4 Neon", 3, 15),
  texto("Gemini", "google", "gemini-4-hydrogen", "Gemini 4 Hydrogen", 1.5, 7.5),
  // Em promoção (metade) até 31/12/2026: aqui já vai o preço cheio
  texto("Gemini", "google", "gemini-3.8-flash", "Gemini 3.8 Flash", 1.5, 7.5),
  texto("Gemini", "google", "gemini-3.5-flash-lite", "Gemini 3.5 Flash Lite", 0.3, 2.5),
  texto("Gemini", "google", "gemini-3.1-flash-lite", "Gemini 3.1 Flash Lite", 0.25, 1.5),

  texto("Grok", "xai", "grok-4.7", "Grok 4.7", 2, 6),

  // DeepSeek cobra o dobro no horário de pico: aqui vai sempre o preço de pico
  texto("DeepSeek", "deepseek", "deepseek-flash", "DeepSeek Flash", 0.3, 1.2, true),
  texto("DeepSeek", "deepseek", "deepseek-v4-pro", "DeepSeek V4 Pro", 1.32, 3.96, false, true),

  midia("imagem", "google/nano-banana-2.1", "Nano Banana 2.1", 0.05),
  midia("imagem", "fal-ai/nano-banana-2", "Nano Banana 2", 0.08),
  midia("imagem", "fal-ai/nano-banana-pro", "Nano Banana Pro", 0.15),
  // As duas da OpenAI cobram por token: valor estimado com folga para qualidade média
  midia("imagem", "openai/gpt-image-2", "GPT Image 2", 0.1, { quality: "medium" }),
  midia("imagem", "openai/gpt-image-2.5/flare/text-to-image", "GPT Image 2.5", 0.1, { quality: "medium" }),
  midia("imagem", "xai/grok-imagine-image/v2.0/text-to-image", "Grok Imagine 2.0", 0.06, { resolution: "1k", quality: "medium" }),
  midia("imagem", "bytedance/seedream/v5.5/text-to-image", "Seedream 5.5", 0.0525, { image_size: "auto_2K" }),
  midia("imagem", "fal-ai/bytedance/seedream/v5/lite/text-to-image", "Seedream 5 Lite", 0.035),
  midia("imagem", "fal-ai/flux-2-max", "FLUX.2 Max", 0.07, { image_size: "landscape_4_3" }),
  midia("imagem", "fal-ai/flux-2-pro", "FLUX.2 Pro", 0.03, { image_size: "landscape_4_3" }),
  midia("imagem", "fal-ai/flux/schnell", "FLUX.1 schnell", 0.003, { image_size: "landscape_4_3" }),
  midia("imagem", "fal-ai/recraft/v4/pro/text-to-image", "Recraft V4 Pro", 0.25),
  midia("imagem", "fal-ai/ideogram/v3", "Ideogram V3", 0.06, { rendering_speed: "BALANCED" }),
  midia("imagem", "krea/v2/large/text-to-image", "Krea 2", 0.06),
  midia("imagem", "fal-ai/qwen-image-2/pro/text-to-image", "Qwen Image 2 Pro", 0.075),
  midia("imagem", "fal-ai/z-image/turbo", "Z Image Turbo", 0.005),

  // Todos com 5 ou 6 segundos, para o preço ser sempre o mesmo
  midia("video", "kling/v4/text-to-video", "Kling 4", 0.785, { duration: 5, resolution: "720p" }),
  midia("video", "fal-ai/kling-video/v3/pro/text-to-video", "Kling 3 Pro", 0.84, { duration: "5", generate_audio: true }),
  midia("video", "fal-ai/kling-video/v2.5-turbo/pro/text-to-video", "Kling 2.5 Turbo Pro", 0.35, { duration: "5" }),
  // O MiniMax pode passar até 0,7 segundo do pedido
  midia("video", "minimax/h3-max/text-to-video", "MiniMax H3 Max", 0.456, { duration: 5, resolution: "768P" }),
  midia("video", "minimax/h3-max-turbo/text-to-video", "MiniMax H3 Max Turbo", 0.228, { duration: 5, resolution: "768P" }),
  midia("video", "xai/grok-imagine-video/text-to-video", "Grok Imagine Vídeo", 0.42, { duration: 6, resolution: "720p" }),
  midia("video", "bytedance/seedance-2.0/text-to-video", "Seedance 2", 1.517, { duration: "5", resolution: "720p" }),
  midia("video", "bytedance/seedance-2.5/text-to-video", "Seedance 2.5", 1.103, { duration: "5", resolution: "480p" }),

  midia("voz", "elevenlabs/tts/eleven-v4", "ElevenLabs V4", 0.08, {}, "text"),
  midia("voz", "elevenlabs/tts/eleven-v4-turbo", "ElevenLabs V4 Turbo", 0.04, {}, "text"),
  midia("voz", "fal-ai/elevenlabs/tts/turbo-v2.5", "ElevenLabs Turbo 2.5", 0.05, {}, "text"),
  midia("voz", "fal-ai/minimax/speech-2.8-hd", "MiniMax Speech 2.8 HD", 0.1),
  midia("voz", "fal-ai/minimax/speech-2.8-turbo", "MiniMax Speech 2.8 Turbo", 0.06),

  midia("musica", "fal-ai/elevenlabs/music", "ElevenLabs Música", 0.6, { music_length_ms: 60000 }),
];

const CHAVES: Record<Fornecedor, string> = {
  openai: "OPENAI_API_KEY", anthropic: "ANTHROPIC_API_KEY", google: "GEMINI_API_KEY", xai: "XAI_API_KEY", deepseek: "DEEPSEEK_API_KEY", fal: "FAL_KEY",
};
export const chave = (f: Fornecedor) => process.env[CHAVES[f]]?.trim() || "";

/** Só entram as IAs cujo fornecedor já tem chave. */
export const iasLigadas = () => CATALOGO.filter((m) => chave(m.fornecedor));
export const acharIa = (id: unknown) => iasLigadas().find((m) => m.id === id);

/* ---------- créditos: 1 crédito = R$ 0,01 de custo ---------- */
export const dolar = () => Number(process.env.DOLAR) || 5.6;
export const creditos = (usd: number) => Math.max(1, Math.ceil(usd * dolar() * 100 - 1e-9));

/** Milionésimos de real: a medida do custo e do saldo de quem revende. */
export const micros = (usd: number) => Math.ceil(usd * dolar() * 1e6 - 1e-6);

export const usdTexto = (m: IaTexto, entrada: number, saida: number) => (entrada * m.entrada + saida * m.saida) / 1e6;
export const usdMidia = (m: IaMidia, pedido: string) => (m.tipo === "voz" ? (m.usd * Math.max(pedido.length, 1)) / 1000 : m.usd);

/** Só para quem revende: quanto cada pedido comum tira do saldo, em centavos. */
export const precosDeUso = (margem: number) => Object.fromEntries(iasLigadas().map((m) => [m.id, (micros(m.tipo === "texto" ? usdTexto(m, 2000, 500) : m.usd) * (1 + margem / 100)) / 1e4]));

export type IaPublica = { id: string; nome: string; familia: string; tipo: Tipo; ilimitada: boolean; creditos: number; preco?: number; ve: boolean };
/** O que a tela pode saber. Créditos: texto = resposta comum (2.000 tokens lidos e 500 escritos); voz = mil letras.
 *  Com margem: o cliente paga o próprio uso, então nada é ilimitado e cada IA leva o preço em centavos. */
export function iasPublicas(off: string[] = [], margem?: number): IaPublica[] {
  const precos = margem === undefined ? null : precosDeUso(margem);
  return iasLigadas().filter((m) => !off.includes(m.id)).map((m) => ({
    id: m.id, nome: m.nome, familia: m.familia, tipo: m.tipo, ve: m.tipo === "texto" && !m.semVisao,
    ilimitada: !precos && m.tipo === "texto" && !!m.ilimitada, ...(precos && { preco: precos[m.id] }),
    creditos: creditos(m.tipo === "texto" ? usdTexto(m, 2000, 500) : m.usd),
  }));
}
