import Link from "next/link";
import { lawAccess } from "@/lib/advocacia-dados";
import { one } from "@/lib/estudio-admin";
import { dateTime } from "@/lib/format";
import { Empty } from "@/components/clinica/bits";
import type { Sp } from "@/components/advocacia/bits";

const KIND: [string, string][] = [["processo", "Processos"], ["cliente", "Clientes"], ["documento", "Documentos"], ["peca", "Peças"], ["ia", "Uso de IA"], ["sigilo", "Segredo de justiça"], ["equipe", "Equipe e funções"]];
/** Registro de quem abriu o quê. Só o dono vê e ninguém apaga. */
export default async function Accesses({ slug, sp }: { slug: string; sp: Sp }) {
  const { s, supabase } = await lawAccess(slug, []), pg = Math.max(1, Number(one(sp.p)) || 1), kind = KIND.some(([k]) => k === one(sp.tipo)) ? one(sp.tipo) : "", who = one(sp.quem).trim();
  let q = supabase.from("law_access_log").select("id, who, kind, label, action, reason, created_at").eq("system_id", s.id);
  if (kind) q = q.eq("kind", kind);
  if (who) q = q.ilike("who", `%${who.replace(/[%_\\]/g, "")}%`);
  const { data } = await q.order("id", { ascending: false }).range((pg - 1) * 100, pg * 100), list = (data ?? []).slice(0, 100), to = (n: number) => `?${new URLSearchParams({ p: String(n), tipo: kind, quem: who })}`;
  return (
    <div className="space-y-4"><div className="card text-sm text-slate-500"><p className="font-bold text-slate-900">Quem abriu cada informação</p><p className="mt-1">Abrir processo, ficha, documento ou peça fica anotado aqui, assim como o uso da IA e a entrada em processo sigiloso com o motivo. Ninguém edita nem apaga. Ajuda o escritório a cumprir o sigilo profissional e a LGPD.</p></div>
      <form className="flex flex-wrap gap-2"><select name="tipo" defaultValue={kind} aria-label="Tipo" className="input w-auto"><option value="">Tudo</option>{KIND.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><input name="quem" defaultValue={who} placeholder="Nome da pessoa" aria-label="Nome da pessoa" className="input w-56" /><button className="btn-outline">Filtrar</button></form>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum acesso registrado.</Empty>}{list.map((r) => <div key={r.id} className="flex flex-wrap items-center gap-x-3 p-3 text-sm sm:px-5"><span className="w-40 text-slate-500">{dateTime(r.created_at)}</span><b>{r.who}</b><span className="min-w-40 flex-1 text-slate-600">{r.action}{r.reason && <span className="block text-xs text-slate-500">Motivo: {r.reason}</span>}</span><span className="brand-text">{r.label}</span></div>)}</div>
      <div className="flex justify-center gap-2">{pg > 1 && <Link href={to(pg - 1)} className="btn-outline">← Mais novos</Link>}{(data ?? []).length > 100 && <Link href={to(pg + 1)} className="btn-outline">Mais antigos →</Link>}</div>
    </div>
  );
}
