import Link from "next/link";
import ConfirmButton from "@/components/ConfirmButton";
import { checkoutVisit, visitStatus } from "@/lib/actions/petshop";
import { setClientConfirmed } from "@/lib/actions/estetica";
import { brl, time, TZ } from "@/lib/format";
import { firstName } from "@/lib/estudio";
import { packFits, whoOf, type Pack, type Visit } from "@/lib/petshop-dados";
import { labelOf, TAXI } from "@/lib/petshop";
import { payLabel, PAY_METHODS, waLink } from "@/lib/whatsapp";
import { Hidden, money, PetAlerts, PetAvatar, petLine, small, StageBadge } from "./bits";

const ST: Record<string, [string, string]> = { canceled: ["Cancelado", "bg-slate-100 text-slate-500"], no_show: ["Faltou", "bg-red-100 text-red-700"], done: ["Atendido", "bg-green-100 text-green-700"] };

/** Fechar o atendimento: recebe na hora ou desconta do pacote do pet. */
export function Checkout({ v, packs, systemId, back }: { v: Visit; packs: Pack[]; systemId: string; back: string }) {
  const p = v.pet_visits, total = (p?.price_cents ?? v.services?.price_cents ?? 0) + (p?.taxi_fee_cents ?? 0);
  const fit = p?.pets ? packs.filter((k) => packFits(k, { pet_id: p.pet_id, tutor_id: p.pets!.tutor_id, service_id: v.service_id })) : [];
  return (
    <form action={checkoutVisit} className="flex flex-wrap items-center gap-2">
      <Hidden v={{ system_id: systemId, id: v.id, back }} />
      <input name="amount" defaultValue={money(total)} inputMode="decimal" className="input w-24 py-1.5" aria-label="Valor recebido" />
      <select name="method" className="input w-auto max-w-56 py-1.5" aria-label="Forma de pagamento">{fit.map((k) => <option key={k.id} value={`pacote:${k.id}`}>🎁 {k.name} (faltam {k.total - k.used})</option>)}{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      {fit.length > 0 && !!p?.taxi_fee_cents && <label className="flex items-center gap-1 text-xs text-slate-500">Leva e traz {brl(p.taxi_fee_cents)} em<select name="taxi_method" className="input w-auto py-1.5 text-xs">{PAY_METHODS.filter(([k]) => k !== "plano").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
      <button className="btn py-1.5">Fechar atendimento</button>
    </form>
  );
}

/** Um horário da agenda, com o pet, os cuidados e as ações do dia. */
export default function VisitCard({ v, s, packs, back, root, pro, photos, notice }: { v: Visit; s: { id: string; name: string }; packs: Pack[]; back: string; root: string; pro?: boolean; photos: Map<string, string>; notice?: [string, string] }) {
  const { pet, name, phone } = whoOf(v), p = v.pet_visits, open = v.status === "confirmed";
  const day = new Date(v.starts_at).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" });
  const remind = waLink(phone, `Olá, ${firstName(name)}! Passando para lembrar do horário ${pet ? `de ${pet.name} ` : ""}na ${s.name}: ${v.services?.name ?? "atendimento"}, ${day} às ${time(v.starts_at)}. Pode confirmar respondendo SIM? 🐾`);
  return (
    <div className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="w-14 text-lg font-bold">{time(v.starts_at)}</p>
        {pet && <PetAvatar url={photos.get(pet.photo_path ?? "")} species={pet.species} name={pet.name} />}
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-semibold">{pet ? pro ? pet.name : <Link href={`${root}/pets/${pet.id}`} className="hover:underline">{pet.name}</Link> : name} · {v.services?.name ?? "Serviço"}</p>
          <p className="text-sm text-slate-500">{[pet && petLine(pet), pet ? `tutor: ${name}` : "sem pet ligado", !pro && (v.professionals?.name ?? "sem profissional")].filter(Boolean).join(" · ")}</p>
          {(v.notes || (p && p.taxi !== "nao")) && <p className="text-sm text-slate-500">{[p && p.taxi !== "nao" && `🚗 ${labelOf(TAXI, p.taxi)}`, v.notes].filter(Boolean).join(" · ")}</p>}
        </div>
        {open && (v.client_confirmed_at ? <span className="badge bg-green-100 text-green-700">✓ Tutor confirmou</span> : p?.stage === "agendado" && <span className="badge bg-amber-100 text-amber-700">Aguardando confirmação</span>)}
        {notice && <span className={`badge ${notice[1]}`}>{notice[0]}</span>}
        {open ? p && <StageBadge stage={p.stage} /> : <span className={`badge ${ST[v.status]?.[1]}`}>{ST[v.status]?.[0]}</span>}
        <span className="text-sm font-semibold text-slate-600">{v.status === "done" ? `${brl(v.paid_cents ?? 0)} · ${p?.package_id ? "Pacote" : payLabel(v.payment_method)}` : brl((p?.price_cents ?? v.services?.price_cents ?? 0) + (p?.taxi_fee_cents ?? 0))}</span>
      </div>
      {pet && open && <PetAlerts pet={pet} />}
      {open && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <Checkout v={v} packs={packs} systemId={s.id} back={back} />
          {remind && !v.client_confirmed_at && <a href={remind} target="_blank" className="btn-outline py-1.5">Pedir confirmação no WhatsApp</a>}
          {!pro && <form action={setClientConfirmed}><Hidden v={{ system_id: s.id, id: v.id, ...(v.client_confirmed_at ? { undo: "1" } : {}) }} /><button className={small}>{v.client_confirmed_at ? "Desfazer confirmação" : "Tutor confirmou ✓"}</button></form>}
          {!pro && <Link href={`${root}/agenda?dia=${new Date(v.starts_at).toLocaleDateString("en-CA", { timeZone: TZ })}&editar=${v.id}#marcar`} className={small}>{pet ? "Remarcar ou alterar" : "Ligar a um pet"}</Link>}
          <form action={visitStatus}><Hidden v={{ system_id: s.id, id: v.id, status: "no_show", back }} /><button className={small}>Faltou</button></form>
          {!pro && <form action={visitStatus}><Hidden v={{ system_id: s.id, id: v.id, status: "canceled", back }} /><ConfirmButton message={`Cancelar o horário de ${pet?.name ?? name}?`} className={small}>Cancelar</ConfirmButton></form>}
        </div>
      )}
      {v.status === "no_show" && !pro && <form action={visitStatus} className="border-t border-slate-100 pt-3"><Hidden v={{ system_id: s.id, id: v.id, status: "confirmed", back }} /><button className={small}>Reabrir horário</button></form>}
    </div>
  );
}
