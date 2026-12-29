"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import BookForm, { type ClientOpt, type Opt, type ServiceOpt, type Slot } from "./BookForm";
import ClientButton from "./ClientForm";
import Modal from "./Modal";

/** Coluna da grade: um profissional (dia) ou um dia (semana). `open` = períodos abertos, em minutos. */
export type Column = { key: string; label: string; sub?: string; date: string; pro: string; today: boolean; open: [number, number][] };
export type Item = { id: string; col: string; from: number; to: number; title: string; sub: string; tone: "confirmed" | "done" | "no_show"; guest?: boolean };
export type Block = { id: string; col: string; from: number; to: number; label: string };

const SLOT = 30, PX = 44; // altura de meia hora: cabe o dedo
const y = (min: number) => (min / SLOT) * PX;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const TONE: Record<Item["tone"], string> = {
  confirmed: "brand-grad text-white",
  done: "bg-green-700 text-white",
  no_show: "bg-red-800 text-white line-through",
};

/** Divide a largura quando dois horários se cruzam (encaixe, ou vários profissionais na semana). */
function lanes(items: Item[]) {
  const out = new Map<string, { lane: number; of: number }>();
  let group: Item[] = [], ends: number[] = [], limit = -1;
  const flush = () => { for (const i of group) out.get(i.id)!.of = ends.length; group = []; ends = []; };
  for (const i of [...items].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (i.from >= limit) flush();
    let lane = ends.findIndex((e) => e <= i.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = i.to;
    out.set(i.id, { lane, of: 1 });
    group.push(i);
    limit = Math.max(limit, i.to);
  }
  flush();
  return out;
}

const minuteNow = () => {
  const [h, m] = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }).split(":").map(Number);
  return h * 60 + m;
};
const everyMinute = (cb: () => void) => { const t = setInterval(cb, 60000); return () => clearInterval(t); };

export default function AgendaGrid({ systemId, from, to, columns, items, blocks, cards, clients, services, pros, canSave, newSlot, error }: {
  systemId: string; from: number; to: number; columns: Column[]; items: Item[]; blocks: Block[];
  /** Cartão de cada agendamento, com os botões de fechar, remarcar e cancelar. */
  cards: Record<string, React.ReactNode>;
  clients: ClientOpt[]; services: ServiceOpt[]; pros: Opt[]; canSave: boolean; newSlot: Slot; error?: string;
}) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const now = useSyncExternalStore<number | null>(everyMinute, minuteNow, () => null);
  const hasToday = columns.some((c) => c.today);

  useEffect(() => {
    if (!box.current) return;
    if (hasToday) box.current.scrollTop = Math.max(0, y(minuteNow() - from) - 90);
    const col = box.current.querySelector<HTMLElement>("[data-today]");
    if (col && columns.length > 3) box.current.scrollLeft = Math.max(0, col.offsetLeft - 60);
    // Só ao abrir: depois disso a pessoa rola como quiser
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = Array.from({ length: Math.ceil((to - from) / SLOT) }, (_, i) => from + i * SLOT);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setSlot(newSlot)} className="btn flex-1 sm:flex-none">+ Novo horário</button>
        {canSave && <ClientButton systemId={systemId} className="btn-outline flex-1 sm:flex-none" />}
      </div>

      <div ref={box} className="card relative max-h-[70dvh] overflow-auto p-0" role="region" aria-label="Agenda por horário" tabIndex={0}>
        <div className="grid min-w-full" style={{ gridTemplateColumns: `52px repeat(${columns.length}, minmax(${columns.length > 3 ? 116 : 132}px, 1fr))`, width: "max-content" }}>
          <div className="agenda-fixo sticky left-0 top-0 z-30 border-b border-slate-200" />
          {columns.map((c) => (
            <div key={c.key} className="agenda-fixo sticky top-0 z-20 truncate border-b border-l border-slate-200 px-2 py-2 text-center">
              <p className={`truncate text-sm font-bold ${c.today && c.sub ? "brand-text" : "text-slate-900"}`}>{c.label}</p>
              {c.sub && <p className="text-xs text-slate-500">{c.sub}</p>}
            </div>
          ))}
          <div className="agenda-fixo sticky left-0 z-10">
            {rows.map((m) => <div key={m} style={{ height: PX }} className="pr-2 pt-0.5 text-right text-xs tabular-nums text-slate-500">{m % 60 === 0 ? hhmm(m) : ""}</div>)}
          </div>
          {columns.map((c) => {
            const mine = items.filter((i) => i.col === c.key), pos = lanes(mine);
            return (
              <div key={c.key} data-today={c.today || undefined} className="relative border-l border-slate-200">
                {rows.map((m) => {
                  const isOpen = c.open.some(([a, b]) => m >= a && m < b);
                  return (
                    <button key={m} type="button" onClick={() => setSlot({ date: c.date, time: hhmm(m), pro: c.pro })} style={{ height: PX }}
                      aria-label={`Marcar ${c.label} às ${hhmm(m)}`}
                      className={`agenda-vaga block w-full border-t ${m % 60 === 0 ? "border-slate-200" : "border-slate-100"} ${isOpen ? "" : "agenda-fechado"}`} />
                  );
                })}
                {blocks.filter((b) => b.col === c.key).map((b) => {
                  const a = Math.max(b.from, from), z = Math.min(b.to, to);
                  return z > a && (
                    <div key={b.id} style={{ top: y(a - from), height: y(z - a) }} className="agenda-bloqueio pointer-events-none absolute inset-x-0 overflow-hidden px-2 py-1 text-xs font-medium text-slate-500">{b.label}</div>
                  );
                })}
                {mine.map((i) => {
                  const { lane, of } = pos.get(i.id)!, h = Math.max(y(i.to - i.from), 22) - 2;
                  return (
                    <button key={i.id} type="button" onClick={() => setOpen(i.id)}
                      style={{ top: y(i.from - from) + 1, height: h, left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)` }}
                      className={`absolute z-[5] overflow-hidden rounded-lg px-2 text-left text-xs shadow ${h > 36 ? "py-1" : ""} ${TONE[i.tone]}`}>
                      <b className="block truncate">{i.guest && <span title="Ainda não está em clientes">＋ </span>}{hhmm(i.from)} {i.title}</b>
                      {h > 36 && <span className="block truncate">{i.sub}</span>}
                    </button>
                  );
                })}
                {c.today && now !== null && now >= from && now < to && (
                  <div style={{ top: y(now - from) }} className="pointer-events-none absolute inset-x-0 z-[6] border-t-2 border-red-500"><span className="absolute -left-1 -top-[5px] h-2 w-2 rounded-full bg-red-500" /></div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-500">Toque em um espaço vazio para marcar, ou em um horário marcado para fechar, remarcar ou cancelar.{canSave && items.some((i) => i.guest) && " O sinal ＋ mostra quem ainda não está em clientes."}</p>

      {slot && <Modal title="Novo horário" onClose={() => setSlot(null)}><BookForm systemId={systemId} slot={slot} clients={clients} services={services} pros={pros} canSave={canSave} onDone={() => setSlot(null)} /></Modal>}
      {open && cards[open] && (
        <Modal title="Agendamento" onClose={() => setOpen(null)}>
          {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
          {cards[open]}
        </Modal>
      )}
    </>
  );
}
