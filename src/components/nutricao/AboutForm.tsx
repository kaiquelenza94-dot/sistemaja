import { saveAbout } from "@/lib/actions/nutricao";
import { AVOID, type About } from "@/lib/nutricao";
import { Hidden } from "@/components/clinica/bits";

export const ROUTINE: [string, string][] = [["sentado", "Passo a maior parte do dia sentado"], ["misto", "Fico em pé e ando bastante"], ["pesado", "Trabalho com esforço físico"], ["noite", "Trabalho à noite ou por turnos"]];
const dec = (v?: number) => (v === undefined ? "" : String(v).replace(".", ","));

/** Rotina, sono, preferências, restrições e alergias. Nada é obrigatório. */
export default function AboutForm({ systemId, about: a, back }: { systemId: string; about: About; back: string }) {
  return (
    <form action={saveAbout} className="card space-y-4" id="sobre">
      <Hidden v={{ system_id: systemId, back }} />
      <div><h2 className="font-bold text-slate-900">Rotina e alimentação</h2><p className="text-sm text-slate-500">Tudo opcional. O que você não come sai das sugestões, e a equipe lê antes de montar o plano.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label><span className="label">Exercício, dias por semana</span><input name="freq" type="number" inputMode="numeric" min={0} max={7} defaultValue={a.freq} className="input" /></label>
        <label><span className="label">Tipo de atividade</span><input name="kind" maxLength={200} defaultValue={a.kind} placeholder="Ex.: musculação, corrida" className="input" /></label>
        <label className="sm:col-span-2"><span className="label">Rotina de trabalho</span><select name="routine" defaultValue={a.routine ?? ""} className="input"><option value="">Escolha</option>{ROUTINE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label><span className="label">Sono por noite (horas)</span><input name="sleep" inputMode="decimal" defaultValue={dec(a.sleep)} placeholder="7,5" className="input" /></label>
        <label><span className="label">Refeições por dia</span><input name="meals" type="number" inputMode="numeric" min={1} max={12} defaultValue={a.meals} placeholder="5" className="input" /></label>
        <label><span className="label">Água que bebe hoje (ml)</span><input name="water" type="number" inputMode="numeric" min={0} max={15000} step={50} defaultValue={a.water} placeholder="1500" className="input" /></label>
      </div>
      <fieldset><legend className="label">Não como ou não posso comer</legend><div className="flex flex-wrap gap-x-5 gap-y-3">{AVOID.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm text-slate-900"><input type="checkbox" name="avoid" value={k} defaultChecked={a.avoid?.includes(k)} className="h-5 w-5" />{l}</label>)}</div></fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        <label><span className="label">Alergias</span><input name="allergy" maxLength={200} defaultValue={a.allergy} placeholder="Ex.: camarão" className="input" /></label>
        <label><span className="label">Gosto de</span><input name="likes" maxLength={200} defaultValue={a.likes} placeholder="Ex.: frutas, frango, massas" className="input" /></label>
        <label><span className="label">Não gosto de</span><input name="dislikes" maxLength={200} defaultValue={a.dislikes} placeholder="Ex.: berinjela" className="input" /></label>
      </div>
      <button className="btn px-6 py-3">Salvar rotina e alimentação</button>
    </form>
  );
}
/** O mesmo, para a equipe ler. */
export function AboutView({ about: a }: { about: About }) {
  const rows: [string, string | undefined][] = [["Exercício", [a.freq !== undefined ? `${a.freq} ${a.freq === 1 ? "dia" : "dias"} por semana` : "", a.kind ?? ""].filter(Boolean).join(", ")], ["Trabalho", ROUTINE.find(([k]) => k === a.routine)?.[1]], ["Sono", a.sleep !== undefined ? `${dec(a.sleep)} horas` : ""], ["Refeições por dia", a.meals ? String(a.meals) : ""], ["Água que bebia", a.water !== undefined ? `${a.water} ml` : ""],
    ["Não come", AVOID.filter(([k]) => a.avoid?.includes(k)).map(([, l]) => l).join(", ")], ["Alergias", a.allergy], ["Gosta de", a.likes], ["Não gosta de", a.dislikes]];
  const list = rows.filter(([, v]) => v);
  return <section className="card" aria-label="Rotina e alimentação"><h3 className="font-bold text-slate-900">Rotina e alimentação</h3>{!list.length ? <p className="mt-1 text-sm text-slate-500">O cliente ainda não respondeu.</p> : <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">{list.map(([l, v]) => <div key={l}><dt className="text-slate-500">{l}</dt><dd className="font-medium text-slate-900">{v}</dd></div>)}</dl>}</section>;
}
