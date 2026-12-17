import Link from "next/link";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { brl, dateTime } from "@/lib/format";
import { loadMember, SUB_LABEL, SUB_TONE } from "@/lib/portal";
import { HistoryRow, LoyaltyCard, UpcomingRow } from "@/components/MemberBits";
import Logo from "@/components/Logo";

export default async function TenantHome({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { user } = await getUser();
  const supabase = await createClient();
  const [{ data: services }, { data: plans }] = await Promise.all([
    supabase.from("services").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("client_plans").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
  ]);
  const wa = s.whatsapp?.replace(/\D/g, "");
  const m = user ? await loadMember(slug, "") : null;
  const first = (m?.profile?.full_name || user?.email || "").split(" ")[0].split("@")[0];
  const next = m?.upcoming[0];
  const planUse = m?.activeSub?.client_plans;

  return (
    <div className="space-y-8">
      {m ? (
        <>
          <section className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Olá, {first}! 👋</h2>
            <p className="mt-2 max-w-md text-slate-600">
              {next ? `Seu próximo horário: ${next.services?.name}, ${dateTime(next.starts_at)}.` : "Você não tem horários marcados. Que tal agendar o próximo?"}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href={`${base}/agendar`} className="btn">Agendar horário</Link>
              {wa && <a href={`https://wa.me/55${wa}`} target="_blank" className="btn-outline">Falar no WhatsApp</a>}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="card">
              <h3 className="mb-3 font-bold text-slate-900">Próximo agendamento</h3>
              {next ? <UpcomingRow a={next} /> : <p className="text-sm text-slate-500">Nada marcado por enquanto.</p>}
            </div>
            <div className="card">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Meu plano</h3>
                {m.activeSub && <span className={`badge ${SUB_TONE[m.activeSub.status]}`}>{SUB_LABEL[m.activeSub.status]}</span>}
              </div>
              {planUse ? (
                <>
                  <p className="text-lg font-bold text-slate-900">{planUse.name}</p>
                  <p className="text-sm text-slate-500">{brl(planUse.price_cents)}/mês</p>
                  {planUse.included_visits ? (
                    <div className="mt-3">
                      <p className="text-xs text-slate-500">{m.usedThisMonth} de {planUse.included_visits} atendimentos neste mês</p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${Math.min(100, (m.usedThisMonth / planUse.included_visits) * 100)}%` }} /></div>
                    </div>
                  ) : <p className="mt-3 text-xs text-slate-500">Atendimentos ilimitados neste plano.</p>}
                </>
              ) : (
                <p className="text-sm text-slate-500">Você ainda não tem plano. <Link href={`${base}/meu-plano`} className="brand-text underline">Ver planos</Link></p>
              )}
            </div>
            <LoyaltyCard {...m.loyalty} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-bold text-slate-900">Avisos</h3><Link href={`${base}/avisos`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>
              {m.notices.length === 0 ? <p className="py-4 text-sm text-slate-500">Sem novidades por enquanto.</p> : (
                <ul className="divide-y divide-slate-100">{m.notices.slice(0, 3).map((n) => <li key={n.id} className="py-2.5"><p className="font-semibold text-slate-900">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></li>)}</ul>
              )}
            </div>
            <div className="card">
              <div className="mb-2 flex items-center justify-between"><h3 className="font-bold text-slate-900">Últimos atendimentos</h3><Link href={`${base}/meus-agendamentos`} className="text-sm font-semibold brand-text">Ver histórico →</Link></div>
              {m.history.length === 0 ? <p className="py-4 text-sm text-slate-500">Seu histórico aparece aqui.</p> : (
                <div className="divide-y divide-slate-100">{m.history.slice(0, 2).map((a) => <HistoryRow key={a.id} a={a} base={base} />)}</div>
              )}
            </div>
          </section>
        </>
      ) : (
        <section className="brand-grad rounded-3xl px-5 py-12 text-center text-white">
          <div className="mx-auto flex max-w-2xl flex-col items-center">
            <div className="rounded-2xl bg-white p-2"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={88} /></div>
            <h1 className="mt-4 text-3xl font-extrabold">{s.name}</h1>
            {s.tagline && <p className="mt-2 text-lg opacity-90">{s.tagline}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href={`${base}/agendar`} className="rounded-xl bg-white px-6 py-3 font-semibold text-slate-900">Agendar horário</Link>
              <Link href={`${base}/entrar`} className="rounded-xl border border-white/60 px-6 py-3 font-semibold">Entrar na minha conta</Link>
            </div>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-xl font-bold text-slate-900">Serviços</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {services?.map((sv) => (
            <Link key={sv.id} href={`${base}/agendar?servico=${sv.id}`} className="card flex items-center justify-between hover:border-slate-400">
              <div><p className="font-semibold text-slate-900">{sv.name}</p><p className="text-sm text-slate-500">{sv.duration_min} min</p></div>
              <p className="font-bold text-slate-900">{sv.price_cents ? brl(sv.price_cents) : "Grátis"}</p>
            </Link>
          ))}
        </div>
      </section>

      {plans && plans.length > 0 && (
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Planos mensais</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="card flex flex-col">
                <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                {p.description && <p className="text-sm text-slate-600">{p.description}</p>}
                <p className="mt-3 text-2xl font-extrabold brand-text">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">{p.kind === "pacote" ? " pagamento antecipado" : "/mês"}</span></p>
                <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">
                  {p.included_visits ? <li>✓ {p.included_visits} atendimentos por mês</li> : <li>✓ Atendimentos ilimitados</li>}
                  {(p.benefits as string[]).map((b) => <li key={b}>✓ {b}</li>)}
                </ul>
                <Link href={`${base}/meu-plano?plano=${p.id}`} className="btn mt-4">Quero esse plano</Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
