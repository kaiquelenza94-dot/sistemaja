import { waDigits } from "@/lib/whatsapp";
import { isNutri } from "@/lib/nutricao";
import Link from "next/link";
import Logo from "@/components/Logo";
import { brl, isSample, WEEKDAYS } from "@/lib/format";

const display = { className: "font-display" };

type Sys = { name: string; niche_slug: string; tagline: string | null; logo_url: string | null; logo_svg: string | null; whatsapp: string | null; address: string | null };
type Service = { id: string; name: string; duration_min: number; price_cents: number; description?: string | null };
type Plan = { id: string; name: string; description: string | null; price_cents: number; benefits: unknown; included_visits: number | null; kind?: string | null; duration_months?: number; weekly_limit?: number | null };
type Hour = { weekday: number; opens: string; closes: string };
type Review = { rating: number; review: string; first_name: string; service: string | null };
type Stats = { done_count: number; avg_rating: number | null; rating_count: number; clients: number } | null;

const initials = (s: string) => s.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function openNow(hours: Hour[], now: Date) {
  const local = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const wd = local.getDay(), hm = local.toTimeString().slice(0, 5);
  const today = hours.filter((h) => h.weekday === wd);
  const cur = today.find((h) => hm >= h.opens.slice(0, 5) && hm < h.closes.slice(0, 5));
  if (cur) return `Aberto agora · até ${cur.closes.slice(0, 5)}`;
  const later = today.find((h) => hm < h.opens.slice(0, 5));
  return later ? `Abre hoje às ${later.opens.slice(0, 5)}` : "Fechado agora · agende online 24h";
}

