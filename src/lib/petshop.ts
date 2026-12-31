/** Nicho "Pet shop e banho e tosa": textos, etapas e contas usadas nas telas (servidor e navegador). */
export const isPet = (niche: string) => niche === "petshop";

export type Opts = readonly (readonly [string, string])[];
export const labelOf = (list: Opts, k: string | null | undefined) => list.find(([x]) => x === k)?.[1] ?? "";

export const SPECIES: Opts = [["cao", "Cachorro"], ["gato", "Gato"], ["outro", "Outro"]];
export const speciesEmoji = (k: string) => (k === "cao" ? "🐶" : k === "gato" ? "🐱" : "🐾");
export const SIZES: Opts = [["pequeno", "Pequeno"], ["medio", "Médio"], ["grande", "Grande"], ["gigante", "Gigante"]];
/** Faixas de peso que ajudam a escolher o porte. */
export const SIZE_HINT: Record<string, string> = { pequeno: "até 10 kg", medio: "10 a 25 kg", grande: "25 a 45 kg", gigante: "acima de 45 kg" };
export const COATS: Opts = [["curto", "Curto"], ["medio", "Médio"], ["longo", "Longo"]];
export const SEXES: Opts = [["M", "Macho"], ["F", "Fêmea"]];
export const TEMPERS: Opts = [["tranquilo", "Tranquilo"], ["agitado", "Agitado"], ["medroso", "Medroso"], ["cuidado", "Precisa de cuidado"]];
export const PET_STATUS: Opts = [["ativo", "Ativo"], ["inativo", "Inativo"], ["falecido", "Falecido"]];
export const KINDS: Opts = [["banho", "Banho"], ["tosa", "Tosa"], ["banho_tosa", "Banho e tosa"], ["vet", "Veterinário"], ["outro", "Outro"]];
export const JOBS: Opts = [["banho", "Banho e tosa"], ["vet", "Veterinário"], ["recepcao", "Recepção"], ["motorista", "Motorista do leva e traz"]];
export const TAXI: Opts = [["nao", "Não precisa"], ["buscar", "Buscar em casa"], ["levar", "Levar para casa"], ["ambos", "Buscar e levar"]];
export const VACCINE_KINDS: Opts = [["vacina", "Vacina"], ["vermifugo", "Vermífugo"], ["antipulgas", "Antipulgas"]];
/** Sugestões de nome e de quantos dias até a próxima dose. A equipe sempre confere e pode mudar. */
export const VACCINE_NAMES = ["V8", "V10", "Antirrábica", "Gripe canina", "Giárdia", "V4 felina", "V5 felina", "Vermífugo", "Antipulgas"];
export const NEXT_DAYS: Record<string, number> = { vacina: 365, vermifugo: 90, antipulgas: 30 };
export const RECORD_KINDS: Opts = [["consulta", "Consulta"], ["retorno", "Retorno"], ["exame", "Exame"], ["cirurgia", "Cirurgia"], ["internacao", "Internação"]];
export const ROOM_KINDS: Opts = [["hotel", "Hotel"], ["creche", "Creche"]];

