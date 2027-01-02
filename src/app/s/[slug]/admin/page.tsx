import { isShop } from "@/lib/comercio";
import { shopAccess } from "@/lib/comercio-dados";
import { ShopHome } from "@/components/comercio/Home";
import LawDashboard from "@/components/advocacia/Dashboard";
import { isLaw } from "@/lib/advocacia";
import { ALL as LAW_ALL, lawAccess } from "@/lib/advocacia-dados";
import { isRealty } from "@/lib/imobiliaria";
import { ALL, realtyAccess } from "@/lib/imobiliaria-dados";
import RealtyDashboard from "@/components/imobiliaria/Dashboard";
import { isNutri } from "@/lib/nutricao";
import { TeamStrip } from "@/components/nutricao/Team";
import { isPet } from "@/lib/petshop";
import PetDashboard from "@/components/petshop/Dashboard";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import { clinicAccess } from "@/lib/clinica-dados";
import ClinicDashboard from "@/components/clinica/Dashboard";
import InstallApp from "@/components/InstallApp";
import { getSystem, tenantBase, systemUrl } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { brl, time, todayBR, daysAgoIso, TZ } from "@/lib/format";
import { isGym } from "@/lib/musculacao";
import GymDashboard from "@/components/musculacao/GymDashboard";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import FoodDashboard from "@/components/food/FoodDashboard";
import StudioDashboard from "@/components/estudio/StudioDashboard";
import { AreaChart, Donut, Sparkline } from "@/components/charts";

type Appt = { id: string; starts_at: string; status: string; services: { name: string; price_cents: number } | null; profiles: { full_name: string | null } | null; walk_in_name?: string | null };

