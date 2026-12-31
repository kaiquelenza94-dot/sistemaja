import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncOffice } from "@/lib/advocacia-cnj";

// O diário nacional recusa acesso de fora do Brasil.
export const preferredRegion = "gru1";
export const maxDuration = 300;

/** Busca diária de publicações e andamentos. Quem chama é o agendador, com o cabeçalho "authorization: Bearer <CRON_SECRET>". */
export async function GET(req: NextRequest) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || want.length !== got.length || !timingSafeEqual(want, got)) return NextResponse.json({ erro: "Sem permissão" }, { status: 401 });
  const db = createAdminClient(), until = Date.now() + 270000;
  const { data } = await db.from("law_settings").select("system_id").order("sync_at", { nullsFirst: true }).limit(200);
  let offices = 0, pubs = 0, moves = 0;
  for (const { system_id } of data ?? []) {
    if (Date.now() > until) break;
    if (!(await db.rpc("system_operational", { sid: system_id })).data) continue;
    const r = await syncOffice(db, system_id, { until });
    await db.from("law_settings").update({ sync_at: new Date().toISOString(), sync_note: r.errors.join(" ") || null }).eq("system_id", system_id);
    offices++; pubs += r.pubs; moves += r.moves;
  }
  return NextResponse.json({ escritorios: offices, publicacoes: pubs, andamentos: moves });
}
