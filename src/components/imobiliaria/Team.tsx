import { loadAgents, realtyAccess, type Agent } from "@/lib/imobiliaria-dados";
import { REALTY_JOBS, price, realtyJobLabel } from "@/lib/imobiliaria";
import { saveAgent } from "@/lib/actions/imobiliaria";
import { linkMember } from "@/lib/actions/clinica";
import { systemUrl } from "@/lib/tenant";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import { Check, Money } from "@/components/imobiliaria/bits";
import { OnePhoto } from "@/components/imobiliaria/PhotoUpload";

type Pay = { professional_id: string; sale_pct: number; capture_pct: number; goal_cents: number };
/** Corretores e equipe: função, CRECI, fila de leads, comissão, meta e acesso. */
export default async function Team({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, a, supabase, user } = await realtyAccess(slug, []), back = `${a}/equipe`;
  const [agents, { data: pay }, { data: members }] = await Promise.all([loadAgents(supabase, s.id), supabase.from("realty_pay").select("*").eq("system_id", s.id), supabase.from("system_members").select("user_id, profiles(full_name, phone)").eq("system_id", s.id).limit(1000)]);
  const by = new Map(((pay ?? []) as Pay[]).map((p) => [p.professional_id, p])), people = (members ?? []).map((m) => ({ id: m.user_id as string, p: m.profiles as unknown as { full_name: string | null; phone: string | null } | null })).filter((m) => m.p?.full_name).sort((x, y) => x.p!.full_name!.localeCompare(y.p!.full_name!));
  if (!people.some((p) => p.id === user.id)) people.unshift({ id: user.id, p: { full_name: user.email?.split("@")[0] ?? "Você", phone: null } });
  const form = (g?: Agent) => { const m = g && by.get(g.id); return (
    <form action={saveAgent} className="grid gap-3 sm:grid-cols-4"><Hidden v={{ system_id: s.id, id: g?.id, back }} /><Field label="Nome" className="sm:col-span-2"><input name="name" required maxLength={80} defaultValue={g?.name} className="input" /></Field><Field label="Função"><select name="job" defaultValue={g?.job ?? "corretor"} className="input">{REALTY_JOBS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Situação"><select name="active" defaultValue={g?.active === false ? "off" : "on"} className="input"><option value="on">Ativo</option><option value="off">Inativo</option></select></Field>
      <Field label="CRECI"><input name="creci" defaultValue={g?.creci ?? ""} placeholder="000000-F SP" className="input" /></Field><Field label="WhatsApp"><input name="phone" defaultValue={g?.phone ?? ""} className="input" /></Field><Field label="Apresentação no site" className="sm:col-span-2"><input name="bio" maxLength={400} defaultValue={g?.bio ?? ""} className="input" /></Field>
      <Field label="Quando fecha o negócio (%)"><input name="sale_pct" defaultValue={String(m?.sale_pct ?? 40)} className="input" /></Field><Field label="Quando captou o imóvel (%)"><input name="capture_pct" defaultValue={String(m?.capture_pct ?? 10)} className="input" /></Field><Money name="goal" label="Meta de vendas por mês" value={m?.goal_cents} /><p className="self-end text-xs text-slate-500">As porcentagens são sobre a comissão da imobiliária.</p>
      <div className="sm:col-span-4"><OnePhoto systemId={s.id} name="photo_url" value={g?.photo_url ?? null} face /></div><div className="flex flex-wrap items-center gap-5 sm:col-span-3"><Check name="in_queue" label="Recebe leads da fila" on={g ? g.in_queue : true} /><Check name="on_site" label="Aparece no site" on={g ? g.on_site : true} /></div><div className="sm:text-right"><button className="btn">{g ? "Salvar" : "Cadastrar"}</button></div></form>); };
  return (
    <div className="space-y-6"><Flash sp={sp} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{REALTY_JOBS.map(([k, l, d]) => <div key={k} className="card p-5"><p className="font-bold">{l} <span className="text-slate-400">{agents.filter((g) => g.active && g.job === k).length}</span></p><p className="mt-1 text-sm text-slate-500">{d}.</p></div>)}</div>
      <details className="card" open={!agents.length}><summary className="cursor-pointer font-bold">+ Nova pessoa na equipe</summary><div className="mt-4">{form()}</div></details>
      {agents.map((g) => { const m = by.get(g.id), on = people.find((x) => x.id === g.user_id); return (
        <div key={g.id} className={`card space-y-4 ${g.active ? "" : "opacity-60"}`}><div className="flex flex-wrap items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {g.photo_url ? <img src={g.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="brand-soft brand-text flex h-12 w-12 items-center justify-center rounded-full font-bold">{g.name[0]?.toUpperCase()}</span>}
          <div className="min-w-40 flex-1"><h3 className="font-bold">{g.name}</h3><p className="text-sm text-slate-500">{[realtyJobLabel(g.job), g.creci && `CRECI ${g.creci}`, m && `${Number(m.sale_pct).toLocaleString("pt-BR")}% ao fechar, ${Number(m.capture_pct).toLocaleString("pt-BR")}% ao captar`, m?.goal_cents ? `meta ${price(m.goal_cents)}` : ""].filter(Boolean).join(" · ")}</p></div>{g.in_queue && ["corretor", "gerente"].includes(g.job) && <span className="badge bg-blue-100 text-blue-700">Na fila de leads</span>}<span className={`badge ${on ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-600"}`}>{on ? "Com acesso" : "Sem acesso"}</span></div>
          <details><summary className="cursor-pointer text-sm font-semibold brand-text">Editar cadastro</summary><div className="mt-3">{form(g)}</div></details>
          <form action={linkMember} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3"><Hidden v={{ system_id: s.id, id: g.id, back }} /><Field label="Conta que acessa como essa pessoa" className="min-w-56 flex-1"><select name="user_id" defaultValue={g.user_id ?? ""} className="input"><option value="">Sem acesso</option>{people.map((x) => <option key={x.id} value={x.id}>{x.p!.full_name}{x.p!.phone ? ` · ${x.p!.phone}` : ""}{x.id === user.id ? " (você)" : ""}</option>)}</select></Field><button className="btn-outline">Salvar acesso</button></form></div>); })}
      <div className="card flex flex-wrap items-center justify-between gap-3 text-sm"><span className="min-w-0 flex-1"><b>Como dar acesso</b><span className="block text-slate-500">A pessoa cria a conta em {systemUrl(s.slug)}/cadastro, você escolhe a conta dela aqui e salva. Ela entra pelo mesmo site e já cai nas telas da função dela.</span></span><CopyButton text={`${systemUrl(s.slug)}/cadastro`} label="Copiar link" /></div>
    </div>
  );
}
