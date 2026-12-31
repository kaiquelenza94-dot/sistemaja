import Link from "next/link";
import type { System } from "@/lib/tenant";
import { lawSite } from "@/lib/advocacia-dados";
import { waLink } from "@/lib/whatsapp";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import type { Sp } from "@/components/advocacia/bits";

/** Página inicial do escritório. Conteúdo só informativo. */
export default async function Home({ s, base, sp }: { s: System; base: string; sp: Sp }) {
  const site = await lawSite(s.id), place = [site.address, [site.city, site.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
  return (
    <div className="space-y-10"><Flash sp={sp} />
      <section className="vitrine-hero relative overflow-hidden rounded-3xl border border-slate-200 p-7 sm:p-12"><p className="text-sm font-semibold brand-text">{site.oab_firm ? `Sociedade de advogados, OAB ${site.oab_firm}` : "Advocacia"}</p><h2 className="font-display mt-3 max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">{site.site_title || s.tagline || "Advocacia com atenção a cada caso."}</h2><div className="mt-7 flex flex-wrap gap-3"><Link href={`${base}/contato`} className="btn px-6 py-3 text-base">Falar com o escritório</Link><Link href={`${base}/minha-area`} className="btn-outline px-6 py-3 text-base">Área do cliente</Link></div></section>
      {site.areas.length > 0 && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Áreas de atuação</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{site.areas.map((x) => <div key={x} className="card flex items-center gap-3"><span aria-hidden className="brand-soft brand-text flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-bold">§</span><b>{x}</b></div>)}</div></section>}
      {site.team.length > 0 && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Advogados</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{site.team.map((b) => <div key={b.oab_uf + b.oab} className="card flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {b.photo_url ? <img src={b.photo_url} alt={b.name} className="h-16 w-16 rounded-full object-cover" /> : <span className="brand-soft brand-text flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-bold">{b.name[0]}</span>}<div className="min-w-0 flex-1"><b>{b.name}</b><p className="text-xs text-slate-500">OAB {b.oab_uf} {b.oab}</p>{b.areas && <p className="text-xs text-slate-500">{b.areas}</p>}{b.bio && <p className="mt-1 text-sm text-slate-500">{b.bio}</p>}</div></div>)}</div></section>}
      <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Como funciona o atendimento</h2><ol className="grid gap-4 sm:grid-cols-3">{[["Você conta o caso", "Pelo site ou pelo WhatsApp, em poucas palavras."], ["A equipe analisa", "Um advogado explica o que pode ser feito e quais documentos separar."], ["Você acompanha", "Os andamentos liberados aparecem na sua área, em linguagem simples."]].map(([t, d], i) => <li key={t} className="card"><span className="brand-grad flex h-9 w-9 items-center justify-center rounded-full font-bold text-white">{i + 1}</span><b className="mt-3 block">{t}</b><span className="text-sm text-slate-500">{d}</span></li>)}</ol></section>
      {site.about && <section className="card"><h2 className="font-display text-2xl font-bold">O escritório</h2><p className="mt-2 whitespace-pre-line text-slate-600">{site.about}</p></section>}
      <section className="card flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-xl font-bold">Contato</h2>{place && <p className="text-sm text-slate-500">📍 {place}</p>}</div><div className="flex flex-wrap gap-2">{s.whatsapp && <WhatsAppButton label="WhatsApp" href={waLink(s.whatsapp, "Olá! Vim pelo site e gostaria de falar com o escritório.")} />}<Link href={`${base}/contato`} className="btn">Enviar mensagem</Link></div></section>
      <p className="text-center text-xs text-slate-500">Conteúdo apenas informativo. Cada caso precisa de análise própria.</p>
    </div>
  );
}
