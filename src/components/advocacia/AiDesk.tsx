"use client";
import { useActionState, useState } from "react";
import { keepAi, runAi, type AiState } from "@/lib/actions/advocacia";
import CopyButton from "@/components/CopyButton";
import { Field, Hidden } from "@/components/clinica/bits";

const TASKS: [string, string, string][] = [
  ["resumo", "Resumir o caso", "Lê os dados e os andamentos e diz em que ponto está."], ["cliente", "Explicar para o cliente", "Mensagem curta, sem juridiquês, para o WhatsApp."], ["minuta", "Escrever minuta", "Parte de um modelo do escritório e do que você pedir."],
  ["publicacao", "Entender publicação", "Diz o que foi decidido, quem age e o prazo escrito."], ["revisao", "Revisar texto", "Aponta falhas, contradições e o que conferir."], ["pergunta", "Perguntar sobre o caso", "Responde com base no que está no processo."],
];
/** Mesa de apoio de IA. O texto só vira peça quando a pessoa guarda, e sempre como rascunho. */
export default function AiDesk({ systemId, cases, models, caseId, pieces, firstText }: { systemId: string; cases: [string, string][]; models: [string, string][]; caseId?: string; pieces: string; firstText?: string }) {
  const [task, setTask] = useState(firstText ? "revisao" : "resumo"), [kase, setKase] = useState(caseId ?? ""), [r, go, busy] = useActionState<AiState, FormData>(runAi, {}), needsCase = task !== "publicacao" && task !== "revisao", needsText = !needsCase;
  return (
    <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{TASKS.map(([k, l, d]) => <button key={k} type="button" onClick={() => setTask(k)} aria-pressed={task === k} className={`card p-4 text-left ${task === k ? "ring-2 ring-[var(--brand)]" : ""}`}><b>{l}</b><span className="mt-1 block text-sm text-slate-500">{d}</span></button>)}</div>
      <form action={go} className="card space-y-3"><Hidden v={{ system_id: systemId, task }} /><Field label={needsCase ? "Processo" : "Processo (opcional)"}><select name="case_id" value={kase} onChange={(e) => setKase(e.target.value)} required={needsCase} className="input"><option value="">Escolha</option>{cases.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {task === "minuta" && <Field label="Modelo de partida"><select name="template_id" className="input"><option value="">Sem modelo</option>{models.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}
        {needsText && <Field label={task === "publicacao" ? "Texto da publicação" : "Texto para revisar"}><textarea name="text" required rows={8} maxLength={60000} defaultValue={firstText} className="input" /></Field>}
        {(task === "minuta" || task === "pergunta") && <Field label={task === "minuta" ? "O que a peça precisa ter" : "Pergunta"}><textarea name="ask" rows={3} maxLength={3000} required={task === "pergunta"} className="input" /></Field>}
        <button disabled={busy} className="btn">{busy ? "Escrevendo, pode levar um minuto..." : "Pedir"}</button>{r.error && <p role="alert" className="text-sm font-semibold text-red-600">{r.error}</p>}</form>
      {r.text && <div className="card space-y-3" role="status"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">{r.plain ? "Texto montado com os dados do sistema, sem IA" : "Rascunho da IA"}</h3><CopyButton text={r.text} label="Copiar" /></div><p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-700">Rascunho. Um advogado precisa conferir fatos, artigos e julgados antes de usar ou enviar.</p>
        {r.task === "minuta" ? <form action={keepAi} className="space-y-3"><Hidden v={{ system_id: systemId, case_id: kase, back: pieces }} /><Field label="Título da peça"><input name="title" required maxLength={160} defaultValue="Minuta com apoio de IA" className="input" /></Field><textarea key={r.text} name="body" aria-label="Texto" rows={20} defaultValue={r.text} className="input leading-relaxed" /><button className="btn">Guardar como rascunho</button></form> : <p className="whitespace-pre-line text-sm leading-relaxed">{r.text}</p>}</div>}
    </div>
  );
}
