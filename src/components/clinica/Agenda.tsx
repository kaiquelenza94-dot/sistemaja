import Link from "next/link";
import type { ClinicCtx } from "@/lib/clinica-dados";
import { asAppts, clinicSettings, dayRange, loadPlaces, loadStaff } from "@/lib/clinica-dados";
import { APPT_COLS, apptState, fillClinic, visitLabel, type Appt } from "@/lib/clinica";
import { flow, checkout, undoCheckout } from "@/lib/actions/clinica";
import { addDays, firstName, isDate } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { TZ, brl, time, todayBR } from "@/lib/format";
import { PAY_METHODS, payLabel, waLink } from "@/lib/whatsapp";
import { systemUrl } from "@/lib/tenant";
import ConfirmButton from "@/components/ConfirmButton";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import VisitForm, { type VisitData } from "@/components/clinica/VisitForm";
import { Hidden, Kpis, small } from "@/components/clinica/bits";

export async function visitData(c: ClinicCtx) {
  const [staff, places, st, { data: services }, { data: insurers }] = await Promise.all([
    loadStaff(c.supabase, c.s.id), loadPlaces(c.supabase, c.s.id), clinicSettings(c.supabase, c.s.id),
    c.supabase.from("services").select("id, name, duration_min, online_ok").eq("system_id", c.s.id).eq("active", true).order("sort").order("name"),
    c.supabase.from("clinic_insurers").select("id, name").eq("system_id", c.s.id).eq("active", true).order("name"),
  ]);
  const doctors = staff.filter((p) => p.active && p.job === "medico").map(({ id, name, specialty, service_ids, telehealth }) => ({ id, name, specialty, service_ids, telehealth }));
  return { settings: st, form: { services: services ?? [], doctors, units: places.units.filter((u) => u.active).map(({ id, name }) => ({ id, name })), rooms: places.rooms.filter((r) => r.active).map(({ id, name, unit_id }) => ({ id, name, unit_id })), insurers: insurers ?? [], telehealth: st.telehealth } as VisitData };
}

