import { labelOf, SIZES, speciesEmoji, STAGES, stageTone, stagesOf, TEMPERS } from "@/lib/petshop";

export { Empty, Field, Hidden, Kpis, small } from "@/components/clinica/bits";
export const money = (c: number) => (c / 100).toFixed(2).replace(".", ",");
export const Options = ({ list, empty }: { list: readonly (readonly [string, string])[]; empty?: string }) => <>{empty !== undefined && <option value="">{empty}</option>}{list.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</>;

/** Foto do pet ou, sem foto, o bichinho da espécie. */
export function PetAvatar({ url, species, name, size = 48 }: { url?: string | null; species: string; name: string; size?: number }) {
  const box = { width: size, height: size };
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={`Foto de ${name}`} style={box} className="shrink-0 rounded-full object-cover" />
    : <span style={{ ...box, fontSize: size * 0.5 }} className="brand-soft flex shrink-0 items-center justify-center rounded-full" aria-hidden>{speciesEmoji(species)}</span>;
}
// eslint-disable-next-line @next/next/no-img-element
export const Photo = ({ src, alt }: { src?: string; alt: string }) => <img src={src} alt={alt} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />;
/** O que quem vai mexer no pet precisa ver antes de começar. */
export function PetAlerts({ pet }: { pet: { temperament: string; health: string | null; grooming?: string | null } }) {
  if (pet.temperament === "tranquilo" && !pet.health && !pet.grooming) return null;
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      {pet.temperament !== "tranquilo" && <span className={`badge ${pet.temperament === "cuidado" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>⚠️ {labelOf(TEMPERS, pet.temperament)}</span>}
      {pet.health && <span className="badge whitespace-normal bg-red-100 text-left text-red-700">❤️‍🩹 {pet.health}</span>}
      {pet.grooming && <span className="badge whitespace-normal bg-slate-100 text-left text-slate-600">✂️ {pet.grooming}</span>}
    </div>
  );
}
export const petLine = (p: { breed: string | null; size: string; species: string }) => [p.breed || (p.species === "gato" ? "Gato" : p.species === "cao" ? "Cachorro" : "Pet"), `porte ${labelOf(SIZES, p.size).toLowerCase()}`].join(" · ");
export const StageBadge = ({ stage }: { stage: string }) => <span className={`badge ${stageTone(stage)}`}>{labelOf(STAGES, stage)}</span>;

/** Linha das etapas, usada no quadro e no link que o tutor acompanha. */
export function StageTrack({ kind, stage, times }: { kind: string | null; stage: string; times?: Record<string, string> }) {
  const list = stagesOf(kind).filter((k) => k !== "agendado"), all = STAGES.map(([k]) => k), at = all.indexOf(stage);
  return (
    <ol className="space-y-0">
      {list.map((k, i) => {
        const done = all.indexOf(k) < at || (k === stage && k === "entregue"), now = k === stage && k !== "entregue", t = times?.[k];
        return (
          <li key={k} className="flex gap-3" aria-current={now ? "step" : undefined}>
            <div className="flex flex-col items-center"><span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${done || now ? "brand-grad text-white" : "border border-dashed border-slate-300 text-slate-400"} ${now ? "ring-4 ring-[var(--brand)]/30" : ""}`}>{done ? "✓" : i + 1}</span>{i < list.length - 1 && <span className={`h-7 w-0.5 ${done ? "brand-bg" : "bg-slate-200"}`} />}</div>
            <p className={`pt-1.5 ${now ? "font-bold text-slate-900" : done ? "text-slate-600" : "text-slate-400"}`}>{labelOf(STAGES, k)}{t && <span className="ml-2 text-xs font-normal text-slate-400">{new Date(t).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</span>}</p>
          </li>
        );
      })}
    </ol>
  );
}
