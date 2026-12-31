import Link from "next/link";
import { clinicAccess, clinicSettings, loadStaff } from "@/lib/clinica-dados";
import { fillClinic } from "@/lib/clinica";
import { saveReturn } from "@/lib/actions/clinica";
import { one } from "@/lib/estudio-admin";
import { addDays, br, diffDays } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import PatientPicker from "@/components/clinica/PatientPicker";
import { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";

type R = { id: string; patient_id: string; due_on: string; status: string; contacted_at: string | null; patients: { name: string; phone: string | null; reminders_ok: boolean } | null; professionals: { name: string } | null };

/** Controle de retornos: quem precisa voltar, quando e com quem. */
export default async function Returns({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, supabase } = await clinicAccess(slug, ["medico", "recepcao"]), today = todayBR(), f = one(sp.f), back = `${a}/retornos?f=${f}`;
  const [{ data }, st, staff] = await Promise.all([supabase.from("clinic_returns").select("id, patient_id, due_on, status, contacted_at, patients(name, phone, reminders_ok), professionals(name)").eq("system_id", s.id).in("status", ["pendente", "agendado"]).order("due_on").limit(1000), clinicSettings(supabase, s.id), loadStaff(supabase, s.id)]);
  const all = (data ?? []) as unknown as R[], pend = all.filter((r) => r.status === "pendente"), late = pend.filter((r) => r.due_on < today), soon = pend.filter((r) => r.due_on >= today && r.due_on <= addDays(today, 15)), booked = all.filter((r) => r.status === "agendado"), list = f === "atrasados" ? late : f === "proximos" ? soon : f === "marcados" ? booked : pend;
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <Kpis items={[["Atrasados", String(late.length), "já passaram da data"], ["Próximos 15 dias", String(soon.length), "hora de chamar"], ["Já marcados", String(booked.length), "têm consulta na agenda"]]} />
      <details className="card"><summary className="cursor-pointer font-bold">+ Novo retorno</summary><form action={saveReturn} className="mt-4 grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, back }} /><div className="sm:col-span-2"><span className="label">Paciente</span><PatientPicker systemId={s.id} /></div><Field label="Profissional"><select name="professional_id" className="input"><option value="">Qualquer um</option>{staff.filter((p) => p.job === "medico" && p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Voltar em"><input type="date" name="due_on" defaultValue={addDays(today, 30)} required className="input" /></Field><div className="sm:col-span-4 sm:text-right"><button className="btn">Criar retorno</button></div></form></details>
      <div className="flex flex-wrap gap-2">{([["", "Todos pendentes", pend], ["atrasados", "Atrasados", late], ["proximos", "Próximos 15 dias", soon], ["marcados", "Marcados", booked]] as const).map(([k, l, n]) => <Link key={k} href={`?f=${k}`} className={f === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l} <span className="opacity-70">{n.length}</span></Link>)}</div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>Nenhum retorno aqui.</Empty>}{list.map((r) => { const d = diffDays(r.due_on, today), name = r.patients?.name ?? ""; return (
        <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 text-sm sm:px-5"><Link href={`${a}/pacientes/${r.patient_id}`} className="min-w-40 flex-1"><b>{name}</b><span className="block text-xs text-slate-500">{[r.professionals?.name, `voltar em ${br(r.due_on)}`, r.contacted_at && `chamado em ${br(r.contacted_at.slice(0, 10))}`].filter(Boolean).join(" · ")}</span></Link>
          <span className={`badge ${r.status === "agendado" ? "bg-green-100 text-green-700" : d < 0 ? "bg-red-100 text-red-700" : d <= 15 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"}`}>{r.status === "agendado" ? "Marcado" : d < 0 ? `Atrasado ${-d} dias` : d === 0 ? "É hoje" : `Em ${d} dias`}</span>
          {r.status === "pendente" && <>{r.patients?.reminders_ok && <WhatsAppButton label="Chamar" href={waLink(r.patients.phone, fillClinic(st.return_text, { name, clinic: s.name, link: `${systemUrl(s.slug)}/agendar` }))} />}<Link href={`${a}/agenda?paciente=${r.patient_id}`} className="btn px-3 py-1.5 text-xs">Marcar</Link>
            {[["contato", "Já chamei"], ["dispensar", "Dispensar"]].filter(([k]) => k !== "contato" || !r.contacted_at).map(([k, l]) => <form key={k} action={saveReturn}><Hidden v={{ system_id: s.id, id: r.id, do: k, back }} /><button className={small}>{l}</button></form>)}</>}</div>); })}</div>
      <p className="text-xs text-slate-500">O retorno nasce sozinho quando a consulta termina, pelo prazo do serviço, ou quando quem atende define os dias no prontuário.</p>
    </div>
  );
}
