import Link from "next/link";
import { cancelMyAppointment, rateAppointment } from "@/lib/actions/tenant";
import ConfirmButton from "@/components/ConfirmButton";
import { dateTime } from "@/lib/format";
import type { MemberAppt } from "@/lib/portal";

export function Stars({ value }: { value: number }) {
  return <span className="text-amber-400" aria-label={`${value} de 5`}>{"★".repeat(value)}<span className="text-slate-600">{"★".repeat(5 - value)}</span></span>;
}

export function UpcomingRow({ a, base }: { a: MemberAppt; base: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-semibold text-slate-900">{a.services?.name}</p>
        <p className="text-sm text-slate-500">{dateTime(a.starts_at)}{a.professionals ? ` · ${a.professionals.name}` : ""}</p>
      </div>
      <div className="flex items-center gap-2">
        <Link href={`${base}/agendar?remarcar=${a.id}`} className="btn-outline px-3 py-1.5 text-xs">Remarcar</Link>
        <form action={cancelMyAppointment}><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Cancelar este horário?">Cancelar</ConfirmButton></form>
      </div>
    </div>
  );
}

export function HistoryRow({ a, base }: { a: MemberAppt; base: string }) {
  const label = a.status === "canceled" ? "Cancelado" : a.status === "no_show" ? "Faltou" : "Realizado";
  return (
    <div className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{a.services?.name} <span className="badge ml-1 bg-slate-100 text-slate-600">{label}</span></p>
          <p className="text-sm text-slate-500">{dateTime(a.starts_at)}{a.professionals ? ` · ${a.professionals.name}` : ""}</p>
        </div>
        <Link href={`${base}/agendar?servico=${a.service_id}`} className="btn-outline px-3 py-1.5 text-xs">Agendar de novo</Link>
      </div>
      {a.status === "done" && (a.rating ? (
        <p className="text-sm"><Stars value={a.rating} /> {a.review && <span className="text-slate-500">· “{a.review}”</span>}</p>
      ) : (
        <form action={rateAppointment} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={a.id} />
          <span className="text-sm text-slate-500">Como foi?</span>
          <select name="rating" defaultValue="5" className="input w-auto py-1.5 text-sm">
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}
          </select>
          <input name="review" maxLength={200} placeholder="Comentário (opcional)" className="input min-w-0 flex-1 py-1.5 text-sm" />
          <button className="btn px-3 py-1.5 text-xs">Avaliar</button>
        </form>
      ))}
    </div>
  );
}

export function LoyaltyCard({ stamps, every, rewards, reward }: { stamps: number; every: number; rewards: number; reward: string }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-900">Cartão fidelidade</h3>
        <span className="brand-soft rounded-full px-3 py-1 text-xs font-semibold brand-text">{stamps}/{every}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {Array.from({ length: every }, (_, i) => (
          <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${i < stamps ? "brand-grad text-white" : "border border-dashed border-slate-300 text-slate-400"}`}>{i < stamps ? "✓" : i + 1}</span>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-500">A cada {every} atendimentos: <b className="text-slate-900">{reward}</b>.{rewards > 0 && <> Você já ganhou <b className="brand-text">{rewards}</b>. Fale com a gente para resgatar!</>}</p>
    </div>
  );
}
