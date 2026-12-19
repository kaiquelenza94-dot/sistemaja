import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";

const FEATURES: [string, string, string][] = [
  ["📅", "Agenda online 24h", "Seus clientes marcam, remarcam e entram na fila de espera sozinhos."],
  ["💰", "Caixa e relatórios", "Entradas, despesas, lucro, ticket médio e formas de pagamento."],
  ["✂️", "Comissão e equipe", "Comissão por profissional e app próprio para cada um no celular."],
  ["📦", "Produtos e estoque", "Venda produtos no caixa e receba alerta de estoque baixo."],
  ["👑", "Clube e pacotes", "Mensalidades e pacotes com desconto, cobrados por Pix, boleto ou cartão."],
  ["💬", "WhatsApp em um clique", "Lembretes, aniversários e clientes sumidos com mensagem pronta."],
];

export default async function Home() {
  const supabase = await createClient();
  const [{ data: plans }, { data: niches }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("niches").select("slug,name,icon,description").eq("active", true).order("sort"),
  ]);

  return (
    <main className="relative flex-1 overflow-hidden" style={{ ["--brand" as string]: "#7c3aed" }}>
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="flex items-center gap-2 text-xl font-extrabold"><span className="brand-grad flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white">SJ</span><span>Sistema<span className="text-[#8b5cf6]">Já</span></span></span>
        <nav className="flex items-center gap-2">
          <a href="#recursos" className="hidden px-3 text-sm text-slate-400 hover:text-white sm:inline">Recursos</a>
          <a href="#planos" className="hidden px-3 text-sm text-slate-400 hover:text-white sm:inline">Planos</a>
          <Link href="/entrar" className="btn-outline">Entrar</Link>
          <Link href="/entrar?next=/painel/novo" className="btn">Começar grátis</Link>
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="vitrine-hero rounded-[2rem] px-6 py-14 text-center sm:px-12 sm:py-20">
          <span className="vitrine-chip vitrine-in inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-200">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> 7 dias grátis · sem cartão para começar
          </span>
          <h1 className="font-display text-gradient vitrine-in mx-auto mt-6 max-w-4xl text-4xl font-bold leading-[1.08] sm:text-6xl">
            Seu próprio sistema pronto em minutos, para vender por assinatura
          </h1>
          <p className="vitrine-in mx-auto mt-5 max-w-2xl text-lg text-slate-300">
            Escolha o nicho, coloque seu nome e sua logo (ou deixe a IA criar) e receba um sistema completo: gestão para o dono e site com agendamento para os clientes dele.
          </p>
          <div className="vitrine-in mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/entrar?next=/painel/novo" className="btn px-7 py-3 text-base">Criar meu sistema</Link>
            <a href="#planos" className="btn-outline px-7 py-3 text-base">Ver planos</a>
          </div>
          <div className="vitrine-in mx-auto mt-10 max-w-3xl overflow-hidden rounded-3xl border border-white/10 bg-black shadow-2xl shadow-violet-900/40">
            <video src="/video/sistemaja.mp4" poster="/video/sistemaja.jpg" controls playsInline preload="none" className="block aspect-video w-full" aria-label="Vídeo de apresentação do SistemaJá" />
          </div>
          <div className="mx-auto mt-12 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-4">
            {[[`${niches?.length ?? 6}`, "nichos prontos"], ["5 min", "para colocar no ar"], ["100%", "com a sua marca"], ["24h", "agendamento online"]].map(([v, l]) => (
              <div key={l} className="bg-[#0b1122]/90 px-4 py-4">
                <p className="text-2xl font-bold text-white">{v}</p>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-6 px-6 py-20">
        <Title kicker="Nichos" title="Escolha o seu modelo" sub="Cada um já vem com serviços, horários e planos de exemplo." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {niches?.map((n) => (
            <div key={n.slug} className="card vitrine-card flex gap-4 p-5">
              <div className="brand-soft flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl">{n.icon}</div>
              <div><h3 className="font-bold text-slate-900">{n.name}</h3><p className="text-sm text-slate-500">{n.description}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section id="recursos" className="mx-auto max-w-6xl space-y-6 px-6 pb-20">
        <Title kicker="Recursos" title="Tudo que um sistema profissional tem" sub="As mesmas funções dos sistemas líderes, com a sua marca." />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([i, t, d]) => (
            <div key={t} className="card vitrine-card p-6">
              <span className="text-2xl">{i}</span>
              <h3 className="mt-3 font-bold text-slate-900">{t}</h3>
              <p className="mt-1 text-sm text-slate-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-4 md:grid-cols-3">
          {[["01", "Escolha o nicho", "Barbearia, salão, estética, pet, manicure ou personal trainer."], ["02", "Personalize", "Nome, logo e cores. Sem ideias? A IA sugere para você."], ["03", "Venda", "Divulgue o link e cobre a mensalidade dos seus clientes todo mês."]].map(([n, t, d]) => (
            <div key={n} className="card p-6">
              <p className="font-display text-4xl font-bold brand-text">{n}</p>
              <h3 className="mt-3 font-bold text-slate-900">{t}</h3>
              <p className="mt-1 text-sm text-slate-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="planos" className="mx-auto max-w-6xl space-y-6 px-6 pb-20">
        <Title kicker="Planos" title="Comece grátis, cresça quando quiser" />
        <div className="grid gap-4 md:grid-cols-3">
          {plans?.map((p, i) => (
            <div key={p.id} className={`card vitrine-card relative flex flex-col p-6 ${i === 1 ? "vitrine-pop" : ""}`}>
              {i === 1 && <span className="brand-grad absolute -top-3 left-6 rounded-full px-3 py-1 text-xs font-bold text-white">Mais escolhido</span>}
              <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
              <p className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900">{brl(p.price_cents).replace(",00", "")}<span className="text-sm font-medium text-slate-500">/mês</span></p>
              <div className="vitrine-line my-5" />
              <ul className="flex-1 space-y-2 text-sm text-slate-600">
                {(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><span className="brand-text">✓</span>{f}</li>)}
              </ul>
              <Link href="/entrar?next=/painel/assinatura" className={`${i === 1 ? "btn" : "btn-outline"} mt-6 w-full`}>Assinar</Link>
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-slate-500">7 dias grátis para testar. Cancele quando quiser.</p>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="vitrine-hero rounded-[2rem] px-6 py-14 text-center">
          <h2 className="font-display text-gradient text-3xl font-bold sm:text-4xl">Seu sistema no ar ainda hoje</h2>
          <p className="mx-auto mt-3 max-w-md text-slate-300">Crie, personalize e comece a vender. Sem programador.</p>
          <Link href="/entrar?next=/painel/novo" className="btn mt-7 px-8 py-3 text-base">Começar grátis</Link>
        </div>
      </section>
    </main>
  );
}

function Title({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div className="text-center">
      <p className="text-xs font-bold uppercase tracking-[0.2em] brand-text">{kicker}</p>
      <h2 className="font-display mt-1 text-3xl font-bold text-slate-900 sm:text-4xl">{title}</h2>
      {sub && <p className="mt-2 text-slate-500">{sub}</p>}
    </div>
  );
}
