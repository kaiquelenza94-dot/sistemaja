"use client";

import { useState } from "react";
import { saveVisit, type PetHit } from "@/lib/actions/petshop";
import { COATS, quote, SIZE_HINT, SIZES, SPECIES, TAXI, type Info, type Price, type Service } from "@/lib/petshop";
import PetPicker from "./PetPicker";

export type VisitInit = { id: string; service_id: string; professional_id: string; date: string; time: string; price: number; taxi: string; address: string; notes: string };
const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** Marcar ou mudar um horário pela equipe. O preço e o tempo já vêm pelo porte e pelo pelo do pet. */
export default function VisitForm({ systemId, back, date, services, prices, infos, pros, taxi, pet: start, init }: {
  systemId: string; back: string; date: string; services: Service[]; prices: Price[]; infos: Info[]; pros: { id: string; name: string }[]; taxi: { on: boolean; fee: number }; pet: PetHit | null; init?: VisitInit;
}) {
  const [pet, setPet] = useState(start), [fresh, setFresh] = useState(false), [size, setSize] = useState("pequeno"), [coat, setCoat] = useState(""), [service, setService] = useState(init?.service_id ?? services[0]?.id ?? ""), [ride, setRide] = useState(init?.taxi ?? "nao");
  const [price, setPrice] = useState<string | null>(init ? num(init.price) : null);
  const s = services.find((x) => x.id === service), q = s ? quote(s, prices, infos, pet && !fresh ? pet : { size, coat: coat || null }) : null;
  const reset = () => setPrice(null), fee = taxi.fee * (ride === "ambos" ? 2 : ride === "nao" ? 0 : 1);
  return (
    <form action={saveVisit} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="system_id" value={systemId} /><input type="hidden" name="back" value={back} />{init && <input type="hidden" name="id" value={init.id} />}
      {fresh ? (
        <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-3">
          <legend className="px-1 text-sm font-semibold">Pet novo</legend>
          <label><span className="label">Nome do pet</span><input name="new_pet" required className="input" /></label>
          <label><span className="label">Nome do tutor</span><input name="new_tutor" required minLength={2} className="input" /></label>
          <label><span className="label">WhatsApp do tutor</span><input name="new_phone" inputMode="tel" placeholder="(11) 99999-9999" className="input" /></label>
          <label><span className="label">Espécie</span><select name="new_species" className="input">{SPECIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className="label">Porte</span><select name="new_size" value={size} onChange={(e) => { setSize(e.target.value); reset(); }} className="input">{SIZES.map(([k, l]) => <option key={k} value={k}>{l} ({SIZE_HINT[k]})</option>)}</select></label>
          <label><span className="label">Pelo</span><select name="new_coat" value={coat} onChange={(e) => { setCoat(e.target.value); reset(); }} className="input"><option value="">Não sei</option>{COATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <button type="button" onClick={() => { setFresh(false); reset(); }} className="text-left text-sm font-semibold brand-text sm:col-span-3">← Escolher um pet já cadastrado</button>
        </fieldset>
      ) : (
        <div className="sm:col-span-2"><PetPicker systemId={systemId} value={pet} onPick={(p) => { setPet(p); reset(); }} />{!pet && <button type="button" onClick={() => setFresh(true)} className="mt-1 text-sm font-semibold brand-text">+ Pet novo, ainda sem cadastro</button>}</div>
      )}
      <label><span className="label">Serviço</span><select name="service_id" value={service} onChange={(e) => { setService(e.target.value); reset(); }} required className="input">{services.map((x) => { const y = quote(x, prices, infos, pet && !fresh ? pet : { size, coat: coat || null }); return <option key={x.id} value={x.id}>{x.name} · {y.minutes} min · {brl(y.price)}</option>; })}</select></label>
      <label><span className="label">Profissional</span><select name="professional_id" defaultValue={init?.professional_id ?? ""} className="input"><option value="">Qualquer um</option>{pros.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2"><label><span className="label">Data</span><input type="date" name="date" defaultValue={init?.date ?? date} required className="input" /></label><label><span className="label">Hora</span><input type="time" name="time" defaultValue={init?.time} required className="input" /></label></div>
      <label><span className="label">Preço (R$)</span><input name="price" inputMode="decimal" value={price ?? (q ? num(q.price) : "")} onChange={(e) => setPrice(e.target.value)} className="input" /></label>
      {taxi.on && <><label><span className="label">Leva e traz</span><select name="taxi" value={ride} onChange={(e) => setRide(e.target.value)} className="input">{TAXI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {ride !== "nao" && <label><span className="label">Endereço ({brl(fee)} de taxa)</span><input name="address" key={pet?.id} defaultValue={init?.address || pet?.address || ""} className="input" /></label>}</>}
      <label className={taxi.on && ride !== "nao" ? "sm:col-span-2" : ""}><span className="label">Observação</span><input name="notes" defaultValue={init?.notes} maxLength={300} placeholder="Opcional" className="input" /></label>
      <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="force" /> Encaixar mesmo assim, se o horário estiver ocupado</label>
      <div className="sm:text-right"><button className="btn">{init ? "Salvar alteração" : "Marcar horário"}</button></div>
    </form>
  );
}
