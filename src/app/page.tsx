import BrandMark from "@/components/BrandMark";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NicheCards from "@/components/plataforma/NicheCards";
import Plans from "@/components/plataforma/Plans";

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
  const [{ data: plans }, { data: niches }, { data: cfg }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("niches").select("slug,name,icon,description,suggested_price_cents").eq("active", true).order("sort"),
    supabase.from("platform_settings").select("client_fee_cents,extra_step_cents,extra_step_clients").maybeSingle(),
  ]);

  return (
    <main className="relative flex-1 overflow-hidden" style={{ ["--brand" as string]: "#7c3aed" }}>
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <BrandMark className="text-2xl" />
        <nav className="flex items-center gap-2">
          <a href="#sistemas" className="hidden px-3 text-sm text-slate-400 hover:text-white sm:inline">Sistemas</a>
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
            {[[`${niches?.length ?? 5}`, "nichos prontos"], ["5 min", "para colocar no ar"], ["100%", "com a sua marca"], ["24h", "agendamento online"]].map(([v, l]) => (
              <div key={l} className="bg-[#0b1122]/90 px-4 py-4">
                <p className="text-2xl font-bold text-white">{v}</p>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="sistemas" className="mx-auto max-w-6xl scroll-mt-6 space-y-10 px-4 py-20 sm:px-6">
        <Title kicker="Sistemas prontos" title="Escolha o nicho que você quer vender" sub="Cada um já vem completo, com exemplos preenchidos. Você só coloca o nome, a logo e o preço." />
        <NicheCards niches={niches ?? []} />
      </section>

      <section id="recursos" className="mx-auto max-w-6xl space-y-6 px-6 pb-20">
        <Title kicker="Recursos" title="Tudo que um sistema profissional tem" sub="As mesmas funções dos sistemas líderes, com a sua marca. E quem compra de você pode colocar o nome e a logo dele." />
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
          {[["01", "Escolha o nicho", "Barbearia, salão, estética e manicure (um sistema só), pet, estúdio e personal, app de treino de musculação, clínica, imobiliária, escritório de advocacia, nutrição ou delivery próprio (lanchonete, pizzaria, açaí, doceria)."], ["02", "Personalize", "Nome, logo e cores. Sem ideias? A IA sugere para você."], ["03", "Venda", "Divulgue o link e cobre a mensalidade dos seus clientes todo mês."]].map(([n, t, d]) => (
            <div key={n} className="card p-6">
              <p className="font-display text-4xl font-bold brand-text">{n}</p>
              <h3 className="mt-3 font-bold text-slate-900">{t}</h3>
              <p className="mt-1 text-sm text-slate-500">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="planos" className="mx-auto max-w-6xl scroll-mt-6 space-y-10 px-4 pb-20 sm:px-6">
        <Title kicker="Planos" title="Comece grátis, cresça quando quiser" sub="Todo plano tem o sistema completo. O que muda é quantos sistemas você vende e quantos clientes pode ter." />
        <Plans
          plans={plans ?? []}
          examplePrice={niches?.find((n) => n.slug === "barbearia")?.suggested_price_cents ?? 5990}
          fee={cfg?.client_fee_cents ?? 499}
          stepPrice={cfg?.extra_step_cents ?? 4990}
          stepClients={cfg?.extra_step_clients ?? 100}
        />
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
      {sub && <p className="mx-auto mt-3 max-w-2xl text-balance text-slate-500">{sub}</p>}
    </div>
  );
}