/** Agenda da clínica: por dia, profissional e unidade, da chegada ao recebimento. */
export default async function Agenda({ c, sp }: { c: ClinicCtx; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, base, supabase } = c, today = todayBR(), day = isDate(one(sp.dia)) ? one(sp.dia) : today, unit = one(sp.unidade), edit = one(sp.editar);
  // Quem atende abre a própria agenda; pode olhar a dos outros no filtro
  const pro = one(sp.pro) || (c.doctor && !c.owner && c.me ? c.me.id : "todos"), [from, to] = dayRange(day), here = `${a}/agenda?dia=${day}&pro=${pro}&unidade=${unit}`;
  const [{ settings, form }, { data: rows }, { data: blocks }, { data: picked }, { data: prices }] = await Promise.all([
    visitData(c),
    supabase.from("appointments").select(APPT_COLS).eq("system_id", s.id).gte("starts_at", from).lt("starts_at", to).order("starts_at"),
    supabase.from("schedule_blocks").select("id, starts_at, ends_at, reason, professional_id, professionals(name)").eq("system_id", s.id).lt("starts_at", to).gt("ends_at", from).order("starts_at"),
    one(sp.paciente) ? supabase.from("patients").select("id, name, phone, insurer_id").eq("id", one(sp.paciente)).eq("system_id", s.id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("clinic_insurer_prices").select("insurer_id, service_id, price_cents").eq("system_id", s.id),
  ]);
  const all = asAppts(rows), list = all.filter((x) => (pro === "todos" || x.professional_id === pro) && (!unit || x.unit_id === unit)), live = list.filter((x) => x.status !== "canceled");
  const ed = list.find((x) => x.id === edit && x.status === "confirmed"), price = new Map((prices ?? []).map((p) => [`${p.insurer_id}${p.service_id}`, p.price_cents as number]));
  const chart = c.doctor, take = c.can(["recepcao", "financeiro"]), front = c.can(["medico", "recepcao"]);
  const label = new Date(`${day}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" });
  const go = (d: string) => `${a}/agenda?dia=${d}&pro=${pro}&unidade=${unit}`;
  const Step = ({ x, step, text, ask }: { x: Appt; step: string; text: string; ask?: string }) => <form action={flow}><Hidden v={{ system_id: s.id, id: x.id, step, back: here }} />{ask ? <ConfirmButton message={ask} className={small}>{text}</ConfirmButton> : <button className={["chegou", "entrou"].includes(step) ? "btn px-3 py-1.5 text-xs" : small}>{text}</button>}</form>;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Consultas no dia", String(live.length), "Sem contar canceladas"], ["Confirmadas", String(live.filter((x) => x.client_confirmed_at).length), `${live.filter((x) => x.status === "confirmed" && !x.client_confirmed_at).length} aguardando resposta`], ["Na recepção", String(live.filter((x) => x.status === "confirmed" && x.arrived_at && !x.started_at).length), "Esperando para entrar"], ["Atendidas", String(live.filter((x) => x.status === "done").length), `${live.filter((x) => x.status === "no_show").length} faltas`]]} />
      <div className="card flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex items-center gap-2"><Link href={go(addDays(day, -1))} aria-label="Dia anterior" className="btn-outline py-1.5">←</Link><Link href={go(today)} className="btn-outline py-1.5">Hoje</Link><Link href={go(addDays(day, 1))} aria-label="Próximo dia" className="btn-outline py-1.5">→</Link></div>
        <h2 className="font-bold first-letter:uppercase">{label}</h2>
        <form className="flex flex-wrap items-center gap-2"><input type="date" name="dia" defaultValue={day} aria-label="Dia" className="input w-40 py-1.5" />
          <select name="pro" defaultValue={pro} aria-label="Profissional" className="input w-44 py-1.5"><option value="todos">Todos os profissionais</option>{form.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          {form.units.length > 1 && <select name="unidade" defaultValue={unit} aria-label="Unidade" className="input w-40 py-1.5"><option value="">Todas as unidades</option>{form.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}
          <button className="btn-outline py-1.5">Ver</button></form>
      </div>
      {front && (ed ? <div className="card space-y-3"><div className="flex items-center justify-between"><h3 className="font-bold">Remarcar ou mudar a consulta</h3><Link href={here} className="text-sm brand-text">Fechar</Link></div>
        <VisitForm key={ed.id} systemId={s.id} back={here} data={form} initial={{ id: ed.id, patient: { id: ed.patient_id, name: ed.patients?.name ?? "" }, service_id: ed.service_id, professional_id: ed.professional_id, unit_id: ed.unit_id, room_id: ed.room_id, insurer_id: ed.insurer_id, visit_kind: ed.visit_kind, online: ed.online, date: day, time: time(ed.starts_at) }} /></div>
        : <details className="card" open={!!picked || (!!sp.erro && !edit)}><summary className="cursor-pointer font-bold">+ Marcar consulta</summary><div className="mt-4"><VisitForm key={`${day}${pro}`} systemId={s.id} back={here} data={form} initial={{ patient: picked, insurer_id: picked?.insurer_id, date: day < today ? today : day, professional_id: pro === "todos" ? undefined : pro, unit_id: unit || undefined }} /></div></details>)}
      {(blocks ?? []).filter((b) => pro === "todos" || !b.professional_id || b.professional_id === pro).map((b) => <div key={b.id} className="card flex gap-3 border-dashed p-3 text-sm text-slate-500"><b>🚫 {time(b.starts_at)} às {time(b.ends_at)}</b><span>{b.reason || "Bloqueado"} · {(b.professionals as unknown as { name: string } | null)?.name ?? "Toda a clínica"}</span></div>)}
      {list.length === 0 && <p className="card text-center text-slate-500">Nenhuma consulta nesse dia.</p>}
      <div className="space-y-3">{list.map((x) => {
        const [t, tone] = apptState(x), open = x.status === "confirmed", past = new Date(x.starts_at) < new Date(), name = x.patients?.name ?? "Paciente", tab = x.insurer_id ? price.get(`${x.insurer_id}${x.service_id}`) ?? 0 : 0;
        const place = x.online ? "Teleconsulta" : [form.units.length > 1 && x.clinic_units?.name, x.clinic_rooms?.name].filter(Boolean).join(" · ");
        const msg = waLink(x.patients?.phone, fillClinic(settings.confirm_text, { name, clinic: s.name, starts_at: x.starts_at, link: `${systemUrl(s.slug)}/confirmar/${x.confirm_token}` }));
        return (
          <div key={x.id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <p className="w-14 text-lg font-bold brand-text">{time(x.starts_at)}</p>
              <div className="min-w-48 flex-1"><p className="font-semibold"><Link href={`${a}/pacientes/${x.patient_id}`} className="hover:underline">{name}</Link>{x.visit_kind && x.visit_kind !== "consulta" && <span className="badge ml-2 bg-slate-100 text-slate-600">{visitLabel(x.visit_kind)}</span>}</p>
                <p className="text-sm text-slate-500">{[x.services?.name, x.professionals?.name, place, x.clinic_insurers?.name ?? "Particular"].filter(Boolean).join(" · ")}</p></div>
              <span className={`badge ${tone}`}>{t}</span>
              {x.paid_cents !== null && <span className="text-sm text-slate-500">{x.paid_cents > 0 ? `${brl(x.paid_cents)} · ${payLabel(x.payment_method)}` : "Convênio lançado"}</span>}
              <WhatsAppButton compact label={open && !past && !x.client_confirmed_at ? "Pedir confirmação" : "Conversar"} href={open && !past && !x.client_confirmed_at ? msg : waLink(x.patients?.phone, `Olá, ${firstName(name)}! Aqui é da ${s.name}. `)} />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              {front && open && !x.arrived_at && !x.online && <Step x={x} step="chegou" text="Chegou" />}
              {front && open && !x.started_at && (x.arrived_at || x.online) && <Step x={x} step="entrou" text="Iniciar atendimento" />}
              {chart && x.status !== "canceled" && x.status !== "no_show" && (c.me?.id === x.professional_id || settings.share_records) && <Link href={`${a}/pacientes/${x.patient_id}?aba=prontuario&consulta=${x.id}`} className="btn px-3 py-1.5 text-xs">Abrir prontuário</Link>}
              {open && x.online && x.meet_url && <a href={x.meet_url} target="_blank" rel="noopener" className="btn px-3 py-1.5 text-xs">Entrar no vídeo</a>}
              {open && x.online && !x.meet_url && <Link href={`${a}/teleconsulta`} className={small}>Colocar o link do vídeo</Link>}
              {front && open && !x.client_confirmed_at && <Step x={x} step="confirmou" text="Confirmou ✓" />}
              {front && open && <Step x={x} step="terminou" text="Encerrar" />}
              {front && open && <Link href={`${here}&editar=${x.id}`} className={small}>Remarcar</Link>}
              {front && open && past && <Step x={x} step="faltou" text="Faltou" />}
              {front && open && <Step x={x} step="cancelou" text="Cancelar" ask={`Cancelar a consulta de ${firstName(name)}?`} />}
              {front && !open && x.paid_cents === null && <Step x={x} step="reabrir" text="Reabrir" />}
              {c.can(["financeiro"]) && x.paid_cents !== null && <form action={undoCheckout}><Hidden v={{ system_id: s.id, id: x.id, back: here }} /><ConfirmButton message={`Estornar o recebimento de ${firstName(name)}? Sai do caixa e o recibo é cancelado.`} className={small}>Estornar</ConfirmButton></form>}
              {take && x.paid_cents === null && (open || x.status === "done") && <details className="open:w-full"><summary className="btn-outline w-fit cursor-pointer list-none px-3 py-1.5 text-xs">Receber</summary>
                <form action={checkout} className="mt-3 grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: x.id, back: here, print: `${base}/imprimir/clinica` }} />
                  <label><span className="label">{x.insurer_id ? "Paciente paga (R$)" : "Valor (R$)"}</span><input name="amount" defaultValue={x.insurer_id ? "0,00" : ((x.services?.price_cents ?? 0) / 100).toFixed(2).replace(".", ",")} className="input" /></label>
                  <label><span className="label">Forma</span><select name="method" className="input">{PAY_METHODS.filter(([k]) => k !== "plano").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                  {x.insurer_id && <><label><span className="label">{x.clinic_insurers?.name} paga (R$)</span><input name="insurer_amount" defaultValue={(tab / 100).toFixed(2).replace(".", ",")} className="input" /></label><label><span className="label">Número da guia</span><input name="guide" className="input" /></label></>}
                  <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="receipt" defaultChecked={!x.insurer_id} /> Emitir o recibo e abrir para imprimir</label>
                  <div className="self-end"><button className="btn w-full">Confirmar recebimento</button></div>
                  {x.insurer_id && tab === 0 && <p className="text-xs text-amber-600 sm:col-span-4">Esse serviço ainda não tem preço na tabela do convênio. Digite o valor aqui ou cadastre em Convênios.</p>}
                </form></details>}
            </div>
          </div>);
      })}</div>
      {!list.length && !form.doctors.length && <p className="card text-sm text-amber-600">Cadastre em Equipe e horários quem atende pacientes para usar a agenda.</p>}
    </div>
  );
}