export default async function Dashboard({ params, searchParams }: PageProps<"/s/[slug]/admin">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  if (isShop(s.niche_slug)) {
    const c = await shopAccess(slug);
    const { data: p } = await c.supabase.from("profiles").select("full_name").eq("id", c.user.id).maybeSingle();
    return <ShopHome c={c} first={(c.me?.name || p?.full_name || c.user.email?.split("@")[0] || "").split(" ")[0]} sp={await searchParams} />;
  }
  if (isLaw(s.niche_slug)) {
    const c = await lawAccess(slug, LAW_ALL);
    const { data: p } = await c.supabase.from("profiles").select("full_name").eq("id", c.user.id).maybeSingle();
    return <LawDashboard c={c} first={(p?.full_name || c.me?.name || c.user.email?.split("@")[0] || "").split(" ")[0]} sp={await searchParams} />;
  }
  if (isRealty(s.niche_slug)) {
    const c = await realtyAccess(slug, ALL);
    const { data: p } = await c.supabase.from("profiles").select("full_name").eq("id", c.user.id).maybeSingle();
    return <RealtyDashboard c={c} first={(p?.full_name || c.me?.name || c.user.email?.split("@")[0] || "").split(" ")[0]} sp={await searchParams} />;
  }
  if (isClinic(s.niche_slug)) {
    const c = await clinicAccess(slug, ["medico", "recepcao", "financeiro"]);
    const { data: p } = await c.supabase.from("profiles").select("full_name").eq("id", c.user.id).maybeSingle();
    return <ClinicDashboard c={c} first={(p?.full_name || c.me?.name || c.user.email?.split("@")[0] || "").split(" ")[0]} sp={await searchParams} />;
  }
  if (isPet(s.niche_slug)) return <PetDashboard slug={slug} />;
  const base = await tenantBase(slug);
  const { user } = await getUser();
  const supabase = await createClient();
  const food = isFood(s.niche_slug);
  if (isStudio(s.niche_slug) || food) {
    // Layout e página rodam em paralelo: quem não é o dono é redirecionado pelo layout.
    const { data: role } = await supabase.rpc("system_role", { sid: s.id });
    if (!user || role !== "admin") return null;
    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    const first = (me?.full_name || user.email?.split("@")[0] || "").split(" ")[0];
    return food ? <FoodDashboard supabase={supabase} system={s} base={base} first={first} /> : isGym(s.niche_slug) ? <GymDashboard supabase={supabase} system={s} base={base} first={first} /> : <StudioDashboard supabase={supabase} system={s} base={base} first={first} />;
  }
  const today = todayBR();
  const since = new Date(daysAgoIso(29));
  const sinceIso = new Date(`${since.toLocaleDateString("en-CA", { timeZone: TZ })}T00:00:00-03:00`).toISOString();
  const dayStart = new Date(`${today}T00:00:00-03:00`);

  const [{ data: me }, { data: rows }, { count: clients }, { data: upcoming }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user!.id).maybeSingle(),
    supabase.from("appointments").select("id, starts_at, status, services(name,price_cents)").eq("system_id", s.id).gte("starts_at", sinceIso).order("starts_at"),
    supabase.from("system_members").select("user_id", { count: "exact", head: true }).eq("system_id", s.id).eq("role", "client"),
    supabase.from("appointments").select("id, starts_at, status, walk_in_name, services(name,price_cents), profiles(full_name)").eq("system_id", s.id).eq("status", "confirmed").gte("starts_at", new Date().toISOString()).order("starts_at").limit(4),
  ]);
  const appts = (rows ?? []) as unknown as Appt[];
  const valid = appts.filter((a) => a.status !== "canceled");

  const days = Array.from({ length: 30 }, (_, i) => new Date(since.getTime() + i * 86400000).toLocaleDateString("en-CA", { timeZone: TZ }));
  const perDay = new Map<string, { n: number; rev: number }>(days.map((d) => [d, { n: 0, rev: 0 }]));
  for (const a of valid) {
    const k = new Date(a.starts_at).toLocaleDateString("en-CA", { timeZone: TZ });
    const e = perDay.get(k);
    if (e) { e.n++; e.rev += a.services?.price_cents ?? 0; }
  }
  const counts = days.map((d) => perDay.get(d)!.n);
  const revs = days.map((d) => perDay.get(d)!.rev);
  const revenue = revs.reduce((t, v) => t + v, 0);
  const todayCount = valid.filter((a) => new Date(a.starts_at) >= dayStart && new Date(a.starts_at) < new Date(dayStart.getTime() + 86400000)).length;
  const done = appts.filter((a) => a.status === "done").length;
  const noShow = appts.filter((a) => a.status === "no_show").length;
  const attendance = done + noShow > 0 ? Math.round((done / (done + noShow)) * 100) : 100;

  const bySvc = new Map<string, number>();
  for (const a of valid) bySvc.set(a.services?.name ?? "Outro", (bySvc.get(a.services?.name ?? "Outro") ?? 0) + 1);
  const top = [...bySvc.entries()].sort((x, y) => y[1] - x[1]);
  const parts = top.slice(0, 4).map(([label, value]) => ({ label, value }));
  if (top.length > 4) parts.push({ label: "Outros", value: top.slice(4).reduce((t, x) => t + x[1], 0) });

  const first = (me?.full_name || user?.email?.split("@")[0] || "").split(" ")[0];
  const labels = [0, 7, 14, 21, 29].map((i) => days[i].slice(8) + "/" + days[i].slice(5, 7));

  const stats = [
    { label: "Hoje", value: String(todayCount), hint: todayCount === 1 ? "agendamento" : "agendamentos", spark: counts.slice(-14), tone: "bg-violet-100 text-violet-600", icon: "M8 2v3M16 2v3M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" },
    { label: "Clientes", value: String(clients ?? 0), hint: "cadastrados", spark: counts.map((_, i) => counts.slice(0, i + 1).reduce((t, v) => t + v, 0)).slice(-14), tone: "bg-sky-100 text-sky-600", icon: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" },
    { label: "Agendamentos (30 dias)", value: String(valid.length), hint: "sem cancelados", spark: counts.slice(-14), tone: "bg-emerald-100 text-emerald-600", icon: "M3 3v18h18M7 15l4-4 3 3 5-6" },
  ];

  return (
    <div className="space-y-6">
      <InstallApp card />
      {isNutri(s.niche_slug) && <TeamStrip supabase={supabase} systemId={s.id} business={s.name} slug={s.slug} root={`${base}/admin`} />}
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7 shadow-sm">
          <div className="relative z-10 max-w-md">
            <h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">👋</span></h2>
            <p className="mt-2 text-slate-600">
              {todayCount > 0 ? `Você tem ${todayCount} agendamento${todayCount > 1 ? "s" : ""} hoje. Bom trabalho!` : "Nenhum agendamento hoje ainda. Divulgue seu link e encha a agenda!"}
            </p>
            <Link href={`${base}/admin/agenda`} className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--brand-d,var(--brand))] bg-white/5 px-5 py-2.5 text-sm font-semibold brand-text transition hover:bg-white">
              Ver agenda de hoje →
            </Link>
          </div>
          <svg viewBox="0 0 320 200" className="absolute -right-4 bottom-0 hidden h-full w-[55%] sm:block" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={30 + i * 46} y={170 - (i + 1) * 20} width="30" height={(i + 1) * 20 + 30} rx="6" fill="var(--brand-d, var(--brand))" opacity={0.12 + i * 0.07} />)}
            <path d="M20 150 C90 140 150 100 210 70 S280 20 305 12" fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="5" strokeLinecap="round" />
            <path d="M285 8 L308 10 L300 32" fill="none" stroke="var(--brand-d, var(--brand))" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="card flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">Faturamento estimado (30 dias)</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(revenue)}</p>
            <p className="text-xs text-slate-400">Soma dos serviços agendados, sem cancelados</p>
          </div>
          <div className="mt-3"><Sparkline values={revs} height={64} /></div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((x) => (
          <div key={x.label} className="card p-4">
            <div className="flex items-center gap-3">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${x.tone}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d={x.icon} /></svg>
              </span>
              <div>
                <p className="text-xs text-slate-500">{x.label}</p>
                <p className="text-xl font-bold text-slate-900">{x.value} <span className="text-xs font-normal text-slate-400">{x.hint}</span></p>
              </div>
            </div>
            <div className="mt-2"><Sparkline values={x.spark} height={34} /></div>
          </div>
        ))}
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-5 w-5"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /></svg>
            </span>
            <div>
              <p className="text-xs text-slate-500">Taxa de comparecimento</p>
              <p className="text-xl font-bold text-slate-900">{attendance}%</p>
            </div>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-bg h-full rounded-full" style={{ width: `${attendance}%` }} /></div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Agendamentos nos últimos 30 dias</h3>
            <span className="brand-soft rounded-full px-3 py-1 text-xs font-semibold brand-text">30D</span>
          </div>
          <p className="text-3xl font-bold tracking-tight text-slate-900">{valid.length}</p>
          <div className="mt-2"><AreaChart values={counts} labels={labels} /></div>
        </div>
        <div className="card">
          <h3 className="mb-4 font-bold text-slate-900">Serviços mais pedidos</h3>
          {parts.length === 0 ? <p className="py-10 text-center text-sm text-slate-400">Os dados aparecem com os primeiros agendamentos.</p> : <Donut parts={parts} center={String(valid.length)} sub="agendamentos" />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Próximos agendamentos</h3>
            <Link href={`${base}/admin/agenda`} className="text-sm font-semibold brand-text">Ver todos →</Link>
          </div>
          {(upcoming ?? []).length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Nada marcado por enquanto.</p> : (
            <ul className="divide-y divide-slate-100">
              {(upcoming as unknown as Appt[]).map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <span className="brand-soft flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold brand-text">{(a.profiles?.full_name || a.walk_in_name || "C")[0]}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{a.profiles?.full_name || a.walk_in_name || "Cliente"} · {a.services?.name}</p>
                    <p className="text-xs text-slate-400">{new Date(a.starts_at).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" })} às {time(a.starts_at)}</p>
                  </div>
                  <span className="text-sm font-semibold text-emerald-600">{brl(a.services?.price_cents ?? 0)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="brand-grad relative overflow-hidden rounded-2xl p-7 text-white shadow-sm">
          <svg viewBox="0 0 200 200" className="absolute -right-10 -top-10 h-64 w-64 opacity-15" aria-hidden><circle cx="100" cy="100" r="95" fill="none" stroke="#fff" strokeWidth="14" /><circle cx="100" cy="100" r="55" fill="none" stroke="#fff" strokeWidth="14" /></svg>
          <div className="relative">
            <h3 className="text-xl font-bold">Divulgue seu link de agendamento</h3>
            <p className="mt-1 text-sm text-white/80">Coloque no Instagram e no WhatsApp para os clientes marcarem sozinhos.</p>
            <p className="mt-4 truncate rounded-xl bg-white/15 px-4 py-2.5 text-sm font-medium">{systemUrl(s.slug)}/agendar</p>
            <Link href={`${base}/agendar`} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text">Abrir página →</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
