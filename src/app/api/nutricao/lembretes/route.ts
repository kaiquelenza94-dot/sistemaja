import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cronToken, sendDue } from "@/lib/nutricao-push";

export const maxDuration = 60;
/** Quem chama é o agendador do banco, a cada 5 minutos, com a senha guardada em nutri_server. */
export async function POST(req: NextRequest) {
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  try {
    const token = await cronToken(), want = Buffer.from(`Bearer ${token}`);
    if (!token || want.length !== got.length || !timingSafeEqual(want, got)) return NextResponse.json({ erro: "Sem permissão" }, { status: 401 });
    return NextResponse.json(await sendDue());
  } catch { return NextResponse.json({ erro: "Não foi possível enviar agora" }, { status: 503 }); }
}
