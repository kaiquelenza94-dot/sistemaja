import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";

export default async function Home() {
  const supabase = await createClient();
  const [{ data: plans }, { data: niches }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("niches").select("slug,name,icon,description").eq("active", true).order("sort"),
  ]);

  return (
    <main className="relative flex-1 overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,.38),transparent_65%)]" />
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="flex items-center gap-2 text-xl font-extrabold"><span className="brand-grad flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white">SJ</span><span>Sistema<span className="text-[#8b5cf6]">Já</span></span></span>
        <nav className="flex gap-2">
          <Link href="/entrar" className="btn-outline">Entrar</Link>
          <Link href="/entrar?next=/painel/novo" className="btn">Começar grátis</Link>
        </nav>
      </header>

      <section className="relative mx-auto max-w-4xl px-6 pb-20 pt-12 text-center">
        <span className="brand-soft mb-5 inline-block rounded-full px-4 py-1.5 text-xs font-semibold brand-text">7 dias grátis · sem cartão para começar</span>
        <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
          Tenha seu próprio sistema pronto em minutos e <span className="bg-gradient-to-r from-violet-300 to-fuchsia-300 bg-clip-text text-transparent">venda por assinatura</span>
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Escolha o nicho, coloque seu nome e sua logo (ou deixe a IA criar) e receba um sistema completo:
          painel de administrador para você e área do cliente com agendamento e planos mensais.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/entrar?next=/painel/novo" className="btn px-6 py-3 text-base">Criar meu sistema</Link>
          <a href="#planos" className="btn-outline px-6 py-3 text-base">Ver planos</a>
        </div>
      </section>

      <section className="relative mx-auto max-w-6xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-bold">Nichos disponíveis</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {niches?.map((n) => (
            <div key={n.slug} className="card transition hover:-translate-y-0.5 hover:border-[var(--brand-d)]">
              <div className="brand-soft flex h-12 w-12 items-center justify-center rounded-xl text-2xl">{n.icon}</div>
              <h3 className="mt-2 font-bold">{n.name}</h3>
              <p className="text-sm text-slate-600">{n.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-bold">Como funciona</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["1. Escolha o nicho", "Barbearia, salão, estética, pet, manicure ou personal trainer."],
            ["2. Personalize", "Nome, logo e cores. Sem ideias? A IA sugere para você."],
            ["3. Venda", "Divulgue o link, receba agendamentos e cobre mensalidade por Pix, boleto ou cartão."],
          ].map(([t, d]) => (
            <div key={t} className="card"><h3 className="font-bold">{t}</h3><p className="mt-1 text-sm text-slate-600">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="planos" className="mx-auto max-w-6xl px-6 pb-20">
        <h2 className="mb-6 text-center text-2xl font-bold">Planos</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {plans?.map((p, i) => (
            <div key={p.id} className={`card relative flex flex-col ${i === 1 ? "ring-2 ring-[var(--brand-d)]" : ""}`}>
              {i === 1 && <span className="brand-grad absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5 text-xs font-bold text-white">Mais escolhido</span>}
              <h3 className="text-lg font-bold">{p.name}</h3>
              <p className="mt-2 text-3xl font-extrabold">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
              <ul className="mt-4 flex-1 space-y-1 text-sm text-slate-600">
                {(p.features as string[]).map((f) => <li key={f}>✓ {f}</li>)}
              </ul>
              <Link href="/entrar?next=/painel/assinatura" className="btn mt-5">Assinar</Link>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-slate-500">7 dias grátis para testar. Cancele quando quiser.</p>
      </section>
    </main>
  );
}
