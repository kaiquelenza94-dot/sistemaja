import Link from "next/link";
import { ALL, SALES, loadAgents, loadProperties, realtyAccess, sellers } from "@/lib/imobiliaria-dados";
import { MARITAL, ROLES, docMask, matches, wantLine, type Person } from "@/lib/imobiliaria";
import { savePerson } from "@/lib/actions/imobiliaria";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { brShort, firstName } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import type { Agent } from "@/lib/imobiliaria-dados";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Field, Hidden, Kpis } from "@/components/clinica/bits";
import { AgentSelect, Check, Money, Tabs, personRoles } from "@/components/imobiliaria/bits";

type Role = "is_owner" | "is_buyer" | "is_tenant";
/** Cadastro de pessoa. A mesma ficha serve para proprietário, comprador e locatário. */
export function PersonForm({ systemId, back, p, role, agents, pick }: { systemId: string; back: string; p?: Person; role?: Role; agents: Agent[]; pick: boolean }) {
  return (
    <form action={savePerson} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: systemId, id: p?.id, back }} />
      <Field label="Nome completo ou empresa" className="sm:col-span-2"><input name="name" required maxLength={120} defaultValue={p?.name} className="input" /></Field><Field label="WhatsApp com DDD"><input name="phone" inputMode="tel" defaultValue={p?.phone ?? ""} className="input" /></Field><Field label="E-mail"><input type="email" name="email" defaultValue={p?.email ?? ""} className="input" /></Field>
      <Field label="CPF ou CNPJ"><input name="doc" inputMode="numeric" defaultValue={docMask(p?.doc ?? null)} className="input" /></Field><Field label="RG"><input name="rg" defaultValue={p?.rg ?? ""} className="input" /></Field><Field label="Nascimento"><input type="date" name="birthday" defaultValue={p?.birthday ?? ""} className="input" /></Field><Field label="Estado civil"><select name="marital" defaultValue={p?.marital ?? ""} className="input"><option value="">Não informado</option>{MARITAL.map((m) => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Endereço" className="sm:col-span-2"><input name="address" defaultValue={p?.address ?? ""} className="input" /></Field><Field label="Profissão"><input name="occupation" defaultValue={p?.occupation ?? ""} className="input" /></Field><Money name="income" label="Renda mensal" value={p?.income_cents} />
      {p && <><Field label="Cônjuge (nome e CPF)" className="sm:col-span-2"><input name="spouse" defaultValue={p.spouse ?? ""} className="input" /></Field><Field label="Fiador (nome, CPF e telefone)" className="sm:col-span-2"><input name="guarantor" defaultValue={p.guarantor ?? ""} className="input" /></Field></>}
      {(role === "is_owner" || p?.is_owner) && <Field label="Pix ou conta para o repasse" className="sm:col-span-2"><input name="pay_info" defaultValue={p?.pay_info ?? ""} className="input" /></Field>}{pick && <Field label="Corretor responsável"><AgentSelect list={agents} value={p?.broker_id} /></Field>}<Field label="Próximo contato"><input type="date" name="next_on" defaultValue={p?.next_on ?? ""} className="input" /></Field>
      <Field label="Anotações" className="sm:col-span-4"><textarea name="notes" rows={2} defaultValue={p?.notes ?? ""} className="input" /></Field>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3"><Check name="is_owner" label="Proprietário" on={p ? p.is_owner : role === "is_owner"} /><Check name="is_buyer" label="Comprador" on={p ? p.is_buyer : role === "is_buyer"} /><Check name="is_tenant" label="Locatário" on={p ? p.is_tenant : role === "is_tenant"} /></div><div className="sm:text-right"><button className="btn">{p ? "Salvar" : "Cadastrar"}</button></div></form>
  );
}
const TEXT: Record<Role | "all", [string, string]> = { is_owner: ["proprietário", "Donos dos imóveis, com os dados para contrato e repasse."], is_buyer: ["comprador", "Quem quer comprar, com o perfil do imóvel que procura."], is_tenant: ["locatário", "Quem aluga ou quer alugar, com renda, garantia e fiador."], all: ["cliente", "Todo mundo num lugar só, com histórico e próximo contato."] };

