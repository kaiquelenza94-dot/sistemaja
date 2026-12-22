"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { receptionCheckin, type CheckinResult } from "@/lib/actions/estudio";

/** Recepção: câmera lê o QR code do aluno; também aceita código digitado ou busca pelo nome. */
export default function CheckinScanner({ systemId, students }: { systemId: string; students: { id: string; name: string }[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const busy = useRef(false), last = useRef({ code: "", at: 0 });
  const [on, setOn] = useState(false), [err, setErr] = useState(""), [res, setRes] = useState<CheckinResult | null>(null), [q, setQ] = useState("");
  const router = useRouter();

  const run = useCallback(async (code: string, student: string | null, force = false) => {
    if (busy.current) return;
    busy.current = true;
    try { setRes(await receptionCheckin(systemId, code, student, force)); setQ(""); router.refresh(); }
    catch { setRes({ ok: false, reason: "Sem conexão. Tente de novo.", name: null, className: null, studentId: null }); }
    finally { busy.current = false; }
  }, [systemId, router]);

  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null, timer = 0, dead = false;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      const v = video.current;
      if (v && ctx && v.videoWidth) {
        const w = Math.min(640, v.videoWidth), h = Math.round((v.videoHeight / v.videoWidth) * w);
        canvas.width = w; canvas.height = h; ctx.drawImage(v, 0, 0, w, h);
        const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data;
        const now = Date.now();
        if (code && (code !== last.current.code || now - last.current.at > 6000)) { last.current = { code, at: now }; void run(code, null); }
      }
      timer = window.setTimeout(tick, 250);
    };
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } }).then((s) => {
      if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; if (video.current) { video.current.srcObject = s; void video.current.play(); } tick();
    }).catch(() => { setErr("Não consegui abrir a câmera. Libere o acesso no navegador ou digite o código."); setOn(false); });
    return () => { dead = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on, run]);

  const found = q.trim().length > 1 ? students.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const isCode = /^(SJ:)?[0-9A-F]{10}$/i.test(q.trim());
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card space-y-3">
        <h2 className="font-bold">Ler o QR code do aluno</h2>
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-slate-100">
          <video ref={video} muted playsInline className={`h-full w-full object-cover ${on ? "" : "hidden"}`} />
          {on ? <div className="pointer-events-none absolute inset-0 m-auto h-40 w-40 rounded-2xl border-4 border-white/80" />
            : <div className="flex h-full items-center justify-center"><button type="button" onClick={() => { if (!navigator.mediaDevices) { setErr("Este navegador não abre a câmera. Digite o código."); return; } setErr(""); setOn(true); }} className="btn">Abrir câmera</button></div>}
        </div>
        {on && <button type="button" onClick={() => setOn(false)} className="btn-outline w-full">Fechar câmera</button>}
        {err && <p className="text-sm text-amber-600">{err}</p>}
        <form onSubmit={(e) => { e.preventDefault(); if (isCode) void run(q.trim(), null); else if (found.length === 1) void run("", found[0].id); }}>
          <label className="label" htmlFor="ck">Sem celular? Busque pelo nome ou digite o código</label>
          <input id="ck" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Nome do aluno ou código" className="input" />
        </form>
        {isCode && <button type="button" onClick={() => void run(q.trim(), null)} className="btn w-full">Fazer check-in com o código</button>}
        {found.map((s) => <button key={s.id} type="button" onClick={() => void run("", s.id)} className="btn-outline w-full justify-between">{s.name}<span className="brand-text">Check-in →</span></button>)}
      </div>
      <div aria-live="assertive" className={`card flex min-h-64 flex-col items-center justify-center gap-2 text-center ${res ? (res.ok ? "border-2 border-emerald-500" : "border-2 border-red-500") : ""}`}>
        {!res ? <p className="text-slate-500">O resultado aparece aqui: liberado ou com pendência.</p> : (
          <>
            <p className="text-6xl">{res.ok ? "✅" : "⛔"}</p>
            <p className={`text-2xl font-bold ${res.ok ? "text-emerald-600" : "text-red-600"}`}>{res.ok ? "Liberado" : "Não liberado"}</p>
            {res.name && <p className="text-xl font-semibold">{res.name}</p>}
            {res.className && <p className="text-slate-500">Presença marcada em {res.className}</p>}
            {res.reason && <p className="text-slate-500">{res.reason}</p>}
            {!res.ok && res.studentId && <button type="button" onClick={() => void run("", res.studentId, true)} className="btn-outline mt-2">Liberar mesmo assim</button>}
          </>
        )}
      </div>
    </div>
  );
}
