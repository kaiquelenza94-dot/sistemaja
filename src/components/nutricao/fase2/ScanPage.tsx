import Link from "next/link";
import { hourBR } from "@/lib/nutricao-dados";
import { AVOID, mealByHour } from "@/lib/nutricao";
import { todayBR } from "@/lib/format";
import { open, type SP } from "./Levels";
import Scan from "./Scan";

export async function ScanPage({ slug, sp }: { slug: string; sp: SP }) {
  const o = await open(slug, "/codigo", "codigo", sp);
  if (o.view) return o.view;
  const { c, me } = o, avoid = (me.about?.avoid ?? []).map((a) => AVOID.find(([k]) => k === a)?.[1].toLowerCase()).join(", ");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div><h2 className="text-xl font-bold text-slate-900">Código de barras</h2><p className="text-sm text-slate-500">Aponte para as barras da embalagem. Você confere os valores antes de anotar.</p></div>
      <Scan systemId={c.s.id} today={todayBR()} meal={mealByHour(hourBR())} avoid={avoid} allergy={me.about?.allergy ?? null} />
      <p className="text-xs text-slate-500">Produtos do <a href="https://br.openfoodfacts.org" target="_blank" rel="noopener" className="underline">Open Food Facts</a>, base aberta feita por voluntários (licença ODbL). Pode ter erro: vale o que está na embalagem. Tudo o que você lê fica em <Link href={`${c.base}/meus-alimentos`} className="underline">Meus alimentos</Link>.</p>
    </div>
  );
}
