import Link from "next/link";
import { startDiary } from "@/lib/actions/nutricao";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/clinica/bits";

/** Primeiro acesso: explica o que é guardado e quem vê, antes de anotar qualquer coisa. */
export default function Consent({ systemId, business, name, back, sp }: { systemId: string; business: string; name: string; back: string; sp: Record<string, string | string[] | undefined> }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Flash sp={sp} />
      <section className="hero-grad rounded-3xl border border-slate-200 p-7">
        <h2 className="text-3xl font-bold text-slate-900">Olá, {name}!</h2>
        <p className="mt-2 text-slate-600">Calcule a sua meta, receba sugestões de refeição e veja na hora a proteína, o carboidrato, a gordura e as vitaminas do que comeu.</p>
      </section>
      <form action={startDiary} className="card space-y-4">
        <Hidden v={{ system_id: systemId, back }} />
        <h3 className="font-bold text-slate-900">Antes de começar</h3>
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Guardamos o que você anotar: altura, idade, peso, medidas, alimentos, água, treino, sono, hábitos e metas.</li>
          <li>Só você e a equipe da {business} veem essas informações. As fotos de evolução, só você vê.</li>
          <li>Você pode apagar tudo quando quiser, em Meu perfil e metas.</li>
          <li>Os números são uma estimativa e não substituem consulta. Gestantes, menores de 18 anos e quem tem doença ou histórico de transtorno alimentar devem usar com acompanhamento profissional.</li>
        </ul>
        <label className="flex items-start gap-3 text-sm font-medium text-slate-900"><input type="checkbox" name="aceito" required className="mt-0.5 h-5 w-5 shrink-0" />Concordo que a {business} guarde essas informações para o meu acompanhamento (Lei Geral de Proteção de Dados).</label>
        <button className="btn w-full py-3 text-base">Começar o meu diário</button>
      </form>
      <p className="text-center text-sm text-slate-500"><Link href={`${back.replace(/\/[^/]*$/, "") || ""}/agendar`} className="underline">Só quero marcar uma consulta</Link></p>
    </div>
  );
}
