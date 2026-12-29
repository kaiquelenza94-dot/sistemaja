import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/AdminShell";
import { brl } from "@/lib/format";
import { isConsumerApp, NICHE_SHOW } from "@/lib/plataforma";

export type NicheRow = { slug: string; name: string; icon: string; description: string | null; suggested_price_cents: number | null };

const GRID = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

/** Cartões dos sistemas prontos, em dois grupos. Para voltar a um grupo só: um único <div className={GRID}> com todos. */
export default function NicheCards({ niches }: { niches: NicheRow[] }) {
  const business = niches.filter((n) => !isConsumerApp(n.slug)), personal = niches.filter((n) => isConsumerApp(n.slug));
  return (
    <div className="space-y-12">
      <div>
        {personal.length > 0 && <GroupTitle title="Para empresas" sub="Você vende para o dono do negócio, que atende os clientes dele pelo sistema." />}
        <div className={GRID}>
          {business.map((n) => <NicheCard key={n.slug} n={n} />)}
          <a href="#planos" className="nicho-card nicho-mais justify-between gap-8 p-7">
            <span className="nicho-icone"><Icon name="layers" /></span>
            <div>
              <h3 className="font-display text-3xl font-bold leading-tight text-white">Venda mais de um nicho</h3>
              <p className="mt-3 text-slate-300">Cada sistema tem nome, logo, preço e link de venda próprios. Conforme o plano, você soma vários na mesma conta.</p>
            </div>
            <span className="nicho-cta self-start">Comparar os planos <span aria-hidden>↓</span></span>
          </a>
        </div>
      </div>
      {personal.length > 0 && (
        <div>
          <GroupTitle title="Para uso pessoal" sub="Você vende direto para a pessoa que vai usar o app no dia a dia." />
          <div className={GRID}>{personal.map((n) => <NicheCard key={n.slug} n={n} />)}</div>
        </div>
      )}
    </div>
  );
}

function GroupTitle({ title, sub }: { title: string; sub: string }) {
  return <div className="mb-5"><h3 className="font-display text-2xl font-bold text-white">{title}</h3><p className="mt-1 text-sm text-slate-400">{sub}</p></div>;
}

function NicheCard({ n }: { n: NicheRow }) {
  const s = NICHE_SHOW[n.slug];
  return (
    <Link href={`/entrar?next=${encodeURIComponent(`/painel/novo?nicho=${n.slug}`)}`} className="nicho-card group" style={{ ["--nc" as string]: s?.color ?? "#a78bfa" }}>
      {s && (
        <div className="nicho-tela" aria-hidden>
          <Image src={`/nichos/${n.slug}.webp`} alt="" width={1000} height={625} sizes="(min-width:1024px) 380px, (min-width:640px) 50vw, 100vw" />
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3">
          <span className="nicho-icone">{s ? <Icon name={s.icon} /> : <span className="text-xl">{n.icon}</span>}</span>
          <h3 className="text-lg font-bold leading-tight text-white">{n.name}</h3>
        </div>
        <p className="mt-3 text-sm text-slate-300">{s?.who ?? n.description}</p>
        <ul className="mb-5 mt-4 space-y-2 text-sm text-slate-300">
          {s?.points.map((p) => <li key={p} className="flex gap-2.5"><Check />{p}</li>)}
        </ul>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-white/10 pt-4">
          {n.suggested_price_cents ? (
            <p className="text-xs text-slate-300">{s?.clientPrice ? "Sugestão por cliente final" : "Sugestão para revender"}<br /><b className="text-base text-white">{brl(s?.clientPrice ?? n.suggested_price_cents)}</b>/mês</p>
          ) : <span />}
          <span className="nicho-cta">Criar este <span aria-hidden>→</span></span>
        </div>
      </div>
    </Link>
  );
}

export function Check() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="nicho-check" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}
