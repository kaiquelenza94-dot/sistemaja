import "server-only";
import { chave, type IaMidia } from "./catalogo";
import { endereco } from "./texto";

/** Vídeo leva minutos: o pedido entra na fila do fal.ai e a tela pergunta de tempos em tempos se ficou pronto. */
export type Trabalho = { status_url: string; response_url: string; pedido: string; usd: number; desde: number };
export type Arquivo = { tipo: IaMidia["tipo"]; urls: string[] };

const cabecalho = () => ({ authorization: `Key ${chave("fal")}`, "content-type": "application/json" });

export async function pedirMidia(m: IaMidia, pedido: string, usd: number): Promise<Trabalho> {
  const r = await fetch(`${endereco("fal", "https://queue.fal.run")}/${m.modelo}`, {
    method: "POST", headers: cabecalho(), body: JSON.stringify(m.pedido(pedido)), signal: AbortSignal.timeout(30_000),
  });
  if (!r.ok) throw new Error(`fal ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const d = (await r.json()) as { status_url: string; response_url: string };
  return { status_url: d.status_url, response_url: d.response_url, pedido, usd, desde: Date.now() };
}

/** null = ainda está fazendo. */
export async function verMidia(m: IaMidia, t: Trabalho): Promise<Arquivo | null | "falhou"> {
  const velho = Date.now() - t.desde > 60 * 60_000;
  const opt = () => ({ headers: cabecalho(), signal: AbortSignal.timeout(20_000), cache: "no-store" as const });
  const s = await fetch(t.status_url, opt());
  if (!s.ok) return velho || (s.status >= 400 && s.status < 500 && s.status !== 429) ? "falhou" : null;
  const st = (await s.json()) as { status: string; error?: unknown };
  if (st.status !== "COMPLETED") return velho ? "falhou" : null;
  if (st.error) return "falhou";
  const r = await fetch(t.response_url, opt());
  if (!r.ok) return velho || (r.status < 500 && r.status !== 429) ? "falhou" : null;
  const d = (await r.json()) as { images?: { url: string }[]; video?: { url: string }; audio?: { url: string } };
  const urls = [...(d.images ?? []), d.video, d.audio].flatMap((x) => (x?.url && /^https?:\/\//.test(x.url) ? [x.url] : []));
  return urls.length ? { tipo: m.tipo, urls } : "falhou";
}
