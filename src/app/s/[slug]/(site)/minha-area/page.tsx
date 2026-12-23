import LawArea from "@/components/advocacia/Area";
import { isLaw } from "@/lib/advocacia";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { CONTRACT_STATUS, PROPOSAL_STATUS, PROP_STATUS, isRealty, price, visitState } from "@/lib/imobiliaria";
import { br, firstName } from "@/lib/estudio";
import { brl, dateTime, todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";

type Area = {
  name: string; visits: { starts_at: string; status: string; token: string | null; code: string; title: string }[]; proposals: { created_at: string; status: string; amount_cents: number; counter_cents: number | null; code: string; title: string }[];
  contracts: { id: string; number: number; kind: string; status: string; start_on: string; end_on: string | null; amount_cents: number; sign_url: string | null; title: string; as_owner: boolean }[]; rents: { due_on: string; total_cents: number; paid_on: string | null; title: string }[];
  payouts: { due_on: string; paid_on: string | null; payout_on: string | null; payout_cents: number | null; fee_cents: number; title: string }[]; properties: { code: string; title: string; status: string; views: number; visits: number; published: boolean; photo: string | null }[]; docs: { id: string; title: string; path: string }[];
};
const row = "flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 text-sm";
/** Área do cliente: o mesmo lugar serve para quem compra, aluga ou é dono de imóvel. */
export default async function MinhaArea({ params, searchParams }: PageProps<"/s/[slug]/minha-area">) {
  const s = await getSystem((await params).slug), base = await tenantBase(s.slug);
  const law = isLaw(s.niche_slug);
  if (!isRealty(s.niche_slug) && !law) notFound();
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/minha-area`)}`);
  await supabase.rpc("join_system", { p_system: s.id });
  if (law) return <LawArea s={s} base={base} supabase={supabase} sp={await searchParams} />;
  const [{ data }, { data: news }] = await Promise.all([supabase.rpc("realty_my_area", { p_system: s.id }), supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(3)]), me = data as Area | null, today = todayBR(), sp = await searchParams;
  if (!me) return <div className="mx-auto max-w-md space-y-4"><Flash sp={sp} /><div className="card space-y-3 text-center"><h2 className="text-xl font-bold">Falta ligar a sua conta</h2><p className="text-sm text-slate-500">Peça o convite para a {s.name}. Ele liga esta conta às suas visitas, propostas e contratos.</p><div className="flex justify-center gap-2"><WhatsAppButton label="Pedir convite" href={waLink(s.whatsapp, `Olá! Criei a minha conta no site da ${s.name} e quero o convite da área do cliente.`)} /><Link href={`${base}/imoveis`} className="btn-outline">Ver imóveis</Link></div></div></div>;
  const { data: signed } = me.docs.length ? await supabase.storage.from("imoveis-docs").createSignedUrls(me.docs.map((d) => d.path), 600) : { data: [] }, url = new Map((signed ?? []).map((x) => [x.path ?? "", x.signedUrl]));
  const box = (t: string, on: boolean, body: React.ReactNode) => on && <section className="card"><h3 className="mb-1 text-lg font-bold">{t}</h3>{body}</section>, badge = ([l, tone]: [string, string]) => <span className={`badge ${tone}`}>{l}</span>, any = me.visits.length + me.proposals.length + me.contracts.length + me.properties.length + me.docs.length;
  return (
    <div className="space-y-5"><Flash sp={sp} /><section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold">Olá, {firstName(me.name)}! <span className="emo">🏠</span></h2><p className="mt-1 text-slate-600">{any ? "Aqui está tudo o que você tem com a gente." : "Suas visitas, propostas e contratos aparecem aqui."}</p><Link href={`${base}/imoveis`} className="btn mt-4">Ver imóveis</Link></section>
      {news?.map((n) => <div key={n.id} className="card py-3 text-sm"><b>{n.title}</b><p className="text-slate-500">{n.body}</p></div>)}
      {box("Meus imóveis", me.properties.length > 0, me.properties.map((p) => <div key={p.code} className={row}><span className="min-w-48 flex-1"><b>{p.code} · {p.title}</b><span className="block text-xs text-slate-500">{p.views} acessos no site · {p.visits} {p.visits === 1 ? "visita feita" : "visitas feitas"}</span></span>{badge(PROP_STATUS[p.status])}</div>))}
      {box("Repasses do aluguel", me.payouts.length > 0, me.payouts.slice(0, 12).map((r) => <div key={r.due_on + r.title} className={row}><span className="min-w-48 flex-1"><b>{r.title}</b><span className="block text-xs text-slate-500">Aluguel de {br(r.due_on)} · taxa {brl(r.fee_cents)}</span></span>{r.payout_on ? <><b>{brl(r.payout_cents ?? 0)}</b>{badge([`Pago em ${br(r.payout_on)}`, "bg-green-100 text-green-700"])}</> : badge(r.paid_on ? ["Recebido, repasse a caminho", "bg-blue-100 text-blue-700"] : r.due_on < today ? ["Inquilino em atraso", "bg-red-100 text-red-700"] : ["A vencer", "bg-slate-100 text-slate-600"])}</div>))}
      {box("Meu aluguel", me.rents.length > 0, [...me.rents].sort((x, y) => Number(!!x.paid_on) - Number(!!y.paid_on) || x.due_on.localeCompare(y.due_on)).slice(0, 12).map((r) => <div key={r.due_on + r.title} className={row}><span className="min-w-48 flex-1"><b>Vence em {br(r.due_on)}</b><span className="block text-xs text-slate-500">{r.title}</span></span><b>{brl(r.total_cents)}</b>{badge(r.paid_on ? ["Pago", "bg-green-100 text-green-700"] : r.due_on < today ? ["Atrasado", "bg-red-100 text-red-700"] : ["A vencer", "bg-slate-100 text-slate-600"])}</div>))}
      {box("Visitas", me.visits.length > 0, me.visits.slice(0, 10).map((v) => <div key={v.starts_at + v.code} className={row}><span className="min-w-48 flex-1"><b>{dateTime(v.starts_at)}</b><span className="block text-xs text-slate-500">{v.code} · {v.title}</span></span>{v.token && new Date(v.starts_at) > new Date() ? <Link href={`${base}/visita/${v.token}`} className="btn-outline px-3 py-1.5 text-xs">Confirmar ou remarcar</Link> : badge(visitState({ status: v.status, confirmed_at: null, reschedule_asked_at: null }))}</div>))}
      {box("Propostas", me.proposals.length > 0, me.proposals.map((p) => <div key={p.created_at} className={row}><span className="min-w-48 flex-1"><b>{p.code} · {p.title}</b><span className="block text-xs text-slate-500">Sua oferta {price(p.amount_cents)}{p.counter_cents ? ` · contraproposta ${price(p.counter_cents)}` : ""}</span></span>{badge(PROPOSAL_STATUS[p.status])}</div>))}
      {box("Contratos", me.contracts.length > 0, me.contracts.map((c) => <div key={c.id} className={row}><span className="min-w-48 flex-1"><b>Nº {c.number} · {c.kind === "venda" ? "Venda" : "Locação"}</b><span className="block text-xs text-slate-500">{c.title} · {price(c.amount_cents)}{c.kind === "locacao" ? "/mês" : ""}{c.end_on ? ` · até ${br(c.end_on)}` : ""}</span></span>{c.sign_url && <a href={c.sign_url} target="_blank" rel="noopener" className="btn px-3 py-1.5 text-xs">Assinar</a>}{badge(CONTRACT_STATUS[c.status])}</div>))}
      {box("Documentos", me.docs.length > 0, me.docs.map((d) => <div key={d.id} className={row}><span className="flex-1">{d.title}</span>{url.get(d.path) && <a href={url.get(d.path)!} target="_blank" rel="noopener" className="btn-outline px-3 py-1.5 text-xs">Abrir</a>}</div>))}
    </div>
  );
}
