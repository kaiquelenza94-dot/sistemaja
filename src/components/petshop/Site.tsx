import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import { Stars } from "@/components/MemberBits";
import { AreaChart } from "@/components/charts";
import { askStay, cancelMyStay, saveMyData, saveMyPet } from "@/lib/actions/petshop";
import { cancelMyAppointment, leaveWaitlist, rateAppointment } from "@/lib/actions/tenant";
import { signOut } from "@/lib/actions/auth";
import { addDays, br, brShort, firstName, isDate } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, dateTime, todayBR } from "@/lib/format";
import { petCatalog, petMember, petSettings, signPhotos, type SP } from "@/lib/petshop-dados";
import { dueState, fromPrice, isPet, kg, labelOf, petAge, quote, RECORD_KINDS, SEXES, SIZE_HINT, SIZES, speciesEmoji, STAY, stayUnits, TAXI, unitWord, type MyPackage, type MyPet, type MyVisit, type Settings } from "@/lib/petshop";
import { createClient, getUser } from "@/lib/supabase/server";
import { getSystem, tenantBase } from "@/lib/tenant";
import { LoyaltyCard } from "@/components/MemberBits";
import AutoRefresh from "./AutoRefresh";
import BookForm from "./BookForm";
import { Empty, Field, Hidden, PetAvatar, petLine, Photo, small, StageBadge, StageTrack } from "./bits";
import PetForm from "./PetForm";
import PhotoUpload from "./PhotoUpload";

const Team = ({ base }: { base: string }) => <div className="card mx-auto max-w-md space-y-3 text-center"><h2 className="text-xl font-bold">Você entrou com a conta da loja</h2><p className="text-sm text-slate-500">Esta área é do tutor. Para testar, crie uma conta de cliente com outro e-mail em uma janela anônima.</p><Link href={`${base}/app`} className="btn">Ir para o painel</Link></div>;
const upcomingOf = (l: MyVisit[]) => l.filter((v) => v.status === "confirmed" && (new Date(v.starts_at) > new Date() || v.starts_at.slice(0, 10) >= addDays(todayBR(), -1) && v.stage !== "agendado")).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
const live = (v: MyVisit) => !["agendado", "entregue"].includes(v.stage);
const usable = (k: MyPackage) => k.used < k.total && (!k.expires_on || k.expires_on >= todayBR());

