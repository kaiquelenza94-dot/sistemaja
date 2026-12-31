import { CASES, OFFICE, caseTeam, lawAccess, lawSettings, loadCases, loadTeam } from "@/lib/advocacia-dados";
import { PUB_COLS, PUB_SOURCE, caseLine, cnj, guessDays, type Publication } from "@/lib/advocacia";
import { pastePub, pubStep, saveKeys, syncAll } from "@/lib/actions/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { rootUrl } from "@/lib/tenant";
import { dateTime, todayBR } from "@/lib/format";
import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import { Act, Choice, Day, People, Text, casesList } from "@/components/advocacia/bits";
import DeadlineForm from "@/components/advocacia/DeadlineForm";

/** Captura de publicações: diário nacional por OAB, serviço de recortes ou colada na mão. Cada uma vira prazo ou é descartada com motivo. */
export default async function Publicacoes({ params, searchParams }: PageProps<"/s/[slug]/admin/publicacoes">) {
  const c = await lawAccess((await params).slug, CASES), { s, a, supabase } = c, sp = await searchParams, f = ["tratada", "descartada"].includes(one(sp.f)) ? one(sp.f) : "nova", back = `${a}/publicacoes${f === "nova" ? "" : `?f=${f}`}`;
  const [fresh, { data: old }, cases, people, st, { data: key }] = await Promise.all([
    allRows<Publication>((x, y) => supabase.from("law_publications").select(PUB_COLS).eq("system_id", s.id).eq("status", "nova").order("available_on", { ascending: false }).order("id").range(x, y) as never), f === "nova" ? Promise.resolve({ data: [] }) : supabase.from("law_publications").select(PUB_COLS).eq("system_id", s.id).eq("status", f).order("handled_at", { ascending: false }).limit(100),
    loadCases(supabase, s.id, true), loadTeam(supabase, s.id), lawSettings(supabase, s.id), c.owner ? supabase.from("law_keys").select("pub_key, pub_at").eq("system_id", s.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const list = f === "nova" ? fresh.slice(0, 60) : ((old ?? []) as unknown as Publication[]), options = casesList(cases), oabs = people.filter((p) => p.active && p.capture_on && p.oab), url = rootUrl("/api/advocacia/publicacoes");
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Para tratar", String(fresh.length), "publicações novas"], ["Sem processo ligado", String(fresh.filter((p) => !p.case_id).length), "escolha o processo"], ["OABs acompanhadas", String(oabs.length), oabs.length ? oabs.map((p) => `${p.oab_uf} ${p.oab}`).join(", ") : "marque em Advogados e equipe"]]} />
      <div className="card flex flex-wrap items-center gap-3"><div className="min-w-60 flex-1"><h3 className="font-bold">Buscar no Diário de Justiça Eletrônico Nacional</h3><p className="text-sm text-slate-500">{st.sync_at ? `Última busca em ${dateTime(st.sync_at)}.` : "Nenhuma busca feita ainda."} {st.sync_note ?? "Procura as publicações dos últimos 7 dias para cada OAB marcada."}</p></div>{oabs.length > 0 && <Act action={syncAll} v={{ system_id: s.id, back }} className="btn">Buscar agora</Act>}</div>
      {c.can(OFFICE) && <details className="card"><summary className="cursor-pointer font-bold">+ Colar publicação</summary><form action={pastePub} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back }} /><Day name="available_on" label="Saiu no diário em" value={todayBR()} required /><Text name="court" label="Tribunal" max={40} placeholder="Ex.: TJSP" /><Text name="number" label="Processo" max={30} placeholder="Se vazio, procura no texto" /><Field label="Para quem"><People list={caseTeam(people)} value={c.me?.id} empty="Todos" /></Field><Field label="Texto (para colar várias, separe com uma linha ---)" className="sm:col-span-4"><textarea name="body" required rows={6} className="input" /></Field><div className="sm:col-span-4"><button className="btn">Guardar publicação</button></div></form></details>}
      <Tabs on={f} items={[["nova", `Para tratar (${fresh.length})`, `${a}/publicacoes`], ["tratada", "Tratadas", "?f=tratada"], ["descartada", "Descartadas", "?f=descartada"]]} />
      {!list.length && <div className="card"><Empty>{f === "nova" ? "Tudo tratado." : "Nada aqui ainda."}</Empty></div>}
      {list.map((p) => { const g = guessDays(p.body), v = { system_id: s.id, id: p.id, back }; return (
        <article key={p.id} className="card space-y-3 text-sm"><div className="flex flex-wrap items-center gap-2"><b>{br(p.available_on)}</b><span className="min-w-40 flex-1 text-slate-500">{[p.court, p.organ, p.kind, cnj(p.number)].filter(Boolean).join(" · ")}</span><span className="badge bg-slate-100 text-slate-600">{PUB_SOURCE[p.source]}</span>{p.law_cases ? <Link href={`${a}/processos/${p.case_id}`} className="badge bg-blue-100 text-blue-700">{caseLine(p.law_cases)}</Link> : <span className="badge bg-amber-100 text-amber-700">Sem processo</span>}</div>
          <details open={p.body.length < 700 && f === "nova"}><summary className="cursor-pointer text-xs font-semibold brand-text">Ler publicação</summary><p className="mt-2 max-h-80 overflow-y-auto whitespace-pre-line rounded-xl border border-slate-200 p-3 leading-relaxed">{p.body}</p></details>{p.url && <a href={p.url} target="_blank" rel="noopener" className="text-xs font-semibold brand-text">Abrir no site oficial</a>}
          {f !== "nova" ? <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500"><span className="flex-1">{p.handled_by}, {p.handled_at && dateTime(p.handled_at)}{p.note ? `: ${p.note}` : ""}</span><Act action={pubStep} v={{ ...v, step: "reabrir" }}>Voltar para a fila</Act></div> : <>
            {!p.case_id && <form action={pubStep} className="flex flex-wrap items-end gap-2"><Hidden v={{ ...v, step: "vincular" }} /><Choice name="case_id" label="De qual processo é?" list={options} empty="Escolha" className="min-w-60 flex-1" /><button className="btn-outline">Ligar ao processo</button></form>}
            <details><summary className="cursor-pointer font-semibold brand-text">Lançar prazo{g ? ` (o texto fala em ${g.days} dias)` : ""}</summary><div className="mt-3"><DeadlineForm systemId={s.id} back={back} people={caseTeam(people)} cases={options} caseId={p.case_id} me={p.professional_id} pub={{ id: p.id, on: p.available_on, ...(g ?? {}) }} /></div></details>
            <form action={pubStep} className="flex flex-wrap items-center gap-2"><Hidden v={v} /><input name="note" maxLength={300} placeholder="Nota ou motivo" aria-label="Nota ou motivo" className="input min-w-52 flex-1" /><button name="step" value="tratar" className="btn-outline">Já tratei</button><button name="step" value="descartar" className="btn-outline">Descartar</button></form></>}</article>); })}
      {fresh.length > 60 && f === "nova" && <p className="text-center text-sm text-slate-500">Mostrando 60 de {fresh.length}. As próximas aparecem conforme você trata.</p>}
      {key && <details className="card"><summary className="cursor-pointer font-bold">Receber de um serviço de recortes</summary><p className="mt-2 text-sm text-slate-500">Quem já assina um serviço de publicações pode mandar os recortes para este endereço, com a chave no cabeçalho x-chave. {key.pub_at ? `Último recebimento em ${dateTime(key.pub_at)}.` : "Nada recebido ainda."}</p><div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm"><span className="min-w-0 flex-1 truncate">{url}</span><CopyButton text={url} label="Copiar endereço" /><CopyButton text={key.pub_key} label="Copiar chave" /><Act action={saveKeys} v={{ system_id: s.id, key: "pub", back }} sure="Trocar a chave? O serviço de recortes para até receber a nova." className="btn-danger">Trocar chave</Act></div></details>}
      <p className="text-xs text-slate-500">A captura ajuda, mas não substitui a conferência no sistema do tribunal: intimações do portal e do domicílio eletrônico podem não sair no diário.</p>
    </div>
  );
}
