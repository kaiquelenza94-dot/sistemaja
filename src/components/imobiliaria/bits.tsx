import Link from "next/link";
import { KINDS, ago, type Person, type Want } from "@/lib/imobiliaria";
import { UFS } from "@/lib/clinica";
import { dateTime } from "@/lib/format";
import type { Agent } from "@/lib/imobiliaria-dados";
import { addEvent } from "@/lib/actions/imobiliaria";
import { Empty, Field, Hidden } from "@/components/clinica/bits";

/** Campo de dinheiro em reais. Aceita 450000 ou 450.000,00. */
export const Money = ({ name, label, value, required, className }: { name: string; label: string; value?: number | null; required?: boolean; className?: string }) => <Field label={label} className={className}><input name={name} inputMode="decimal" required={required} defaultValue={value ? (value / 100).toLocaleString("pt-BR", { minimumFractionDigits: value % 100 ? 2 : 0 }) : ""} placeholder="R$" className="input" /></Field>;
export const Num = ({ name, label, value }: { name: string; label: string; value?: number | null }) => <Field label={label}><input type="number" name={name} min={0} step={name.endsWith("area") ? "0.01" : 1} defaultValue={value || ""} className="input" /></Field>;
export const Uf = ({ value }: { value?: string | null }) => <select name="uf" aria-label="UF" defaultValue={value ?? ""} className="input"><option value="">UF</option>{UFS.map((x) => <option key={x}>{x}</option>)}</select>;
export const AgentSelect = ({ list, value, name = "broker_id", empty = "Sem corretor", queue }: { list: Agent[]; value?: string | null; name?: string; empty?: string; queue?: boolean }) => <select name={name} aria-label="Corretor" defaultValue={value ?? (queue ? "fila" : "")} className="input">{queue && <option value="fila">Próximo da fila</option>}<option value="">{empty}</option>{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;
export const Check = ({ name, label, on }: { name: string; label: string; on?: boolean }) => <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name={name} defaultChecked={on} /> {label}</label>;
/** Escolha de pessoa ou imóvel com busca do próprio navegador. */
export const Pick = ({ name, label, list, value, required, empty = "Escolha", className }: { name: string; label: string; list: [string, string][]; value?: string | null; required?: boolean; empty?: string; className?: string }) => <Field label={label} className={className}><select name={name} required={required} defaultValue={value ?? ""} className="input"><option value="">{empty}</option>{list.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>;

const KIND: Record<string, string> = { nota: "📝", ligacao: "📞", whatsapp: "💬", email: "✉️", reuniao: "🤝", sistema: "⚙️" };
type Ev = { id: number; kind: string; body: string; who: string | null; created_at: string };
/** Histórico de contatos, com anotação e próximo contato. */
export function Timeline({ events, systemId, back, link }: { events: Ev[]; systemId: string; back: string; link: { lead_id?: string; person_id?: string } }) {
  return (
    <div className="card space-y-3"><h3 className="font-bold">Histórico</h3>
      <form action={addEvent} className="grid gap-2 sm:grid-cols-[150px_1fr_160px_auto]"><Hidden v={{ system_id: systemId, back, ...link }} /><select name="kind" aria-label="Tipo" className="input"><option value="ligacao">Ligação</option><option value="whatsapp">WhatsApp</option><option value="email">E-mail</option><option value="reuniao">Reunião</option><option value="nota">Anotação</option></select><input name="body" required maxLength={2000} placeholder="O que foi conversado" aria-label="O que foi conversado" className="input" /><input type="date" name="next_on" aria-label="Próximo contato" title="Próximo contato" className="input" /><button className="btn">Anotar</button></form>
      {!events.length && <Empty>O histórico começa no primeiro contato.</Empty>}<ul className="divide-y divide-slate-100">{events.map((e) => <li key={e.id} className="flex gap-3 py-2.5 text-sm"><span aria-hidden>{KIND[e.kind]}</span><span className="min-w-0 flex-1"><span className="whitespace-pre-line">{e.body}</span><span className="block text-xs text-slate-400">{dateTime(e.created_at)} · {e.who ?? "Sistema"}</span></span></li>)}</ul></div>
  );
}
export const WantFields = ({ w }: { w: Want }) => (
  <><Field label="Quer"><select name="purpose" defaultValue={w.purpose ?? ""} className="input"><option value="">Não está procurando</option><option value="venda">Comprar</option><option value="locacao">Alugar</option></select></Field><Money name="min" label="De" value={w.min} /><Money name="max" label="Até" value={w.max} /><Field label="Cidade"><input name="city" defaultValue={w.city ?? ""} className="input" /></Field><Field label="Bairros (separe por vírgula)" className="sm:col-span-2"><input name="areas" defaultValue={w.areas ?? ""} className="input" /></Field><Num name="bedrooms" label="Quartos (mínimo)" value={w.bedrooms} /><Num name="parking" label="Vagas (mínimo)" value={w.parking} />
    <fieldset className="sm:col-span-4"><legend className="label">Tipo de imóvel (nenhum marcado vale todos)</legend><div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">{KINDS.map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" name="types" value={k} defaultChecked={w.types?.includes(k)} /> {l}</label>)}</div></fieldset></>
);
export const Tabs = ({ items, on }: { items: [string, string, string][]; on: string }) => <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Abas">{items.map(([k, l, href]) => <Link key={k} href={href} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${k === on ? "brand-grad text-white" : "border border-slate-200 hover:bg-slate-50"}`}>{l}</Link>)}</nav>;
export const since = (iso: string | null) => (iso ? ago(iso) : "sem contato");
export const personRoles = (p: Pick<Person, "is_owner" | "is_buyer" | "is_tenant">) => [p.is_owner && "Proprietário", p.is_buyer && "Comprador", p.is_tenant && "Locatário"].filter(Boolean).join(", ");
