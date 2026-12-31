import Link from "next/link";
import { ALL, SALES, loadAgents, loadPeopleLite, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { KINDS, PROP_STATUS, kindLabel, place, priceLine, purposeLabel, specs } from "@/lib/imobiliaria";
import { setPropertyStatus } from "@/lib/actions/imobiliaria";
import { one } from "@/lib/estudio-admin";
import { diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { dayOf } from "@/lib/clinica-dados";
import { systemUrl } from "@/lib/tenant";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden, Kpis, small } from "@/components/clinica/bits";
import PropertyForm from "@/components/imobiliaria/PropertyForm";
import { Tabs } from "@/components/imobiliaria/bits";

/** Carteira de imóveis: busca, situação de cada um e cadastro novo. */
export default async function Imoveis({ params, searchParams }: PageProps<"/s/[slug]/admin/imoveis">) {
  const c = await realtyAccess((await params).slug, ALL), { s, a, supabase } = c, sp = await searchParams, edit = c.can(SALES), f = one(sp.f) || "disponivel", q = one(sp.q).trim().toLowerCase(), kind = one(sp.tipo), fin = one(sp.fin), today = todayBR();
  const [all, people, agents] = await Promise.all([loadProperties(supabase, s.id), loadPeopleLite(supabase, s.id), loadAgents(supabase, s.id)]);
  const n = (k: string) => all.filter((p) => p.status === k).length, back = `${a}/imoveis?${new URLSearchParams({ f, q, tipo: kind, fin })}`, name = new Map(agents.map((g) => [g.id, g.name]));
  const list = all.filter((p) => (f === "todos" || (f === "meus" ? p.broker_id === c.me?.id : p.status === f)) && (!kind || p.kind === kind) && (!fin || p.purpose === fin || p.purpose === "ambos") && (!q || `${p.code} ${p.title} ${p.neighborhood} ${p.city} ${p.street}`.toLowerCase().includes(q)));
  const value = all.filter((p) => p.status === "disponivel").reduce((t, p) => t + (p.purpose !== "locacao" ? p.sale_cents ?? 0 : 0), 0);
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Disponíveis", String(n("disponivel")), `${all.filter((p) => p.status === "disponivel" && p.purpose !== "locacao").length} para venda, ${all.filter((p) => p.status === "disponivel" && p.purpose !== "venda").length} para alugar`], ["Reservados", String(n("reservado")), "com proposta ou contrato em andamento"], ["À venda na carteira", (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 }), "soma dos disponíveis"], ["Vendidos e alugados", String(n("vendido") + n("alugado")), "desde o começo"]]} />
      {edit && <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo imóvel</summary><div className="mt-4"><PropertyForm systemId={s.id} back={`${a}/imoveis/{id}?t=fotos`} people={people} agents={sellers(agents)} pick={c.all} owner={one(sp.dono)} /></div></details>}
      <Tabs on={f} items={[...["disponivel", "reservado", "vendido", "alugado", "inativo"].map((k) => [k, `${PROP_STATUS[k][0]} (${n(k)})`, `?f=${k}`] as [string, string, string]), ...(c.me && c.job === "corretor" ? [["meus", "Captados por mim", "?f=meus"] as [string, string, string]] : []), ["todos", "Todos", "?f=todos"]]} />
      <form className="flex flex-wrap gap-2"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={one(sp.q)} placeholder="Código, título, bairro ou rua" aria-label="Buscar imóvel" className="input min-w-52 flex-1" /><select name="tipo" defaultValue={kind} aria-label="Tipo" className="input w-auto"><option value="">Todos os tipos</option>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><select name="fin" defaultValue={fin} aria-label="Finalidade" className="input w-auto"><option value="">Venda e locação</option><option value="venda">Venda</option><option value="locacao">Locação</option></select><button className="btn-outline">Filtrar</button></form>
      {!list.length && <div className="card"><Empty>{all.length ? "Nenhum imóvel com esse filtro." : "Cadastre o primeiro imóvel. Ele já entra no site."}</Empty></div>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.slice(0, 120).map((p) => { const days = diffDays(today, dayOf(p.status_at)); return (
        <article key={p.id} className="card flex flex-col overflow-hidden p-0"><Link href={`${a}/imoveis/${p.id}`} className="relative block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.photos[0] ? <img src={p.photos[0]} alt="" className="h-44 w-full object-cover" /> : <span className="brand-soft flex h-44 items-center justify-center text-4xl">🏠</span>}<span className={`badge absolute left-3 top-3 ${PROP_STATUS[p.status][1]}`}>{PROP_STATUS[p.status][0]}</span>{p.featured && <span className="badge absolute right-3 top-3 bg-amber-100 text-amber-700">Destaque</span>}</Link>
          <div className="flex flex-1 flex-col gap-1 p-4"><p className="text-xs text-slate-500">{p.code} · {kindLabel(p.kind)} · {purposeLabel(p.purpose)}</p><Link href={`${a}/imoveis/${p.id}`} className="font-bold leading-snug">{p.title}</Link><p className="text-sm text-slate-500">{place(p) || "Sem endereço"}</p><p className="font-bold brand-text">{priceLine(p)}</p><p className="text-xs text-slate-500">{specs(p).join(" · ")}</p>
            <p className="mt-auto pt-2 text-xs text-slate-400">{[p.status === "disponivel" ? `${days} ${days === 1 ? "dia" : "dias"} no mercado` : "", `${p.views} ${p.views === 1 ? "acesso" : "acessos"} no site`, p.broker_id && `captado por ${name.get(p.broker_id)}`].filter(Boolean).join(" · ")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"><CopyButton text={`${systemUrl(s.slug)}/imoveis/${p.code}`} label="Copiar link" />{edit && ["disponivel", "reservado", "inativo"].includes(p.status) && (c.all || p.broker_id === c.me?.id) && <form action={setPropertyStatus} className="flex gap-1"><Hidden v={{ system_id: s.id, id: p.id, back }} /><select name="status" defaultValue={p.status} aria-label={`Situação de ${p.code}`} className="input w-auto px-2 py-1 text-xs">{Object.entries(PROP_STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select><button className={small}>Mudar</button></form>}</div></div></article>); })}</div>
    </div>
  );
}
