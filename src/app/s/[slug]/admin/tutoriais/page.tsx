import { ALL as LAW_ALL, lawGate } from "@/lib/advocacia-dados";
import { ALL, realtyGate } from "@/lib/imobiliaria-dados";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem } from "@/lib/tenant";
import { tutoriaisDoNicho } from "@/lib/tutoriais";
import Tutoriais from "@/components/Tutoriais";

export default async function TutoriaisSistema({ params }: PageProps<"/s/[slug]/admin/tutoriais">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, ["medico", "recepcao", "financeiro"]);
  await realtyGate(s, ALL);
  await lawGate(s, LAW_ALL);
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Vídeos curtos gravados no próprio sistema, com narração e o passo a passo escrito. Comece pelo primeiro e em poucos minutos está tudo pronto.</p>
      <Tutoriais items={tutoriaisDoNicho(s.niche_slug)} />
    </div>
  );
}
