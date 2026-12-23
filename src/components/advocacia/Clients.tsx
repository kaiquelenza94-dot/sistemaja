import Link from "next/link";
import { ALL, lawAccess, lawyersOf, loadTeam } from "@/lib/advocacia-dados";
import { stageLabel, type Client } from "@/lib/advocacia";
import { allRows } from "@/lib/estudio-dados";
import { one } from "@/lib/estudio-admin";
import { brShort, firstName } from "@/lib/estudio";
import { todayBR } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import WhatsAppButton from "@/components/WhatsAppButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Kpis } from "@/components/clinica/bits";
import { Tabs } from "@/components/imobiliaria/bits";
import ClientForm from "@/components/advocacia/ClientForm";
import type { Sp } from "@/components/advocacia/bits";

type H = { kind: string; code: string | null; who: string | null };
/** Cadastro de clientes, com consulta de conflito de interesses antes de aceitar alguém novo. */
export default async function Clients({ slug, sp }: { slug: string; sp: Sp }) {
  const c = await lawAccess(slug, ALL), { s, a, supabase } = c, q = one(sp.q).trim().toLowerCase(), f = one(sp.f) || "clientes", today = todayBR(), back = `${a}/clientes`, check = one(sp.conflito).trim();
  const [all, people, { data: cases }, { data: hits }] = await Promise.all([allRows<Client>((x, y) => supabase.from("law_clients").select("*").eq("system_id", s.id).order("name").order("id").range(x, y)), loadTeam(supabase, s.id), supabase.from("law_cases").select("client_id").eq("system_id", s.id).neq("status", "arquivado").limit(5000), check.length > 2 ? supabase.rpc("law_conflict", { p_system: s.id, p_name: check, p_doc: check.replace(/\D/g, "") }) : Promise.resolve({ data: null })]);
  const live = all.filter((x) => x.active), mine = live.filter((x) => x.stage === "cliente"), due = live.filter((x) => x.next_on && x.next_on <= today), n = new Map<string, number>(), digits = q.replace(/\D/g, ""), name = new Map(people.map((p) => [p.id, p.name]));
  for (const k of cases ?? []) n.set(k.client_id, (n.get(k.client_id) ?? 0) + 1);
  const list = (f === "arquivo" ? all.filter((x) => !x.active) : f === "todos" ? live : f === "hoje" ? due : mine).filter((x) => !q || `${x.name} ${x.email ?? ""}`.toLowerCase().includes(q) || (digits.length > 2 && `${x.doc ?? ""} ${(x.phone ?? "").replace(/\D/g, "")}`.includes(digits))), found = (hits as H[] | null) ?? [];
  return (
    <div className="space-y-5"><Flash sp={sp} />
      <Kpis items={[["Clientes", String(mine.length), "com cadastro ativo"], ["Em atendimento", String(live.filter((x) => !["cliente", "perdido"].includes(x.stage)).length), "ainda não fecharam"], ["Falar hoje", String(due.length), "próximo contato vencido"], ["Sem documento", String(mine.filter((x) => !x.doc).length), "faltam CPF ou CNPJ"]]} />
      {c.can(["socio", "advogado", "secretaria", "financeiro"]) && <details className="card" open={!!one(sp.novo)}><summary className="cursor-pointer font-bold">+ Novo cliente</summary><p className="mb-4 mt-1 text-sm text-slate-500">Os dados completos preenchem sozinhos as petições, a procuração e o contrato.</p><ClientForm systemId={s.id} back={`${back}/{id}`} people={lawyersOf(people)} pick={c.can(["socio", "secretaria"])} /></details>}
      <div className="card space-y-3"><h3 className="font-bold">Conflito de interesses</h3><form className="flex flex-wrap gap-2"><input name="conflito" defaultValue={check} minLength={3} placeholder="Nome ou CPF de quem quer contratar, ou da parte contrária" aria-label="Nome ou CPF para conferir" className="input min-w-60 flex-1" /><button className="btn-outline">Conferir</button></form>{check && <div role="status" className="text-sm">{!found.length ? <p className="font-semibold text-green-600">Nada encontrado no escritório para “{check}”.</p> : found.map((h, i) => <p key={i} className="font-semibold text-amber-700">{h.kind === "cliente" ? "Já é cliente ou contato do escritório" : "É parte contrária em um processo do escritório"}{h.code ? ` · ${h.code}` : ""}{h.who ? ` · ${h.who}` : ""}</p>)}</div>}</div>
      <div className="flex flex-wrap items-center gap-3"><Tabs on={f} items={[["clientes", "Clientes", back], ["hoje", `Falar hoje (${due.length})`, "?f=hoje"], ["todos", "Todos os contatos", "?f=todos"], ["arquivo", "Arquivados", "?f=arquivo"]]} /><form className="flex min-w-60 flex-1 gap-2"><input type="hidden" name="f" value={f} /><input name="q" defaultValue={one(sp.q)} placeholder="Nome, telefone, CPF ou e-mail" aria-label="Buscar" className="input" /><button className="btn-outline">Buscar</button></form></div>
      <div className="card divide-y divide-slate-100 p-0">{!list.length && <Empty>{q ? "Ninguém encontrado com essa busca." : "Ninguém por aqui ainda."}</Empty>}{list.slice(0, 200).map((x) => <div key={x.id} className="flex items-center gap-3 p-3 sm:px-5"><span className="brand-soft brand-text flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold">{x.name[0]?.toUpperCase()}</span><Link href={`${back}/${x.id}`} className="min-w-0 flex-1"><b className="block truncate">{x.name}</b><span className="block truncate text-xs text-slate-500">{[x.phone, x.area, x.stage !== "cliente" && stageLabel(x.stage), n.get(x.id) ? `${n.get(x.id)} ${n.get(x.id) === 1 ? "processo" : "processos"}` : "", x.lawyer_id && `com ${firstName(name.get(x.lawyer_id) ?? "")}`].filter(Boolean).join(" · ") || "Ver ficha"}</span></Link>{x.next_on && <span className={`badge ${x.next_on <= today ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>{x.next_on <= today ? "Falar hoje" : brShort(x.next_on)}</span>}<WhatsAppButton compact label={`Chamar ${x.name}`} href={waLink(x.phone, `Olá, ${firstName(x.name)}! Aqui é do escritório ${s.name}.`)} /></div>)}</div>
      {list.length > 200 && <p className="text-center text-sm text-slate-500">Mostrando 200 de {list.length}. Use a busca para achar os outros.</p>}
    </div>
  );
}
