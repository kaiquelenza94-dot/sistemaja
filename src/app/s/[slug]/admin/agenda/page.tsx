import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isPet } from "@/lib/petshop";
import PetAgenda from "@/components/petshop/Agenda";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import { clinicAccess } from "@/lib/clinica-dados";
import ClinicAgenda from "@/components/clinica/Agenda";
import { getSystem, tenantBase, systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { setAppointmentStatus, adminBook, checkoutAppointment, adminReschedule } from "@/lib/actions/admin";
import { waLink, PAY_METHODS, payLabel } from "@/lib/whatsapp";
import { setClientConfirmed } from "@/lib/actions/estetica";
import { hasReminders, REMINDER_STATUS } from "@/lib/lembretes";

const ST: Record<string, [string, string]> = {
  confirmed: ["Confirmado", "bg-blue-100 text-blue-700"], done: ["Atendido", "bg-green-100 text-green-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-500"], no_show: ["Faltou", "bg-red-100 text-red-700"],
};
const ERR: Record<string, string> = {
  ocupado: "Esse horário já está ocupado ou bloqueado. Marque \"encaixar mesmo assim\" se quiser forçar.",
  cliente: "Escolha um cliente ou digite o nome de quem vai ser atendido.",
  dados: "Confira serviço, data e hora.",
};

export default async function AdminAgenda({ params, searchParams }: PageProps<"/s/[slug]/admin/agenda">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  await realtyGate(s);
  await lawGate(s);
  if (isPet(s.niche_slug)) return <PetAgenda slug={slug} sp={sp} />;
  if (isClinic(s.niche_slug)) return <ClinicAgenda c={await clinicAccess(slug, ["medico", "recepcao", "financeiro"])} sp={sp} />;
  const base = await tenantBase(slug);
  const date = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : todayBR();
  const erro = typeof sp.erro === "string" ? ERR[sp.erro] : undefined;
  const start = new Date(`${date}T00:00:00-03:00`);
  const end = new Date(start.getTime() + 86400000);
  const prev = new Date(start.getTime() - 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const next = new Date(end.getTime() + 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const supabase = await createClient();
  const here = `${base}/admin/agenda?dia=${date}`;

  const [{ data: appts }, { data: blocks }, { data: services }, { data: pros }, { data: clients }, { count: waiting }] = await Promise.all([
    supabase.from("appointments").select("*, services(name,price_cents), professionals(name), profiles(full_name,phone)")
      .eq("system_id", s.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at"),
    supabase.from("schedule_blocks").select("*, professionals(name)").eq("system_id", s.id).lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()).order("starts_at"),
    supabase.from("services").select("id,name,duration_min,price_cents").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("system_members").select("user_id, profiles(full_name, phone)").eq("system_id", s.id).eq("role", "client").limit(500),
    supabase.from("waitlist").select("id", { count: "exact", head: true }).eq("system_id", s.id).eq("desired_date", date).eq("status", "waiting"),
  ]);
  const list = appts ?? [];
  const { data: sentRows } = hasReminders(s.niche_slug) ? await supabase.from("reminder_log").select("appointment_id, starts_at, status").eq("system_id", s.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()) : { data: null };
  const reminded = new Map((sentRows ?? []).map((r) => [`${r.appointment_id}|${r.starts_at}`, REMINDER_STATUS[r.status]]));
  const valid = list.filter((a) => a.status !== "canceled");
  const expected = valid.reduce((t, a) => t + (a.services?.price_cents ?? 0), 0);
  const received = list.filter((a) => a.status === "done").reduce((t, a) => t + (a.paid_cents ?? a.services?.price_cents ?? 0), 0);
  const clientOpts = (clients ?? []).map((c) => ({ id: c.user_id, p: c.profiles as unknown as { full_name: string | null; phone: string | null } | null }))
    .filter((c) => c.p?.full_name).sort((a, b) => a.p!.full_name!.localeCompare(b.p!.full_name!));
  const dayLabel = start.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" });

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Agendamentos no dia", String(valid.length), "Exceto cancelados"],
          ["Previsto no dia", brl(expected), "Pela tabela de preços"],
          ["Recebido no dia", brl(received), "Atendimentos fechados"],
        ].map(([label, value, hint]) => (
          <div key={label} className="card">
            <p className="text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{hint}</p>
          </div>
        ))}
      </div>

      <div className="card flex items-center justify-between gap-2 py-3">
        <Link href={`${base}/admin/agenda?dia=${prev}`} className="btn-outline py-1.5">←</Link>
        <form className="flex items-center gap-2">
          <h2 className="hidden font-bold first-letter:uppercase sm:block">{dayLabel}</h2>
          <input type="date" name="dia" defaultValue={date} className="input w-40 py-1.5" />
          <button className="btn-outline py-1.5">Ir</button>
        </form>
        <Link href={`${base}/admin/agenda?dia=${next}`} className="btn-outline py-1.5">→</Link>
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Link de cadastro e agendamento</p>
          <p className="truncate text-sm brand-text">{systemUrl(s.slug)}/cadastro</p>
          <p className="text-xs text-slate-400">Envie ao cliente: ele cria a conta e já agenda o horário.</p>
        </div>
        <a target="_blank" href={`https://wa.me/?text=${encodeURIComponent(`Agende seu horário na ${s.name}: ${systemUrl(s.slug)}/cadastro`)}`} className="btn">Enviar por WhatsApp</a>
      </div>

      {(waiting ?? 0) > 0 && (
        <Link href={`${base}/admin/fila?dia=${date}`} className="card flex items-center justify-between border-amber-300 py-3 text-sm">
          <span>⏳ <b>{waiting}</b> {waiting === 1 ? "pessoa está" : "pessoas estão"} na fila de espera para este dia.</span>
          <span className="brand-text font-semibold">Ver fila →</span>
        </Link>
      )}

      {erro && <p className="card border-red-200 text-sm text-red-600">{erro}</p>}

      <details className="card" open={!!erro}>
        <summary className="cursor-pointer font-bold">+ Novo agendamento (encaixe ou cliente de balcão)</summary>
        <form action={adminBook} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={here} />
          <div><label className="label">Cliente cadastrado</label>
            <select name="client_id" className="input" defaultValue=""><option value="">— Cliente de balcão (digite abaixo) —</option>
              {clientOpts.map((c) => <option key={c.id} value={c.id}>{c.p!.full_name}{c.p!.phone ? ` · ${c.p!.phone}` : ""}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Nome (balcão)</label><input name="walk_in_name" className="input" placeholder="Ex.: João" /></div>
            <div><label className="label">WhatsApp</label><input name="walk_in_phone" className="input" placeholder="(11) 99999-9999" /></div>
          </div>
          <div><label className="label">Serviço</label>
            <select name="service_id" className="input" required>{services?.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.duration_min} min · {brl(x.price_cents)}</option>)}</select></div>
          <div><label className="label">Profissional</label>
            <select name="professional_id" className="input"><option value="">Qualquer um</option>{pros?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Data</label><input type="date" name="date" defaultValue={date} className="input" required /></div>
            <div><label className="label">Hora</label><input type="time" name="time" className="input" required /></div>
          </div>
          <div><label className="label">Observação</label><input name="notes" className="input" placeholder="Opcional" /></div>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="force" /> Encaixar mesmo se o horário estiver ocupado</label>
          <div className="sm:text-right"><button className="btn">Agendar</button></div>
        </form>
      </details>

      {(blocks ?? []).length > 0 && (
        <div className="space-y-2">
          {blocks!.map((b) => (
            <div key={b.id} className="card flex items-center gap-3 border-dashed p-3 text-sm text-slate-500">
              <span className="font-semibold">🚫 {time(b.starts_at)}–{time(b.ends_at)}</span>
              <span>{b.reason || "Bloqueado"} · {b.professionals?.name ?? "Todos"}</span>
            </div>
          ))}
        </div>
      )}

      {list.length === 0 ? <p className="card text-center text-slate-500">Nenhum agendamento neste dia.</p> : (
        <div className="space-y-2">
          {list.map((a) => {
            const name = a.profiles?.full_name || a.walk_in_name || "Cliente";
            const phone = a.profiles?.phone || a.walk_in_phone;
            const when = new Date(a.starts_at).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" });
            const notice = a.status === "confirmed" ? reminded.get(`${a.id}|${a.starts_at}`) : undefined;
            const remind = waLink(phone, `Olá, ${name.split(" ")[0]}! Passando para lembrar do seu horário na ${s.name}: ${a.services?.name} ${when} às ${time(a.starts_at)}. Pode confirmar respondendo SIM? Se precisar remarcar, é só avisar. 😊`);
            return (
              <div key={a.id} className="card space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="w-14 text-lg font-bold">{time(a.starts_at)}</p>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{name} · {a.services?.name}{!a.client_id && <span className="ml-2 badge bg-slate-100 text-slate-500">balcão</span>}</p>
                    <p className="text-sm text-slate-500">{a.professionals?.name ?? "Sem profissional"}{phone ? ` · ${phone}` : ""}{a.notes ? ` · ${a.notes}` : ""}</p>
                  </div>
                  {a.status === "confirmed" && (a.client_confirmed_at
                    ? <span className="badge bg-green-100 text-green-700">✓ Cliente confirmou</span>
                    : <span className="badge bg-amber-100 text-amber-700">Aguardando confirmação</span>)}
                  {notice && <span className={`badge ${notice[1]}`}>{notice[0]}</span>}
                  <span className={`badge ${ST[a.status][1]}`}>{ST[a.status][0]}</span>
                  {a.status === "done" && a.paid_cents != null && <span className="text-sm text-slate-500">{brl(a.paid_cents)} · {payLabel(a.payment_method)}</span>}
                </div>
                {a.status === "confirmed" && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <form action={checkoutAppointment} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} />
                      <input name="amount" defaultValue={((a.services?.price_cents ?? 0) / 100).toFixed(2).replace(".", ",")} className="input w-24 py-1.5" aria-label="Valor" />
                      <select name="method" className="input w-36 py-1.5" aria-label="Forma de pagamento">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                      <button className="btn py-1.5">Fechar atendimento</button>
                    </form>
                    {remind && !a.client_confirmed_at && <a href={remind} target="_blank" className="btn-outline py-1.5">Pedir confirmação no WhatsApp</a>}
                    <form action={setClientConfirmed}>
                      <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} />
                      {a.client_confirmed_at && <input type="hidden" name="undo" value="1" />}
                      <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50">{a.client_confirmed_at ? "Desfazer confirmação" : "Cliente confirmou ✓"}</button>
                    </form>
                    <details className="open:w-full">
                      <summary className="w-fit cursor-pointer list-none rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50">Remarcar</summary>
                      <form action={adminReschedule} className="card mt-2 max-w-sm space-y-2 p-3">
                        <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={here} />
                        <div className="grid grid-cols-2 gap-2">
                          <input type="date" name="date" defaultValue={date} className="input py-1.5" required />
                          <input type="time" name="time" defaultValue={time(a.starts_at)} className="input py-1.5" required />
                        </div>
                        <select name="professional_id" defaultValue={a.professional_id ?? ""} className="input py-1.5"><option value="">Mesmo profissional</option>{pros?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                        <label className="flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" name="force" /> Forçar se estiver ocupado</label>
                        <button className="btn w-full py-1.5">Salvar novo horário</button>
                      </form>
                    </details>
                    {[["no_show", "Faltou"], ["canceled", "Cancelar"]].map(([st, label]) => (
                      <form key={st} action={setAppointmentStatus}>
                        <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={st} />
                        <button className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs hover:bg-slate-50">{label}</button>
                      </form>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
