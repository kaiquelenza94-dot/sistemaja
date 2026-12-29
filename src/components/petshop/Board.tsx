import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { moveVisit, saveIntake } from "@/lib/actions/petshop";
import { firstName } from "@/lib/estudio";
import { time, todayBR } from "@/lib/format";
import { loadDay, loadPacks, signPhotos, whoOf, type Pack, type SP, type Visit } from "@/lib/petshop-dados";
import { INTAKE, labelOf, NEXT_LABEL, nextStage, STAGES, stagesOf, TAXI } from "@/lib/petshop";
import { systemUrl } from "@/lib/tenant";
import { waLink } from "@/lib/whatsapp";
import { Empty, Hidden, PetAlerts, PetAvatar, petLine, small } from "./bits";
import PhotoUpload from "./PhotoUpload";
import SendButton from "./SendButton";
import { Checkout } from "./VisitCard";

function Card({ v, kind, s, packs, back, url }: { v: Visit; kind: string | null; s: { id: string; name: string; slug: string }; packs: Pack[]; back: string; url?: string }) {
  const p = v.pet_visits!, { pet, name, phone } = whoOf(v), next = nextStage(kind, p.stage), track = `${systemUrl(s.slug)}/acompanhar/${p.token}`, hi = `Oi, ${firstName(name)}!`;
  const text = p.stage === "pronto" ? `${hi} ${pet?.name} está prontinho${p.taxi === "levar" || p.taxi === "ambos" ? " e já vai sair para casa" : " e já pode voltar para casa"} 🐾 ${s.name}` : `${hi} Acompanhe o atendimento de ${pet?.name} na ${s.name} por aqui: ${track}`;
  const checks = INTAKE.filter(([k]) => p.intake[k]);
  if (!pet) return null;
  return (
    <article className="card space-y-3 p-3.5">
      <div className="flex items-center gap-3"><PetAvatar url={url} species={pet.species} name={pet.name} size={44} /><div className="min-w-0 flex-1"><p className="truncate font-bold">{pet.name}</p><p className="truncate text-xs text-slate-500">{time(v.starts_at)} · {v.services?.name}</p><p className="truncate text-xs text-slate-400">{petLine(pet)} · {firstName(name)}{v.professionals ? ` · ${firstName(v.professionals.name)}` : ""}</p></div></div>
      <PetAlerts pet={pet} />
      {(checks.length > 0 || p.intake.obs) && <p className="text-xs text-amber-700">Na chegada: {[...checks.map(([, l]) => l.toLowerCase()), p.intake.obs].filter(Boolean).join(", ")}</p>}
      {(p.belongings || p.taxi !== "nao") && <p className="text-xs text-slate-500">{[p.belongings && `🎒 ${p.belongings}`, p.taxi !== "nao" && `🚗 ${labelOf(TAXI, p.taxi)}`].filter(Boolean).join(" · ")}</p>}
      {v.notes && <p className="text-xs text-slate-500">📝 {v.notes}</p>}
      {next && next !== "entregue" && <form action={moveVisit}><Hidden v={{ system_id: s.id, id: v.id, stage: next, back }} /><button className="btn w-full py-2 text-sm">{NEXT_LABEL[next]}</button></form>}
      {p.stage === "pronto" && <Checkout v={v} packs={packs} systemId={s.id} back={back} />}
      <div className="flex flex-wrap items-center gap-2"><SendButton href={waLink(phone, text)} label={p.stage === "pronto" ? "Avisar que está pronto" : "Mandar o link"} kind={p.stage === "pronto" ? "pronto" : ""} refId={v.id} told={p.stage === "pronto" && !!p.told_ready_at} /><CopyButton text={track} label="Copiar link" className={small} /></div>
      <details className="text-sm"><summary className="cursor-pointer text-xs font-semibold text-slate-500">Conferência, fotos e etapa</summary>
        <div className="mt-3 space-y-3">
          <form action={saveIntake} className="space-y-2"><Hidden v={{ system_id: s.id, id: v.id, back }} />
            <div className="grid gap-1">{INTAKE.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-xs"><input type="checkbox" name={`i_${k}`} defaultChecked={!!p.intake[k]} /> {l}</label>)}</div>
            <input name="intake_obs" defaultValue={p.intake.obs} placeholder="Outra observação da chegada" aria-label="Outra observação da chegada" className="input py-1.5 text-xs" />
            <input name="belongings" defaultValue={p.belongings ?? ""} placeholder="Pertences: coleira, guia, roupinha" aria-label="Pertences" className="input py-1.5 text-xs" />
            <input name="team_notes" defaultValue={p.team_notes ?? ""} placeholder="Anotação interna da equipe" aria-label="Anotação interna" className="input py-1.5 text-xs" />
            <button className={small}>Salvar conferência</button></form>
          <PhotoUpload systemId={s.id} petId={pet.id} mode="banho" label="Foto do banho" />
          <form action={moveVisit} className="flex gap-2"><Hidden v={{ system_id: s.id, id: v.id, back }} /><select name="stage" defaultValue={p.stage} key={p.stage} aria-label="Mudar a etapa" className="input py-1.5 text-xs">{STAGES.filter(([k]) => k !== "entregue" && (stagesOf(kind).includes(k) || k === p.stage)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className={small}>Mudar</button></form>
        </div>
      </details>
    </article>
  );
}

/** Quadro do banho: cada coluna é uma etapa, do pet que ainda vai chegar até o pronto. Serve no painel e no celular da equipe. */
export default async function Board({ supabase, s, back, agenda, sp, pro }: { supabase: SupabaseClient; s: { id: string; name: string; slug: string }; back: string; agenda: string; sp: SP; pro?: string }) {
  const [day, packs, { data: infos }] = await Promise.all([loadDay(supabase, s.id, todayBR(), pro), loadPacks(supabase, s.id), supabase.from("pet_service_info").select("service_id, kind").eq("system_id", s.id)]);
  const kinds = new Map((infos ?? []).map((i) => [i.service_id, i.kind as string])), mine = day.filter((v) => v.pet_visits?.pets), open = mine.filter((v) => v.status === "confirmed"), gone = mine.filter((v) => v.status === "done"), loose = day.filter((v) => !v.pet_visits && v.status === "confirmed").length;
  const photos = await signPhotos(supabase, open.map((v) => v.pet_visits?.pets?.photo_path));
  const cols = STAGES.filter(([k]) => k !== "entregue").map(([k, l]) => [k, l, open.filter((v) => v.pet_visits!.stage === k || (k === "pronto" && v.pet_visits!.stage === "entregue"))] as const);
  return (
    <div className="space-y-4">
      <Flash sp={sp} />
      <p className="text-sm text-slate-500">{open.length ? `${open.length} ${open.length === 1 ? "pet" : "pets"} hoje no quadro.` : "Nenhum pet no quadro agora."} {gone.length ? `${gone.length} já ${gone.length === 1 ? "foi" : "foram"} para casa.` : ""} Quando o pet muda de etapa, o tutor vê na hora pelo link.</p>
      {loose > 0 && <Link href={agenda} className="card block border-amber-300 py-3 text-sm">{loose} {loose === 1 ? "horário de hoje está" : "horários de hoje estão"} sem pet ligado. Escolha o pet na agenda para aparecer aqui.</Link>}
      {!open.length ? <div className="card"><Empty>Os pets marcados para hoje aparecem aqui. <Link href={agenda} className="brand-text underline">Abrir a agenda</Link></Empty></div> : (
        <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          {cols.map(([k, l, list]) => <section key={k} className={`space-y-3 ${list.length ? "" : "hidden 2xl:block"}`}><h2 className="flex items-center justify-between text-sm font-bold">{l}<span className="badge bg-slate-100 text-slate-600">{list.length}</span></h2>{list.map((v) => <Card key={v.id} v={v} kind={kinds.get(v.service_id) ?? null} s={s} packs={packs} back={back} url={photos.get(v.pet_visits!.pets!.photo_path ?? "")} />)}{!list.length && <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">Vazio</p>}</section>)}
        </div>
      )}
    </div>
  );
}
