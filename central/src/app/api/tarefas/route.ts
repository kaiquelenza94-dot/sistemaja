import { timingSafeEqual } from "node:crypto";
import { rodaTarefas } from "@/lib/avisos";

/** Chamada de tempos em tempos por um agendador, com "Authorization: Bearer CRON_SECRET". */
export async function GET(req: Request) {
  const certo = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), veio = Buffer.from(req.headers.get("authorization") ?? "");
  if ((process.env.CRON_SECRET?.length ?? 0) < 16 || certo.length !== veio.length || !timingSafeEqual(certo, veio)) return Response.json({ erro: "sem acesso" }, { status: 401 });
  try { return Response.json(await rodaTarefas()); } catch (e) { console.error("tarefas", e); return Response.json({ erro: "falhou" }, { status: 500 }); }
}