export const STAGES: Opts = [["agendado", "Agendado"], ["chegou", "Chegou"], ["banho", "No banho"], ["secagem", "Secagem"], ["tosa", "Na tosa"], ["pronto", "Pronto"], ["entregue", "Entregue"]];
export const stageTone = (k: string) => (k === "pronto" ? "bg-green-100 text-green-700" : k === "entregue" ? "bg-slate-100 text-slate-500" : k === "agendado" ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700");
/** Caminho de cada tipo de serviço: tosa só não passa pelo banho, consulta vai direto para o pronto. */
export function stagesOf(kind: string | null | undefined): string[] {
  const mid = kind === "tosa" ? ["tosa"] : kind === "banho_tosa" ? ["banho", "secagem", "tosa"] : kind === "banho" ? ["banho", "secagem"] : [];
  return ["agendado", "chegou", ...mid, "pronto", "entregue"];
}
export function nextStage(kind: string | null | undefined, stage: string) {
  const l = stagesOf(kind), all = STAGES.map(([k]) => k), i = l.indexOf(stage);
  return i >= 0 ? l[i + 1] ?? null : l.find((x) => all.indexOf(x) > all.indexOf(stage)) ?? null;
}
export const NEXT_LABEL: Record<string, string> = { chegou: "Pet chegou", banho: "Começar o banho", secagem: "Ir para a secagem", tosa: "Começar a tosa", pronto: "Marcar como pronto" };

/** Conferência na chegada, guardada em pet_visits.intake. */
export const INTAKE: Opts = [["pulgas", "Pulgas ou carrapatos"], ["nos", "Pelo com nós"], ["feridas", "Ferida ou machucado"], ["ouvido", "Ouvido sensível"], ["unha", "Unha quebrada ou comprida"], ["agressivo", "Chegou nervoso"]];

export type StayStatus = "pedido" | "reservado" | "hospedado" | "finalizado" | "cancelado";
export const STAY: Record<StayStatus, [string, string]> = {
  pedido: ["Pedido novo", "bg-amber-100 text-amber-700"], reservado: ["Reservado", "bg-blue-100 text-blue-700"], hospedado: ["Hospedado", "bg-green-100 text-green-700"],
  finalizado: ["Finalizado", "bg-slate-100 text-slate-600"], cancelado: ["Cancelado", "bg-slate-100 text-slate-400"],
};
const noon = (d: string) => Date.parse(`${d}T12:00:00Z`);
/** Hotel cobra por noite. Creche cobra por dia, contando o primeiro e o último. */
export const stayUnits = (kind: string, from: string, to: string) => Math.max(1, Math.round((noon(to) - noon(from)) / 86400000) + (kind === "creche" ? 1 : 0));
export const unitWord = (kind: string, n: number) => (kind === "creche" ? (n === 1 ? "dia" : "dias") : n === 1 ? "noite" : "noites");

export function petAge(birthday: string | null | undefined, today: string) {
  if (!birthday || birthday > today) return "";
  let m = (Number(today.slice(0, 4)) - Number(birthday.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(birthday.slice(5, 7));
  if (today.slice(8) < birthday.slice(8)) m--;
  if (m < 1) return "menos de 1 mês";
  if (m < 12) return `${m} ${m === 1 ? "mês" : "meses"}`;
  const y = Math.floor(m / 12);
  return `${y} ${y === 1 ? "ano" : "anos"}`;
}
export const kg = (v: number | string | null | undefined) => (v == null || v === "" ? "" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`);
/** Situação da próxima dose. */
export function dueState(next: string | null, today: string): [string, string] | null {
  if (!next) return null;
  const d = Math.round((noon(next) - noon(today)) / 86400000);
  if (d < 0) return ["Vencida", "bg-red-100 text-red-700"];
  if (d === 0) return ["Vence hoje", "bg-amber-100 text-amber-700"];
  return d <= 30 ? [`Vence em ${d} ${d === 1 ? "dia" : "dias"}`, "bg-amber-100 text-amber-700"] : ["Em dia", "bg-green-100 text-green-700"];
}

export type Pet = {
  id: string; system_id: string; tutor_id: string; name: string; species: string; breed: string | null; size: string; coat: string | null; sex: string | null; neutered: boolean | null; birthday: string | null;
  weight_kg: number | null; color: string | null; microchip: string | null; temperament: string; health: string | null; grooming: string | null; photo_path: string | null; photo_ok: boolean; status: string; contacted_at: string | null; created_at: string;
};
export type Tutor = { id: string; user_id: string | null; name: string; phone: string | null; email: string | null; cpf: string | null; address: string | null; second_contact: string | null; notes: string | null; invite_token: string; created_at: string };
export type Vaccine = { id: string; pet_id: string; kind: string; name: string; applied_on: string; next_on: string | null; lot: string | null; lab: string | null; vet_name: string | null; outside?: boolean; contacted_at?: string | null };
export type Settings = { taxi_enabled: boolean; taxi_fee_cents: number; taxi_area: string | null; hotel_enabled: boolean; hotel_rules: string | null; vet_enabled: boolean; vaccine_required: boolean; terms: string | null };
export const DEFAULT_SETTINGS: Settings = { taxi_enabled: false, taxi_fee_cents: 1500, taxi_area: null, hotel_enabled: false, hotel_rules: null, vet_enabled: false, vaccine_required: false, terms: null };
export type Price = { service_id: string; size: string; price_cents: number; duration_min: number };
export type Info = { service_id: string; kind: string; long_coat_cents: number };
export type Service = { id: string; name: string; duration_min: number; price_cents: number };
/** Preço e tempo do serviço para um pet. É a mesma conta do banco (pet_quote), que confere de novo ao salvar. */
export function quote(s: Service, prices: Price[], infos: Info[], pet: { size: string; coat: string | null }) {
  const p = prices.find((x) => x.service_id === s.id && x.size === pet.size);
  return { price: (p?.price_cents ?? s.price_cents) + (pet.coat === "longo" ? infos.find((i) => i.service_id === s.id)?.long_coat_cents ?? 0 : 0), minutes: p?.duration_min ?? s.duration_min };
}
/** Menor preço de cada serviço, para mostrar "a partir de" no site. */
export const fromPrice = (s: Service, prices: Price[]) => { const l = prices.filter((x) => x.service_id === s.id); return l.length ? Math.min(...l.map((x) => x.price_cents)) : s.price_cents; };

export type MyVisit = { id: string; pet_id: string; pet: string; service: string | null; service_id: string; pro: string | null; starts_at: string; status: string; stage: string; price_cents: number; taxi: string; taxi_fee_cents: number; token: string; rating: number | null };
export type MyRecord = { id: string; kind: string; occurred_on: string; diagnosis: string | null; conduct: string | null; prescription: string | null; return_on: string | null; vet: string | null; crmv: string | null };
export type MyPet = Pick<Pet, "id" | "name" | "species" | "breed" | "size" | "coat" | "sex" | "neutered" | "birthday" | "weight_kg" | "temperament" | "health" | "photo_path" | "photo_ok" | "status"> & {
  vaccines: Vaccine[]; weights: { measured_on: string; weight_kg: number }[]; photos: { kind: string; path: string; taken_on: string; caption: string | null }[]; records: MyRecord[];
};
export type MyStay = { id: string; pet: string; room: string; kind: string; starts_on: string; ends_on: string; status: StayStatus; daily_cents: number; logs: { at: string; body: string }[] };
export type MyPackage = { id: string; name: string; pet: string | null; total: number; used: number; expires_on: string | null };
export type MyArea = { tutor: { name: string; phone: string | null; address: string | null; second_contact: string | null }; pets: MyPet[]; visits: MyVisit[]; packages: MyPackage[]; stays: MyStay[] };
