import { isPet } from "@/lib/petshop";
import { MyVisits } from "@/components/petshop/Site";
import { getSystem } from "@/lib/tenant";
import Link from "next/link";
import { loadMember } from "@/lib/portal";
import { HistoryRow, UpcomingRow } from "@/components/MemberBits";
import { leaveWaitlist } from "@/lib/actions/tenant";

export default async function MeusAgendamentos({ params, searchParams }: PageProps<"/s/[slug]/meus-agendamentos">) {
  const { slug } = await params;
  const sp = await searchParams;
  if (isPet((await getSystem(slug)).niche_slug)) return <MyVisits slug={slug} sp={sp} />;
  const m = await loadMember(slug, "/meus-agendamentos");
  const { data: fila } = await m.supabase.from("waitlist").select("id, desired_date, period, services(name)").eq("system_id", m.s.id).eq("client_id", m.user.id).eq("status", "waiting").order("desired_date");
  return (
    <div className="space-y-6">
      {sp.agendado && <div className="card border-green-200 bg-green-50 text-green-800">✅ Horário agendado! Te esperamos.</div>}
      {sp.remarcado && <div className="card border-green-200 bg-green-50 text-green-800">✅ Horário remarcado!</div>}
      {(fila ?? []).length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-bold text-slate-900">Fila de espera</h2>
          {fila!.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2 text-sm">
              <span>{f.desired_date.split("-").reverse().join("/")} · {(f.services as unknown as { name: string } | null)?.name ?? "Qualquer serviço"} · {f.period === "qualquer" ? "qualquer horário" : f.period === "manha" ? "manhã" : f.period}</span>
              <form action={leaveWaitlist}><input type="hidden" name="id" value={f.id} /><button className="btn-danger">Sair da fila</button></form>
            </div>
          ))}
        </section>
      )}
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Próximos horários</h2>
          <Link href={`${m.base}/agendar`} className="btn py-2">Novo agendamento</Link>
        </div>
        {m.upcoming.length === 0 ? <p className="py-3 text-sm text-slate-500">Nenhum horário marcado.</p> : (
          <div className="divide-y divide-slate-100">{m.upcoming.map((a) => <div key={a.id} className="py-3"><UpcomingRow a={a} base={m.base} /></div>)}</div>
        )}
      </section>
      <section className="card">
        <h2 className="mb-1 font-bold text-slate-900">Histórico</h2>
        {m.history.length === 0 ? <p className="py-3 text-sm text-slate-500">Seus atendimentos aparecem aqui.</p> : (
          <div className="divide-y divide-slate-100">{m.history.map((a) => <HistoryRow key={a.id} a={a} base={m.base} />)}</div>
        )}
      </section>
    </div>
  );
}
