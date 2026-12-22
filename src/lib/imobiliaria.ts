/** Nicho "Imobiliárias e corretores": textos, cálculos e modelos usados nas telas. */
import { br, diffDays, firstName, lateAmount } from "@/lib/estudio";
import { cpfMask, dayTime, moneyWords, validCpf } from "@/lib/clinica";
import { brl, todayBR } from "@/lib/format";

export const isRealty = (niche: string | null | undefined) => niche === "imobiliaria";

export type RealtyJob = "gerente" | "corretor" | "atendimento" | "financeiro";
export const REALTY_JOBS: [RealtyJob, string, string][] = [
  ["corretor", "Corretor", "Vê os próprios leads, clientes, visitas, propostas, contratos e comissões, e todos os imóveis"],
  ["gerente", "Gerente", "Vê e faz tudo, menos equipe, site e configurações"],
  ["atendimento", "Atendimento", "Recebe e distribui leads, marca visitas e cadastra pessoas e imóveis"],
  ["financeiro", "Financeiro", "Contratos, aluguéis, repasses, comissões, caixa e relatórios"],
];
export const realtyJobLabel = (j: string) => REALTY_JOBS.find(([k]) => k === j)?.[1] ?? j;

/** Tipo de imóvel: chave, nome e código oficial do formato VRSync (ZAP, Viva Real e OLX). */
export const KINDS: [string, string, string][] = [
  ["apartamento", "Apartamento", "Residential / Apartment"], ["casa", "Casa", "Residential / Home"], ["casa_condominio", "Casa em condomínio", "Residential / Condo"], ["sobrado", "Sobrado", "Residential / Sobrado"],
  ["cobertura", "Cobertura", "Residential / Penthouse"], ["kitnet", "Kitnet", "Residential / Kitnet"], ["studio", "Studio", "Residential / Studio"], ["terreno", "Terreno", "Residential / Land Lot"],
  ["chacara", "Chácara ou sítio", "Residential / Farm Ranch"], ["fazenda", "Fazenda", "Residential / Agricultural"], ["sala", "Sala comercial", "Commercial / Office"], ["loja", "Loja ou ponto", "Commercial / Business"],
  ["galpao", "Galpão", "Commercial / Industrial"], ["predio", "Prédio inteiro", "Commercial / Edificio Comercial"],
];
export const kindLabel = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? k;
export const PURPOSES: [string, string][] = [["venda", "Venda"], ["locacao", "Locação"], ["ambos", "Venda e locação"]];
export const purposeLabel = (k: string) => PURPOSES.find(([x]) => x === k)?.[1] ?? k;
export const PROP_STATUS: Record<string, [string, string]> = {
  disponivel: ["Disponível", "bg-green-100 text-green-700"], reservado: ["Reservado", "bg-amber-100 text-amber-700"], vendido: ["Vendido", "bg-blue-100 text-blue-700"],
  alugado: ["Alugado", "bg-violet-100 text-violet-700"], inativo: ["Fora do ar", "bg-slate-100 text-slate-600"],
};
/** Diferenciais: nome e código oficial VRSync, quando existe. */
export const FEATURES: [string, string?][] = [
  ["Piscina", "Pool"], ["Churrasqueira", "BBQ"], ["Academia", "Gym"], ["Salão de festas", "Party Room"], ["Playground", "Playground"], ["Varanda", "Balcony"], ["Varanda gourmet", "Gourmet Balcony"], ["Elevador", "Elevator"],
  ["Portaria 24h", "Concierge 24h"], ["Mobiliado", "Furnished"], ["Cozinha planejada", "Kitchen Cabinets"], ["Armários embutidos", "Builtin Wardrobe"], ["Ar-condicionado", "Cooling"], ["Quintal", "Backyard"], ["Jardim", "Garden Area"],
  ["Lareira", "Fireplace"], ["Aceita pets", "Pets Allowed"], ["Quadra", "Sports Court"], ["Sauna", "Sauna"], ["Câmeras de segurança", "TV Security"], ["Escritório", "Home Office"], ["Vista para o mar", "Ocean View"], ["Interfone", "Intercom"], ["Closet", "Closet"],
  ["Aceita financiamento"], ["Aceita permuta"], ["Perto do metrô"],
];
/** Portais. Os três primeiros são do Grupo OLX e leem o mesmo arquivo. */
export const PORTALS: [string, string, string][] = [
  ["zap", "ZAP Imóveis, Viva Real e OLX", "Grupo OLX. Um contrato serve para os três."], ["imovelweb", "Imovelweb, Wimoveis e Casa Mineira", "Grupo QuintoAndar. Confirme com eles se aceitam o arquivo VRSync no seu plano."], ["outro", "Outro portal", "Qualquer portal que leia arquivo XML no formato VRSync."],
];

