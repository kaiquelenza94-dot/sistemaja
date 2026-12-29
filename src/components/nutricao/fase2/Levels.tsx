import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentEater, loadAccess, nutriTeam } from "@/lib/nutricao-dados";
import { ALWAYS, FEATURES, levelLabel, LEVELS, type Access, type Feature } from "@/lib/nutricao-planos";
import { br, diffDays } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { grantLevel, saveLevels } from "@/lib/actions/nutricao-fase2";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import Consent from "../Consent";

export type SP = Record<string, string | string[] | undefined>;

/** Abre uma tela do cliente: pede o aceite, confere o plano e devolve o que a tela precisa. Com "view", é só mostrar. */
export async function open(slug: string, path: string, feat: Feature | null, sp: SP) {
  const c = await currentEater(slug, path), here = `${c.base}${path}`;
  if (!c.me) return { c, here, me: null, access: null, view: <Consent systemId={c.s.id} business={c.s.name} name={c.name} back={here} sp={sp} /> } as const;
  const access = await loadAccess(c.supabase, c.s.id);
  if (feat && !access?.can[feat]) return { c, here, me: c.me, access, view: <Locked base={c.base} feat={feat} access={access} /> } as const;
  return { c, here, me: c.me, access, view: null } as const;
}
export function Locked({ base, feat, access }: { base: string; feat: Feature; access: Access | null }) {
  const [, title, text] = FEATURES.find(([k]) => k === feat)!;
  return (
    <section className="card mx-auto max-w-xl space-y-3 text-center">
      <span className="badge brand-soft brand-text">Plano {levelLabel(access?.features[feat] ?? "pro")}</span>
      <h2 className="text-xl font-bold text-slate-900">{title}</h2><p className="text-sm text-slate-500">{text}</p>
      <Link href={`${base}/planos-app`} className="btn">Comparar os planos</Link>
      <p className="text-sm text-slate-500">O diário, as metas, a água e o peso continuam liberados.</p>
    </section>
  );
}
/** Aviso do teste grátis, só enquanto ele vale. */
export function TrialNote({ access, base }: { access: Access | null; base: string }) {
  if (!access?.on || !access.trial || access.level === "premium") return null;
  const left = diffDays(access.trial, todayBR());
  if (left < 0) return null;
  return <Link href={`${base}/planos-app`} className="card block text-sm text-slate-600"><b className="text-slate-900">Teste grátis do Premium: {left === 0 ? "último dia" : left === 1 ? "falta 1 dia" : `faltam ${left} dias`}.</b> Depois, você escolhe o plano ou continua no Gratuito. Ver planos →</Link>;
}

const has = (a: Access, f: Feature, l: string) => LEVELS.findIndex(([k]) => k === l) >= LEVELS.findIndex(([k]) => k === a.features[f]);
export function Compare({ access }: { access: Access }) {
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-slate-500"><th className="py-2 pr-2 font-medium">O que tem</th>{LEVELS.map(([k, l]) => <th key={k} className="px-1 py-2 text-center text-xs font-semibold text-slate-900 sm:text-sm">{l}</th>)}</tr></thead>
      <tbody>{[...ALWAYS.map((l) => [l, null] as const), ...FEATURES.map(([k, l]) => [l, k] as const)].map(([l, k]) => <tr key={l} className="border-t border-slate-100"><td className="py-2 pr-2 text-slate-900">{l}</td>{LEVELS.map(([lv, name]) => { const ok = !k || has(access, k, lv); return <td key={lv} className="px-1 py-2 text-center" aria-label={`${name}: ${ok ? "tem" : "não tem"}`}>{ok ? <b className="brand-text">✓</b> : <span className="text-slate-400">-</span>}</td>; })}</tr>)}</tbody>
    </table>
  );
}
export async function PlansPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/planos-app", null, sp);
  if (o.view) return o.view;
  const { c, access } = o, { data: plans } = await c.supabase.from("client_plans").select("id, name, price_cents, nutri_level").eq("system_id", c.s.id).eq("active", true).not("nutri_level", "is", null).order("price_cents");
  const today = todayBR(), trial = access?.on && access.trial && access.trial >= today ? access.trial : null;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Flash sp={sp} />
      {!access?.on ? <section className="card"><h2 className="text-xl font-bold text-slate-900">Tudo liberado</h2><p className="mt-1 text-sm text-slate-500">A {c.s.name} deixou todas as funções do app abertas para você.</p></section> : (
        <>
          <section className="card"><p className="text-sm text-slate-500">O seu plano</p><h2 className="text-2xl font-bold text-slate-900">{levelLabel(access.level)}{access.until && <span className="text-sm font-normal text-slate-500"> liberado até {br(access.until)}</span>}</h2>{trial && <p className="mt-1 text-sm text-slate-600">Você está no teste grátis, com tudo do Premium, até {br(trial)}.</p>}</section>
          <section className="card"><h3 className="mb-2 font-bold text-slate-900">Comparar os planos</h3><Compare access={access} /></section>
          <div className="grid gap-4 sm:grid-cols-2">{(plans ?? []).map((p) => <section key={p.id} className="card space-y-2"><span className="badge brand-soft brand-text">{levelLabel(p.nutri_level)}</span><h3 className="font-bold text-slate-900">{p.name}</h3><p className="text-2xl font-bold text-slate-900">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p><Link href={`${c.base}/meu-plano?plano=${p.id}`} className="btn w-full">Assinar {levelLabel(p.nutri_level)}</Link></section>)}</div>
        </>
      )}
      <p className="text-center text-sm"><Link href={`${c.base}/meu-plano`} className="underline">Ver a minha assinatura</Link></p>
    </div>
  );
}

