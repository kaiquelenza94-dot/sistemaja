"use client";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import BookForm, { type ClientOpt, type Opt, type ServiceOpt, type Slot } from "./BookForm";
import ClientButton from "./ClientForm";
import Modal from "./Modal";
import WhatsAppButton from "@/components/WhatsAppButton";
import { markSent, reminderKey, useSent } from "@/components/lembretes/enviados";

/** Coluna da grade: um profissional (dia) ou um dia (semana). `open` = períodos abertos, em minutos. */
export type Column = { key: string; label: string; sub?: string; date: string; pro: string; today: boolean; open: [number, number][]; color?: string };
export type Item = { id: string; col: string; from: number; to: number; title: string; sub: string; tone: "confirmed" | "done" | "no_show"; guest?: boolean; color: string;
  /** Lembrete já enviado, e o link do WhatsApp de quem ainda vai ser atendido. `due` = a partir de quando o botão aparece. */
  sent?: boolean; remind?: { href: string; text: string; starts_at: string; due: number | null } };
export type Block = { id: string; col: string; from: number; to: number; label: string };

const SLOT = 30, PX = 54; // altura de meia hora: cabe o dedo e duas linhas
const y = (min: number) => (min / SLOT) * PX;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Cor da faixa: a do profissional enquanto está marcado, verde depois de atendido e vermelho na falta. */
const tone = (i: Item) => ({ "--c": i.tone === "done" ? "#10b981" : i.tone === "no_show" ? "#f87171" : i.color }) as React.CSSProperties;
const END: Record<Item["tone"], string> = { confirmed: "", done: "concluído", no_show: "faltou" };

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
const clock = () => Math.ceil(Date.now() / 60000) * 60000;
const everyMinute = (cb: () => void) => { const t = setInterval(cb, 60000); return () => clearInterval(t); };

