/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getSystem, systemUrl, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { realtySite } from "@/lib/imobiliaria-dados";
import { PROP_STATUS, isRealty, kindLabel, place, price, priceLine, specs, type PublicProperty } from "@/lib/imobiliaria";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import CopyButton from "@/components/CopyButton";
import WhatsAppButton from "@/components/WhatsAppButton";
import ContactForm from "@/components/imobiliaria/ContactForm";
import PropertyCard from "@/components/imobiliaria/PropertyCard";
import Simulator from "@/components/imobiliaria/Simulator";

const load = cache(async (id: string, code: string) => (await (await createClient()).rpc("realty_property", { p_system: id, p_code: code })).data as PublicProperty | null);
export async function generateMetadata({ params }: PageProps<"/s/[slug]/imoveis/[codigo]">): Promise<Metadata> {
  const { slug, codigo } = await params, s = await getSystem(slug), p = isRealty(s.niche_slug) ? await load(s.id, codigo) : null;
  if (!p) return { title: "Imóvel" };
  const description = [priceLine(p), ...specs(p), place(p)].join(" · ");
  return { title: `${p.title} | ${s.name}`, description, openGraph: { title: p.title, description, url: `${systemUrl(slug)}/imoveis/${p.code}`, images: p.photos.slice(0, 1) } };
}
/** Só aceita link do YouTube no player. */
const video = (u: string | null) => { const id = u?.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)?.[1]; return id ? `https://www.youtube-nocookie.com/embed/${id}` : null; };

export default async function Imovel({ params }: PageProps<"/s/[slug]/imoveis/[codigo]">) {
  const { slug, codigo } = await params, s = await getSystem(slug), base = await tenantBase(slug);
  if (!isRealty(s.niche_slug)) notFound();
  const p = await load(s.id, codigo);
  if (!p) notFound();
  const sb = await createClient(), [site, { data }] = await Promise.all([realtySite(s.id), sb.rpc("realty_search", { p_system: s.id, f: { purpose: p.purpose === "locacao" ? "locacao" : "venda", kind: p.kind, city: p.city ?? "" }, p_limit: 4 }), sb.rpc("realty_view", { p_system: s.id, p_code: p.code })]);
  const like = ((data as { items: PublicProperty[] }).items ?? []).filter((x) => x.code !== p.code).slice(0, 3), on = p.status === "disponivel", url = `${systemUrl(slug)}/imoveis/${p.code}`, v = video(p.video_url), wa = waLink(p.broker?.phone || s.whatsapp, `Olá! Vi o imóvel ${p.code} (${p.title}) no site da ${s.name} e quero saber mais. ${url}`);
  const costs: [string, string][] = [...(p.purpose !== "locacao" ? [["Venda", price(p.sale_cents)] as [string, string]] : []), ...(p.purpose !== "venda" ? [["Aluguel por mês", price(p.rent_cents)] as [string, string]] : []), ...(p.condo_cents ? [["Condomínio por mês", price(p.condo_cents)] as [string, string]] : []), ...(p.iptu_cents ? [["IPTU por ano", price(p.iptu_cents)] as [string, string]] : [])];
  return (
    <div className="space-y-6"><Link href={`${base}/imoveis`} className="text-sm font-semibold brand-text">← Voltar para a busca</Link>
      {p.photos.length ? <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto rounded-3xl pb-2" tabIndex={0} aria-label="Fotos do imóvel">{p.photos.map((u, i) => <a key={u} href={u} target="_blank" className="shrink-0 snap-start"><img src={u} alt={`${p.title}, foto ${i + 1}`} loading={i > 1 ? "lazy" : "eager"} className="h-64 w-[85vw] max-w-xl rounded-3xl object-cover sm:h-96" /></a>)}</div> : <div className="brand-soft flex h-64 items-center justify-center rounded-3xl text-6xl">🏠</div>}
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]"><div className="space-y-6">
        <section className="card space-y-3"><p className="text-sm text-slate-500">{kindLabel(p.kind)} · código {p.code}{!on && <span className={`badge ml-2 ${PROP_STATUS[p.status][1]}`}>{PROP_STATUS[p.status][0]}</span>}</p><h2 className="font-display text-3xl font-bold leading-tight">{p.title}</h2><p className="text-slate-500">📍 {[p.address, place(p)].filter(Boolean).join(", ")}</p><div className="flex flex-wrap gap-2">{specs(p).map((x) => <span key={x} className="rounded-full border border-slate-200 px-3 py-1.5 text-sm font-semibold">{x}</span>)}</div>{p.description && <p className="whitespace-pre-line pt-2 text-slate-600">{p.description}</p>}</section>
        {p.features.length > 0 && <section className="card"><h3 className="mb-3 text-lg font-bold">O que tem</h3><ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">{p.features.map((x) => <li key={x}>✓ {x}</li>)}</ul></section>}
        {v && <iframe src={v} title="Vídeo do imóvel" allowFullScreen loading="lazy" className="aspect-video w-full rounded-3xl" />}
        {on && site.show_simulator && p.sale_cents && p.purpose !== "locacao" ? <Simulator cents={p.sale_cents} rate={Number(site.finance_rate_pct)} /> : null}</div>
        <aside className="space-y-6 lg:sticky lg:top-0"><section className="card space-y-2">{costs.map(([l, x], i) => <div key={l} className="flex items-baseline justify-between gap-3"><span className="text-sm text-slate-500">{l}</span><b className={i ? "" : "text-2xl brand-text"}>{x}</b></div>)}<div className="flex flex-wrap gap-2 pt-2">{on && wa && <WhatsAppButton label="Falar no WhatsApp" href={wa} />}<CopyButton text={url} label="Copiar link" /></div>{p.broker && <p className="border-t border-slate-100 pt-3 text-sm"><b>{p.broker.name}</b>{p.broker.creci ? <span className="text-slate-500"> · CRECI {p.broker.creci}</span> : null}</p>}</section>
          <section className="card"><h3 className="mb-3 text-lg font-bold">{on ? "Agende uma visita" : "Esse imóvel não está mais disponível"}</h3>{!on && <p className="mb-3 text-sm text-slate-500">Deixe o contato e receba opções parecidas.</p>}<ContactForm systemId={s.id} code={on ? p.code : undefined} goal={p.purpose === "locacao" ? "alugar" : "comprar"} visit={on} minDate={todayBR()} privacy={site.privacy_text} /></section></aside></div>
      {like.length > 0 && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Parecidos com esse</h2><div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{like.map((x) => <PropertyCard key={x.code} p={x} base={base} />)}</div></section>}
    </div>
  );
}
