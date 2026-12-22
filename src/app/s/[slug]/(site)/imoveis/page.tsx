import Link from "next/link";
import { notFound } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { realtySite } from "@/lib/imobiliaria-dados";
import { isRealty, type PublicProperty } from "@/lib/imobiliaria";
import { one } from "@/lib/estudio-admin";
import { parseMoney } from "@/lib/format";
import Chat from "@/components/imobiliaria/Chat";
import PropertyCard, { SearchBar } from "@/components/imobiliaria/PropertyCard";

const PER = 24;
export default async function Busca({ params, searchParams }: PageProps<"/s/[slug]/imoveis">) {
  const s = await getSystem((await params).slug), sp = await searchParams;
  if (!isRealty(s.niche_slug)) notFound();
  const base = await tenantBase(s.slug), pg = Math.max(1, Math.min(200, Math.trunc(Number(one(sp.p))) || 1)), f = Object.fromEntries(["purpose", "kind", "city", "area", "bedrooms", "parking", "de", "ate", "q", "sort"].map((k) => [k, one(sp[k]).slice(0, 80)]).filter(([, v]) => v)) as Record<string, string>;
  const cents = (v?: string) => { const n = v ? parseMoney(v) : 0; return n > 0 ? String(n) : ""; };
  const [site, { data }] = await Promise.all([realtySite(s.id), (await createClient()).rpc("realty_search", { p_system: s.id, f: { ...f, min: cents(f.de), max: cents(f.ate) }, p_limit: PER, p_offset: (pg - 1) * PER })]), r = data as { total: number; items: PublicProperty[] }, pages = Math.ceil(r.total / PER), go = (n: number) => `?${new URLSearchParams({ ...f, p: String(n) })}`;
  return (
    <div className="space-y-6"><div className="card"><SearchBar base={base} cities={site.cities} areas={site.areas} f={f} full /></div><p className="text-sm text-slate-500">{r.total === 1 ? "1 imóvel encontrado" : `${r.total} imóveis encontrados`}</p>
      {r.items.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{r.items.map((p) => <PropertyCard key={p.code} p={p} base={base} />)}</div> : <div className="card space-y-3 text-center"><p className="font-bold">Nenhum imóvel com esse filtro</p><p className="text-sm text-slate-500">Tente outro bairro ou valor, ou conte para o atendente o que você procura.</p><Link href={`${base}/imoveis`} className="btn-outline">Ver todos</Link></div>}
      {pages > 1 && <nav className="flex items-center justify-center gap-3" aria-label="Páginas">{pg > 1 && <Link href={go(pg - 1)} className="btn-outline">Anterior</Link>}<span className="text-sm text-slate-500">Página {pg} de {pages}</span>{pg < pages && <Link href={go(pg + 1)} className="btn-outline">Próxima</Link>}</nav>}
      {site.show_chat && <Chat systemId={s.id} agency={s.name} base={base} areas={site.areas} />}
    </div>
  );
}