export default function AgendaGrid({ systemId, from, to, columns, items, blocks, cards, clients, services, pros, canSave, newSlot, error, legend }: {
  systemId: string; from: number; to: number; columns: Column[]; items: Item[]; blocks: Block[];
  /** Cartão de cada agendamento, com os botões de fechar, remarcar e cancelar. */
  cards: Record<string, React.ReactNode>;
  clients: ClientOpt[]; services: ServiceOpt[]; pros: Opt[]; canSave: boolean; newSlot: Slot; error?: string;
  /** Na semana, a cor diz quem atende. */
  legend: { name: string; color: string }[];
}) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const now = useSyncExternalStore<number | null>(everyMinute, minuteNow, () => null), instant = useSyncExternalStore<number | null>(everyMinute, clock, () => null);
  const marked = useSent();
  const isSent = (i: Item) => i.sent || (!!i.remind && marked.has(reminderKey({ id: i.id, starts_at: i.remind.starts_at })));
  /** Só perto da hora, para a grade não virar um mar de botões verdes. */
  const canRemind = (i: Item) => instant !== null && !!i.remind && i.remind.due !== null && !isSent(i) && i.remind.due <= instant && +new Date(i.remind.starts_at) > instant;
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
      {legend.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs font-medium text-slate-500">{legend.map((l) => <span key={l.name} className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name}</span>)}</div>}

      <div ref={box} className="agenda-grade relative max-h-[72dvh] overflow-auto rounded-2xl" role="region" aria-label="Agenda por horário" tabIndex={0}>
        <div className="grid min-w-full" style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(${columns.length > 3 ? 124 : 140}px, 1fr))`, width: "max-content" }}>
          <div className="agenda-fixo sticky left-0 top-0 z-30 agenda-linha border-b" />
          {columns.map((c) => (
            <div key={c.key} className="agenda-fixo agenda-linha sticky top-0 z-20 border-b border-l px-3 py-2.5">
              {c.sub ? (
                <p className={`flex items-baseline gap-1.5 text-sm ${c.today ? "brand-text" : "text-slate-500"}`}><span className="capitalize">{c.label}</span><b className={c.today ? "" : "text-slate-900"}>{c.sub}</b></p>
              ) : (
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} /><span className="truncate">{c.label}</span></p>
              )}
            </div>
          ))}
          <div className="agenda-fixo sticky left-0 z-10">
            {rows.map((m) => <div key={m} style={{ height: PX }} className={`agenda-linha border-t px-2 pt-1.5 text-right text-xs tabular-nums ${m % 60 === 0 ? "font-medium text-slate-600" : "text-slate-400"}`}>{hhmm(m)}</div>)}
          </div>
          {columns.map((c) => {
            const mine = items.filter((i) => i.col === c.key), pos = lanes(mine);
            return (
              <div key={c.key} data-today={c.today || undefined} className="agenda-linha relative border-l">
                {rows.map((m) => {
                  const isOpen = c.open.some(([a, b]) => m >= a && m < b);
                  return (
                    <button key={m} type="button" onClick={() => setSlot({ date: c.date, time: hhmm(m), pro: c.pro })} style={{ height: PX }}
                      aria-label={`Marcar ${c.label} às ${hhmm(m)}`}
                      className={`agenda-vaga agenda-linha block w-full border-t ${isOpen ? "" : "agenda-fechado"}`} />
                  );
                })}
                {blocks.filter((b) => b.col === c.key).map((b) => {
                  const a = Math.max(b.from, from), z = Math.min(b.to, to);
                  return z > a && (
                    <div key={b.id} style={{ top: y(a - from) + 3, height: y(z - a) - 5 }} className="agenda-bloqueio pointer-events-none absolute inset-x-[3px] overflow-hidden rounded-[10px] px-2.5 py-1.5 text-xs font-medium text-slate-500">{b.label}</div>
                  );
                })}
                {mine.map((i) => {
                  const { lane, of } = pos.get(i.id)!, h = Math.max(y(i.to - i.from), 27) - 5, wa = of === 1 && h > 40 && canRemind(i), box = { top: y(i.from - from) + 3, height: h, left: `calc(${(lane / of) * 100}% + 3px)`, width: `calc(${100 / of}% - 6px)` };
                  return (
                    <Fragment key={i.id}>
                    <button type="button" onClick={() => setOpen(i.id)}
                      style={{ ...tone(i), ...box }}
                      aria-label={`${hhmm(i.from)} ${i.title}, ${i.sub}${END[i.tone] && `, ${END[i.tone]}`}`}
                      className={`agenda-cartao ${i.tone === "confirmed" ? "" : "agenda-passou"} absolute z-[5] flex flex-col overflow-hidden pl-2.5 ${wa ? "pr-12" : "pr-2"} text-left leading-tight ${h > 40 ? "pt-1.5" : "justify-center"}`}>
                      <span className="flex w-full items-center gap-1">
                        <b className={`min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-900 ${i.tone === "no_show" ? "line-through opacity-70" : ""}`}>{i.title}</b>
                        {isSent(i) && i.tone === "confirmed" && <span title="Lembrete enviado" aria-label="Lembrete enviado" className="agenda-novo agenda-enviado">✓</span>}
                        {i.guest && <span title="Ainda não está em clientes" className={of > 1 ? "agenda-novo agenda-novo-ponto" : "agenda-novo"}>{of > 1 ? "" : "+"}</span>}
                      </span>
                      {h > 40 && <span className="mt-0.5 block w-full truncate text-xs text-slate-600">{i.sub}{END[i.tone] && ` · ${END[i.tone]}`}</span>}
                      {h > 80 && of === 1 && <span className="mt-1 block text-[11px] tabular-nums text-slate-500">{hhmm(i.from)} às {hhmm(i.to)}</span>}
                    </button>
                    {wa && <span onClick={() => markSent({ id: i.id, starts_at: i.remind!.starts_at }, i.remind!.text)} style={{ top: box.top + Math.min(h, 49) / 2 - 20 }} className="absolute right-2 z-[6]"><WhatsAppButton compact href={i.remind!.href} label={`Mandar lembrete para ${i.title}`} /></span>}
                    </Fragment>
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
      <p className="text-xs text-slate-500">Toque em um espaço vazio para marcar, ou em um horário marcado para fechar, remarcar ou cancelar.{canSave && items.some((i) => i.guest) && " O sinal laranja mostra quem ainda não está em clientes."}{items.some((i) => i.tone === "confirmed" && isSent(i)) && " O ✓ verde mostra quem já recebeu o lembrete."}</p>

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
