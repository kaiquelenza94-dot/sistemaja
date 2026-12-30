import Link from "next/link";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient, getUser } from "@/lib/supabase/server";
import { clinicSite } from "@/lib/clinica-dados";
import { currentPatient } from "@/lib/paciente";
import { brl, isSample } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import Logo from "@/components/Logo";
import Flash from "@/components/estudio/Flash";
import MyVisits, { myVisits } from "@/components/clinica/MyVisits";

type Sp = Record<string, string | string[] | undefined>;
type Svc = { id: string; name: string; duration_min: number; price_cents: number; online_ok: boolean };

/** Início do site: vitrine para quem não entrou e resumo do paciente para quem entrou. Nada de saúde aparece sem login. */
export default async function Home({ slug, sp }: { slug: string; sp: Sp }) {
  const { user } = await getUser();
  return user ? <PatientHome slug={slug} sp={sp} /> : <Landing slug={slug} />;
}

const Title = ({ k, t, sub }: { k: string; t: string; sub?: string }) => <div><p className="text-xs font-bold uppercase tracking-widest brand-text">{k}</p><h2 className="font-display mt-1 text-3xl font-bold text-slate-900">{t}</h2>{sub && <p className="mt-1 text-slate-500">{sub}</p>}</div>;

async function Landing({ slug }: { slug: string }) {
  const s = await getSystem(slug), base = await tenantBase(slug), supabase = await createClient();
  const [site, { data }, { data: stats }] = await Promise.all([clinicSite(s.id), supabase.from("services").select("id, name, duration_min, price_cents, online_ok").eq("system_id", s.id).eq("active", true).order("sort"), supabase.rpc("public_stats", { sid: s.id })]);
  const services = (data ?? []) as Svc[], wa = waLink(s.whatsapp, `Olá! Vim pelo site da ${s.name}.`), st = (stats as { avg_rating: number | null; rating_count: number }[] | null)?.[0], rating = st?.avg_rating && st.rating_count >= 3 ? Number(st.avg_rating) : null;
  const nums: [string, string][] = [[String(site.doctors.length || 1), site.doctors.length === 1 ? "profissional" : "profissionais"], [rating ? `${rating.toFixed(1)} ★` : "24h", rating ? `nota média (${st!.rating_count})` : "agendamento online"], [site.insurers.length ? String(site.insurers.length) : "Particular", site.insurers.length ? "convênios aceitos" : "e reembolso"], [String(site.units.length || 1), site.units.length > 1 ? "unidades" : "unidade"]];
  return (
    <div className="space-y-16">
      <section className="vitrine-hero rounded-[2rem] px-6 py-12 sm:px-12 sm:py-16"><div className="grid items-center gap-10 lg:grid-cols-[1.3fr_1fr]">
        <div className="vitrine-in"><span className="vitrine-chip inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-200"><span className="h-2 w-2 rounded-full bg-emerald-400" /> {site.online_booking ? "Marque a sua consulta online" : "Marque pelo WhatsApp"}</span>
          <h1 className="font-display text-gradient mt-5 text-4xl font-bold leading-[1.05] sm:text-6xl">{s.name}</h1><p className="mt-4 max-w-lg text-lg text-slate-300">{s.tagline || "Cuidado com hora marcada, do jeito que você precisa."}</p>
          <div className="mt-8 flex flex-wrap gap-3">{site.online_booking && <Link href={`${base}/agendar`} className="btn px-6 py-3 text-base">Marcar consulta</Link>}{wa && <a href={wa} target="_blank" className={`${site.online_booking ? "btn-outline" : "btn"} px-6 py-3 text-base`}>WhatsApp</a>}</div>
          <p className="mt-6 text-sm text-slate-400">Já é paciente? <Link href={`${base}/entrar`} className="font-semibold brand-text hover:underline">Entre na sua área</Link></p></div>
        <div className="vitrine-in relative mx-auto hidden w-full max-w-xs sm:block"><div className="vitrine-ring mx-auto w-fit overflow-hidden rounded-[2.2rem]"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={190} /></div><div className="vitrine-chip absolute -left-12 -top-4 rounded-2xl px-4 py-3 text-sm text-slate-200 shadow-xl">📄 Receitas e exames no celular</div>{site.telehealth && <div className="vitrine-chip absolute -bottom-6 -right-10 rounded-2xl px-4 py-3 text-sm text-slate-200 shadow-xl">🎥 Também por vídeo</div>}</div></div>
        <div className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-[var(--linha)] sm:grid-cols-4">{nums.map(([v, l]) => <div key={l} className="vitrine-num px-5 py-4"><p className="text-2xl font-bold text-white">{v}</p><p className="text-xs uppercase tracking-wider text-slate-400">{l}</p></div>)}</div></section>
      {site.doctors.some((d) => !isSample(d.name)) && <section className="space-y-5"><Title k="Quem atende" t="Nossa equipe" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{site.doctors.filter((d) => !isSample(d.name)).map((d) => <div key={d.id} className="card vitrine-card flex flex-col p-6"><span className="brand-soft brand-text flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold">{d.name.replace(/^dr\(?a?\)?\.? /i, "").split(" ").filter((w) => w.length > 2).slice(0, 2).map((w) => w[0]).join("")}</span><h3 className="mt-4 font-bold text-slate-900">{d.name}</h3><p className="text-sm brand-text">{d.specialty}</p><p className="text-xs text-slate-500">{[d.council, d.rqe && `RQE ${d.rqe}`].filter(Boolean).join(" · ")}</p>{d.bio && <p className="mt-3 text-sm text-slate-600">{d.bio}</p>}<div className="mt-auto flex flex-wrap items-center gap-2 pt-4">{site.online_booking && <Link href={`${base}/agendar?pro=${d.id}`} className="btn-outline px-4 py-2 text-sm">Ver horários</Link>}{d.telehealth && <span className="badge bg-violet-100 text-violet-700">Atende por vídeo</span>}</div></div>)}</div></section>}
      {services.length > 0 && <section className="space-y-5"><Title k="Serviços" t="Consultas e procedimentos" /><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{services.map((v) => { const body = <><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{v.name}</p><p className="text-sm text-slate-500">{v.duration_min} min{v.online_ok && site.telehealth ? " · também por vídeo" : ""}</p></div>{v.price_cents > 0 && <p className="font-bold text-slate-900">{brl(v.price_cents)}</p>}</>; return site.online_booking ? <Link key={v.id} href={`${base}/agendar?servico=${v.id}`} className="card vitrine-card flex items-center gap-4 p-4">{body}</Link> : <div key={v.id} className="card flex items-center gap-4 p-4">{body}</div>; })}</div></section>}
      <section className="grid gap-4 md:grid-cols-3">{[["01", "Escolha o profissional", "Veja a especialidade, o registro e os horários livres."], ["02", "Marque em 1 minuto", "Pelo celular, a qualquer hora. A confirmação é por um link."], ["03", "Tenha tudo guardado", "Receitas, pedidos de exame e recibos ficam na sua área, só para você."]].map(([n, t, d]) => <div key={n} className="card p-6"><p className="font-display text-4xl font-bold brand-text">{n}</p><p className="mt-3 font-bold text-slate-900">{t}</p><p className="mt-1 text-sm text-slate-500">{d}</p></div>)}</section>
      <section className="grid gap-4 lg:grid-cols-2">{site.insurers.length > 0 && <div className="card p-6"><h3 className="font-bold text-slate-900">Convênios aceitos</h3><div className="mt-3 flex flex-wrap gap-2">{site.insurers.map((i) => <span key={i.id} className="badge bg-slate-100 text-slate-700">{i.name}</span>)}</div></div>}
        <div className="card p-6"><h3 className="font-bold text-slate-900">Onde estamos</h3><div className="mt-3 space-y-3 text-sm">{site.units.map((u) => <div key={u.id}><b>{u.name}</b>{u.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(u.address)}`} target="_blank" className="block text-slate-500 hover:underline">📍 {u.address}</a>}{u.phone && <span className="block text-slate-500">📞 {u.phone}</span>}</div>)}</div></div></section>
      <p className="text-center text-xs text-slate-500">{site.responsible_name && <>Responsável técnico: {site.responsible_name}{site.responsible_council ? ` · ${site.responsible_council}` : ""}. </>}Em caso de emergência, ligue 192 ou procure um pronto-socorro.</p>
    </div>
  );
}

async function PatientHome({ slug, sp }: { slug: string; sp: Sp }) {
  const { s, base, supabase, user, me } = await currentPatient(slug, "/");
  const { data: role } = await supabase.rpc("system_role", { sid: s.id });
  if (!me) return <NoPatient base={base} team={role === "admin" || role === "staff"} />;
  const [{ next }, { data: docs }, { data: an }, { data: notices }] = await Promise.all([
    myVisits(supabase, s.id, user.id), supabase.from("clinic_docs").select("id", { count: "exact" }).eq("patient_id", me.id), supabase.from("clinic_anamnesis").select("updated_at").eq("patient_id", me.id).maybeSingle(),
    supabase.from("announcements").select("id, title, body").eq("system_id", s.id).eq("active", true).order("created_at", { ascending: false }).limit(3),
  ]);
  const first = me.name.split(" ")[0], wa = waLink(s.whatsapp, `Olá! Sou ${me.name}, paciente da ${s.name}.`), todo = [!an && [`${base}/ficha`, "Preencha a sua ficha de saúde", "Leva 2 minutos e adianta a consulta."], (!me.birthday || !me.cpf) && [`${base}/perfil`, "Complete os seus dados", "Nascimento e CPF são usados em receitas e recibos."]].filter(Boolean) as [string, string, string][];
  return (
    <div className="space-y-6"><Flash sp={sp} />
      <section className="hero-grad relative overflow-hidden rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Olá, {first}! <span className="emo">👋</span></h2><p className="mt-2 max-w-md text-slate-600">{next.length ? "A sua próxima consulta está logo abaixo." : "Você não tem consulta marcada."}</p><div className="mt-5 flex flex-wrap gap-3"><Link href={`${base}/agendar`} className="btn">Marcar consulta</Link>{wa && <a href={wa} target="_blank" className="btn-outline">Falar com a recepção</a>}</div></section>
      {next.length > 0 && <MyVisits list={next.slice(0, 2)} base={base} back={base || "/"} />}
      {todo.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{todo.map(([h, t, d]) => <Link key={h} href={h} className="card border-amber-300"><b>{t} →</b><span className="block text-sm text-slate-500">{d}</span></Link>)}</div>}
      <div className="grid gap-4 sm:grid-cols-3">{[[`${base}/consultas`, "Minhas consultas", "Marcadas e anteriores"], [`${base}/saude`, "Receitas e exames", docs?.length ? `${docs.length} ${docs.length === 1 ? "documento" : "documentos"} para você` : "Documentos, exames e recibos"], [`${base}/ficha`, "Ficha de saúde", an ? "Mantenha sempre atualizada" : "Ainda não preenchida"]].map(([h, t, d]) => <Link key={h} href={h} className="card vitrine-card"><b className="text-slate-900">{t}</b><span className="block text-sm text-slate-500">{d}</span></Link>)}</div>
      {(notices ?? []).length > 0 && <div className="card"><h3 className="font-bold text-slate-900">Avisos</h3><ul className="divide-y divide-slate-100">{notices!.map((n) => <li key={n.id} className="py-2.5"><p className="font-semibold text-slate-900">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></li>)}</ul></div>}
    </div>
  );
}

export function NoPatient({ base, team }: { base: string; team?: boolean }) {
  return <div className="card mx-auto max-w-md space-y-3 text-center"><h2 className="text-xl font-bold">{team ? "Esta conta é da equipe" : "Cadastro não encontrado"}</h2><p className="text-sm text-slate-500">{team ? "A área do paciente aparece para quem entra com conta de paciente. Para trabalhar, abra o painel da clínica." : "Fale com a recepção para liberar o seu acesso."}</p>{team && <Link href={`${base}/admin`} className="btn">Abrir o painel</Link>}</div>;
}
