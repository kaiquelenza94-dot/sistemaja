"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { addToDiary } from "@/lib/actions/nutricao";
import { findBarcode, saveBarcode } from "@/lib/actions/nutricao-fase2";
import { reader, type Read } from "@/lib/leitor";
import { ALL_MEALS, n0, n1 } from "@/lib/nutricao";
import type { Label } from "@/lib/nutricao-codigo";

const FIELDS = [["kcal", "Calorias (kcal)", true], ["protein", "Proteína (g)", true], ["carb", "Carboidrato (g)", true], ["fat", "Gordura total (g)", true], ["fiber", "Fibra (g)", false], ["sodium", "Sódio (mg)", false]] as const;
type Key = (typeof FIELDS)[number][0];
const show = (v: number | null) => (v === null ? "" : String(v).replace(".", ",")), num = (v: string) => { const n = Number(v.trim().replace(",", ".")); return v.trim() && Number.isFinite(n) ? n : null; };

/** Do código da embalagem ao diário: lê, busca, deixa a pessoa conferir, guarda e anota. */
export default function Scan({ systemId, today, meal: guess, avoid, allergy }: { systemId: string; today: string; meal: string; avoid: string; allergy: string | null }) {
  const [on, setOn] = useState(false), [code, setCode] = useState(""), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null), [busy, setBusy] = useState(false), [food, setFood] = useState<Label | null>(null);
  const [vals, setVals] = useState<Record<Key, string>>({ kcal: "", protein: "", carb: "", fat: "", fiber: "", sodium: "" }), [name, setName] = useState(""), [grams, setGrams] = useState("100"), [meal, setMeal] = useState(guess);
  const video = useRef<HTMLVideoElement>(null), read = useRef<Read | null>(null), router = useRouter();

  async function find(ean: string) {
    setBusy(true); setMsg(null); setFood(null); setCode(ean);
    try {
      const r = await findBarcode(systemId, ean);
      if (r.error) setMsg({ ok: false, text: r.error });
      else {
        const f: Label = r.food ?? { ean, id: null, from: "off", name: "", brand: null, kcal: null, protein: null, carb: null, fat: null, fiber: null, sodium: null, micro: {}, measures: [], ingredients: null, allergens: null };
        setFood(f); setName(f.name); setVals(Object.fromEntries(FIELDS.map(([k]) => [k, show(f[k])])) as Record<Key, string>); setGrams(show(f.measures[0]?.g ?? 100));
        if (!r.food) setMsg({ ok: false, text: "Esse produto ainda não está na base. Copie os números da embalagem e ele fica guardado para você." });
        else if (f.from === "off" && FIELDS.some(([k, , q]) => q && f[k] === null)) setMsg({ ok: false, text: "O cadastro desse produto está incompleto. Complete com os números da embalagem." });
      }
    } catch { setMsg({ ok: false, text: "Sem conexão. Confira a internet e tente de novo." }); }
    setBusy(false);
  }
  const found = useRef(find);
  useEffect(() => { found.current = find; });
  useEffect(() => {
    if (!on) return;
    let live = true, stream: MediaStream | null = null, timer = 0;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
        if (!live) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!; v.srcObject = stream; await v.play();
        read.current ??= await reader();
        const tick = async () => {
          if (!live) return;
          const ean = await read.current!(v);
          if (live && ean && /^\d{8,14}$/.test(ean)) { setOn(false); navigator.vibrate?.(80); void found.current(ean); return; }
          timer = window.setTimeout(tick, 180);
        };
        void tick();
      } catch { if (live) { setOn(false); setMsg({ ok: false, text: "Não deu para abrir a câmera. Libere a câmera no navegador, envie uma foto do código ou digite os números." }); } }
    })();
    return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]);
  async function photo(file?: File) {
    if (!file) return;
    setBusy(true); setMsg(null);
    try { read.current ??= await reader(); const ean = await read.current(await createImageBitmap(file)); if (ean) { await find(ean); return; } setMsg({ ok: false, text: "Não achei o código na foto. Chegue mais perto, com boa luz, ou digite os números." }); }
    catch { setMsg({ ok: false, text: "Não deu para ler essa foto. Digite os números do código." }); }
    setBusy(false);
  }
  const v = Object.fromEntries(FIELDS.map(([k]) => [k, num(vals[k])])) as Record<Key, number | null>, g = num(grams) ?? 0;
  async function save(log: boolean) {
    if (!food) return;
    if (log && !(g > 0 && g <= 5000)) return setMsg({ ok: false, text: "Digite quanto você comeu, em gramas ou ml." });
    setBusy(true); setMsg(null);
    try {
      let id = food.id;
      if (!id || food.from === "seu") { const r = await saveBarcode(systemId, { ...food, ...v, name }); if (r.error) { setMsg({ ok: false, text: r.error }); setBusy(false); return; } id = r.id ?? null; }
      if (log && id) { const r = await addToDiary(systemId, today, meal, [{ f: id, g, l: null }]); if (r.error) { setMsg({ ok: false, text: r.error }); setBusy(false); return; } }
      setMsg({ ok: true, text: log ? `${name} anotado em ${ALL_MEALS.find(([k]) => k === meal)?.[1]}.` : `${name} guardado em Meus alimentos.` }); setFood(null); setCode(""); router.refresh();
    } catch { setMsg({ ok: false, text: "Sem conexão. Confira a internet e tente de novo." }); }
    setBusy(false);
  }
  const locked = food?.from === "equipe";
  return (
    <div className="space-y-4">
      {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm font-medium ${msg.ok ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-800"}`}>{msg.text}</p>}
      {!food && <section className="card space-y-4">
        {on ? <div className="relative overflow-hidden rounded-2xl bg-black"><video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" /><span aria-hidden className="absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/80" /><button type="button" onClick={() => setOn(false)} className="btn-outline absolute bottom-3 left-1/2 -translate-x-1/2 bg-white text-slate-900">Fechar câmera</button></div>
          : <div className="grid gap-2 sm:grid-cols-2"><button type="button" disabled={busy} onClick={() => { setMsg(null); setOn(true); }} className="btn py-3.5 text-base">Ler com a câmera</button><label className="btn-outline cursor-pointer py-3.5">Enviar foto do código<input type="file" accept="image/*" className="sr-only" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ""; }} /></label></div>}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(code.replace(/\D/g, "")); }}><input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={20} placeholder="Ou digite os números do código" aria-label="Números do código de barras" className="input" /><button disabled={busy || code.replace(/\D/g, "").length < 8} className="btn-outline">{busy ? "Buscando..." : "Buscar"}</button></form>
      </section>}
      {food && <section className="card space-y-4" data-ean={food.ean}>
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="font-bold text-slate-900">{food.name || "Cadastrar produto"}{food.brand && <span className="font-normal text-slate-500"> {food.brand}</span>}</h2><p className="text-xs text-slate-500">Código {food.ean} · {food.from === "seu" ? "guardado por você" : food.from === "equipe" ? "cadastrado pela equipe" : food.name ? "Open Food Facts" : "novo"}</p></div><button type="button" onClick={() => { setFood(null); setMsg(null); }} className="btn-outline shrink-0 px-3 py-2">Ler outro</button></div>
        {(food.allergens || food.ingredients) && <div className="text-sm text-slate-600">{food.allergens && <p><b className="text-slate-900">Contém, segundo o cadastro:</b> {food.allergens}.</p>}{food.ingredients && <details><summary className="cursor-pointer text-slate-500">Ingredientes</summary><p className="mt-1">{food.ingredients}</p></details>}</div>}
        {(avoid || allergy) && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Você contou que não come ou tem alergia a: {[avoid, allergy].filter(Boolean).join("; ")}. Confira a embalagem.</p>}
        {!locked && <><label className="block"><span className="label">Nome</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="input" /></label><fieldset><legend className="label">Em 100 g ou 100 ml, confira com a embalagem</legend><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{FIELDS.map(([k, l, q]) => <label key={k}><span className="text-xs text-slate-500">{l}{q ? "" : ", opcional"}</span><input value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} inputMode="decimal" className="input" /></label>)}</div></fieldset></>}
        <div className="flex flex-wrap items-end gap-3"><label className="w-32"><span className="label">Comi (g ou ml)</span><input value={grams} onChange={(e) => setGrams(e.target.value)} inputMode="decimal" className="input" /></label><label className="flex-1"><span className="label">Refeição</span><select value={meal} onChange={(e) => setMeal(e.target.value)} className="input">{ALL_MEALS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
        {v.kcal !== null && v.protein !== null && g > 0 && <p className="text-sm text-slate-500">São <b className="text-slate-900">{n0((v.kcal * g) / 100)} kcal</b> e <b className="text-slate-900">{n1((v.protein * g) / 100)} g</b> de proteína.</p>}
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => save(true)} className="btn flex-1 py-3">{busy ? "Salvando..." : "Anotar no diário"}</button>{!locked && <button type="button" disabled={busy} onClick={() => save(false)} className="btn-outline">Só guardar</button>}</div>
      </section>}
    </div>
  );
}