export type Property = {
  id: string; code: string; title: string; kind: string; purpose: "venda" | "locacao" | "ambos"; status: string; owner_id: string | null; broker_id: string | null;
  sale_cents: number | null; rent_cents: number | null; condo_cents: number | null; iptu_cents: number | null; area: number | null; lot_area: number | null; bedrooms: number; suites: number; bathrooms: number; parking: number;
  cep: string | null; uf: string | null; city: string | null; neighborhood: string | null; street: string | null; number: string | null; complement: string | null; show_address: string;
  description: string | null; features: string[]; photos: string[]; video_url: string | null; published: boolean; featured: boolean; portals: string[];
  exclusive_until: string | null; keys_at: string | null; internal_notes: string | null; views: number; status_at: string; updated_at: string; created_at: string;
};
/** O que o site público recebe. Sem proprietário, chave ou anotação interna. */
export type PublicProperty = Pick<Property, "code" | "title" | "kind" | "purpose" | "status" | "sale_cents" | "rent_cents" | "condo_cents" | "iptu_cents" | "area" | "lot_area" | "bedrooms" | "suites" | "bathrooms" | "parking" | "uf" | "city" | "neighborhood" | "description" | "features" | "photos" | "video_url" | "featured" | "created_at"> & { address: string | null; broker?: Broker | null };
export type Broker = { name: string; bio?: string | null; creci: string | null; phone: string | null; photo_url: string | null };
/** Preço sem centavos, como nos anúncios. */
export const price = (c: number | null | undefined) => (c ? (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: c % 100 ? 2 : 0 }) : "Consulte");
export const priceLine = (p: Pick<Property, "purpose" | "sale_cents" | "rent_cents">) => [p.purpose !== "locacao" && price(p.sale_cents), p.purpose !== "venda" && `${price(p.rent_cents)}/mês`].filter(Boolean).join(" ou ");
export const num = (v: number | string | null) => (v === null ? "" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
export const specs = (p: Pick<Property, "area" | "lot_area" | "bedrooms" | "suites" | "bathrooms" | "parking">) => [
  p.area ? `${num(p.area)} m²` : p.lot_area ? `${num(p.lot_area)} m² de terreno` : "", p.bedrooms ? `${p.bedrooms} ${p.bedrooms === 1 ? "quarto" : "quartos"}${p.suites ? ` (${p.suites} ${p.suites === 1 ? "suíte" : "suítes"})` : ""}` : "",
  p.bathrooms ? `${p.bathrooms} ${p.bathrooms === 1 ? "banheiro" : "banheiros"}` : "", p.parking ? `${p.parking} ${p.parking === 1 ? "vaga" : "vagas"}` : "",
].filter(Boolean);
export const place = (p: { neighborhood: string | null; city: string | null; uf: string | null }) => [p.neighborhood, [p.city, p.uf].filter(Boolean).join("/")].filter(Boolean).join(", ");
export const fullAddress = (p: Pick<Property, "street" | "number" | "complement" | "neighborhood" | "city" | "uf" | "cep">) => [[p.street, p.number, p.complement].filter(Boolean).join(", "), place(p), p.cep && `CEP ${p.cep.slice(0, 5)}-${p.cep.slice(5)}`].filter(Boolean).join(", ");
/** O que falta para o anúncio ser aceito nos portais (regras do VRSync). */
export function portalIssues(p: Property) {
  const out: string[] = [];
  if (p.photos.length < 5) out.push(`${p.photos.length} de 5 fotos`);
  if ((p.description ?? "").trim().length < 50) out.push("descrição com 50 letras ou mais");
  if (p.title.length < 10) out.push("título com 10 letras ou mais");
  if (!p.cep) out.push("CEP");
  if (!p.uf || !p.city || !p.neighborhood) out.push("bairro, cidade e UF");
  if (!p.area && !p.lot_area) out.push("área em m²");
  if (p.status !== "disponivel") out.push("imóvel disponível"); else if (!p.published) out.push("publicar no site");
  return out;
}

export const LEAD_STAGES: [string, string][] = [["novo", "Novo"], ["contato", "Em atendimento"], ["visita", "Visita"], ["proposta", "Proposta"], ["contrato", "Contrato"], ["ganho", "Fechado"], ["perdido", "Perdido"]];
export const stageLabel = (k: string) => LEAD_STAGES.find(([x]) => x === k)?.[1] ?? k;
export const LEAD_SOURCES: [string, string][] = [
  ["site", "Site"], ["chat", "Atendente do site"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["google", "Google"], ["indicacao", "Indicação"], ["placa", "Placa"], ["plantao", "Plantão"],
  ["zap", "ZAP e Viva Real"], ["olx", "OLX"], ["imovelweb", "Imovelweb"], ["outro_portal", "Outro portal"], ["outro", "Outro"],
];
export const leadSource = (k: string) => LEAD_SOURCES.find(([x]) => x === k)?.[1] ?? k;
export const GOALS: [string, string][] = [["comprar", "Quer comprar"], ["alugar", "Quer alugar"], ["vender", "Quer vender o imóvel"], ["anunciar_locacao", "Quer alugar o próprio imóvel"]];
export const goalLabel = (k: string) => GOALS.find(([x]) => x === k)?.[1] ?? k;
export const LOST = ["Achou caro", "Comprou ou alugou com outro", "Desistiu", "Sem crédito aprovado", "Não responde", "Fora do perfil"];
export type Lead = {
  id: string; name: string; phone: string | null; email: string | null; goal: string; source: string; property_id: string | null; person_id: string | null; broker_id: string | null; stage: string; value_cents: number | null;
  message: string | null; notes: string | null; lost_reason: string | null; next_on: string | null; assigned_at: string | null; first_contact_at: string | null; last_contact_at: string | null; stage_at: string; created_at: string;
  realty_properties?: { code: string; title: string } | null; professionals?: { name: string } | null;
};
export const LEAD_COLS = "*, realty_properties(code, title), professionals(name)";
/** "há 5 min", "há 3 h", "há 2 dias" */
export function ago(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - +new Date(iso)) / 60000));
  return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? "dia" : "dias"}`;
}

export type Want = { purpose?: string; types?: string[]; city?: string; areas?: string; min?: number; max?: number; bedrooms?: number; parking?: number };
export type Person = {
  id: string; user_id: string | null; broker_id: string | null; name: string; phone: string | null; email: string | null; doc: string | null; rg: string | null; birthday: string | null; marital: string | null; occupation: string | null; income_cents: number | null;
  address: string | null; spouse: string | null; is_owner: boolean; is_buyer: boolean; is_tenant: boolean; pay_info: string | null; guarantor: string | null; want: Want; notes: string | null; next_on: string | null; invite_token: string; active: boolean; created_at: string;
};
export const ROLES: [keyof Pick<Person, "is_owner" | "is_buyer" | "is_tenant">, string, string][] = [["is_owner", "Proprietário", "bg-violet-100 text-violet-700"], ["is_buyer", "Comprador", "bg-blue-100 text-blue-700"], ["is_tenant", "Locatário", "bg-green-100 text-green-700"]];
export const MARITAL = ["Solteiro(a)", "Casado(a)", "União estável", "Divorciado(a)", "Viúvo(a)"];
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
/** Cruza o que a pessoa procura com um imóvel disponível. Preço aceita até 10% acima do teto. */
export function matches(w: Want, p: Pick<Property, "status" | "purpose" | "kind" | "city" | "neighborhood" | "sale_cents" | "rent_cents" | "bedrooms" | "parking">) {
  if (p.status !== "disponivel" || !w.purpose || (p.purpose !== "ambos" && p.purpose !== w.purpose)) return false;
  if (w.types?.length && !w.types.includes(p.kind)) return false;
  if (w.city && plain(w.city) !== plain(p.city ?? "")) return false;
  const areas = (w.areas ?? "").split(",").map(plain).filter(Boolean);
  if (areas.length && !areas.some((a) => plain(p.neighborhood ?? "").includes(a))) return false;
  const v = (w.purpose === "locacao" ? p.rent_cents : p.sale_cents) ?? 0;
  return !((w.max && v > w.max * 1.1) || (w.min && v < w.min) || (w.bedrooms && p.bedrooms < w.bedrooms) || (w.parking && p.parking < w.parking));
}
export function wantLine(w: Want) {
  if (!w.purpose) return "";
  return [w.purpose === "locacao" ? "Alugar" : "Comprar", w.types?.map(kindLabel).join(" ou "), w.bedrooms && `${w.bedrooms}+ quartos`, w.parking && `${w.parking}+ vagas`, w.areas || w.city, w.max ? `até ${price(w.max)}` : ""].filter(Boolean).join(" · ");
}
export function validCnpj(v: string) {
  if (!/^\d{14}$/.test(v) || /^(\d)\1+$/.test(v)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0, w = n - 7; i < n; i++, w = w === 2 ? 9 : w - 1) s += Number(v[i]) * w; return s % 11 < 2 ? 0 : 11 - (s % 11); };
  return dv(12) === Number(v[12]) && dv(13) === Number(v[13]);
}
export const validDoc = (v: string) => (v.length === 11 ? validCpf(v) : validCnpj(v));
export const docMask = (v: string | null) => (v && v.length === 14 ? `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5, 8)}/${v.slice(8, 12)}-${v.slice(12)}` : cpfMask(v));

export type Visit = {
  id: string; property_id: string; lead_id: string | null; person_id: string | null; broker_id: string | null; name: string; phone: string | null; starts_at: string; ends_at: string; status: string; confirmed_at: string | null; reschedule_asked_at: string | null;
  token: string; notes: string | null; feedback: string | null; interest: number | null; realty_properties?: Pick<Property, "code" | "title" | "keys_at" | "street" | "number" | "complement" | "neighborhood" | "city" | "uf" | "cep"> | null; professionals?: { name: string } | null;
};
export const VISIT_COLS = "*, realty_properties(code, title, keys_at, street, number, complement, neighborhood, city, uf, cep), professionals(name)";
export function visitState(v: Pick<Visit, "status" | "confirmed_at" | "reschedule_asked_at">): [string, string] {
  if (v.status === "pedida") return ["Pedida pelo site", "bg-amber-100 text-amber-700"];
  if (v.status === "realizada") return ["Realizada", "bg-green-100 text-green-700"];
  if (v.status === "faltou") return ["Não veio", "bg-red-100 text-red-700"];
  if (v.status === "cancelada") return ["Cancelada", "bg-slate-100 text-slate-600"];
  if (v.reschedule_asked_at) return ["Pediu para remarcar", "bg-red-100 text-red-700"];
  return v.confirmed_at ? ["Confirmada", "bg-green-100 text-green-700"] : ["Marcada", "bg-blue-100 text-blue-700"];
}
export type Proposal = {
  id: string; property_id: string; person_id: string; lead_id: string | null; broker_id: string | null; kind: "venda" | "locacao"; amount_cents: number; counter_cents: number | null; down_cents: number | null; finance_cents: number | null; fgts_cents: number | null;
  terms: string | null; valid_until: string | null; status: string; decided_at: string | null; created_at: string;
  realty_properties?: Pick<Property, "code" | "title" | "sale_cents" | "rent_cents" | "owner_id" | "status"> | null; realty_people?: { name: string; phone: string | null } | null; professionals?: { name: string } | null;
};
export const PROPOSAL_COLS = "*, realty_properties(code, title, sale_cents, rent_cents, owner_id, status), realty_people(name, phone), professionals(name)";
export const PROPOSAL_STATUS: Record<string, [string, string]> = {
  enviada: ["Enviada", "bg-blue-100 text-blue-700"], contraproposta: ["Contraproposta", "bg-amber-100 text-amber-700"], aceita: ["Aceita", "bg-green-100 text-green-700"], recusada: ["Recusada", "bg-red-100 text-red-700"], cancelada: ["Cancelada", "bg-slate-100 text-slate-600"],
};
export type Contract = {
  id: string; number: number; kind: "venda" | "locacao"; property_id: string; owner_id: string | null; client_id: string; proposal_id: string | null; broker_id: string | null; capture_id: string | null; amount_cents: number; fee_cents: number; fee_from_rent: boolean;
  start_on: string; months: number | null; end_on: string | null; due_day: number | null; admin_pct: number | null; extras_cents: number; extras_label: string | null; guarantee: string | null; guarantee_info: string | null; adjust_index: string | null; adjust_on: string | null;
  body: string | null; sign_url: string | null; status: string; signed_on: string | null; closed_on: string | null; close_reason: string | null; fee_received_on: string | null; created_at: string;
};
export const CONTRACT_STATUS: Record<string, [string, string]> = {
  rascunho: ["Em preparo", "bg-slate-100 text-slate-600"], enviado: ["Esperando assinatura", "bg-amber-100 text-amber-700"], assinado: ["Assinado", "bg-green-100 text-green-700"], encerrado: ["Encerrado", "bg-blue-100 text-blue-700"], cancelado: ["Cancelado", "bg-red-100 text-red-700"],
};
export const GUARANTEES: [string, string][] = [["caucao", "Caução"], ["fiador", "Fiador"], ["seguro", "Seguro-fiança"], ["titulo", "Título de capitalização"], ["sem", "Sem garantia"]];
export type Rent = { id: string; contract_id: string; seq: number; due_on: string; rent_cents: number; extras_cents: number; fee_cents: number; paid_on: string | null; paid_cents: number | null; method: string | null; payout_on: string | null; payout_cents: number | null };
export const rentTotal = (r: Pick<Rent, "rent_cents" | "extras_cents">) => r.rent_cents + r.extras_cents;
export const rentLate = (r: Rent, st: { late_fee_pct: number; interest_month_pct: number }, today = todayBR()) => lateAmount(rentTotal(r), r.due_on, st, today);
/** Repasse sugerido: o que entrou menos a parte da imobiliária. */
export const payoutOf = (r: Rent) => Math.max(0, (r.paid_cents ?? rentTotal(r)) - r.fee_cents);
export function rentState(r: Rent, today = todayBR()): [string, string] {
  if (r.payout_on) return ["Repassado", "bg-green-100 text-green-700"];
  if (r.paid_on) return ["Falta repassar", "bg-violet-100 text-violet-700"];
  const d = diffDays(r.due_on, today);
  return d < 0 ? [`Atrasado ${-d} ${d === -1 ? "dia" : "dias"}`, "bg-red-100 text-red-700"] : d === 0 ? ["Vence hoje", "bg-amber-100 text-amber-700"] : ["A vencer", "bg-slate-100 text-slate-600"];
}
export type Commission = { id: string; contract_id: string; professional_id: string; role: "vendedor" | "captador"; pct: number; amount_cents: number; status: string; paid_on: string | null; created_at: string };
export const COMMISSION_STATUS: Record<string, [string, string]> = { prevista: ["Esperando receber", "bg-amber-100 text-amber-700"], liberada: ["Pode pagar", "bg-blue-100 text-blue-700"], paga: ["Paga", "bg-green-100 text-green-700"], cancelada: ["Cancelada", "bg-slate-100 text-slate-600"] };
export type DocRow = { id: string; person_id: string | null; property_id: string | null; contract_id: string | null; title: string; path: string | null; status: string; valid_until: string | null; shared: boolean; created_at: string };
export const DOC_STATUS: Record<string, [string, string]> = { pendente: ["Falta enviar", "bg-amber-100 text-amber-700"], recebido: ["Conferir", "bg-blue-100 text-blue-700"], conferido: ["Conferido", "bg-green-100 text-green-700"] };
export const DOC_MODELS: Record<"pessoa" | "imovel" | "contrato", string[]> = {
  pessoa: ["RG e CPF ou CNH", "Comprovante de residência", "Comprovante de renda", "Certidão de casamento ou nascimento"],
  imovel: ["Matrícula atualizada", "IPTU", "Autorização de venda ou locação", "Declaração de quitação do condomínio", "Certidão negativa de débitos"],
  contrato: ["Contrato assinado", "Laudo de vistoria de entrada", "Comprovante da garantia"],
};

export const AUTOS: Record<string, [string, string, string]> = {
  lead_novo: ["Boas-vindas ao lead", "minutos depois do contato", "Lead novo que ninguém atendeu"], sem_resposta: ["Retomar quem sumiu", "dias sem contato", "Lead parado em atendimento ou depois da visita"],
  visita_confirma: ["Confirmar visita", "horas antes", "Leva o link de confirmar, remarcar ou cancelar"], visita_lembrete: ["Lembrete da visita", "horas antes", "No dia, com o endereço no link"], pos_visita: ["Depois da visita", "horas depois", "Pergunta o que achou e abre a proposta"],
  aluguel_vence: ["Aluguel vencendo", "dias antes", "Para o locatário"], aluguel_atraso: ["Aluguel atrasado", "dias entre uma cobrança e outra", "Para o locatário, enquanto estiver em aberto"], contrato_vence: ["Contrato acabando", "dias antes do fim", "Para conversar sobre a renovação"],
};
export type Due = { kind: string; ref: string; broker_id: string | null; lead_id: string | null; person_id: string | null; name: string; phone: string | null; starts_at: string | null; due_on: string | null; cents: number | null; code: string | null; token: string | null; body: string };
/** Troca os campos da mensagem pelos dados de cada pessoa. */
export function fillRealty(m: Pick<Due, "kind" | "body" | "name" | "starts_at" | "due_on" | "cents" | "code" | "token">, agency: string, site: string) {
  const d = m.starts_at ? dayTime(m.starts_at) : null;
  const v: Record<string, string> = {
    nome: firstName(m.name), imobiliaria: agency, site: `${site}/imoveis`, imovel: m.code ? `${m.kind === "lead_novo" ? " sobre o" : " ao"} imóvel ${m.code}` : "", codigo: m.code ?? "", data: d?.data ?? "", hora: d?.hora ?? "",
    valor: m.cents ? brl(m.cents) : "", vencimento: m.due_on ? br(m.due_on) : "", link: m.token ? `${site}/visita/${m.token}` : site,
  };
  return m.body.replace(/\{(\w+)\}/g, (all, k: string) => v[k] ?? all);
}

export type RealtySettings = {
  system_id: string; creci: string | null; legal_name: string | null; legal_doc: string | null; sale_fee_pct: number; rent_fee_pct: number; admin_fee_pct: number; late_fee_pct: number; interest_month_pct: number; distribution: "manual" | "rodizio" | "captador"; lead_timeout_min: number; share_people: boolean;
  site_title: string | null; about: string | null; cover_url: string | null; show_team: boolean; show_simulator: boolean; show_chat: boolean; accept_owners: boolean; finance_rate_pct: number; privacy_text: string;
};
export type RealtySite = Pick<RealtySettings, "creci" | "site_title" | "about" | "cover_url" | "show_simulator" | "show_chat" | "accept_owners" | "finance_rate_pct" | "privacy_text"> & { cities: string[]; areas: string[]; total: number; team: Broker[] };

type Party = Pick<Person, "name" | "doc" | "rg" | "marital" | "occupation" | "address"> | null;
/** Modelo de contrato para começar. Precisa passar pelo jurídico da imobiliária antes de assinar. */
export function contractText(c: Contract, owner: Party, client: Party, p: Property, st: Pick<RealtySettings, "legal_name" | "legal_doc" | "creci" | "late_fee_pct" | "interest_month_pct">, agency: string) {
  const who = (x: Party) => (x ? [x.name, x.marital?.toLowerCase(), x.occupation?.toLowerCase(), x.rg && `RG ${x.rg}`, x.doc ? `${x.doc.length === 14 ? "CNPJ" : "CPF"} ${docMask(x.doc)}` : "CPF ____________", x.address ? `residente em ${x.address}` : "residente em ____________"].filter(Boolean).join(", ") : "____________");
  const money = (v: number) => `${brl(v)} (${moneyWords(v)})`, imob = `${st.legal_name || agency}${st.legal_doc ? `, CPF/CNPJ ${st.legal_doc}` : ""}${st.creci ? `, CRECI ${st.creci}` : ""}`;
  const imovel = `${kindLabel(p.kind)} situado em ${fullAddress(p) || "____________"}${p.area ? `, com ${num(p.area)} m²` : ""}, código ${p.code}`;
  if (c.kind === "venda") return `VENDEDOR: ${who(owner)}.

