import Link from "next/link";
import { loadMember } from "@/lib/portal";
import { HistoryRow, UpcomingRow } from "@/components/MemberBits";

export default async function MeusAgendamentos({ params, searchParams }: PageProps<"/s/[slug]/meus-agendamentos">) {
  const { slug } = await params;
  const sp = await searchParams;
  const m = await loadMember(slug, "/meus-agendamentos");
  return (
    <div className="space-y-6">
      {sp.agendado && <div className="card border-green-200 bg-green-50 text-green-800">✅ Horário agendado! Te esperamos.</div>}
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Próximos horários</h2>
          <Link href={`${m.base}/agendar`} className="btn py-2">Novo agendamento</Link>
        </div>
        {m.upcoming.length === 0 ? <p className="py-3 text-sm text-slate-500">Nenhum horário marcado.</p> : (
          <div className="divide-y divide-slate-100">{m.upcoming.map((a) => <div key={a.id} className="py-3"><UpcomingRow a={a} /></div>)}</div>
        )}
        <p className="mt-3 text-xs text-slate-400">Para remarcar, cancele o horário e agende outro.</p>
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