/** Lista de pessoas. Sem papel definido vira o CRM, com a fila de quem precisa de contato hoje. */
export default async function People({ slug, sp, role }: { slug: string; sp: Record<string, string | string[] | undefined>; role?: Role }) {
  const c = await realtyAccess(slug, role === "is_buyer" ? SALES : ALL), { s, a, supabase } = c, q = one(sp.q).trim().toLowerCase(), f = one(sp.f), today = todayBR(), path = role === "is_owner" ? "proprietarios" : role === "is_buyer" ? "compradores" : role === "is_tenant" ? "locatarios" : "clientes", back = `${a}/${path}`;
  const [people, props, agents, { data: contracts }] = await Promise.all([
    allRows<Person>((x, y) => { let r = supabase.from("realty_people").select("*").eq("system_id", s.id); if (role) r = r.eq(role, true); return r.order("name").order("id").range(x, y); }), loadProperties(supabase, s.id), loadAgents(supabase, s.id),
    supabase.from("realty_contracts").select("client_id, owner_id, kind, status").eq("system_id", s.id).eq("status", "assinado").limit(1000),
  ]);
  const live = people.filter((p) => p.active), due = live.filter((p) => p.next_on && p.next_on <= today), digits = q.replace(/\D/g, ""), name = new Map(agents.map((g) => [g.id, g.name])), renting = new Set((contracts ?? []).filter((x) => x.kind === "locacao").map((x) => x.client_id));
  const base = f === "arquivo" ? people.filter((p) => !p.active) : f === "hoje" ? due : f && ["is_owner", "is_buyer", "is_tenant"].includes(f) ? live.filter((p) => p[f as Role]) : live;
  const list = base.filter((p) => !q || p.name.toLowerCase().includes(q) || (digits.length > 2 && `${p.doc ?? ""} ${(p.phone ?? "").replace(/\D/g, "")}`.includes(digits)) || (p.email ?? "").toLowerCase().includes(q));
  const [word, desc] = TEXT[role ?? "all"], owned = (id: string) => props.filter((p) => p.owner_id === id && p.status !== "inativo"), hits = (p: Person) => (p.want?.purpose ? props.filter((x) => matches(p.want, x)).length : 0);
  const kpis: [string, string, string?][] = role === "is_owner" ? [["Proprietários", String(live.length), "cadastros ativos"], ["Imóveis deles", String(props.filter((p) => p.owner_id && p.status !== "inativo").length), "na carteira"], ["Sem imóvel ativo", String(live.filter((p) => !owned(p.id).length).length), "chance de captar de novo"]]
    : role === "is_buyer" ? [["Compradores", String(live.length), "cadastros ativos"], ["Com perfil preenchido", String(live.filter((p) => p.want?.purpose).length), "o sistema cruza com os imóveis"], ["Com imóvel que combina", String(live.filter((p) => hits(p)).length), "prontos para receber opções"]]
    : role === "is_tenant" ? [["Locatários", String(live.length), "cadastros ativos"], ["Morando agora", String(live.filter((p) => renting.has(p.id)).length), "com contrato em andamento"], ["Procurando", String(live.filter((p) => !renting.has(p.id)).length), "sem contrato"]]
    : [["Clientes", String(live.length), "cadastros ativos"], ["Falar hoje", String(due.length), "próximo contato vencido"], ["Procurando imóvel", String(live.filter((p) => p.want?.purpose).length), "com perfil preenchido"]];
  return (
    <div className="space-y-5"><Flash sp={sp} /><Kpis items={kpis} />
      {!role && <Tabs on={f || "todos"} items={[["todos", "Todos", back], ["hoje", `Falar hoje (${due.length})`, `${back}?f=hoje`], ...ROLES.map(([k, l]) => [k, l === "Proprietário" ? "Proprietários" : l === "Comprador" ? "Compradores" : "Locatários", `${back}?f=${k}`] as [string, string, string]), ["arquivo", "Arquivados", `${back}?f=arquivo`]]} />}
      <div className="flex flex-wrap items-center gap-3"><form className="flex min-w-60 flex-1 gap-2">{f && <input type="hidden" name="f" value={f} />}<input name="q" defaultValue={q} placeholder="Nome, telefone, CPF ou e-mail" aria-label="Buscar" className="input" /><button className="btn-outline">Buscar</button></form></div>
      <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo {word}</summary><p className="mb-4 mt-1 text-sm text-slate-500">{desc}</p><PersonForm systemId={s.id} back={`${a}/pessoas/{id}`} role={role ?? "is_buyer"} agents={sellers(agents)} pick={c.all} /></details>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>{q ? "Ninguém encontrado com essa busca." : `Nenhum ${word} por aqui ainda.`}</Empty>}{list.slice(0, 200).map((p) => { const n = owned(p.id), h = hits(p); return (
        <div key={p.id} className="flex items-center gap-3 p-3 sm:px-5"><span className="brand-soft brand-text flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold">{p.name[0]?.toUpperCase()}</span><Link href={`${a}/pessoas/${p.id}`} className="min-w-0 flex-1"><b className="block truncate">{p.name}</b><span className="block truncate text-xs text-slate-500">{[p.phone, role ? "" : personRoles(p), p.is_owner && n.length ? `${n.length} ${n.length === 1 ? "imóvel" : "imóveis"}` : "", role !== "is_owner" ? wantLine(p.want ?? {}) : "", p.broker_id && c.all ? `com ${firstName(name.get(p.broker_id) ?? "")}` : ""].filter(Boolean).join(" · ") || "Ver ficha"}</span></Link>
          {p.next_on && <span className={`badge ${p.next_on <= today ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>{p.next_on <= today ? "Falar hoje" : brShort(p.next_on)}</span>}{h > 0 && <Link href={`${a}/pessoas/${p.id}?t=procura`} className="badge bg-green-100 text-green-700">{h} {h === 1 ? "combina" : "combinam"}</Link>}<WhatsAppButton compact label={`Chamar ${p.name}`} href={waLink(p.phone, `Olá, ${firstName(p.name)}! Aqui é da ${s.name}.`)} /></div>); })}</div>
      {list.length > 200 && <p className="text-center text-sm text-slate-500">Mostrando 200 de {list.length}. Use a busca para achar os outros.</p>}
    </div>
  );
}
