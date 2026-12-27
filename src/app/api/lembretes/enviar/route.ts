import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { whatsReady, whatsSend, whatsState } from "@/lib/evolution";
import { reminderText } from "@/lib/lembretes";
import { waDigits } from "@/lib/whatsapp";

export const maxDuration = 120;
const MAX_TRIES = 3;
type Sys = { system_id: string; name: string; message: string | null; state: string };
type Job = { id: string; starts_at: string; name: string; phone: string; service: string; tries: number };

/** Envia os lembretes da hora. Quem chama é o agendador, a cada 2 minutos, com o cabeçalho "authorization: Bearer <CRON_SECRET>". */
export async function GET(req: NextRequest) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return NextResponse.json({ erro: "Sem permissão" }, { status: 401 });
  if (!whatsReady()) return NextResponse.json({ erro: "Servidor de WhatsApp não configurado" }, { status: 503 });
  const db = createAdminClient(), until = Date.now() + 85000;
  const { data, error } = await db.rpc("reminder_systems");
  if (error) return NextResponse.json({ erro: "Falha ao consultar" }, { status: 500 });
  let sent = 0, failed = 0, down = 0, errors = 0;

  async function run(s: Sys) {
    const state = await whatsState(s.system_id).catch(() => null);
    // Servidor fora do ar não é o negócio que desconectou: tenta na próxima rodada
    if (!state) { errors++; return; }
    // Ainda lendo o QR code pela primeira vez: não é queda
    if (s.state === "connecting" && state !== "open") return;
    const now = state === "open" ? "open" : "down";
    if (now !== s.state) await db.from("reminder_settings").update({ state: now, state_at: new Date().toISOString() }).eq("system_id", s.system_id);
    if (now === "down") { down++; return; }
    while (Date.now() < until) {
      const { data: rows, error: e } = await db.rpc("reminder_claim", { p_system: s.system_id });
      if (e) { errors++; return; }
      const j = (rows as Job[] | null)?.[0];
      if (!j) return;
      const r = await whatsSend(s.system_id, waDigits(j.phone)!, reminderText(s.message, { name: j.name, business: s.name, service: j.service, starts_at: j.starts_at }));
      const status = r.status === "retry" && j.tries >= MAX_TRIES ? "failed" : r.status;
      await db.from("reminder_log").update({ status, note: r.note, updated_at: new Date().toISOString() }).eq("appointment_id", j.id).eq("starts_at", j.starts_at);
      if (status === "sent") sent++; else failed++;
      // Um de cada vez, com intervalo de gente: rajada de mensagens é o que mais derruba número
      await new Promise((ok) => setTimeout(ok, 4000 + Math.random() * 5000));
    }
  }
  const list = (data ?? []) as Sys[];
  await Promise.all(Array.from({ length: 20 }, async () => { for (let s = list.shift(); s && Date.now() < until; s = list.shift()) await run(s).catch(() => { errors++; }); }));
  return NextResponse.json({ enviados: sent, nao_enviados: failed, desconectados: down, erros: errors });
}
