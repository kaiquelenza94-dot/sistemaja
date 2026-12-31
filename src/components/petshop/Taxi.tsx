import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import Flash from "@/components/estudio/Flash";
import WhatsAppButton from "@/components/WhatsAppButton";
import { taxiStep } from "@/lib/actions/petshop";
import { addDays, firstName, isDate } from "@/lib/estudio";
import { one } from "@/lib/estudio-admin";
import { brl, time, todayBR, TZ } from "@/lib/format";
import { loadDay, whoOf, type SP, type Visit } from "@/lib/petshop-dados";
import { waLink } from "@/lib/whatsapp";
import { Empty, Hidden, small, StageBadge } from "./bits";

/** Leva e traz do dia: quem buscar, quem levar, endereço no mapa e aviso para o tutor. */
export default async function Taxi({ supabase, s, url, sp }: { supabase: SupabaseClient; s: { id: string; name: string }; url: string; sp: SP }) {
  const day = isDate(one(sp.dia)) ? one(sp.dia) : todayBR(), back = `${url}?dia=${day}`, all = (await loadDay(supabase, s.id, day)).filter((v) => ["confirmed", "done"].includes(v.status) && v.pet_visits && v.pet_visits.taxi !== "nao");
  const get = all.filter((v) => ["buscar", "ambos"].includes(v.pet_visits!.taxi)), take = all.filter((v) => ["levar", "ambos"].includes(v.pet_visits!.taxi));
  const row = (v: Visit, drop: boolean) => { const p = v.pet_visits!, { pet, name, phone } = whoOf(v), at = drop ? p.dropped_at : p.picked_at, addr = p.address || pet?.pet_tutors?.address; return (
    <div key={v.id} className={`card space-y-3 p-4 ${at ? "opacity-70" : ""}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-bold">{pet?.name} <span className="font-normal text-slate-500">de {name}</span></p><p className="text-sm text-slate-500">{drop ? `atendimento às ${time(v.starts_at)}` : `buscar antes das ${time(v.starts_at)}`} · {brl(p.taxi_fee_cents)}</p><p className="text-sm">{addr ?? "Sem endereço. Peça ao tutor."}</p></div>{at ? <span className="badge bg-green-100 text-green-700">✓ {time(at)}</span> : <StageBadge stage={p.stage} />}</div>
      <div className="flex flex-wrap gap-2">{!at && <form action={taxiStep}><Hidden v={{ system_id: s.id, id: v.id, step: drop ? "dropped" : "picked", stage: p.stage, back }} /><button className="btn py-1.5">{drop ? "Entreguei em casa" : "Já busquei"}</button></form>}{addr && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`} target="_blank" className="btn-outline py-1.5">Abrir no mapa</a>}
        <WhatsAppButton label="Estou a caminho" href={waLink(phone, `Oi, ${firstName(name)}! Aqui é da ${s.name}. Estou a caminho para ${drop ? `entregar ${pet?.name}` : `buscar ${pet?.name}`}. 🚗🐾`)} />{at && <form action={taxiStep}><Hidden v={{ system_id: s.id, id: v.id, step: drop ? "dropped" : "picked", undo: "1", back }} /><button className={small}>Desfazer</button></form>}</div></div>); };
  return (
    <div className="space-y-5">
      <Flash sp={sp} />
      <div className="card flex items-center justify-between py-3"><Link href={`${url}?dia=${addDays(day, -1)}`} aria-label="Dia anterior" className="btn-outline py-1.5">←</Link><h2 className="font-bold first-letter:uppercase">{new Date(`${day}T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" })}</h2><Link href={`${url}?dia=${addDays(day, 1)}`} aria-label="Próximo dia" className="btn-outline py-1.5">→</Link></div>
      <div className="grid gap-6 lg:grid-cols-2">{([["Buscar em casa", get, false], ["Levar para casa", take, true]] as const).map(([t, l, d]) => <section key={t} className="space-y-3"><h2 className="font-bold">{t} <span className="badge bg-slate-100 text-slate-600">{l.length}</span></h2>{l.length ? l.map((v) => row(v, d)) : <div className="card"><Empty>Ninguém neste dia.</Empty></div>}</section>)}</div>
    </div>
  );
}
