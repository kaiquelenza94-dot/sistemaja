import { planilha } from "@/lib/planilha";
import { filtroDe } from "@/lib/relatorio";
import { exigeDono } from "@/lib/sessao";

export async function GET(req: Request) {
  await exigeDono();
  return planilha(filtroDe(Object.fromEntries(new URL(req.url).searchParams)), "dono");
}
