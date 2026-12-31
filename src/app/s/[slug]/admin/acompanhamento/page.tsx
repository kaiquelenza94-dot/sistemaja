import Link from "next/link";
import { CASES, lawAccess, lawSettings, loadCases } from "@/lib/advocacia-dados";
import { MOVE_SOURCE, caseLine, cnj, phaseLabel, type Move } from "@/lib/advocacia";
import { saveMove, syncAll, syncCase } from "@/lib/actions/advocacia";
import { datajudReady } from "@/lib/advocacia-cnj";
import { one } from "@/lib/estudio-admin";
import { addDays, br, diffDays } from "@/lib/estudio";
import { dayOf } from "@/lib/clinica-dados";
import { dateTime, todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Check, Pick, Tabs } from "@/components/imobiliaria/bits";
import { Act, Badge, Day, Text, casesList } from "@/components/advocacia/bits";

type M = Move & { law_cases: { code: string; title: string } | null };
/** Acompanhamento: novidades de todos os processos num lugar só e quem está parado. */
export default async function Acompanhamento({ params, searchParams }: PageProps<"/s/[slug]/admin/acompanhamento">) {
  const c = await lawAccess((await params).slug, CASES), { s, a, supabase } = c, sp = await searchParams, f = one(sp.f) || "novidades", today = todayBR(), back = `${a}/acompanhamento${f === "novidades" ? "" : `?f=${f}`}`;
  const [cases, { data }, st] = await Promise.all([loadCases(supabase, s.id, true), supabase.from("law_moves").select("*, law_cases(code, title)").eq("system_id", s.id).gte("moved_on", addDays(today, -60)).order("moved_on", { ascending: false }).order("id", { ascending: false }).limit(150), lawSettings(supabase, s.id)]);
  const moves = (data ?? []) as unknown as M[], waiting = moves.filter((m) => !m.client_visible), days = (x: (typeof cases)[number]) => diffDays(today, dayOf(x.last_move_at ?? x.created_at)), still = cases.filter((x) => x.status === "ativo" && days(x) >= 30).sort((x, y) => days(y) - days(x)), ready = datajudReady();
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Novidades em 7 dias", String(moves.filter((m) => m.moved_on >= addDays(today, -7)).length), "andamentos"], ["Cliente ainda não sabe", String(waiting.length), "andamentos só da equipe"], ["Sem novidade há 30 dias", String(still.length), "processos ativos"], ["Consulta do CNJ", ready ? "Ligada" : "Não ligada", st.sync_at ? `última busca ${dateTime(st.sync_at)}` : "lançamento na mão funciona"]]} />
      <div className="card flex flex-wrap items-center gap-3"><p className="min-w-60 flex-1 text-sm text-slate-500">{ready ? "O sistema consulta o DataJud, a base pública do CNJ, pelo número do processo. Ela pode atrasar alguns dias e não mostra segredo de justiça." : "Para buscar andamentos sozinho, falta ligar a chave pública do CNJ na plataforma. Enquanto isso, lance na mão abaixo."}{st.sync_note ? ` Último aviso: ${st.sync_note}` : ""}</p>{ready && <Act action={syncAll} v={{ system_id: s.id, back }} className="btn">Atualizar tudo</Act>}</div>
      <details className="card"><summary className="cursor-pointer font-bold">+ Lançar andamento</summary><form action={saveMove} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back }} /><Pick name="case_id" label="Processo" required list={casesList(cases)} className="sm:col-span-3" /><Day name="moved_on" label="Data" value={today} /><Text name="title" label="O que aconteceu" required className="sm:col-span-2" /><Field label="Texto simples para o cliente" className="sm:col-span-2"><input name="client_text" maxLength={600} className="input" /></Field><div className="sm:col-span-3"><Check name="client_visible" label="Mostrar na área do cliente e avisar" /></div><button className="btn">Lançar</button></form></details>
      <Tabs on={f} items={[["novidades", "Novidades", `${a}/acompanhamento`], ["avisar", `Contar ao cliente (${waiting.length})`, "?f=avisar"], ["parados", `Parados (${still.length})`, "?f=parados"]]} />
      {f === "parados" ? <div className="card divide-y divide-slate-100 p-0">{!still.length && <Empty>Nenhum processo parado.</Empty>}{still.map((x) => <div key={x.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className="min-w-52 flex-1"><Link href={`${a}/processos/${x.id}`} className="font-bold">{caseLine(x)}</Link><span className="block text-xs text-slate-500">{[cnj(x.number) || "sem número", phaseLabel(x.phase), x.professionals?.name].filter(Boolean).join(" · ")}</span></span><span className="badge bg-amber-100 text-amber-700">{days(x)} dias sem novidade</span>{ready && x.number && !x.secret && <Act action={syncCase} v={{ system_id: s.id, id: x.id, back }}>Consultar</Act>}</div>)}</div>
        : <div className="card divide-y divide-slate-100 p-0">{!(f === "avisar" ? waiting : moves).length && <Empty>Nada por aqui nos últimos 60 dias.</Empty>}{(f === "avisar" ? waiting : moves).map((m) => <div key={m.id} className="p-3 text-sm sm:px-5"><div className="flex flex-wrap items-center gap-3"><b>{br(m.moved_on)}</b><span className="min-w-52 flex-1"><b>{m.title}</b>{m.law_cases && <Link href={`${a}/processos/${m.case_id}?t=andamentos`} className="block text-xs brand-text">{caseLine(m.law_cases)}</Link>}</span><Badge t={MOVE_SOURCE[m.source]} />{m.client_visible && <span className="badge bg-green-100 text-green-700">Cliente vê</span>}</div>{m.detail && <p className="mt-1 line-clamp-3 text-slate-500">{m.detail}</p>}{!m.client_visible && <form action={saveMove} className="mt-2 flex flex-wrap gap-2"><Hidden v={{ system_id: s.id, id: m.id, client_visible: "1", back }} /><input name="client_text" maxLength={600} placeholder="Explique em palavras simples" aria-label="Texto para o cliente" className="input min-w-52 flex-1" /><button className="btn-outline">Contar ao cliente</button></form>}</div>)}</div>}
    </div>
  );
}
