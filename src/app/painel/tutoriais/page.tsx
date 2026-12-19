import { TUTORIAIS_ASSINANTE } from "@/lib/tutoriais";
import Tutoriais from "@/components/Tutoriais";

export default function TutoriaisAssinante() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Aprenda a criar o seu sistema, vender pela página de venda e pelo seu site, e acompanhar os clientes. Vídeos curtos, gravados na plataforma.</p>
      <Tutoriais items={TUTORIAIS_ASSINANTE} />
    </div>
  );
}