function Packs({ list }: { list: MyPackage[] }) {
  return <>{list.map((k) => <div key={k.id} className="border-t border-slate-100 py-3 first:border-0"><div className="flex justify-between gap-3 text-sm"><span><b>{k.name}</b><span className="text-slate-500"> · {k.pet ?? "todos os pets"}</span></span><b>{k.used} de {k.total}</b></div><div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${(k.used / k.total) * 100}%` }} /></div>{k.expires_on && <p className="mt-1 text-xs text-slate-400">Vale até {br(k.expires_on)}</p>}</div>)}</>;
}
export async function MyPackages({ slug }: { slug: string }) {
  const { me } = await petMember(slug, "/meu-plano");
  if (!me?.packages.length) return null;
  return <section className="card"><h2 className="mb-1 font-bold text-slate-900">Meus pacotes de banho</h2><Packs list={me.packages} /></section>;
}
function Row({ v, base }: { v: MyVisit; base: string }) {
  const total = v.price_cents + v.taxi_fee_cents;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold text-slate-900">{v.pet} · {v.service}</p><p className="text-sm text-slate-500">{dateTime(v.starts_at)}{v.pro ? ` · ${v.pro}` : ""}{total ? ` · ${brl(total)}` : ""}</p>{v.taxi !== "nao" && <p className="text-xs text-slate-400">🚗 {labelOf(TAXI, v.taxi)}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{live(v) ? <><StageBadge stage={v.stage} /><Link href={`${base}/acompanhar/${v.token}`} className="btn px-3 py-1.5 text-xs">Acompanhar</Link></> : <><Link href={`${base}/agendar?remarcar=${v.id}`} className="btn-outline px-3 py-1.5 text-xs">Remarcar</Link><form action={cancelMyAppointment}><Hidden v={{ id: v.id }} /><ConfirmButton message={`Cancelar o horário de ${v.pet}?`}>Cancelar</ConfirmButton></form></>}</div></div>
  );
}
const alertsOf = (pets: MyPet[], today: string) => pets.filter((p) => p.status === "ativo").flatMap((p) => { const seen = new Set<string>(); return p.vaccines.filter((v) => { const k = `${v.kind}|${v.kind === "vacina" ? v.name.toLowerCase().trim() : ""}`; if (seen.has(k)) return false; seen.add(k); return !!v.next_on && v.next_on <= addDays(today, 30); }).map((v) => ({ p, v })); });

/** Início do tutor que entrou: pets, próximo horário, vacinas e pacotes. */
export async function PetHome({ slug, sp, loyalty, notices }: { slug: string; sp: SP; loyalty: { stamps: number; every: number; rewards: number; reward: string }; notices: { id: string; title: string; body: string }[] }) {
  const { s, base, supabase, me } = await petMember(slug, ""), today = todayBR();
  if (!me) return <Team base={base} />;
  const pets = me.pets.filter((p) => p.status === "ativo"), up = upcomingOf(me.visits), now = up.find(live), due = alertsOf(pets, today), packs = me.packages.filter(usable), photos = await signPhotos(supabase, pets.map((p) => p.photo_path)), wa = s.whatsapp?.replace(/\D/g, ""), stay = me.stays.find((x) => x.status === "hospedado");
  return (
    <div className="space-y-6"><Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Olá, {firstName(me.tutor.name)}! <span className="emo">🐾</span></h2>
        <p className="mt-2 max-w-md text-slate-600">{!pets.length ? "Cadastre o seu pet para ver os preços certos e marcar o primeiro horário." : now ? `${now.pet} está com a gente agora. Acompanhe cada etapa.` : up[0] ? `Próximo horário: ${up[0].pet}, ${up[0].service}, ${dateTime(up[0].starts_at)}.` : `Que tal marcar o próximo banho de ${pets.length === 1 ? pets[0].name : "um dos seus pets"}?`}</p>
        <div className="mt-5 flex flex-wrap gap-3">{!pets.length ? <Link href={`${base}/meus-pets/novo?agendar=1`} className="btn">Cadastrar meu pet</Link> : now ? <Link href={`${base}/acompanhar/${now.token}`} className="btn">Acompanhar {now.pet}</Link> : <Link href={`${base}/agendar`} className="btn">Agendar</Link>}{wa && <a href={`https://wa.me/55${wa}`} target="_blank" className="btn-outline">Falar no WhatsApp</a>}</div></section>
      {stay && <Link href={`${base}/hotel`} className="card block border-green-300 py-3 text-sm">🏨 <b>{stay.pet}</b> está hospedado até {br(stay.ends_on)}. {stay.logs[0] ? `Último recado: ${stay.logs[0].body}` : "Os recados do dia aparecem aqui."}</Link>}
      {due.length > 0 && <section className="card border-amber-300"><h3 className="font-bold">Carteirinha pedindo atenção</h3>{due.slice(0, 5).map(({ p, v }) => { const d = dueState(v.next_on, today)!; return <Link key={v.id} href={`${base}/meus-pets/${p.id}`} className="mt-2 flex items-center justify-between gap-3 text-sm"><span>💉 {p.name}: {v.name}, {br(v.next_on!)}</span><span className={`badge ${d[1]}`}>{d[0]}</span></Link>; })}</section>}
      {pets.length > 0 && <section><div className="mb-3 flex justify-between"><h3 className="text-lg font-bold">Meus pets</h3><Link href={`${base}/meus-pets/novo`} className="text-sm font-semibold brand-text">+ Adicionar</Link></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{pets.map((p) => <Link key={p.id} href={`${base}/meus-pets/${p.id}`} className="card flex items-center gap-4 p-4"><PetAvatar url={photos.get(p.photo_path ?? "")} species={p.species} name={p.name} size={64} /><div className="min-w-0"><p className="text-lg font-bold">{p.name}</p><p className="text-sm text-slate-500">{[petLine(p), petAge(p.birthday, today)].filter(Boolean).join(" · ")}</p></div></Link>)}</div></section>}
      <section className="grid gap-4 lg:grid-cols-3"><div className="card"><div className="flex justify-between"><h3 className="font-bold">Próximos horários</h3><Link href={`${base}/meus-agendamentos`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>{up.length ? up.slice(0, 2).map((v) => <Row key={v.id} v={v} base={base} />) : <p className="py-3 text-sm text-slate-500">Nada marcado por enquanto.</p>}</div>
        <div className="card"><h3 className="mb-1 font-bold">Pacotes</h3>{packs.length ? <Packs list={packs} /> : <p className="py-3 text-sm text-slate-500">Com pacote o banho sai mais em conta. Peça à loja.</p>}</div><LoyaltyCard {...loyalty} /></section>
      {notices.length > 0 && <section className="card"><h3 className="mb-2 font-bold">Avisos</h3>{notices.slice(0, 3).map((n) => <div key={n.id} className="border-t border-slate-100 py-2.5"><p className="font-semibold">{n.title}</p><p className="text-sm text-slate-500">{n.body}</p></div>)}</section>}
    </div>
  );
}

/** Serviços na vitrine: "a partir de", porque o preço muda com o porte. */
export async function PetServices({ systemId, base }: { systemId: string; base: string }) {
  const supabase = await createClient(), [{ services, prices }, cfg] = await Promise.all([petCatalog(supabase, systemId), petSettings(supabase, systemId)]);
  const extra: [boolean, string, string, string][] = [[cfg.taxi_enabled, "🚗", "Leva e traz", `Buscamos e levamos o seu pet${cfg.taxi_area ? `: ${cfg.taxi_area}` : ""}. ${brl(cfg.taxi_fee_cents)} por viagem.`], [cfg.hotel_enabled, "🏨", "Hotel e creche", "Hospedagem com recados do dia para você acompanhar de onde estiver."], [cfg.vet_enabled, "🩺", "Veterinário", "Consulta, vacina e receita guardadas na área do seu pet."], [true, "📲", "Acompanhe ao vivo", "Um link mostra quando o banho começou e avisa quando está pronto."]];
  return <>
    <section id="servicos" className="space-y-5"><div><p className="text-xs font-bold uppercase tracking-[0.2em] brand-text">Serviços</p><h2 className="font-display mt-1 text-3xl font-bold text-slate-900">Cuidado do tamanho do seu pet</h2><p className="mt-1 text-slate-500">O preço segue o porte e o pelo. Cadastre o pet e veja o valor certo antes de marcar.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{services.map((x) => <Link key={x.id} href={`${base}/agendar?servico=${x.id}`} className="card vitrine-card flex items-center justify-between gap-4 p-4"><span className="min-w-0"><b className="block truncate text-slate-900">{x.name}</b><span className="text-sm text-slate-500">a partir de {x.duration_min} min</span></span><span className="text-right"><span className="block text-xs text-slate-400">a partir de</span><b className="text-slate-900">{fromPrice(x, prices) ? brl(fromPrice(x, prices)) : "Consulte"}</b></span></Link>)}</div></section>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{extra.filter(([x]) => x).map(([, e, t, d]) => <div key={t} className="card p-6"><p className="text-3xl">{e}</p><p className="mt-3 font-bold text-slate-900">{t}</p><p className="mt-1 text-sm text-slate-500">{d}</p></div>)}</section>
  </>;
}

export async function PetBook({ slug, sp }: { slug: string; sp: SP }) {
  const s = await getSystem(slug), base = await tenantBase(slug), { user } = await getUser(), want = one(sp.servico), path = `/agendar${want ? `?servico=${want}` : ""}`, today = todayBR();
  if (!user) {
    const { services, prices, infos } = await petCatalog(await createClient(), s.id), join = `next=${encodeURIComponent(`${base}${path}`)}`, long = infos.some((i) => i.long_coat_cents > 0 && services.some((x) => x.id === i.service_id));
    return (
      <main className="mx-auto max-w-3xl space-y-5"><div><h1 className="text-2xl font-bold">Agendar para o seu pet</h1><p className="mt-1 text-slate-500">Crie a sua conta, cadastre o pet uma vez só e escolha o horário livre.</p></div><div className="flex flex-wrap gap-3"><Link href={`${base}/entrar?cadastro=1&${join}`} className="btn">Criar conta e agendar</Link><Link href={`${base}/entrar?${join}`} className="btn-outline">Já tenho conta</Link></div>
        <section className="card"><h2 className="mb-3 font-bold">Preços por porte</h2><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><thead><tr className="text-slate-500"><th className="py-2 pr-3 text-left font-medium">Serviço</th>{SIZES.map(([k, l]) => <th key={k} className="p-2 text-right font-medium">{l}<span className="block text-xs font-normal text-slate-400">{SIZE_HINT[k]}</span></th>)}</tr></thead><tbody>{services.map((x) => <tr key={x.id} className="border-t border-slate-100"><td className="py-3 pr-3 font-semibold">{x.name}</td>{SIZES.map(([k]) => { const p = quote(x, prices, infos, { size: k, coat: null }).price; return <td key={k} className="whitespace-nowrap p-2 text-right">{p ? brl(p) : "Consulte"}</td>; })}</tr>)}</tbody></table></div>{long && <p className="mt-3 text-xs text-slate-400">Pelo longo pode ter acréscimo. O valor certo aparece quando você cadastra o pet.</p>}</section></main>
    );
  }
  const { supabase, me } = await petMember(slug, path);
  if (!me) return <Team base={base} />;
  const pets = me.pets.filter((p) => p.status === "ativo"), visit = me.visits.find((v) => v.id === one(sp.remarcar) && v.status === "confirmed" && v.stage === "agendado");
  if (!pets.length) redirect(`${base}/meus-pets/novo?agendar=1${want ? `&servico=${want}` : ""}`);
  const [{ services, prices, infos }, { data: pros }, { data: hours }, cfg, { data: old }] = await Promise.all([petCatalog(supabase, s.id), supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"), supabase.from("working_hours").select("weekday").eq("system_id", s.id), petSettings(supabase, s.id), visit ? supabase.from("appointments").select("starts_at, ends_at, professional_id").eq("id", visit.id).maybeSingle() : Promise.resolve({ data: null })]);
  const all = visit && !services.some((x) => x.id === visit.service_id) ? [...services, { id: visit.service_id, name: visit.service ?? "", duration_min: 60, price_cents: visit.price_cents }] : services;
  return (
    <main className="mx-auto max-w-3xl space-y-5"><h1 className="text-2xl font-bold">{visit ? `Remarcar ${visit.service} de ${visit.pet}` : "Agendar para o seu pet"}</h1><Flash sp={sp} />
      {visit && <p className="text-sm text-slate-500">Hoje está marcado para {dateTime(visit.starts_at)}. O horário antigo é liberado sozinho.</p>}{sp.fila && <p className="card border-green-200 bg-green-50 text-sm text-green-800">✅ Você entrou na fila de espera. A loja avisa no WhatsApp se abrir uma vaga.</p>}
      {cfg.vaccine_required && <p className="card py-3 text-sm">💉 Pedimos a carteirinha de vacina em dia. Se foi feita em outro lugar, leve no dia que a gente anota.</p>}
      {cfg.terms && <details className="card py-3 text-sm"><summary className="cursor-pointer font-semibold">Leia antes de agendar</summary><p className="mt-2 whitespace-pre-line text-slate-600">{cfg.terms}</p></details>}
      <BookForm systemId={s.id} base={base} today={today} pets={pets.map(({ id, name, species, size, coat }) => ({ id, name, species, size, coat }))} services={all} prices={prices} infos={infos} pros={pros ?? []} openDays={[...new Set((hours ?? []).map((h) => h.weekday))]} taxi={cfg.taxi_enabled ? { fee: cfg.taxi_fee_cents, area: cfg.taxi_area } : null} address={me.tutor.address ?? ""} initial={{ pet: one(sp.pet), service: want }}
        old={visit && old ? { id: visit.id, minutes: Math.round((+new Date(old.ends_at) - +new Date(old.starts_at)) / 60000), pet: visit.pet_id, service: visit.service_id, pro: old.professional_id } : undefined} /></main>
  );
}

export async function MyPets({ slug, sp }: { slug: string; sp: SP }) {
  const { base, supabase, me } = await petMember(slug, "/meus-pets"), today = todayBR();
  if (!me) return <Team base={base} />;
  const photos = await signPhotos(supabase, me.pets.map((p) => p.photo_path));
  return <div className="space-y-5"><Flash sp={sp} /><div className="flex items-center justify-between gap-3"><p className="text-sm text-slate-500">Ficha, carteirinha, fotos e atendimentos de cada um.</p><Link href={`${base}/meus-pets/novo`} className="btn shrink-0">+ Novo pet</Link></div>
    {!me.pets.length ? <div className="card"><Empty>Você ainda não cadastrou nenhum pet.</Empty></div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{me.pets.map((p) => <Link key={p.id} href={`${base}/meus-pets/${p.id}`} className={`card flex items-center gap-4 p-4 ${p.status === "ativo" ? "" : "opacity-60"}`}><PetAvatar url={photos.get(p.photo_path ?? "")} species={p.species} name={p.name} size={72} /><div className="min-w-0"><p className="text-lg font-bold">{p.name}</p><p className="text-sm text-slate-500">{[petLine(p), petAge(p.birthday, today)].filter(Boolean).join(" · ")}</p></div></Link>)}</div>}</div>;
}

export async function MyPetPage({ slug, id, sp }: { slug: string; id: string; sp: SP }) {
  const fresh = id === "novo", { s, base, supabase, me } = await petMember(slug, `/meus-pets/${fresh ? "novo" : id}`), today = todayBR();
  if (!me) return <Team base={base} />;
  const back = `${base}/meus-pets/${id}`, pet = me.pets.find((p) => p.id === id), book = one(sp.agendar) === "1", svc = one(sp.servico);
  if (fresh) return <form action={saveMyPet} className="card space-y-4"><Hidden v={{ system_id: s.id, base, back: `${back}${book ? "?agendar=1" : ""}`, ...(book ? { next: `${base}/agendar${/^[0-9a-f-]{36}$/.test(svc) ? `?servico=${svc}` : ""}` } : {}) }} /><div><h2 className="text-xl font-bold">Conte sobre o seu pet</h2><p className="text-sm text-slate-500">O porte e o pelo definem o preço. Se errar, a loja ajusta.</p></div><Flash sp={sp} /><PetForm /><button className="btn w-full sm:w-auto">{book ? "Salvar e escolher o horário" : "Salvar pet"}</button></form>;
  if (!pet) notFound();
  const photos = await signPhotos(supabase, [pet.photo_path, ...pet.photos.map((p) => p.path)]), visits = me.visits.filter((v) => v.pet_id === pet.id && v.status === "done"), w = pet.weights, active = pet.status === "ativo";
  return (
    <div className="space-y-5"><Link href={`${base}/meus-pets`} className="text-sm text-slate-500 hover:underline">← Meus pets</Link><Flash sp={sp} />
      <div className="card flex flex-wrap items-center gap-5"><PetAvatar url={photos.get(pet.photo_path ?? "")} species={pet.species} name={pet.name} size={104} /><div className="min-w-0 flex-1 basis-52 space-y-2"><h2 className="text-3xl font-bold">{pet.name}</h2><p className="text-sm text-slate-500">{[petLine(pet), labelOf(SEXES, pet.sex), petAge(pet.birthday, today), kg(pet.weight_kg)].filter(Boolean).join(" · ")}</p><PhotoUpload systemId={s.id} petId={pet.id} mode="meu" label={pet.photo_path ? "Trocar foto" : "Pôr foto"} /></div>{active && <Link href={`${base}/agendar?pet=${pet.id}`} className="btn">Agendar</Link>}</div>
      <section className="card"><div className="flex justify-between gap-3"><h3 className="font-bold">Carteirinha de vacina</h3>{pet.vaccines.length > 0 && <a href={`${base}/imprimir/petshop?carteirinha=${pet.id}`} target="_blank" className={small}>Imprimir</a>}</div>{!pet.vaccines.length ? <p className="py-3 text-sm text-slate-500">A loja anota aqui as vacinas, o vermífugo e o antipulgas.</p> : pet.vaccines.map((v, i) => { const old = pet.vaccines.slice(0, i).some((x) => x.kind === v.kind && (v.kind !== "vacina" || x.name.toLowerCase().trim() === v.name.toLowerCase().trim())), d = old ? null : dueState(v.next_on, today); return <div key={v.id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3 text-sm"><span><b>{v.name}</b><span className="block text-slate-500">{[br(v.applied_on), v.next_on && `próxima ${br(v.next_on)}`, v.vet_name].filter(Boolean).join(" · ")}</span></span>{d && <span className={`badge ${d[1]}`}>{d[0]}</span>}</div>; })}</section>
      {pet.records.length > 0 && <section className="card"><h3 className="font-bold">Veterinário</h3>{pet.records.map((r) => <div key={r.id} className="space-y-1 border-t border-slate-100 py-3 text-sm"><div className="flex justify-between gap-3"><b>{labelOf(RECORD_KINDS, r.kind)} · {br(r.occurred_on)}</b>{r.prescription && <a href={`${base}/imprimir/petshop?receita=${r.id}`} target="_blank" className={small}>Abrir receita</a>}</div><p className="text-slate-500">{[r.vet, r.crmv && `CRMV ${r.crmv}`, r.return_on && `retorno em ${br(r.return_on)}`].filter(Boolean).join(" · ")}</p>{r.diagnosis && <p className="whitespace-pre-line"><b>Diagnóstico:</b> {r.diagnosis}</p>}{r.conduct && <p className="whitespace-pre-line"><b>Orientações:</b> {r.conduct}</p>}{r.prescription && <p className="whitespace-pre-line"><b>Receita:</b> {r.prescription}</p>}</div>)}</section>}
      {pet.photos.length > 0 && <section className="card"><h3 className="mb-3 font-bold">Antes e depois</h3><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{pet.photos.slice(0, 24).map((p) => <figure key={p.path}><Photo src={photos.get(p.path)} alt={`${pet.name}, ${p.kind}`} /><figcaption className="mt-1 text-xs text-slate-500">{p.kind === "antes" ? "Antes" : "Depois"} · {brShort(p.taken_on)}</figcaption></figure>)}</div></section>}
      {w.length > 1 && <section className="card"><h3 className="font-bold">Peso</h3><p className="text-3xl font-bold">{kg(w.at(-1)!.weight_kg)}</p><AreaChart values={w.map((x) => Number(x.weight_kg))} labels={[w[0], w.at(-1)!].map((x) => brShort(x.measured_on))} /></section>}
      {visits.length > 0 && <section className="card"><h3 className="font-bold">Últimos atendimentos</h3>{visits.slice(0, 8).map((v) => <p key={v.id} className="border-t border-slate-100 py-2.5 text-sm">{v.service} <span className="text-slate-500">· {dateTime(v.starts_at)}{v.pro ? ` · ${v.pro}` : ""}</span></p>)}</section>}
      <details className="card" open={!!sp.erro}><summary className="cursor-pointer font-bold">Alterar a ficha</summary><form action={saveMyPet} className="mt-4 space-y-4"><Hidden v={{ system_id: s.id, base, id: pet.id, back }} /><PetForm pet={pet} /><button className="btn">Salvar</button></form></details></div>
  );
}

export async function MyVisits({ slug, sp }: { slug: string; sp: SP }) {
  const { s, base, supabase, user, me } = await petMember(slug, "/meus-agendamentos");
  if (!me) return <Team base={base} />;
  const up = upcomingOf(me.visits), past = me.visits.filter((v) => !up.includes(v)), { data: fila } = await supabase.from("waitlist").select("id, desired_date, period, services(name)").eq("system_id", s.id).eq("client_id", user.id).eq("status", "waiting").order("desired_date");
  const tag = (v: MyVisit) => ({ canceled: "Cancelado", no_show: "Faltou", done: "Realizado", confirmed: "Encerrado" })[v.status];
  return (
    <div className="space-y-6"><Flash sp={sp} />{sp.agendado && <p className="card border-green-200 bg-green-50 text-green-800">✅ Horário marcado! Esperamos vocês.</p>}{sp.remarcado && <p className="card border-green-200 bg-green-50 text-green-800">✅ Horário remarcado!</p>}
      {(fila ?? []).length > 0 && <section className="card"><h2 className="mb-2 font-bold">Fila de espera</h2>{fila!.map((f) => <div key={f.id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2 text-sm"><span>{br(f.desired_date)} · {(f.services as unknown as { name: string } | null)?.name ?? "Qualquer serviço"}</span><form action={leaveWaitlist}><Hidden v={{ id: f.id }} /><button className="btn-danger">Sair da fila</button></form></div>)}</section>}
      <section className="card"><div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Próximos horários</h2><Link href={`${base}/agendar`} className="btn py-2">Agendar</Link></div>{up.length ? <div className="divide-y divide-slate-100">{up.map((v) => <Row key={v.id} v={v} base={base} />)}</div> : <p className="py-3 text-sm text-slate-500">Nenhum horário marcado.</p>}</section>
      <section className="card"><h2 className="mb-1 font-bold">Histórico</h2>{past.length ? <div className="divide-y divide-slate-100">{past.map((v) => <div key={v.id} className="space-y-2 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">{v.pet} · {v.service} <span className="badge ml-1 bg-slate-100 text-slate-600">{tag(v)}</span></p><p className="text-sm text-slate-500">{dateTime(v.starts_at)}{v.pro ? ` · ${v.pro}` : ""}</p></div><Link href={`${base}/agendar?pet=${v.pet_id}&servico=${v.service_id}`} className="btn-outline px-3 py-1.5 text-xs">Agendar de novo</Link></div>
        {v.status === "done" && (v.rating ? <Stars value={v.rating} /> : <form action={rateAppointment} className="flex flex-wrap items-center gap-2"><Hidden v={{ id: v.id }} /><span className="text-sm text-slate-500">Como foi?</span><select name="rating" aria-label="Nota" defaultValue="5" className="input w-auto py-1.5 text-sm">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select><input name="review" aria-label="Comentário" maxLength={200} placeholder="Comentário (opcional)" className="input min-w-0 flex-1 py-1.5 text-sm" /><button className="btn px-3 py-1.5 text-xs">Avaliar</button></form>)}</div>)}</div> : <p className="py-3 text-sm text-slate-500">Os atendimentos aparecem aqui.</p>}</section></div>
  );
}

export async function HotelSite({ slug, sp }: { slug: string; sp: SP }) {
  const s = await getSystem(slug);
  if (!isPet(s.niche_slug)) notFound();
  const base = await tenantBase(slug), supabase = await createClient(), { user } = await getUser(), cfg: Settings = await petSettings(supabase, s.id), today = todayBR();
  if (!cfg.hotel_enabled) notFound();
  const from = isDate(one(sp.de)) && one(sp.de) >= today ? one(sp.de) : addDays(today, 1), to = isDate(one(sp.ate)) && one(sp.ate) >= from ? one(sp.ate) : addDays(from, 1), me = user ? (await petMember(slug, "/hotel")).me : null;
  const { data } = await supabase.rpc("pet_rooms_free", { p_system: s.id, p_from: from, p_to: to }), rooms = (data ?? []) as { id: string; name: string; kind: string; daily_cents: number; description: string | null; free: number }[], pets = me?.pets.filter((p) => p.status === "ativo") ?? [], ok = rooms.filter((r) => r.free > 0 && (r.kind === "creche" || to > from));
  return (
    <div className="space-y-6"><Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-7"><h1 className="font-display text-3xl font-bold sm:text-4xl">Hotel e creche</h1><p className="mt-2 max-w-lg text-slate-600">Escolha as datas, veja as vagas e peça a reserva. Durante a hospedagem os recados do dia aparecem aqui.</p>
        <form className="mt-5 flex flex-wrap items-end gap-3"><Field label="Entrada"><input type="date" name="de" min={today} defaultValue={from} required className="input" /></Field><Field label="Saída"><input type="date" name="ate" min={today} defaultValue={to} required className="input" /></Field><button className="btn">Ver vagas</button></form></section>
      {me && me.stays.length > 0 && <section className="space-y-3"><h2 className="text-lg font-bold">Minhas reservas</h2>{me.stays.slice(0, 10).map((x) => { const n = stayUnits(x.kind, x.starts_on, x.ends_on), [l, tone] = STAY[x.status]; return <div key={x.id} className="card space-y-2 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{x.pet} · {x.room}</p><p className="text-sm text-slate-500">{br(x.starts_on)} a {br(x.ends_on)} · {n} {unitWord(x.kind, n)} · {brl(n * x.daily_cents)}</p></div><span className={`badge ${tone}`}>{x.status === "pedido" ? "Aguardando a loja" : l}</span></div>{x.logs.map((g, i) => <p key={i} className="border-t border-slate-100 pt-2 text-sm"><span className="text-xs text-slate-400">{dateTime(g.at)}</span><br />{g.body}</p>)}{["pedido", "reservado"].includes(x.status) && x.starts_on > today && <form action={cancelMyStay}><Hidden v={{ base, id: x.id, back: `${base}/hotel` }} /><ConfirmButton message="Cancelar esta reserva?">Cancelar</ConfirmButton></form>}</div>; })}</section>}
      <section className="space-y-3"><h2 className="text-lg font-bold">Vagas de {br(from)} a {br(to)}</h2><div className="grid gap-3 sm:grid-cols-2">{rooms.map((r) => { const n = stayUnits(r.kind, from, to); return <div key={r.id} className="card p-5"><div className="flex justify-between gap-3"><b>{r.name}</b><span className={`badge ${r.free ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{r.free ? r.free === 1 ? "Última vaga" : `${r.free} vagas` : "Lotado"}</span></div>{r.description && <p className="mt-1 text-sm text-slate-500">{r.description}</p>}<p className="mt-3 text-2xl font-extrabold brand-text">{brl(r.daily_cents)}<span className="text-sm font-normal text-slate-500"> por {unitWord(r.kind, 1)}</span></p><p className="text-sm text-slate-500">{n} {unitWord(r.kind, n)}: {brl(n * r.daily_cents)}</p></div>; })}</div></section>
      {cfg.hotel_rules && <section className="card"><h2 className="font-bold">Antes de trazer</h2><p className="mt-2 whitespace-pre-line text-sm text-slate-600">{cfg.hotel_rules}</p></section>}
      {!user ? <Link href={`${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/hotel?de=${from}&ate=${to}`)}`} className="btn w-full py-3 sm:w-auto">Criar conta e pedir a reserva</Link> : !me ? null : !pets.length ? <Link href={`${base}/meus-pets/novo`} className="btn">Cadastrar meu pet primeiro</Link> : ok.length > 0 && <form action={askStay} className="card grid gap-3 sm:grid-cols-2"><Hidden v={{ system_id: s.id, base, from, to, back: `${base}/hotel?de=${from}&ate=${to}` }} /><h2 className="font-bold sm:col-span-2">Pedir a reserva</h2>
        <Field label="Pet"><select name="pet_id" className="input">{pets.map((p) => <option key={p.id} value={p.id}>{speciesEmoji(p.species)} {p.name}</option>)}</select></Field><Field label="Acomodação"><select name="room_id" className="input">{ok.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field><Field label="Comida"><input name="food" maxLength={300} placeholder="Marca, quantidade e horários" className="input" /></Field><Field label="Remédios"><input name="meds" maxLength={300} placeholder="Se toma algum" className="input" /></Field><Field label="Observações" className="sm:col-span-2"><input name="notes" maxLength={500} className="input" /></Field><button className="btn sm:col-span-2">Pedir reserva de {br(from)} a {br(to)}</button><p className="text-xs text-slate-400 sm:col-span-2">A loja confere e confirma. Nada é cobrado agora.</p></form>}
    </div>
  );
}

export async function PetProfile({ slug, sp }: { slug: string; sp: SP }) {
  const { s, base, user, me } = await petMember(slug, "/perfil");
  if (!me) return <Team base={base} />;
  return <div className="max-w-xl space-y-6"><Flash sp={sp} /><form action={saveMyData} className="card grid gap-3"><Hidden v={{ system_id: s.id, base, back: `${base}/perfil` }} /><h2 className="font-bold">Meus dados</h2><Field label="Nome"><input name="name" required minLength={2} defaultValue={me.tutor.name} className="input" /></Field><Field label="WhatsApp"><input name="phone" inputMode="tel" defaultValue={me.tutor.phone ?? ""} placeholder="(11) 99999-9999" className="input" /></Field><Field label="Endereço (para o leva e traz)"><input name="address" defaultValue={me.tutor.address ?? ""} className="input" /></Field><Field label="Outra pessoa que pode buscar o pet"><input name="second_contact" defaultValue={me.tutor.second_contact ?? ""} placeholder="Nome e telefone" className="input" /></Field><Field label="E-mail"><input value={user.email ?? ""} disabled className="input opacity-60" /></Field><button className="btn">Salvar</button></form><form action={signOut}><Hidden v={{ next: base || "/" }} /><button className="btn-outline">Sair da conta</button></form></div>;
}

type Track = { pet: string; species: string; service: string | null; kind: string | null; starts_at: string; ends_at: string; status: string; stage: string; times: Record<string, string>; taxi: string };
export async function TrackPage({ slug, token }: { slug: string; token: string }) {
  const s = await getSystem(slug);
  if (!isPet(s.niche_slug) || !/^[0-9a-f-]{36}$/.test(token)) notFound();
  const base = await tenantBase(slug), { data } = await (await createClient()).rpc("pet_track", { p_system: s.id, p_token: token }), t = data as Track | null, wa = s.whatsapp?.replace(/\D/g, "");
  if (!t) return <div className="card mx-auto max-w-md space-y-3 text-center"><h2 className="text-xl font-bold">Este link já não vale</h2><p className="text-sm text-slate-500">O acompanhamento fica no ar no dia do atendimento.</p><Link href={base || "/"} className="btn">Ir para o início</Link></div>;
  const off = ["canceled", "no_show"].includes(t.status), title = off ? "Este horário foi cancelado" : t.status === "done" || t.stage === "entregue" ? `${t.pet} já foi para casa` : t.stage === "pronto" ? `${t.pet} está pronto!` : t.stage === "agendado" ? `Esperando ${t.pet} chegar` : `${t.pet} está em boas mãos`;
  return (
    <div className="mx-auto max-w-md space-y-5 py-2"><AutoRefresh seconds={30} />
      <div className="hero-grad rounded-3xl border border-slate-200 p-7 text-center"><p className="text-6xl" aria-hidden>{speciesEmoji(t.species)}</p><h1 className="font-display mt-3 text-3xl font-bold">{title}</h1><p className="mt-1 text-slate-600">{t.service} · {dateTime(t.starts_at)}</p>{t.stage === "pronto" && t.status === "confirmed" && <p className="mt-2 font-semibold brand-text">{["levar", "ambos"].includes(t.taxi) ? "Já vai sair para a entrega 🚗" : "Pode vir buscar 🛁✨"}</p>}</div>
      {!off && <div className="card"><StageTrack kind={t.kind} stage={t.status === "done" ? "entregue" : t.stage} times={t.times} /></div>}
      {wa && <a href={`https://wa.me/55${wa}`} target="_blank" className="btn-outline w-full justify-center">Falar com a loja</a>}<p className="text-center text-xs text-slate-400">A página se atualiza sozinha.</p></div>
  );
}
