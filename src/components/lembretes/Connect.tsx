"use client";
import { useEffect, useState } from "react";
import { checkWhats, connectWhats, type LinkStatus } from "@/lib/actions/lembretes";

/** Conecta o WhatsApp do negócio: QR code (computador) ou código de 8 letras (quando só há o próprio celular). */
export default function Connect({ systemId, phone }: { systemId: string; phone: string | null }) {
  const [st, setSt] = useState<LinkStatus>({ state: "off" }), [ok, setOk] = useState(false), [busy, setBusy] = useState(false);
  const [byCode, setByCode] = useState(true), [number, setNumber] = useState(phone ?? "");
  const waiting = st.state === "connecting";
  useEffect(() => {
    if (!waiting) return;
    let stop = false, t: ReturnType<typeof setTimeout>;
    // Uma consulta de cada vez: só marca a próxima quando a anterior responde
    const look = async () => { const r = await checkWhats(systemId).catch(() => null); if (stop) return; if (r) setSt(r); t = setTimeout(look, 3000); };
    t = setTimeout(look, 3000);
    return () => { stop = true; clearTimeout(t); };
  }, [waiting, systemId]);
  async function start() {
    setBusy(true);
    setSt(await connectWhats(systemId, ok, byCode ? number : null).catch(() => ({ state: "off" as const, error: "Não foi possível conectar. Tente de novo." })));
    setBusy(false);
  }
  if (st.state === "open") return <p className="font-semibold text-green-700">✅ WhatsApp conectado.</p>;
  if (waiting) {
    const got = byCode ? st.code : st.qr;
    return (
      <div className="space-y-3 text-sm">
        <p>No celular do negócio, abra o WhatsApp e entre em <b>Aparelhos conectados</b>, <b>Conectar um aparelho</b>{byCode ? <> e <b>Conectar com número de telefone</b>. Digite este código:</> : <>. Aponte a câmera para este QR code:</>}</p>
        {!got ? <p className="text-slate-500">Gerando {byCode ? "o código" : "o QR code"}...</p>
          : byCode ? <p className="w-fit rounded-xl border border-slate-200 px-5 py-3 font-mono text-3xl font-bold tracking-widest text-slate-900">{got}</p>
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={got} alt="QR code para conectar o WhatsApp" className="h-60 w-60 rounded-xl bg-white p-2" />}
        <button type="button" onClick={() => setSt({ state: "off" })} className="btn-outline px-3 py-1.5 text-xs">Voltar</button>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={byCode} onClick={() => setByCode(true)} className={byCode ? "btn py-1.5" : "btn-outline py-1.5"}>Estou no celular</button>
        <button type="button" aria-pressed={!byCode} onClick={() => setByCode(false)} className={byCode ? "btn-outline py-1.5" : "btn py-1.5"}>Estou no computador</button>
      </div>
      {byCode && <div><label className="label" htmlFor="wa-num">WhatsApp do negócio, com DDD</label><input id="wa-num" value={number} onChange={(e) => setNumber(e.target.value)} inputMode="tel" placeholder="(11) 99999-9999" className="input max-w-xs" /></div>}
      <label className="flex items-start gap-2 text-slate-600"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} className="mt-1" /><span>Entendi que esta conexão não é a oficial do WhatsApp e que ele pode restringir ou bloquear o meu número.</span></label>
      {st.error && <p className="text-red-600">{st.error}</p>}
      <button type="button" disabled={busy || !ok} onClick={start} className="btn disabled:opacity-50">{busy ? "Gerando..." : byCode ? "Gerar código" : "Gerar QR code"}</button>
    </div>
  );
}