COMPRADOR: ${who(client)}.

INTERMEDIADORA: ${imob}.

1. OBJETO. O vendedor promete vender ao comprador, livre de ônus, o seguinte imóvel: ${imovel}. Matrícula nº ____________ do ____ Cartório de Registro de Imóveis.

2. PREÇO. O preço é de ${money(c.amount_cents)}, a ser pago da seguinte forma: ____________.

3. POSSE E ESCRITURA. A posse será entregue em ___/___/______, com o imóvel livre de pessoas e coisas. A escritura será assinada em até ____ dias depois da quitação ou da liberação do financiamento.

4. DESPESAS. ITBI, escritura e registro correm por conta do comprador. IPTU, condomínio e contas de consumo até a entrega das chaves são do vendedor.

5. DESISTÊNCIA. A parte que desistir sem justa causa pagará à outra multa de ____% sobre o preço.

6. INTERMEDIAÇÃO. A comissão da intermediadora é de ${money(c.fee_cents)}, devida pelo vendedor na assinatura deste contrato.

7. FORO. Fica eleito o foro da comarca de ${p.city ?? "____________"}.`;
  return `LOCADOR: ${who(owner)}.

LOCATÁRIO: ${who(client)}.

ADMINISTRADORA: ${imob}.

1. OBJETO. O locador aluga ao locatário o seguinte imóvel: ${imovel}, conforme laudo de vistoria anexo.

