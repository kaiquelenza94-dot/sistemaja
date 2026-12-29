/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMeasures } from "@/lib/nutricao-dados";
import { deleteMeasures, deleteProgress, saveMeasures } from "@/lib/actions/nutricao-fase2";
import { MEASURES, POSES, waistRatio, type MeasureKey, type MeasureRow } from "@/lib/nutricao-rotina";
import { n1 } from "@/lib/nutricao";
import { br } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden } from "@/components/clinica/bits";
import { WeightChart } from "../bits";
import { open, type SP } from "./Levels";
import ProgressPhoto from "./ProgressPhoto";

const val = (r: MeasureRow | undefined, k: MeasureKey) => (r && r[k] !== null ? Number(r[k]) : null);
const unit = (k: MeasureKey) => MEASURES.find(([m]) => m === k)![2];
const first = (rows: MeasureRow[], k: MeasureKey) => rows.find((r) => r[k] !== null), last = (rows: MeasureRow[], k: MeasureKey) => [...rows].reverse().find((r) => r[k] !== null);
const signed = (v: number, u: string) => (Math.abs(v) < 0.05 ? "igual" : `${v > 0 ? "+" : "−"}${n1(Math.abs(v))} ${u}`);

/** Última medida de cada tipo, a diferença da primeira e o gráfico. Igual para o cliente e para a equipe. */
export function MeasuresView({ rows, height, pick, href }: { rows: MeasureRow[]; height: number | null; pick: MeasureKey; href: (k: MeasureKey) => string }) {
  const used = MEASURES.filter(([k]) => rows.some((r) => r[k] !== null)), shown = used.some(([k]) => k === pick) ? pick : used[0]?.[0];
  if (!shown) return <section className="card"><Empty>Nenhuma medida ainda.</Empty></section>;
  const ratio = waistRatio(val(last(rows, "waist"), "waist"), height), pts = rows.filter((r) => r[shown] !== null).map((r) => ({ day: r.day, kg: Number(r[shown]) }));
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{used.map(([k, l, u]) => { const a = first(rows, k)!, b = last(rows, k)!, d = val(b, k)! - val(a, k)!; return <Link key={k} href={href(k)} scroll={false} aria-current={k === shown || undefined} className={`card p-4 ${k === shown ? "brand-soft" : ""}`} data-measure={k}><p className="text-sm text-slate-500">{l}</p><p className="text-xl font-bold text-slate-900">{n1(val(b, k)!)} {u}</p><p className="text-xs text-slate-500">{a.day === b.day ? br(b.day) : `${signed(d, u)} desde ${br(a.day)}`}</p></Link>; })}</div>
      <section className="card"><h3 className="mb-3 font-bold text-slate-900">{MEASURES.find(([k]) => k === shown)![1]}</h3><WeightChart points={pts} unit={unit(shown)} what={MEASURES.find(([k]) => k === shown)![1]} /></section>
      {ratio !== null && <p className="card text-sm text-slate-600"><b className="text-slate-900">Cintura dividida pela altura: {ratio.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}.</b> {ratio < 0.5 ? "Abaixo de 0,5, que é a referência para adultos." : "A referência para adultos é ficar abaixo de 0,5. Vale conversar com um profissional de saúde."} Não é diagnóstico.</p>}
    </>
  );
}
function Compare({ rows, a, b, here }: { rows: MeasureRow[]; a: string; b: string; here: string }) {
  const A = rows.find((r) => r.day === a)!, B = rows.find((r) => r.day === b)!, sel = (n: string, v: string) => <select name={n} defaultValue={v} aria-label={n === "de" ? "Primeira data" : "Segunda data"} className="input w-auto flex-1">{rows.map((r) => <option key={r.day} value={r.day}>{br(r.day)}</option>)}</select>;
  return (
    <section className="card" id="comparar"><h3 className="font-bold text-slate-900">Comparar duas datas</h3>
      <form action={`${here}#comparar`} className="mt-3 flex flex-wrap items-center gap-2">{sel("de", a)}<span className="text-sm text-slate-500">e</span>{sel("ate", b)}<button className="btn-outline">Comparar</button></form>
      <table className="mt-3 w-full text-sm"><thead><tr className="text-left text-slate-500"><th className="py-2 font-medium">Medida</th><th className="py-2 text-right font-medium">{br(a)}</th><th className="py-2 text-right font-medium">{br(b)}</th><th className="py-2 text-right font-medium">Diferença</th></tr></thead><tbody>{MEASURES.filter(([k]) => A[k] !== null || B[k] !== null).map(([k, l, u]) => { const x = val(A, k), y = val(B, k); return <tr key={k} className="border-t border-slate-100"><td className="py-2 text-slate-900">{l}</td><td className="py-2 text-right">{x === null ? "-" : n1(x)}</td><td className="py-2 text-right">{y === null ? "-" : n1(y)}</td><td className="py-2 text-right font-semibold text-slate-900">{x === null || y === null ? "-" : signed(y - x, u)}</td></tr>; })}</tbody></table></section>
  );
}
type Photo = { id: string; day: string; pose: string; path: string; url?: string };
async function photos(supabase: SupabaseClient, sid: string, uid: string): Promise<Photo[]> {
  const { data } = await supabase.from("nutri_photos").select("id, day, pose, path").eq("system_id", sid).eq("client_id", uid).order("day", { ascending: false }).limit(60), list = (data ?? []) as Photo[];
  if (!list.length) return [];
  const { data: signed } = await supabase.storage.from("fotos-nutri").createSignedUrls(list.map((p) => p.path), 3600);
  return list.map((p, i) => ({ ...p, url: signed?.[i]?.signedUrl ?? undefined }));
}
const poseLabel = (p: string) => POSES.find(([k]) => k === p)?.[1] ?? p;
export async function BodyPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/medidas", "corpo", sp);
  if (o.view) return o.view;
  const { c, here, me } = o, today = todayBR(), [rows, pics] = await Promise.all([loadMeasures(c.supabase, c.s.id, c.userId), photos(c.supabase, c.s.id, c.userId)]), hid = { system_id: c.s.id, back: here };
  const day = (v: unknown, d: string) => (rows.some((r) => r.day === v) ? (v as string) : d), pair = POSES.map(([k]) => pics.filter((p) => p.pose === k)).filter((l) => l.length > 1).map((l) => [l[l.length - 1], l[0]] as const), now = rows.find((r) => r.day === today);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <form action={saveMeasures} className="card space-y-3" id="anotar"><Hidden v={hid} /><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-bold text-slate-900">Anotar medidas</h2><p className="text-sm text-slate-500">Preencha só o que mediu. Use a mesma fita e o mesmo horário.</p></div><Field label="Dia"><input type="date" name="day" required defaultValue={today} max={today} className="input" /></Field></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{MEASURES.map(([k, l, u]) => <Field key={k} label={`${l} (${u})`}><input name={k} inputMode="decimal" defaultValue={now && now[k] !== null ? String(Number(now[k])).replace(".", ",") : ""} className="input" /></Field>)}</div><button className="btn">Salvar medidas</button><p className="text-xs text-slate-500">O peso fica em <Link href={`${c.base}/historico#peso`} className="underline">Evolução e peso</Link>.</p></form>
      <MeasuresView rows={rows} height={me.height_cm ? Number(me.height_cm) : null} pick={(typeof sp.m === "string" ? sp.m : "waist") as MeasureKey} href={(k) => `${here}?m=${k}`} />
      {rows.length > 1 && <Compare rows={rows} a={day(sp.de, rows[0].day)} b={day(sp.ate, rows[rows.length - 1].day)} here={here} />}
      <section className="card space-y-4" id="fotos"><div><h3 className="font-bold text-slate-900">Fotos de evolução</h3><p className="text-sm text-slate-500">Só você vê. A equipe não tem acesso às fotos.</p></div>
        <ProgressPhoto systemId={c.s.id} userId={c.userId} today={today} />
        {pair.map(([a, b]) => <div key={a.pose}><p className="mb-2 text-sm font-semibold text-slate-900">{poseLabel(a.pose)}: antes e agora</p><div className="grid grid-cols-2 gap-3">{[a, b].map((p) => <figure key={p.id}><img src={p.url} alt={`${poseLabel(p.pose)} em ${br(p.day)}`} className="aspect-[3/4] w-full rounded-xl bg-slate-100 object-cover" /><figcaption className="mt-1 text-center text-xs text-slate-500">{br(p.day)}</figcaption></figure>)}</div></div>)}
        {pics.length > 0 && <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">{pics.map((p) => <li key={p.id} className="space-y-1 text-center"><img src={p.url} alt={`${poseLabel(p.pose)} em ${br(p.day)}`} loading="lazy" className="aspect-[3/4] w-full rounded-xl bg-slate-100 object-cover" /><p className="text-xs text-slate-500">{poseLabel(p.pose)}, {br(p.day)}</p><form action={deleteProgress}><Hidden v={{ id: p.id, back: `${here}#fotos` }} /><ConfirmButton message="Apagar esta foto?">Apagar</ConfirmButton></form></li>)}</ul>}
      </section>
      {rows.length > 0 && <details className="card text-sm"><summary className="cursor-pointer text-slate-500">Ver ou apagar anotações</summary><ul className="mt-2 divide-y divide-slate-100">{[...rows].reverse().map((r) => <li key={r.day} className="flex items-center justify-between gap-3 py-2"><span className="text-slate-600"><b className="text-slate-900">{br(r.day)}:</b> {MEASURES.filter(([k]) => r[k] !== null).map(([k, l, u]) => `${l.toLowerCase()} ${n1(Number(r[k]))} ${u}`).join(", ")}</span><form action={deleteMeasures}><Hidden v={{ ...hid, day: r.day }} /><ConfirmButton message="Apagar as medidas deste dia?">Apagar</ConfirmButton></form></li>)}</ul></details>}
    </div>
  );
}
