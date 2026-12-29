"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { isDrink, measureLabel, n0, n1, portion, SOURCE_LABEL, type Food, type Item, type Measure, type Saved } from "@/lib/nutricao";
import type { SaveResult } from "@/lib/actions/nutricao";

const GRAM: Measure = { n: "gramas", g: 1 }, ML: Measure = { n: "ml", g: 1 };
const raw = (m: Measure) => m === GRAM || m === ML;

/** Janela para achar um alimento, escolher a quantidade e anotar. Serve para o diário do cliente e para o plano que a equipe monta. */
export default function AddFood({ systemId, title, save, recent = [], saved = [], logSaved, foodsHref, withNote, label = "Adicionar", pick: onPick, big, closeOnPick }: {
  systemId: string; title: string; label?: string; recent?: Food[]; saved?: Saved[]; foodsHref?: string; withNote?: boolean;
  /** Botão grande, para a tela de adicionar. */
  big?: React.ReactNode;
  /** Fecha a janela assim que escolhe. */
  closeOnPick?: boolean;
  /** Com "pick", o alimento volta para quem abriu a janela, sem gravar nada. */
  pick?: (food: Food, item: Item) => void;
  save?: (items: Item[], note?: string) => Promise<SaveResult>; logSaved?: (id: string) => Promise<SaveResult>;
}) {
  const [open, setOpen] = useState(false), [tab, setTab] = useState<"busca" | "salvas">("busca");
  const [q, setQ] = useState(""), [found, setFound] = useState<Food[] | null>(null), [fail, setFail] = useState(false);
  const [food, setFood] = useState<Food | null>(null), [measure, setMeasure] = useState<Measure>(GRAM), [qty, setQty] = useState("1"), [note, setNote] = useState("");
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const box = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null), router = useRouter();
  const term = q.trim();

  useEffect(() => { if (open) box.current?.showModal(); else box.current?.close(); }, [open]);
  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const { data, error } = await createClient().rpc("nutri_search", { p_system: systemId, p_q: term });
      if (live) { setFail(!!error); setFound((data ?? []) as Food[]); }
    }, 220);
    return () => { live = false; clearTimeout(t); };
  }, [term, systemId]);

  function pick(f: Food) {
    setFood(f); setMsg(null); setNote("");
    if (f.grams) { setMeasure(isDrink(f) ? ML : GRAM); setQty(String(Number(f.grams)).replace(".", ",")); } // repete a última quantidade
    else if (f.measures.length) { setMeasure(f.measures[0]); setQty("1"); }
    else { setMeasure(isDrink(f) ? ML : GRAM); setQty("100"); }
  }
  const amount = Number(qty.replace(",", ".")), g = Number.isFinite(amount) ? Math.round(amount * measure.g * 10) / 10 : 0, valid = g > 0 && g <= 5000;
  const now = food && valid ? portion(food, g) : null;

  async function run(job: () => Promise<SaveResult>, okText: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await job();
      if (r.error) setMsg({ ok: false, text: r.error });
      else { setMsg({ ok: true, text: okText }); setFood(null); setQ(""); setFound(null); router.refresh(); input.current?.focus(); }
    } catch { setMsg({ ok: false, text: "Sem conexão. Confira a internet e tente de novo." }); }
    setBusy(false);
  }
  function add() {
    if (!food || !valid) return;
    const item: Item = { f: food.id, g, l: raw(measure) ? (g === Number(food.grams) && food.label ? food.label : measure === ML ? `${n1(g)} ml` : null) : measureLabel(amount, measure) };
    if (onPick) { onPick(food, item); setMsg({ ok: true, text: `${food.name} entrou no prato. Pode adicionar outro.` }); setFood(null); setQ(""); setFound(null); if (closeOnPick) setOpen(false); }
    else if (save) void run(() => save([item], note), `${food.name} anotado. Pode adicionar outro.`);
  }
  const step = (d: number) => { const s = raw(measure) ? 10 : 0.5, v = Math.max(s, Math.round(((Number.isFinite(amount) ? amount : 0) + d * s) * 10) / 10); setQty(String(v).replace(".", ",")); };

  const list = term.length < 2 ? recent : found;
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setMsg(null); setFood(null); setTab("busca"); }} className={big ? "btn-outline flex w-full flex-col items-start gap-0.5 p-4 text-left" : "btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"} aria-label={`${label} em ${title}`}>{big ?? `+ ${label}`}</button>
      <dialog ref={box} onClose={() => setOpen(false)} aria-label={`${label}: ${title}`}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-inherit backdrop:bg-black/60 sm:m-auto sm:h-[min(44rem,92dvh)] sm:max-w-lg">
        {open && (
          <div className="card flex h-full flex-col gap-3 rounded-none p-4 sm:rounded-2xl sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">{title}</h2>
              <button type="button" onClick={() => setOpen(false)} className="btn-outline px-4 py-2">{msg?.ok ? "Concluir" : "Fechar"}</button>
            </div>
            {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm font-medium ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
            {!food && logSaved && (
              <div className="flex gap-2" role="tablist">
                {([["busca", "Alimentos"], ["salvas", "Meus pratos"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`${tab === k ? "btn" : "btn-outline"} px-4 py-2`}>{l}</button>)}
              </div>
            )}
            {!food && tab === "busca" && (
              <>
                <input ref={input} autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: arroz, frango grelhado, banana" aria-label="Buscar alimento" className="input py-3 text-base" enterKeyHint="search" />
                <div className="-mx-1 flex-1 overflow-y-auto px-1">
                  {term.length < 2 && <p className="pb-2 text-sm text-slate-500">{recent.length ? "Os que você mais usa" : "Digite o nome do alimento. São quase 600, com os valores da tabela brasileira."}</p>}
                  {fail && term.length >= 2 && <p className="py-6 text-center text-sm text-red-600">Não foi possível buscar agora. Tente de novo.</p>}
                  {!fail && term.length >= 2 && found?.length === 0 && <div className="py-6 text-center text-sm text-slate-500"><p>Nada com esse nome. Tente uma palavra só, como “queijo”.</p>{foodsHref && <a href={foodsHref} className="mt-2 inline-block font-semibold brand-text underline">Cadastrar pelo rótulo</a>}</div>}
                  <ul className="divide-y divide-slate-100">
                    {(list ?? []).map((f) => (
                      <li key={f.id}>
                        <button type="button" onClick={() => pick(f)} className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-3 text-left hover:bg-slate-50">
                          <span className="min-w-0"><span className="block font-semibold text-slate-900">{f.name}{f.brand && <span className="font-normal text-slate-500"> {f.brand}</span>}</span>
                            <span className="text-xs text-slate-500">{f.grams ? `Da última vez: ${f.label ?? `${n1(Number(f.grams))} g`}` : `${n1(f.protein)} g de proteína em 100 g`}{f.source === "equipe" || f.source === "cliente" ? ` · ${SOURCE_LABEL[f.source]}` : ""}</span></span>
                          <span className="shrink-0 text-right text-sm text-slate-500"><b className="text-slate-900">{n0(f.grams ? portion(f, Number(f.grams)).kcal : f.kcal)}</b> kcal</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
            {!food && tab === "salvas" && logSaved && (
              <div className="flex-1 overflow-y-auto">
                {saved.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Monte um prato em Meus pratos, no menu, ou salve uma refeição do diário. Depois ele entra aqui com um toque.</p>}
                <ul className="divide-y divide-slate-100">
                  {saved.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block font-semibold text-slate-900">{s.name}</span><span className="line-clamp-2 text-xs text-slate-500">{s.items.map((i) => i.n).join(", ")}</span></span><button type="button" disabled={busy} onClick={() => run(() => logSaved(s.id), `${s.name} anotado.`)} className="btn shrink-0 px-3 py-2">Usar</button></li>)}
                </ul>
              </div>
            )}
            {food && (
              <form className="flex flex-1 flex-col gap-4 overflow-y-auto" onSubmit={(e) => { e.preventDefault(); add(); }}>
                <div><button type="button" onClick={() => setFood(null)} className="text-sm text-slate-500 hover:underline">← Trocar alimento</button><h3 className="mt-1 text-xl font-bold text-slate-900">{food.name}</h3><p className="text-xs text-slate-500">{SOURCE_LABEL[food.source]}</p></div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Medida">
                  {[...food.measures, ...(isDrink(food) ? [ML] : []), GRAM].map((m) => <button key={m.n} type="button" aria-pressed={measure.n === m.n} onClick={() => { setMeasure(m); setQty(raw(m) ? String(g || 100).replace(".", ",") : "1"); }} className={`${measure.n === m.n ? "btn" : "btn-outline"} px-3 py-2`}>{m.n}{!raw(m) && <span className="font-normal opacity-75">{n1(m.g)} g</span>}</button>)}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => step(-1)} aria-label="Diminuir" className="btn-outline h-12 w-12 text-xl">−</button>
                  <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" aria-label={`Quantidade em ${measure.n}`} className="input h-12 flex-1 text-center text-xl font-bold" />
                  <button type="button" onClick={() => step(1)} aria-label="Aumentar" className="btn-outline h-12 w-12 text-xl">+</button>
                </div>
                <p className="text-center text-sm text-slate-500">{valid ? <>{measure === ML ? `${n1(g)} ml, cerca de ${n1(g)} g` : measure === GRAM ? `${n1(g)} gramas` : `${measureLabel(amount, measure)}, cerca de ${n1(g)} g`}</> : "Digite uma quantidade entre 1 g e 5.000 g."}</p>
                {now && (
                  <dl className="grid grid-cols-4 gap-2 text-center">
                    {([["Proteína", now.protein, "g"], ["Calorias", now.kcal, "kcal"], ["Carbo", now.carb, "g"], ["Gordura", now.fat, "g"]] as const).map(([l, v, u]) => <div key={l} className="brand-soft rounded-xl px-1 py-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="text-lg font-bold text-slate-900">{u === "kcal" ? n0(v) : n1(v)}<span className="text-xs font-normal text-slate-500"> {u}</span></dd></div>)}
                  </dl>
                )}
                {withNote && <label className="block"><span className="label">Observação (opcional)</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Ex.: pode trocar por peixe" className="input" /></label>}
                <button disabled={!valid || busy} className="btn mt-auto py-3.5 text-base">{busy ? "Salvando..." : "Adicionar"}</button>
              </form>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
