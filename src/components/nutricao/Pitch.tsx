import Link from "next/link";
import { TONE, Ring, Bar } from "./bits";

/** Topo do site para quem ainda não entrou: mostra o diário com um dia de exemplo. */
export default function NutriPitch({ base }: { base: string }) {
  return (
    <section className="vitrine-hero grid items-center gap-8 rounded-3xl p-7 lg:grid-cols-2 lg:p-10">
      <div>
        <h1 className="font-display text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">Quanta proteína você comeu hoje?</h1>
        <p className="mt-4 max-w-md text-slate-600">Diga o seu peso, a altura e o objetivo. O diário calcula a sua meta, sugere as refeições e soma proteína, carboidrato, gordura e vitaminas do que você comer.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link href={`${base}/entrar?cadastro=1&next=${encodeURIComponent(`${base}/painel`)}`} className="btn px-6 py-3 text-base">Começar o meu diário</Link><Link href={`${base}/entrar?next=${encodeURIComponent(`${base}/painel`)}`} className="btn-outline px-6 py-3 text-base">Já tenho conta</Link></div>
      </div>
      <div className="card space-y-4">
        <p className="text-sm text-slate-500">Exemplo: arroz, feijão, frango grelhado e salada no almoço</p>
        <div className="flex justify-center gap-6"><Ring label="Proteína" unit="g" value={47} goal={120} color={TONE.protein} /><Ring label="Calorias" unit="kcal" value={484} goal={2000} color="var(--brand-d, var(--brand))" /></div>
        <Bar label="Carboidrato" value={51} goal={225} color={TONE.carb} /><Bar label="Gordura" value={9} goal={65} color={TONE.fat} />
      </div>
    </section>
  );
}
