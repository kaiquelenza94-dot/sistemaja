import Link from "next/link";
import { CASES, LAWYERS, lawAccess, loadCases, loadClientsLite } from "@/lib/advocacia-dados";
import { AREAS, FIELDS, PIECE_COLS, PIECE_STATUS, REVIEW_NOTE, TEMPLATE_KINDS, areaLabel, caseLine, templateKind, type Piece, type Template } from "@/lib/advocacia";
import { newPiece, saveTemplate } from "@/lib/actions/advocacia";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { dateTime } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import { Act, Badge, Choice, Text, casesList } from "@/components/advocacia/bits";

/** Modelos de petição e as peças criadas a partir deles. */
export default async function Modelos({ params, searchParams }: PageProps<"/s/[slug]/admin/modelos">) {
  const c = await lawAccess((await params).slug, CASES), { s, a, supabase } = c, sp = await searchParams, t = one(sp.t) || "pecas", back = `${a}/modelos?t=${t}`, edit = c.can(LAWYERS);
  const [{ data: tp }, { data: pc }, cases, clients] = await Promise.all([supabase.from("law_templates").select("*").eq("system_id", s.id).eq("active", true).order("kind").order("title"), supabase.from("law_pieces").select(PIECE_COLS).eq("system_id", s.id).order("updated_at", { ascending: false }).limit(200), loadCases(supabase, s.id, true), loadClientsLite(supabase, s.id)]);
  const models = (tp ?? []) as Template[], pieces = (pc ?? []) as unknown as Piece[], review = pieces.filter((p) => p.status === "revisao");
  const form = (m?: Template) => <form action={saveTemplate} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: m?.id, back: `${a}/modelos?t=modelos` }} /><Text name="title" label="Nome" required max={120} value={m?.title} className="sm:col-span-2" /><Choice name="kind" label="Tipo" list={TEMPLATE_KINDS} value={m?.kind ?? "peticao"} /><Choice name="area" label="Área" list={[["geral", "Todas as áreas"], ...AREAS]} value={m?.area ?? "geral"} /><Field label="Texto" className="sm:col-span-4"><textarea name="body" required rows={14} maxLength={60000} defaultValue={m?.body} className="input font-mono text-xs" /></Field><button className="btn">Salvar modelo</button></form>;
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Modelos", String(models.length), "prontos para usar"], ["Esperando revisão", String(review.length), "um advogado precisa aprovar"], ["Aprovadas", String(pieces.filter((p) => p.status === "aprovado").length), "peças liberadas"], ["Protocoladas", String(pieces.filter((p) => p.filed_on).length)]]} />
      <p className="card border-amber-300 text-sm">{REVIEW_NOTE}</p>
      <form action={newPiece} className="card grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back: `${a}/pecas/{id}` }} /><h3 className="font-bold sm:col-span-4">Criar peça</h3><Choice name="template_id" label="Modelo" list={models.filter((m) => m.kind !== "contrato").map((m) => [m.id, `${m.title} (${templateKind(m.kind)})`])} empty="Escolha" className="sm:col-span-2" /><Choice name="case_id" label="Processo" list={casesList(cases)} empty="Sem processo" /><Choice name="client_id" label="ou cliente" list={clients.map((x) => [x.id, x.name])} empty="O do processo" /><div className="sm:col-span-4"><button className="btn">Criar com os dados do caso</button></div></form>
      <Tabs on={t} items={[["pecas", "Peças", "?t=pecas"], ["revisao", `Para revisar (${review.length})`, "?t=revisao"], ["modelos", `Modelos (${models.length})`, "?t=modelos"]]} />
      {t === "modelos" ? <>{edit && <details className="card"><summary className="cursor-pointer font-bold">+ Novo modelo</summary><p className="my-3 text-sm text-slate-500">Campos que o sistema preenche: {FIELDS.map(([k, l]) => `{${k}} ${l.toLowerCase()}`).join(", ")}. O que estiver entre colchetes fica marcado para completar na mão.</p>{form()}</details>}{models.map((m) => <details key={m.id} className="card"><summary className="cursor-pointer"><b>{m.title}</b> <span className="text-sm text-slate-500">{templateKind(m.kind)} · {areaLabel(m.area)} · usado {m.uses} {m.uses === 1 ? "vez" : "vezes"}</span></summary><div className="mt-4">{edit ? <>{form(m)}<div className="mt-3"><Act action={saveTemplate} v={{ system_id: s.id, id: m.id, do: "apagar", back }} sure="Apagar esse modelo?" className="btn-danger">Apagar modelo</Act></div></> : <p className="whitespace-pre-line text-sm">{m.body}</p>}</div></details>)}</>
        : <div className="card divide-y divide-slate-100 p-0">{!(t === "revisao" ? review : pieces).length && <Empty>{t === "revisao" ? "Nada esperando revisão." : "Nenhuma peça ainda. Escolha um modelo acima."}</Empty>}{(t === "revisao" ? review : pieces).map((x) => <Link key={x.id} href={`${a}/pecas/${x.id}`} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><span className="min-w-52 flex-1"><b>{x.title}</b><span className="block text-xs text-slate-500">{[x.law_cases && caseLine(x.law_cases), x.professionals?.name, dateTime(x.updated_at), x.filed_on && `protocolada em ${br(x.filed_on)}`].filter(Boolean).join(" · ")}</span></span>{x.ai && <span className="badge bg-violet-100 text-violet-700">Com IA</span>}<Badge t={PIECE_STATUS[x.status]} /></Link>)}</div>}
    </div>
  );
}
