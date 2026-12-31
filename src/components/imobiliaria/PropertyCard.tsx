import Link from "next/link";
import { KINDS, kindLabel, place, price, priceLine, specs, type PublicProperty } from "@/lib/imobiliaria";

export default function PropertyCard({ p, base }: { p: PublicProperty; base: string }) {
  return (
    <Link href={`${base}/imoveis/${p.code}`} className="card group flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5"><div className="relative overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {p.photos[0] ? <img src={p.photos[0]} alt={p.title} loading="lazy" className="h-52 w-full object-cover transition duration-500 group-hover:scale-105" /> : <span className="brand-soft flex h-52 items-center justify-center text-5xl">🏠</span>}<span className="absolute left-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">{p.purpose === "venda" ? "Venda" : p.purpose === "locacao" ? "Aluguel" : "Venda ou aluguel"}</span>{p.photos.length > 1 && <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white">{p.photos.length} fotos</span>}</div>
      <div className="flex flex-1 flex-col gap-1 p-4"><p className="text-xs text-slate-500">{kindLabel(p.kind)} · {place(p)}</p><h3 className="font-bold leading-snug">{p.title}</h3><p className="text-sm text-slate-500">{specs(p).join(" · ")}</p><p className="mt-auto pt-2 text-lg font-bold brand-text">{priceLine(p)}</p>{p.condo_cents ? <p className="text-xs text-slate-400">Condomínio {price(p.condo_cents)}</p> : null}</div></Link>
  );
}
type F = Record<string, string>;
/** Busca do site. Funciona sem JavaScript: é um formulário que abre a lista. */
export function SearchBar({ base, cities, areas, f = {}, full }: { base: string; cities: string[]; areas: string[]; f?: F; full?: boolean }) {
  const sel = (name: string, label: string, list: [string, string][]) => <label className="min-w-0"><span className="label">{label}</span><select name={name} defaultValue={f[name] ?? ""} className="input"><option value="">Todos</option>{list.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>;
  return (
    <form action={`${base}/imoveis`} className="grid grid-cols-2 gap-3 md:grid-cols-4"><label><span className="label">Quero</span><select name="purpose" defaultValue={f.purpose ?? "venda"} className="input"><option value="venda">Comprar</option><option value="locacao">Alugar</option></select></label>{sel("kind", "Tipo", KINDS.map(([k, l]) => [k, l]))}{sel("city", "Cidade", cities.map((c) => [c, c]))}{sel("area", "Bairro", areas.map((c) => [c, c]))}
      {full && <>{sel("bedrooms", "Quartos", [["1", "1 ou mais"], ["2", "2 ou mais"], ["3", "3 ou mais"], ["4", "4 ou mais"]])}{sel("parking", "Vagas", [["1", "1 ou mais"], ["2", "2 ou mais"], ["3", "3 ou mais"]])}<label><span className="label">Preço de</span><input name="de" inputMode="numeric" defaultValue={f.de ?? ""} placeholder="R$" className="input" /></label><label><span className="label">Preço até</span><input name="ate" inputMode="numeric" defaultValue={f.ate ?? ""} placeholder="R$" className="input" /></label><label className="col-span-2"><span className="label">Código ou palavra</span><input name="q" defaultValue={f.q ?? ""} className="input" /></label><label><span className="label">Ordem</span><select name="sort" defaultValue={f.sort ?? ""} className="input"><option value="">Destaques e novos</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option></select></label></>}<button className={`btn justify-center self-end ${full ? "" : "col-span-2 py-3 text-base md:col-span-4"}`}>Buscar imóveis</button></form>
  );
}
