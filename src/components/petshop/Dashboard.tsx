import Link from "next/link";
import { AreaChart, Donut, Sparkline } from "@/components/charts";
import CopyButton from "@/components/CopyButton";
import InstallApp from "@/components/InstallApp";
import { allRows } from "@/lib/estudio-dados";
import { addDays, brShort, firstName } from "@/lib/estudio";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { dayRange, loadDay, loadNotices, petAdmin, petSettings, whoOf } from "@/lib/petshop-dados";
import { labelOf, SIZES, speciesEmoji } from "@/lib/petshop";
import { systemUrl } from "@/lib/tenant";
import { Empty, StageBadge } from "./bits";

export default async function Dashboard({ slug }: { slug: string }) {
  const { s, a, supabase, user } = await petAdmin(slug), today = todayBR(), days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)), since = dayRange(days[0])[0], until = dayRange(today)[1];
  const [{ data: me }, day, month, cash, { count: pets }, notices, cfg, { count: inside }, { count: asks }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(), loadDay(supabase, s.id, today),
    allRows<{ starts_at: string; status: string; services: { name: string } | null; pet_visits: { pets: { size: string } | null } | null }>((x, y) => supabase.from("appointments").select("starts_at, status, services(name), pet_visits(pets(size))").eq("system_id", s.id).gte("starts_at", since).lt("starts_at", until).neq("status", "canceled").order("id").range(x, y)),
    allRows<{ amount_cents: number; occurred_on: string }>((x, y) => supabase.from("cash_entries").select("amount_cents, occurred_on").eq("system_id", s.id).eq("kind", "in").gte("occurred_on", days[0]).order("id").range(x, y)),
    supabase.from("pets").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "ativo"), loadNotices(supabase, s), petSettings(supabase, s.id),
    supabase.from("pet_stays").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "hospedado"), supabase.from("pet_stays").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("status", "pedido"),
  ]);
  const list = day.filter((v) => v.status !== "canceled"), open = list.filter((v) => v.status === "confirmed"), ready = open.filter((v) => v.pet_visits?.stage === "pronto").length, working = open.filter((v) => v.pet_visits && !["agendado", "pronto", "entregue"].includes(v.pet_visits.stage)).length;
  const per = days.map((d) => month.filter((x) => new Date(x.starts_at).toLocaleDateString("en-CA", { timeZone: TZ }) === d).length), income = days.map((d) => cash.filter((x) => x.occurred_on === d).reduce((t, x) => t + x.amount_cents, 0));
  const by = new Map<string, number>(), size = new Map<string, number>();
  for (const x of month) { by.set(x.services?.name ?? "Outro", (by.get(x.services?.name ?? "Outro") ?? 0) + 1); const z = x.pet_visits?.pets?.size; if (z) size.set(z, (size.get(z) ?? 0) + 1); }
  const top = [...by].sort((x, y) => y[1] - x[1]).map(([label, value]) => ({ label, value })), parts = top.length > 5 ? [...top.slice(0, 4), { label: "Outros", value: top.slice(4).reduce((t, p) => t + p.value, 0) }] : top;
  const vac = notices.filter((n) => n.kind === "vacina").length, first = firstName(me?.full_name || user.email?.split("@")[0] || "");
  const stats: [string, string, string, string][] = [["Pets hoje", String(list.length), working ? `${working} em atendimento agora` : ready ? `${ready} ${ready === 1 ? "pronto" : "prontos"} para buscar` : "veja o quadro do banho", `${a}/banho`], ["Pets cadastrados", String(pets ?? 0), "ativos", `${a}/pets`], ["Avisos para mandar", String(notices.length), vac ? `${vac} de vacina` : "vacina, banho, aniversário", `${a}/retornos`],
    cfg.hotel_enabled ? ["Hospedados agora", String(inside ?? 0), asks ? `${asks} ${asks === 1 ? "pedido novo" : "pedidos novos"}` : "nenhum pedido novo", `${a}/hotel`] : ["Prontos para buscar", String(ready), "avise os tutores", `${a}/banho`]];
  return (
    <div className="space-y-6">
      <InstallApp card />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="hero-grad rounded-3xl border border-slate-200 p-7 shadow-sm"><h2 className="text-4xl font-bold tracking-tight text-slate-900">Olá, {first}! <span className="emo">🐾</span></h2><p className="mt-2 max-w-md text-slate-600">{list.length ? `Hoje ${list.length === 1 ? "tem 1 pet marcado" : `são ${list.length} pets marcados`}${ready ? ` e ${ready} já ${ready === 1 ? "está pronto" : "estão prontos"}` : ""}. Bom trabalho!` : "Nenhum pet marcado hoje ainda. Divulgue o link e encha a agenda!"}</p><div className="mt-5 flex flex-wrap gap-3"><Link href={`${a}/banho`} className="btn">Abrir o quadro do banho</Link><Link href={`${a}/agenda`} className="btn-outline">Marcar horário</Link></div></div>
        <Link href={`${a}/caixa`} className="card flex flex-col justify-between"><div><p className="text-sm font-medium text-slate-500">Recebido em 30 dias</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{brl(income.reduce((t, x) => t + x, 0))}</p><p className="text-xs text-slate-400">Entradas do caixa</p></div><div className="mt-3"><Sparkline values={income} height={64} /></div></Link>
      </div>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{stats.map(([l, v, h, href]) => <Link key={l} href={href} className="card p-5"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-400">{h}</p></Link>)}</div>
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"><div className="card"><h3 className="font-bold text-slate-900">Atendimentos nos últimos 30 dias</h3><p className="mt-2 text-3xl font-bold">{per.reduce((t, x) => t + x, 0)}</p><div className="mt-2"><AreaChart values={per} labels={[0, 7, 14, 21, 29].map((i) => brShort(days[i]))} /></div>{size.size > 0 && <p className="mt-2 text-xs text-slate-500">Por porte: {SIZES.filter(([k]) => size.has(k)).map(([k]) => `${labelOf(SIZES, k).toLowerCase()} ${size.get(k)}`).join(", ")}</p>}</div>
        <div className="card"><h3 className="mb-4 font-bold text-slate-900">Serviços mais pedidos</h3>{parts.length ? <Donut parts={parts} center={String(month.length)} sub="atendimentos" /> : <p className="py-10 text-center text-sm text-slate-400">Aparece com o primeiro atendimento.</p>}</div></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Pets de hoje</h3><Link href={`${a}/agenda`} className="text-sm font-semibold brand-text">Ver agenda →</Link></div>{!list.length && <Empty>Dia livre.</Empty>}{list.slice(0, 7).map((v) => { const w = whoOf(v); return <Link key={v.id} href={w.pet ? `${a}/pets/${w.pet.id}` : `${a}/agenda`} className="flex items-center gap-3 border-t border-slate-100 py-3 text-sm"><b className="brand-text">{time(v.starts_at)}</b><span className="min-w-0 flex-1 truncate">{w.pet ? `${speciesEmoji(w.pet.species)} ${w.pet.name}` : w.name}<span className="text-slate-400"> · {v.services?.name}</span></span>{v.pet_visits && <StageBadge stage={v.pet_visits.stage} />}</Link>; })}</div>
        <div className="card"><div className="mb-2 flex justify-between"><h3 className="font-bold">Avisos para mandar</h3><Link href={`${a}/retornos`} className="text-sm font-semibold brand-text">Ver todos →</Link></div>{!notices.length && <Empty>Tudo em dia.</Empty>}{notices.slice(0, 7).map((n) => <Link key={n.key} href={`${a}/retornos?t=${n.kind}`} className="block border-t border-slate-100 py-3 text-sm"><b>{n.pet}</b> <span className="text-slate-500">{n.title}</span></Link>)}</div>
      </div>
      <div className="brand-grad flex flex-wrap items-center justify-between gap-4 rounded-2xl p-7 text-white"><div className="min-w-0"><h3 className="text-xl font-bold">Agendamento online ligado</h3><p className="mt-1 text-sm text-white/80">O tutor cadastra o pet, vê o preço pelo porte e escolhe o horário livre.</p></div><CopyButton text={`${systemUrl(s.slug)}/agendar`} label="Copiar link" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold brand-text" /></div>
    </div>
  );
}
