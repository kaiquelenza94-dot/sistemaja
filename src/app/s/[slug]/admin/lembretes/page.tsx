import { notFound } from "next/navigation";
import Connect from "@/components/lembretes/Connect";
import NotifyButton from "@/components/food/NotifyButton";
import { disconnectWhats, saveReminders } from "@/lib/actions/lembretes";
import { whatsReady } from "@/lib/evolution";
import { time, dateTime } from "@/lib/format";
import { DEFAULT_REMINDER, hasReminders, LEADS, REMINDER_OFF, REMINDER_STATUS, reminderText, type ReminderSettings } from "@/lib/lembretes";
import { createClient } from "@/lib/supabase/server";
import { getSystem } from "@/lib/tenant";
import { waDigits } from "@/lib/whatsapp";

type Next = { id: string; starts_at: string; created_at: string; walk_in_name: string | null; walk_in_phone: string | null; services: { name: string } | null; profiles: { full_name: string | null; phone: string | null } | null };
type Log = { appointment_id: string; starts_at: string; status: string; note: string | null };

/** Mesma conta do banco (reminder_due_at). */
function dueAt(a: Next, minutes: number) {
  const start = +new Date(a.starts_at), made = +new Date(a.created_at);
  return [minutes, 60].map((m) => start - m * 60000).find((t) => made <= t) ?? null;
}

export default async function Lembretes({ params }: PageProps<"/s/[slug]/admin/lembretes">) {
  const s = await getSystem((await params).slug);
  if (!hasReminders(s.niche_slug)) notFound();
  const supabase = await createClient(), now = new Date();
  const [{ data: cfg }, { data: appts }, { data: logs }] = await Promise.all([
    supabase.from("reminder_settings").select("enabled, minutes_before, message, accepted_at, state").eq("system_id", s.id).maybeSingle(),
    supabase.from("appointments").select("id, starts_at, created_at, walk_in_name, walk_in_phone, services(name), profiles(full_name, phone)").eq("system_id", s.id).eq("status", "confirmed").gte("starts_at", now.toISOString()).order("starts_at").limit(15),
    supabase.from("reminder_log").select("appointment_id, starts_at, status, note").eq("system_id", s.id).gte("starts_at", now.toISOString()).limit(200),
  ]);
  const c = (cfg as ReminderSettings | null) ?? REMINDER_OFF, ready = whatsReady(), auto = c.enabled && c.state === "open";
  const next = (appts ?? []) as unknown as Next[], log = new Map(((logs ?? []) as Log[]).map((l) => [`${l.appointment_id}|${l.starts_at}`, l]));
  const sample = new Date(now.getTime() + 3600000).toISOString();

  return (
    <div className="space-y-6">
      <div className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Envio automático pelo WhatsApp</h2>
          <span className={`badge ${auto ? "bg-green-100 text-green-700" : c.state === "down" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>{auto ? "Ligado" : c.state === "down" ? "Desconectado" : c.state === "open" ? "Pausado" : "Desligado"}</span>
        </div>
        <p className="text-sm text-slate-500">Você só marca na agenda. O lembrete sai sozinho do seu WhatsApp, um cliente de cada vez.</p>
        {!ready ? (
          <p className="text-sm text-amber-600">O envio automático ainda não foi ligado na plataforma. Enquanto isso, o aviso do próximo cliente já funciona, com a mensagem pronta.</p>
        ) : c.state === "open" ? (
          <form action={disconnectWhats}><input type="hidden" name="system_id" value={s.id} /><p className="mb-3 text-sm font-semibold text-green-700">✅ WhatsApp conectado.</p><button className="btn-outline py-1.5">Desconectar</button></form>
        ) : (
          <>
            {c.state === "down" && <p className="text-sm text-amber-600">O WhatsApp desconectou. Use ele normalmente no celular e conecte de novo aqui. Até lá, o aviso do próximo cliente cobre os lembretes. Se ele cair outra vez, fique só com o aviso.</p>}
            <Connect systemId={s.id} phone={s.whatsapp} />
          </>
        )}
      </div>

      <form key={`${c.enabled}`} action={saveReminders} className="card grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold sm:col-span-2">Quando e o que enviar</h2>
        <div><label className="label" htmlFor="lead">Lembrar o cliente</label>
          <select id="lead" name="minutes_before" defaultValue={c.minutes_before} className="input">{LEADS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></div>
        <label className="flex items-center gap-2 self-end pb-3 text-sm text-slate-600"><input type="checkbox" name="enabled" defaultChecked={c.enabled} /> Enviar sozinho quando o WhatsApp estiver conectado</label>
        <div className="sm:col-span-2"><label className="label" htmlFor="msg">Mensagem</label>
          <textarea id="msg" name="message" rows={4} minLength={10} maxLength={600} defaultValue={c.message ?? DEFAULT_REMINDER} className="input" />
          <p className="mt-1 text-xs text-slate-400">O sistema troca sozinho: {"{nome}"}, {"{negocio}"}, {"{servico}"}, {"{dia}"} e {"{hora}"}.</p></div>
        <div className="rounded-xl border border-slate-200 p-3 text-sm text-slate-600 sm:col-span-2"><p className="mb-1 text-xs font-semibold text-slate-400">Como o cliente recebe</p><p className="whitespace-pre-line">{reminderText(c.message, { name: "João Pedro", business: s.name, service: "Corte", starts_at: sample })}</p></div>
        <button className="btn sm:col-span-2">Salvar</button>
      </form>

      <div className="card space-y-3">
        <h2 className="font-bold">Aviso do próximo cliente</h2>
        <p className="text-sm text-slate-500">Quando o lembrete não sai sozinho, uma telinha aparece aqui e no app do profissional com o nome do cliente, a mensagem pronta e o botão que abre o WhatsApp dele. Deixe o sistema aberto no aparelho, mesmo em segundo plano, para receber o aviso.</p>
        <NotifyButton pref="avisos-lembretes" label="Avisar neste aparelho" />
      </div>

      <div className="card divide-y divide-slate-100 p-0">
        <h2 className="p-4 font-bold">Próximos horários</h2>
        {next.length === 0 && <p className="p-6 text-center text-sm text-slate-500">Nenhum horário marcado daqui para a frente.</p>}
        {next.map((a) => {
          const l = log.get(`${a.id}|${a.starts_at}`), phone = waDigits(a.profiles?.phone || a.walk_in_phone), at = dueAt(a, c.minutes_before);
          const [label, cls] = l ? REMINDER_STATUS[l.status] : !phone ? ["Sem WhatsApp cadastrado", "bg-slate-100 text-slate-500"] : at === null ? ["Marcou em cima da hora", "bg-slate-100 text-slate-500"]
            : at <= +now ? [auto ? "Saindo agora" : "Avise pela telinha", "bg-amber-100 text-amber-700"] : [`${auto ? "Sai" : "Aviso"} às ${time(new Date(at).toISOString())}`, "bg-blue-100 text-blue-700"];
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-2 p-4 text-sm">
              <div className="min-w-0 flex-1"><p className="font-semibold">{a.profiles?.full_name || a.walk_in_name || "Cliente"}</p><p className="text-slate-500">{dateTime(a.starts_at)} · {a.services?.name}</p>{l?.note && l.status !== "sent" && <p className="text-xs text-amber-600">{l.note}</p>}</div>
              <span className={`badge ${cls}`}>{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
