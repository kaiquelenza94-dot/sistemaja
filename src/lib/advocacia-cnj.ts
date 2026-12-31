import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { courtAlias, courtOf } from "@/lib/advocacia";
import { addDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";

/**
 * Consultas públicas do CNJ. As duas são de graça e podem mudar ou ficar fora do ar, por isso o lançamento manual sempre funciona.
 * DataJud (andamentos): precisa da chave pública que o CNJ divulga em datajud-wiki.cnj.jus.br/api-publica/acesso, guardada em DATAJUD_API_KEY.
 * Comunica (Diário de Justiça Eletrônico Nacional): sem chave. O serviço recusa acesso de fora do Brasil, por isso as rotas rodam em São Paulo.
 */
const DATAJUD = process.env.DATAJUD_BASE_URL || "https://api-publica.datajud.cnj.jus.br", DJEN = process.env.DJEN_BASE_URL || "https://comunicaapi.pje.jus.br";
export const datajudReady = () => !!process.env.DATAJUD_API_KEY;
export class CnjError extends Error {}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function call(url: string, init: RequestInit = {}) {
  let r: Response;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(45000), cache: "no-store" }); } catch { throw new CnjError("O serviço do CNJ não respondeu. Tente mais tarde ou lance na mão."); }
  if (r.status === 401 || r.status === 403) throw new CnjError("O CNJ recusou o acesso. Confira a chave pública ou tente mais tarde.");
  if (!r.ok) throw new CnjError(`O serviço do CNJ está instável agora (código ${r.status}). Tente mais tarde.`);
  try { return (await r.json()) as unknown; } catch { throw new CnjError("O CNJ respondeu num formato inesperado."); }
}
const day = (v: unknown) => { const s = String(v ?? ""); return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : /^\d{8}/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null; };
const text = (v: unknown) => String(v ?? "").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/[ \t]+/g, " ").trim();

type Hit = { _source?: { grau?: string; movimentos?: { codigo?: number; nome?: string; dataHora?: string; complementosTabelados?: { nome?: string; descricao?: string }[] }[] } };
/** Andamentos de um processo no DataJud. Costuma ter alguns dias de atraso em relação ao tribunal. */
export async function fetchMoves(number: string, court: string | null) {
  if (!process.env.DATAJUD_API_KEY) throw new CnjError("Falta ligar a consulta do CNJ (DATAJUD_API_KEY). Por enquanto, lance os andamentos na mão.");
  const alias = courtAlias(court) ?? courtAlias(courtOf(number));
  if (!alias) throw new CnjError("Esse tribunal não está na consulta do CNJ. Lance na mão.");
  const d = (await call(`${DATAJUD}/api_publica_${alias}/_search`, { method: "POST", headers: { "content-type": "application/json", authorization: `APIKey ${process.env.DATAJUD_API_KEY}` }, body: JSON.stringify({ size: 10, query: { match: { numeroProcesso: number } } }) })) as { hits?: { hits?: Hit[] } };
  return (d.hits?.hits ?? []).flatMap((h) => (h._source?.movimentos ?? []).flatMap((m) => {
    const date = day(m.dataHora);
    return date && m.nome ? [{ date, title: m.nome, detail: (m.complementosTabelados ?? []).map((c) => c.nome).filter(Boolean).join(", "), ext_id: `${h._source?.grau ?? ""}:${m.codigo ?? ""}:${m.dataHora}` }] : [];
  }));
}
type Row = Record<string, unknown>;
/** Publicações do diário nacional para uma OAB. Procura os últimos dias, de 50 em 50. */
export async function fetchPubs(oab: string, uf: string, days = 7) {
  const out: Row[] = [], num = oab.replace(/\D/g, "").replace(/^0+/, "");
  for (let page = 1; page <= 10; page++) {
    const q = new URLSearchParams({ numeroOab: num, ufOab: uf, dataDisponibilizacaoInicio: addDays(todayBR(), -days), dataDisponibilizacaoFim: todayBR(), pagina: String(page), itensPorPagina: "50" });
    const d = (await call(`${DJEN}/api/v1/comunicacao?${q}`)) as { items?: Row[] }, items = Array.isArray(d.items) ? d.items : [];
    out.push(...items);
    if (items.length < 50) break;
    await pause(500);
  }
  return out.flatMap((x) => {
    const body = text(x.texto), date = day(x.data_disponibilizacao ?? x.dataDisponibilizacao ?? x.datadisponibilizacao);
    return body && date ? [{ ext_id: `djen:${x.id ?? x.hash}`, available_on: date, court: x.siglaTribunal ?? "", organ: x.nomeOrgao ?? "", kind: x.tipoComunicacao ?? x.tipoDocumento ?? "", number: x.numero_processo ?? x.numeroProcesso ?? "", body, url: x.link ?? "", oab, oab_uf: uf }] : [];
  });
}
/** Busca tudo de um escritório: publicações por OAB e andamentos dos processos ativos. */
export async function syncOffice(db: SupabaseClient, systemId: string, opts: { days?: number; cases?: number; until?: number } = {}) {
  const until = opts.until ?? Date.now() + 100000, errors = new Set<string>();
  let pubs = 0, moves = 0;
  const { data: staff } = await db.from("law_staff").select("oab, oab_uf, professionals!inner(active)").eq("system_id", systemId).eq("capture_on", true).eq("professionals.active", true).not("oab", "is", null).not("oab_uf", "is", null);
  for (const p of staff ?? []) {
    if (Date.now() > until) break;
    try { const items = await fetchPubs(p.oab!, p.oab_uf!, opts.days); if (items.length) { const { data, error } = await db.rpc("law_pub_in", { p_system: systemId, p_items: items, p_source: "djen" }); if (error) errors.add("Falha ao guardar publicações."); else pubs += data as number; } } catch (e) { errors.add(e instanceof CnjError ? e.message : "Falha na busca de publicações."); break; }
    await pause(500);
  }
  if (datajudReady()) {
    const { data: cases } = await db.from("law_cases").select("id, number, court").eq("system_id", systemId).neq("status", "arquivado").eq("secret", false).not("number", "is", null).order("synced_at", { nullsFirst: true }).limit(opts.cases ?? 40);
    for (const c of cases ?? []) {
      if (Date.now() > until) break;
      try { const { data, error } = await db.rpc("law_moves_in", { p_case: c.id, p_items: await fetchMoves(c.number!, c.court) }); if (error) errors.add("Falha ao guardar andamentos."); else moves += data as number; } catch (e) { errors.add(e instanceof CnjError ? e.message : "Falha na consulta de andamentos."); break; }
      await pause(300);
    }
  }
  return { pubs, moves, errors: [...errors] };
}
