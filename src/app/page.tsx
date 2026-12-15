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
    <main className="flex-1">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-xl font-extrabold">Sistema<span className="brand-text">Já</span></span>
        <nav className="flex gap-2">
          <Link href="/entrar" className="btn-outline">Entrar</Link>
          <Link href="/entrar?next=/painel/novo" className="btn">Começar grátis</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-4xl px-6 pb-16 pt-10 text-center">
        <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
          Tenha seu próprio sistema pronto em minutos e <span className="brand-text">venda por assinatura</span>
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

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <h2 className="mb-6 text-center text-2xl font-bold">Nichos disponíveis</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {niches?.map((n) => (
            <div key={n.slug} className="card">
              <div className="text-3xl">{n.icon}</div>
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
          {plans?.map((p) => (
            <div key={p.id} className="card flex flex-col">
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