/** Tela do dono: o que é grátis, o que é Pro e o que é Premium. */
export async function LevelsAdmin({ slug, sp }: { slug: string; sp: SP }) {
  const c = await nutriTeam(slug, "admin"), back = `${c.root}/planos-app`;
  const [{ data: st }, { data: plans }, access] = await Promise.all([c.supabase.from("nutri_settings").select("levels_on, trial_days").eq("system_id", c.s.id).maybeSingle(), c.supabase.from("client_plans").select("id, name, price_cents, nutri_level, active").eq("system_id", c.s.id).eq("kind", "plano").order("price_cents"), loadAccess(c.supabase, c.s.id)]);
  if (!access) return null;
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <section className="card"><h2 className="text-xl font-bold text-slate-900">Planos do app: Gratuito, Pro e Premium</h2><p className="mt-1 text-sm text-slate-500">{st?.levels_on ? "Ligado: cada cliente usa o que o plano dele inclui." : "Desligado: todo cliente usa tudo. Ligue quando quiser cobrar pelas funções extras."}</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm">{(plans ?? []).map((p) => <li key={p.id} className="flex justify-between gap-3 py-2"><span className="text-slate-900">{p.name}{!p.active && <span className="text-slate-500"> (pausado)</span>}</span><span className="text-slate-500">{brl(p.price_cents)} · <b className="text-slate-900">{p.nutri_level ? levelLabel(p.nutri_level) : "não libera funções"}</b></span></li>)}</ul>
        <Link href={`${c.root}/planos`} className="mt-2 inline-block text-sm underline">Mudar preço, nome ou nível dos planos</Link></section>
      <form action={saveLevels} className="card space-y-4"><Hidden v={{ system_id: c.s.id, back }} />
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Cobrar por plano"><select name="on" defaultValue={st?.levels_on ? "sim" : "nao"} className="input"><option value="nao">Não, tudo liberado</option><option value="sim">Sim, cada plano com as suas funções</option></select></Field><Field label="Dias de teste grátis do Premium"><input name="trial" type="number" min={0} max={60} defaultValue={st?.trial_days ?? 7} className="input" /></Field></div>
        <h3 className="font-bold text-slate-900">A partir de qual plano</h3>
        <ul className="divide-y divide-slate-100">{FEATURES.map(([k, l, d]) => <li key={k} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0 flex-1 basis-56"><b className="text-slate-900">{l}</b><span className="block text-xs text-slate-500">{d}</span></span><select name={`f_${k}`} aria-label={l} defaultValue={access.features[k]} className="input w-36">{LEVELS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></li>)}</ul>
        <p className="text-sm text-slate-500">Sempre no Gratuito: {ALWAYS.map((x) => x.toLowerCase()).join("; ")}.</p>
        <button className="btn">Salvar planos do app</button>
      </form>
      <p className="text-sm text-slate-500">Quem paga por fora: abra o cliente em Acompanhamento e use Liberar plano.</p>
    </div>
  );
}
/** Na ficha do cliente: libera Pro ou Premium à mão. */
export async function GrantCard({ supabase, sid, id, back }: { supabase: SupabaseClient; sid: string; id: string; back: string }) {
  const [{ data: st }, { data: g }] = await Promise.all([supabase.from("nutri_settings").select("levels_on").eq("system_id", sid).maybeSingle(), supabase.from("nutri_grants").select("level, until").eq("system_id", sid).eq("client_id", id).maybeSingle()]);
  if (!st?.levels_on) return null;
  return (
    <form action={grantLevel} className="card space-y-3"><Hidden v={{ system_id: sid, client_id: id, back }} /><div><h3 className="font-bold text-slate-900">Liberar plano</h3><p className="text-sm text-slate-500">Para quem pagou por fora ou ganhou de cortesia. A assinatura feita no app já libera sozinha.</p></div>
      <div className="flex flex-wrap items-end gap-3"><Field label="Plano"><select name="level" defaultValue={g?.level ?? ""} className="input"><option value="">Sem liberação</option><option value="pro">Pro</option><option value="premium">Premium</option></select></Field><Field label="Até (vazio = sem prazo)"><input type="date" name="until" min={todayBR()} defaultValue={g?.until ?? ""} className="input" /></Field><button className="btn">Salvar</button></div></form>
  );
}
