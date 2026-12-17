import Link from "next/link";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { systemUrl } from "@/lib/tenant";
import { setAppointmentStatus } from "@/lib/actions/admin";
import ApptForm from "./ApptForm";

const ST: Record<string, [string, string]> = {
  confirmed: ["Confirmado", "bg-blue-100 text-blue-700"], done: ["Atendido", "bg-green-100 text-green-700"],
  canceled: ["Cancelado", "bg-slate-100 text-slate-500"], no_show: ["Faltou", "bg-red-100 text-red-700"],
};

export default async function AdminAgenda({ params, searchParams }: PageProps<"/s/[slug]/admin/agenda">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const date = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : todayBR();
  const start = new Date(`${date}T00:00:00-03:00`);
  const end = new Date(start.getTime() + 86400000);
  const prev = new Date(start.getTime() - 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const next = new Date(end.getTime() + 43200000).toLocaleDateString("en-CA", { timeZone: TZ });
  const supabase = await createClient();
  const monthStart = new Date(`${todayBR().slice(0, 7)}-01T00:00:00-03:00`).toISOString();

  const [{ data: svcList }, { data: proList }, { data: memberList }] = await Promise.all([
    supabase.from("services").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("system_members").select("user_id, profiles(full_name)").eq("system_id", s.id).eq("role", "client"),
  ]);
  const clientOpts = (memberList ?? []).map((m) => ({ id: m.user_id as string, name: (m.profiles as unknown as { full_name: string | null } | null)?.full_name || "Cliente" }));
  const [{ data: appts }, { count: clients }, { data: subs }, { count: monthCount }] = await Promise.all([
    supabase.from("appointments").select("*, services(name,price_cents), professionals(name), profiles(full_name,phone)")
      .eq("system_id", s.id).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString()).order("starts_at"),
    supabase.from("system_members").select("user_id", { count: "exact", head: true }).eq("system_id", s.id).eq("role", "client"),
    supabase.from("client_subscriptions").select("client_plans(price_cents)").eq("system_id", s.id).eq("status", "active"),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("system_id", s.id).neq("status", "canceled").gte("starts_at", monthStart),
  ]);
  const mrr = (subs ?? []).reduce((t, x) => t + ((x.client_plans as unknown as { price_cents: number } | null)?.price_cents ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Clientes", String(clients ?? 0), "Cadastrados no sistema", "bg-violet-100 text-violet-600"],
          ["Receita mensal", brl(mrr), `${subs?.length ?? 0} assinantes ativos`, "bg-emerald-100 text-emerald-600"],
          ["Agendamentos no mês", String(monthCount ?? 0), "Exceto cancelados", "bg-sky-100 text-sky-600"],
        ].map(([label, value, hint, tone]) => (
          <div key={label} className="card flex items-start justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">{label}</p>
              <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
              <p className="mt-1 text-xs text-slate-400">{hint}</p>
            </div>
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold ${tone}`}>●</span>
          </div>
        ))}
      </div>

      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Link de cadastro e agendamento</p>
          <p className="truncate text-sm brand-text">{systemUrl(s.slug)}/cadastro</p>
          <p className="text-xs text-slate-400">Envie ao cliente: ele cria a conta e já agenda o horário.</p>
        </div>
        <a target="_blank" href={`https://wa.me/?text=${encodeURIComponent(`Agende seu horário na ${s.name}: ${systemUrl(s.slug)}/cadastro`)}`} className="btn">Enviar por WhatsApp</a>
      </div>

      <div className="flex justify-end"><ApptForm systemId={s.id} services={svcList ?? []} pros={proList ?? []} clients={clientOpts} day={date} /></div>

      <div className="card flex items-center justify-between py-3">
        <Link href={`${base}/admin/agenda?dia=${prev}`} className="btn-outline py-1.5">←</Link>
        <h2 className="font-bold first-letter:uppercase">{start.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" })}</h2>
        <Link href={`${base}/admin/agenda?dia=${next}`} className="btn-outline py-1.5">→</Link>
      </div>

      {(appts ?? []).length === 0 ? <p className="card text-center text-slate-500">Nenhum agendamento neste dia.</p> : (
        <div className="space-y-2">
          {appts!.map((a) => (
            <div key={a.id} className="card flex flex-wrap items-center gap-3 p-4">
              <p className="w-14 text-lg font-bold">{time(a.starts_at)}</p>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.profiles?.full_name || "Cliente"} · {a.services?.name}</p>
                <p className="text-sm text-slate-500">{a.professionals?.name ?? ""}{a.profiles?.phone ? ` · ${a.profiles.phone}` : ""}</p>
              </div>
              <span className={`badge ${ST[a.status][1]}`}>{ST[a.status][0]}</span>
              {a.status === "confirmed" && (
                <ApptForm systemId={s.id} services={svcList ?? []} pros={proList ?? []} clients={clientOpts} day={date}
                  appt={{ id: a.id, service_id: a.service_id, professional_id: a.professional_id, date: new Date(a.starts_at).toLocaleDateString("en-CA", { timeZone: TZ }), time: new Date(a.starts_at).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }) }} />
              )}
              {a.status === "confirmed" && (
                <div className="flex gap-1">
                  {[["done", "Atendido"], ["no_show", "Faltou"], ["canceled", "Cancelar"]].map(([st, label]) => (
                    <form key={st} action={setAppointmentStatus}>
                      <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value={st} />
                      <button className="rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50">{label}</button>
                    </form>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
