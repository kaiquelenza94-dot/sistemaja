import Link from "next/link";
import type { System } from "@/lib/tenant";
import Logo from "@/components/Logo";
import { PlansSection } from "@/app/s/[slug]/(site)/Vitrine";
import { GUIDES } from "@/lib/exercicios";
import { DAY_NAMES, GOAL_LIST, buildPlan } from "@/lib/plano";
import HowTo from "./HowTo";

const SHOW = ["supino-reto", "agachamento", "puxada-frontal", "elevacao-lateral"];

/** Página de quem ainda não tem conta: o app monta o treino da semana e ensina cada exercício. */
export default function GymLanding({ s, base, plans, trial }: { s: Pick<System, "name" | "tagline" | "logo_url" | "logo_svg" | "whatsapp">; base: string; plans: Parameters<typeof PlansSection>[0]["plans"]; /** Regra "7 dias grátis" ligada. */ trial: boolean }) {
  const wa = s.whatsapp?.replace(/\D/g, ""), cta = `${base}/cadastro`, week = buildPlan("ambos", "comecando", [1, 3, 5]);
  const title = "font-display text-3xl font-bold text-slate-900";
  return (
    <div className="space-y-14 pb-16 sm:pb-0">
      <section className="vitrine-hero overflow-hidden rounded-[2rem]"><div className="grid items-center lg:grid-cols-2">
        <div className="px-6 py-10 sm:px-12"><div className="flex items-center gap-3"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={52} /><b className="text-lg text-white">{s.name}</b></div>
          <h1 className="font-display text-gradient mt-6 text-4xl font-bold leading-[1.08] sm:text-5xl">Seu treino da semana pronto em 1 minuto</h1>
          <p className="mt-4 max-w-lg text-lg text-slate-300">{s.tagline || "Diga o seu objetivo e os dias que você tem. O app divide os músculos, ensina cada exercício e guarda suas cargas."}</p>
          <div className="mt-7 flex flex-wrap gap-3"><Link href={cta} className="btn px-6 py-3 text-base">Montar meu treino</Link><Link href={`${base}/como-fazer`} className="btn-outline px-6 py-3 text-base">Ver os exercícios</Link></div>
          <p className="mt-5 text-sm text-slate-400">{trial ? "7 dias grátis. " : ""}Já tem conta? <Link href={`${base}/entrar`} className="font-semibold brand-text hover:underline">Entrar</Link></p></div>
        <video src="/exercicios/agachamento.mp4" poster="/exercicios/agachamento.jpg" autoPlay loop muted playsInline aria-label="Boneco fazendo agachamento, com a coxa em vermelho" className="aspect-square w-full object-cover lg:aspect-auto lg:h-full" /></div></section>
      <section><h2 className={title}>Escolha o que você quer</h2><div className="mt-5 grid gap-4 md:grid-cols-3">{GOAL_LIST.map((g) => <Link key={g.id} href={cta} className="card vitrine-card p-6"><p className="text-3xl"><span className="emo">{g.emoji}</span></p><p className="mt-3 text-lg font-bold text-slate-900">{g.label}</p><p className="mt-1 text-sm text-slate-500">{g.desc}</p></Link>)}</div></section>
      <section><h2 className={title}>Diga quantos dias tem. O app divide</h2><p className="mt-1 text-slate-500">Exemplo para quem treina 3 vezes por semana:</p><div className="mt-5 grid gap-4 md:grid-cols-3">{week.map((d) => <div key={d.weekday} className="card p-6"><p className="text-xs font-bold uppercase tracking-wider brand-text">{DAY_NAMES[d.weekday]}</p><p className="mt-1 text-lg font-bold">{d.focus}</p><ul className="mt-3 space-y-1.5 text-sm text-slate-500">{d.items.map((i) => <li key={i.id} className="flex justify-between gap-2"><span>{i.name}</span><span className="shrink-0">{i.sets === "1" ? i.reps : `${i.sets} x ${i.reps}`}</span></li>)}</ul></div>)}</div></section>
      <section><h2 className={title}>Nunca fez? O boneco mostra</h2><p className="mt-1 text-slate-500">{GUIDES.length} exercícios com movimento, zoom no músculo que trabalha, passo a passo falado e erros comuns. Toque para ver.</p><div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{SHOW.map((id) => <HowTo key={id} name={GUIDES.find((g) => g.id === id)!.name} look="card" />)}</div></section>
      <section className="grid gap-4 md:grid-cols-3">{[["🏋️", "Carga da última vez", "Na hora de treinar, o app lembra quanto você pegou e avisa quando subir."], ["⏱️", "Descanso no tempo certo", "Marcou a série, o cronômetro começa sozinho."], ["📈", "Você vê a evolução", "Recordes, gráficos, peso e medidas no mesmo lugar."]].map(([e, t, d]) => <div key={t} className="card p-6"><p className="text-2xl"><span className="emo">{e}</span></p><p className="mt-3 font-bold text-slate-900">{t}</p><p className="mt-1 text-sm text-slate-500">{d}</p></div>)}</section>
      <PlansSection plans={plans} base={base} studio gym />
      <section className="vitrine-hero rounded-[2rem] px-6 py-12 text-center"><h2 className="font-display text-gradient text-3xl font-bold sm:text-4xl">Hoje já dá para treinar</h2><p className="mx-auto mt-3 max-w-md text-slate-300">Crie a conta, responda três perguntas e abra o primeiro treino.</p><div className="mt-7 flex flex-wrap justify-center gap-3"><Link href={cta} className="btn px-8 py-3 text-base">Montar meu treino</Link>{wa && <a href={`https://wa.me/55${wa}`} target="_blank" rel="noopener noreferrer" className="btn-outline px-6 py-3 text-base">Tirar dúvida no WhatsApp</a>}</div>
        <p className="mx-auto mt-6 max-w-lg text-xs text-slate-400">O app não substitui a avaliação de um médico ou de um profissional de educação física.</p></section>
      <div className="fixed inset-x-4 bottom-4 z-30 sm:hidden"><Link href={cta} className="btn w-full py-3.5 text-base shadow-2xl">Montar meu treino</Link></div>
    </div>
  );
}
