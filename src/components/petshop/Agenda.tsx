import Link from "next/link";
import Flash from "@/components/estudio/Flash";
import { addDays, isDate } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { REMINDER_STATUS } from "@/lib/lembretes";
import { dayRange, loadDay, loadPacks, petAdmin, petCatalog, petSettings, signPhotos, whoOf, type SP } from "@/lib/petshop-dados";
import { systemUrl } from "@/lib/tenant";
import type { PetHit } from "@/lib/actions/petshop";
import { Empty, Kpis } from "./bits";
import VisitCard from "./VisitCard";
import VisitForm from "./VisitForm";

/** Agenda do pet shop: cada horário é de um pet, com preço pelo porte. */
export default async function Agenda({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), today = todayBR(), day = isDate(one(sp.dia)) ? one(sp.dia) : today, [d0, d1] = dayRange(day), back = `${a}/agenda?dia=${day}`;
  const want = one(sp.pet), editing = one(sp.editar);
  const [list, { services, prices, infos }, { data: pros }, { data: blocks }, { count: waiting }, cfg, packs, { data: sent }, { data: picked }] = await Promise.all([
    loadDay(supabase, s.id, day), petCatalog(supabase, s.id), supabase.from("professionals").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("schedule_blocks").select("*, professionals(name)").eq("system_id", s.id).lt("starts_at", d1).gt("ends_at", d0).order("starts_at"),
    supabase.from("waitlist").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("desired_date", day).eq("status", "waiting"),
    petSettings(supabase, s.id), loadPacks(supabase, s.id), supabase.from("reminder_log").select("appointment_id, starts_at, status").eq("system_id", s.id).gte("starts_at", d0).lt("starts_at", d1),
    /^[0-9a-f-]{36}$/.test(want) ? supabase.from("pets").select("id, name, species, breed, size, coat, pet_tutors(name, phone, address)").eq("system_id", s.id).eq("status", "ativo").eq("id", want).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const photos = await signPhotos(supabase, list.map((v) => v.pet_visits?.pets?.photo_path)), reminded = new Map((sent ?? []).map((r) => [`${r.appointment_id}|${r.starts_at}`, REMINDER_STATUS[r.status]]));
  const valid = list.filter((v) => v.status !== "canceled"), edit = list.find((v) => v.id === editing && v.status === "confirmed"), ep = edit?.pet_visits;
  const hit = (p: { id: string; name: string; species: string; breed: string | null; size: string; coat: string | null; pet_tutors: { name: string; phone: string | null; address: string | null } | null } | null): PetHit | null => p && { id: p.id, name: p.name, species: p.species, breed: p.breed, size: p.size, coat: p.coat, tutor: p.pet_tutors?.name ?? "", phone: p.pet_tutors?.phone ?? null, address: p.pet_tutors?.address ?? null };
  const pet = edit ? hit(ep?.pets ?? null) : hit(picked as unknown as Parameters<typeof hit>[0]);
  const label = new Date(d0).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" });
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Pets no dia", String(valid.length), "sem os cancelados"], ["Previsto no dia", brl(valid.reduce((t, v) => t + (v.status === "no_show" ? 0 : v.status === "done" ? v.paid_cents ?? 0 : (v.pet_visits?.price_cents ?? v.services?.price_cents ?? 0) + (v.pet_visits?.taxi_fee_cents ?? 0)), 0)), "pelo porte de cada pet"], ["Fechado no dia", brl(list.filter((v) => v.status === "done").reduce((t, v) => t + (v.paid_cents ?? 0), 0)), "atendimentos encerrados"]]} />
      <div className="card flex items-center justify-between gap-2 py-3">
        <Link href={`${a}/agenda?dia=${addDays(day, -1)}`} aria-label="Dia anterior" className="btn-outline py-1.5">←</Link>
        <form className="flex items-center gap-2"><h2 className="hidden font-bold first-letter:uppercase sm:block">{label}</h2><input type="date" name="dia" defaultValue={day} key={day} aria-label="Dia" className="input w-40 py-1.5" /><button className="btn-outline py-1.5">Ir</button></form>
        <Link href={`${a}/agenda?dia=${addDays(day, 1)}`} aria-label="Próximo dia" className="btn-outline py-1.5">→</Link>
      </div>
      {(waiting ?? 0) > 0 && <Link href={`${a}/fila?dia=${day}`} className="card flex items-center justify-between border-amber-300 py-3 text-sm"><span>⏳ <b>{waiting}</b> na fila de espera deste dia.</span><span className="font-semibold brand-text">Ver fila →</span></Link>}
      <details id="marcar" key={`${edit?.id ?? "novo"}-${pet?.id ?? ""}`} className="card scroll-mt-24" open={!!edit || !!pet || !!sp.erro || !list.length}>
        <summary className="cursor-pointer font-bold">{edit ? `Alterar o horário de ${whoOf(edit).pet?.name ?? whoOf(edit).name}` : "+ Marcar horário"}</summary>
        <div className="mt-4 space-y-3">
          {edit && !ep && <p className="text-sm text-slate-500">Este horário foi marcado para {whoOf(edit).name}, sem dizer qual é o pet. Escolha o pet para ele entrar no quadro do banho.</p>}
          {services.length ? <VisitForm systemId={s.id} back={back} date={day} services={services} prices={prices} infos={infos} pros={pros ?? []} taxi={{ on: cfg.taxi_enabled, fee: cfg.taxi_fee_cents }} pet={pet}
            init={edit && { id: edit.id, service_id: edit.service_id, professional_id: edit.professional_id ?? "", date: day, time: time(edit.starts_at), price: ep?.price_cents ?? edit.services?.price_cents ?? 0, taxi: ep?.taxi ?? "nao", address: ep?.address ?? "", notes: edit.notes ?? "" }} /> : <p className="text-sm text-slate-500">Cadastre um serviço primeiro em <Link href={`${a}/servicos`} className="brand-text underline">Serviços e preços</Link>.</p>}
          {edit && <Link href={back} className="text-sm text-slate-500 hover:underline">Desistir da alteração</Link>}
        </div>
      </details>
      {(blocks ?? []).map((b) => <div key={b.id} className="card flex items-center gap-3 border-dashed p-3 text-sm text-slate-500"><b>🚫 {time(b.starts_at)} às {time(b.ends_at)}</b><span>{b.reason || "Bloqueado"} · {b.professionals?.name ?? "Todos"}</span></div>)}
      {!list.length ? <div className="card"><Empty>Nenhum pet marcado neste dia.</Empty></div> : <div className="space-y-2">{list.map((v) => <VisitCard key={v.id} v={v} s={s} packs={packs} back={back} root={a} photos={photos} notice={v.status === "confirmed" ? reminded.get(`${v.id}|${v.starts_at}`) : undefined} />)}</div>}
      <p className="text-center text-xs text-slate-400">O tutor também marca sozinho em <span className="brand-text">{systemUrl(s.slug)}/agendar</span></p>
    </div>
  );
}