export function ServicesSection({ services, base, studio }: { services: Service[]; base: string; studio?: boolean }) {
  if (!services.length) return null;
  return (
    <section id="servicos" className="space-y-5">
      {studio ? <SectionTitle kicker="Individual" title="Atendimento só para você" sub="Horários individuais com professor, marcados online." /> : <SectionTitle kicker="Serviços" title="Escolha o seu" sub="Preços claros, duração certa e agendamento em poucos toques." />}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {services.map((sv) => (
          <Link key={sv.id} href={`${base}/agendar?servico=${sv.id}`} className="card vitrine-card group flex items-center gap-4 p-4">
            <span className="brand-soft flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold brand-text">{initials(sv.name)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-slate-900">{sv.name}</p>
              <p className="text-sm text-slate-500">{sv.duration_min} min</p>
            </div>
            <div className="text-right">
              <p className="font-bold text-slate-900">{sv.price_cents ? brl(sv.price_cents) : "Grátis"}</p>
              <p className="text-xs font-semibold brand-text opacity-0 transition group-hover:opacity-100">Agendar →</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function PlansSection({ plans, base, studio, gym }: { plans: Plan[]; base: string; studio?: boolean; gym?: boolean }) {
  if (!plans.length) return null;
  const popular = plans.length > 1 ? [...plans].sort((a, b) => b.price_cents - a.price_cents)[plans.length > 2 ? 1 : 0].id : null;
  return (
    <section id="planos" className="space-y-5">
      {studio ? <SectionTitle kicker="Planos" title="Escolha o seu ritmo" sub={gym ? "Quanto mais tempo, menor o preço por mês." : "Treino, aulas e acompanhamento no aplicativo inclusos."} /> : <SectionTitle kicker="Clube de assinatura" title="Fique sempre em dia" sub="Planos mensais e pacotes com desconto para você economizar e ter prioridade." />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((p) => (
          <div key={p.id} className={`card vitrine-card relative flex flex-col p-6 ${p.id === popular ? "vitrine-pop" : ""}`}>
            {p.id === popular && <span className="brand-grad absolute -top-3 left-6 rounded-full px-3 py-1 text-xs font-bold text-white">Mais escolhido</span>}
            <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
            {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
            <p className="mt-4 text-4xl font-extrabold tracking-tight text-slate-900">{brl(p.price_cents).replace(",00", "")}<span className="text-sm font-medium text-slate-500">{p.kind === "pacote" ? " à vista" : "/mês"}</span></p>
            <div className="vitrine-line my-5" />
            <ul className="flex-1 space-y-2 text-sm text-slate-600">
              {studio && <li className="flex gap-2"><Check />{p.duration_months === 1 ? "Mensal, sem fidelidade" : `Contrato de ${p.duration_months} meses`}</li>}
              {!gym && <li className="flex gap-2"><Check />{studio ? (p.weekly_limit ? `${p.weekly_limit} ${p.weekly_limit === 1 ? "aula" : "aulas"} por semana` : "Aulas à vontade") : p.included_visits ? `${p.included_visits} atendimentos${p.kind === "pacote" ? " no pacote" : " por mês"}` : "Atendimentos ilimitados"}</li>}
              {(p.benefits as string[]).filter((b) => !studio || !/^(\d+ aulas? por semana|aulas à vontade)$/i.test(b)).map((b) => <li key={b} className="flex gap-2"><Check />{b}</li>)}
            </ul>
            <Link href={gym ? `${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/mensalidades`)}` : studio ? `${base}/experimental?plano=${encodeURIComponent(p.name)}` : `${base}/meu-plano?plano=${p.id}`} className={`${p.id === popular ? "btn" : "btn-outline"} mt-6 w-full`}>{studio ? "Quero este plano" : "Assinar agora"}</Link>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Vitrine({ s, base, services, plans, pros: everyone, hours, reviews, stats, now, studio, pet, products }: {
  s: Sys; base: string; services: Service[]; plans: Plan[]; pros: { id: string; name: string }[]; hours: Hour[]; reviews: Review[]; stats: Stats; now: Date;
  /** Nicho estúdio: grade de aulas e pedido de aula experimental no lugar do agendamento. */
  studio?: { schedule: React.ReactNode; trial: React.ReactNode };
  /** Nicho pet shop: serviços com "a partir de", porque o preço segue o porte. */
  pet?: React.ReactNode;
  products?: React.ReactNode;
}) {
  const pros = everyone.filter((p) => !isSample(p.name));
  const wa = waDigits(s.whatsapp);
  const rating = stats?.avg_rating && stats.rating_count >= 3 ? Number(stats.avg_rating) : null;
  const status = studio ? openNow(hours, now).replace(" · agende online 24h", "") : openNow(hours, now);
  const cta = studio ? { href: `${base}/experimental`, label: "Aula experimental" } : { href: `${base}/agendar`, label: "Agendar horário" };
  const fixed = isNutri(s.niche_slug) ? { href: `${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/painel`)}`, label: "Começar o meu diário" } : cta;
  const minPrice = services.filter((x) => x.price_cents > 0).reduce((m, x) => Math.min(m, x.price_cents), Infinity);
  const minPlan = plans.length ? brl(Math.min(...plans.map((p) => p.price_cents))).replace(",00", "") : "—";
  const nums = ([...(studio ? [
    ["App", "treino e evolução no celular"], [rating ? `${rating.toFixed(1)} ★` : "24h", rating ? `nota média (${stats!.rating_count})` : "reserva de aulas online"],
    [`${Math.max(pros.length, 1)}`, pros.length === 1 ? "professor" : "professores"], [minPlan, "planos a partir de"],
  ] : [
    [stats && stats.done_count > 0 ? `${stats.done_count}+` : `${services.length}`, stats && stats.done_count > 0 ? "atendimentos realizados" : "serviços disponíveis"],
    [rating ? `${rating.toFixed(1)} ★` : "24h", rating ? `nota média (${stats!.rating_count})` : "agendamento online"],
    [`${Math.max(pros.length, 1)}`, pros.length === 1 ? "profissional" : "profissionais"],
    [Number.isFinite(minPrice) ? brl(minPrice).replace(",00", "") : "—", "a partir de"],
  ])] as [string, string][]).filter(([v]) => v !== "—" && v !== "0");
  const byDay = WEEKDAYS.map((d, i) => ({ d, h: hours.filter((x) => x.weekday === i).sort((a, b) => a.opens.localeCompare(b.opens)) }));
  const todayWd = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" })).getDay();

  return (
    <div className="space-y-16">
      <section className="vitrine-hero rounded-[2rem] px-6 py-12 sm:px-12 sm:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
          <div className="vitrine-in">
            <span className="vitrine-chip inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-200">
              <span className={`h-2 w-2 rounded-full ${status.startsWith("Aberto") ? "bg-emerald-400" : "bg-amber-400"}`} /> {status}
            </span>
            <h1 className={`${display.className} text-gradient mt-5 text-4xl font-bold leading-[1.05] sm:text-6xl`}>{s.name}</h1>
            <p className="mt-4 max-w-lg text-lg text-slate-300">{s.tagline || (studio ? "Treino certo, resultado de verdade." : pet ? "Banho, tosa e carinho com hora marcada para o seu pet." : "Agende seu horário online em poucos segundos.")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={cta.href} className="btn px-6 py-3 text-base">{cta.label}</Link>
              {plans.length > 0 ? <a href="#planos" className="btn-outline px-6 py-3 text-base">{studio ? "Ver planos" : "Conhecer o clube"}</a>
                : wa && <a href={`https://wa.me/${wa}`} target="_blank" className="btn-outline px-6 py-3 text-base">WhatsApp</a>}
            </div>
            <p className="mt-6 text-sm text-slate-400">Já é {studio ? "aluno" : "cliente"}? <Link href={`${base}/entrar`} className="font-semibold brand-text hover:underline">Entre na sua conta</Link></p>
          </div>
          <div className="vitrine-in relative mx-auto hidden w-full max-w-xs sm:block" style={{ animationDelay: ".15s" }}>
            <div className="vitrine-ring mx-auto w-fit overflow-hidden rounded-[2.2rem]">
              <Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={190} />
            </div>
            <div className="vitrine-chip absolute -left-12 -top-4 rounded-2xl px-4 py-3 text-sm text-slate-200 shadow-xl">{studio ? "📲 Seu treino no celular" : "⚡ Agende em 30 segundos"}</div>
            {rating ? <div className="vitrine-chip absolute -bottom-6 -right-10 rounded-2xl px-4 py-3 text-sm text-slate-200 shadow-xl"><b className="text-amber-300">★ {rating.toFixed(1)}</b> de {stats!.rating_count} clientes</div>
              : plans.length > 0 && <div className="vitrine-chip absolute -bottom-6 -right-10 rounded-2xl px-4 py-3 text-sm text-slate-200 shadow-xl">👑 {studio ? "Planos" : "Clube"} a partir de {minPlan}</div>}
          </div>
        </div>
        <div className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-[var(--linha)] sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
          {nums.map(([v, l]) => (
            <div key={l} className="vitrine-num px-5 py-4">
              <p className="text-2xl font-bold text-white">{v}</p>
              <p className="text-xs uppercase tracking-wider text-slate-400">{l}</p>
            </div>
          ))}
        </div>
      </section>

      {studio ? (
        <section id="aulas" className="space-y-5"><SectionTitle kicker="Aulas" title="A semana no estúdio" sub="Horários, professores e vagas em tempo real." />{studio.schedule}</section>
      ) : pet ?? <ServicesSection services={services} base={base} />}

      {products}

      <section className="grid gap-4 md:grid-cols-3">
        {(studio ? [["01", "Experimente", "Peça uma aula experimental e conheça a equipe."], ["02", "Receba o seu treino", "Avaliação física e ficha montada para o seu objetivo."], ["03", "Acompanhe a evolução", "Treino, medidas, aulas e presença no seu celular."]] : pet ? [["01", "Cadastre o seu pet", "Porte e pelo definem o preço certo, sem surpresa na hora."], ["02", "Escolha o horário", "Agenda em tempo real, sem ligar nem esperar resposta."], ["03", "Acompanhe do celular", "Veja cada etapa do banho e saiba na hora que ficou pronto."]] : [["01", "Escolha o serviço", "Veja preços e duração antes de marcar."], ["02", "Pegue o melhor horário", "Agenda em tempo real, sem ligar nem esperar resposta."], ["03", "É só chegar", "Remarque ou cancele pelo celular quando precisar."]]).map(([n, t, d]) => (
          <div key={n} className="card p-6">
            <p className={`${display.className} text-4xl font-bold brand-text`}>{n}</p>
            <p className="mt-3 font-bold text-slate-900">{t}</p>
            <p className="mt-1 text-sm text-slate-500">{d}</p>
          </div>
        ))}
      </section>

      <PlansSection plans={plans} base={base} studio={!!studio} />
      {studio && <ServicesSection services={services} base={base} studio />}

      {pros.length > 0 && (
        <section className="space-y-5">
          <SectionTitle kicker="Equipe" title={pet ? "Quem vai cuidar do seu pet" : "Quem vai cuidar de você"} />
          <div className="flex flex-wrap gap-4">
            {pros.map((p) => (
              <div key={p.id} className="card vitrine-card flex w-40 flex-col items-center p-5 text-center">
                <span className="brand-grad flex h-16 w-16 items-center justify-center rounded-full text-lg font-bold text-white">{initials(p.name)}</span>
                <p className="mt-3 font-semibold text-slate-900">{p.name}</p>
                <Link href={`${base}/agendar`} className="mt-1 text-xs font-semibold brand-text">{pet ? "Agendar" : "Agendar com ele(a)"}</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {reviews.length > 0 && (
        <section className="space-y-5">
          <SectionTitle kicker="Avaliações" title={studio ? "O que dizem nossos alunos" : "O que dizem nossos clientes"} />
          <div className="grid gap-4 md:grid-cols-3">
            {reviews.slice(0, 6).map((r, i) => (
              <figure key={i} className="card p-6">
                <p className="text-amber-300">{"★".repeat(r.rating)}</p>
                <blockquote className="mt-3 text-slate-700">“{r.review}”</blockquote>
                <figcaption className="mt-4 text-sm text-slate-500"><b className="text-slate-900">{r.first_name}</b>{r.service ? ` · ${r.service}` : ""}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-6">
          <h3 className="mb-4 font-bold text-slate-900">Horário de funcionamento</h3>
          <ul className="space-y-2 text-sm">
            {byDay.map(({ d, h }, i) => (
              <li key={d} className={`flex justify-between ${i === todayWd ? "font-semibold text-slate-900" : "text-slate-500"}`}>
                <span>{d}{i === todayWd ? " · hoje" : ""}</span>
                <span>{h.length ? h.map((x) => `${x.opens.slice(0, 5)}–${x.closes.slice(0, 5)}`).join(", ") : "Fechado"}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card flex flex-col p-6">
          <h3 className="mb-4 font-bold text-slate-900">Onde estamos</h3>
          <p className="flex-1 text-slate-600">{s.address || "Fale com a gente para saber como chegar."}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {s.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}`} target="_blank" className="btn-outline">Abrir no mapa</a>}
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" className="btn-outline">Chamar no WhatsApp</a>}
          </div>
        </div>
      </section>

      <section className="vitrine-hero rounded-[2rem] px-6 py-12 text-center">
        <h2 className={`${display.className} text-gradient text-3xl font-bold sm:text-4xl`}>{studio ? "Sua primeira aula começa aqui" : pet ? "O próximo banho está a um toque" : "Seu próximo horário está a um toque"}</h2>
        <p className="mx-auto mt-3 max-w-md text-slate-300">{studio ? "Deixe seu contato e combinamos o melhor dia para você." : pet ? "Cadastre o seu pet, veja o preço e escolha o horário." : "Escolha o serviço, o profissional e o horário. Simples assim."}</p>
        {studio ? <div className="mx-auto mt-7 max-w-xl">{studio.trial}</div> : <Link href={`${base}/agendar`} className="btn mt-7 px-8 py-3 text-base">Agendar agora</Link>}
      </section>

      <div className="fixed inset-x-4 bottom-4 z-30 sm:hidden">
        <Link href={fixed.href} className="btn w-full py-3.5 text-base shadow-2xl">{fixed.label}</Link>
      </div>
    </div>
  );
}

function SectionTitle({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.2em] brand-text">{kicker}</p>
      <h2 className={`${display.className} mt-1 text-3xl font-bold text-slate-900`}>{title}</h2>
      {sub && <p className="mt-1 text-slate-500">{sub}</p>}
    </div>
  );
}

function Check() {
  return <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 brand-text" fill="none" stroke="currentColor" strokeWidth="3"><path d="M20 6L9 17l-5-5" /></svg>;
}