2. PRAZO. A locação é de ${c.months} meses, de ${br(c.start_on)} a ${c.end_on ? br(c.end_on) : ""}.

3. ALUGUEL. O aluguel mensal é de ${money(c.amount_cents)}, com vencimento todo dia ${c.due_day} do mês seguinte ao de uso.${c.extras_cents ? ` Junto com o aluguel será cobrado ${c.extras_label || "encargos"} de ${brl(c.extras_cents)}.` : ""}

4. REAJUSTE. O aluguel será reajustado a cada 12 meses pela variação do ${c.adjust_index ?? "IPCA"}, ou pelo índice que o substituir.

5. ATRASO. O pagamento fora do prazo terá multa de ${num(st.late_fee_pct)}% e juros de ${num(st.interest_month_pct)}% ao mês.

6. GARANTIA. ${GUARANTEES.find(([k]) => k === c.guarantee)?.[1] ?? "Sem garantia"}${c.guarantee_info ? `: ${c.guarantee_info}` : ""}.

7. DESPESAS. Água, luz, gás, internet, condomínio e IPTU do período da locação são do locatário, salvo acordo escrito em contrário.

8. CONSERVAÇÃO E DEVOLUÇÃO. O locatário devolverá o imóvel no estado descrito na vistoria, salvo o desgaste natural do uso.

9. SAÍDA ANTES DO PRAZO. O locatário que sair antes do prazo pagará multa de 3 aluguéis, proporcional ao tempo que falta, conforme a Lei nº 8.245/1991.

10. FORO. Fica eleito o foro da comarca de ${p.city ?? "____________"}.`;
}
/** Parcela inicial de financiamento: Price (fixa) e SAC (primeira e última). */
export function loan(cents: number, rateYear: number, years: number) {
  const n = years * 12, i = (1 + rateYear / 100) ** (1 / 12) - 1, a = cents / n;
  return { price: Math.round(i ? (cents * i) / (1 - (1 + i) ** -n) : a), sacFirst: Math.round(a + cents * i), sacLast: Math.round(a + a * i) };
}
