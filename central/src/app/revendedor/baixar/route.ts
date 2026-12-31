import { planilha } from "@/lib/planilha";
import { filtroDe } from "@/lib/relatorio";
import { exigeRevendedor } from "@/lib/sessao";

export async function GET(req: Request) {
  const eu = await exigeRevendedor(), q = new URL(req.url).searchParams;
  return planilha(filtroDe({ de: q.get("de") ?? "", ate: q.get("ate") ?? "", produto: q.get("produto") ?? "", revendedor: eu.id }), "revendedor");
}
