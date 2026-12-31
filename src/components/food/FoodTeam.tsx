import type { SP } from "@/lib/restaurante-dados";
import { foodAccess } from "@/lib/restaurante-dados";
import { allRows } from "@/lib/estudio-dados";
import { brl } from "@/lib/format";
import { period } from "@/lib/period";
import { systemUrl } from "@/lib/tenant";
import { JOBS, jobLabel, staffJob } from "@/lib/restaurante";
import { saveJob } from "@/lib/actions/restaurante";
import { deleteProfessional, linkProfessional, saveCommission, saveProfessional } from "@/lib/actions/admin";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Empty, Hidden } from "./bits";

/** Garçons e equipe: função, acesso ao app, comissão e quanto cada um vendeu. */
export default async function FoodTeam({ slug, sp }: { slug: string; sp: SP }) {
  const { s, supabase, root } = await foodAccess(slug, "admin");
  const { de, ate, startIso, endIso, today } = period(sp), back = `${root}/equipe`, f = { system_id: s.id, back };
  const [{ data: pros }, { data: members }, orders] = await Promise.all([
    supabase.from("professionals").select("id, name, active, user_id, commission_pct, food_staff(job)").eq("system_id", s.id).order("name"),
    supabase.from("system_members").select("user_id, role, profiles(full_name, phone)").eq("system_id", s.id).in("role", ["client", "staff", "admin"]).limit(500),
    allRows<{ waiter_id: string | null; driver_id: string | null; subtotal_cents: number; fee_cents: number }>((a, b) => supabase.from("food_orders").select("waiter_id, driver_id, subtotal_cents, fee_cents").eq("system_id", s.id).eq("status", "done").gte("created_at", startIso).lt("created_at", endIso).order("id").range(a, b)),
  ]);
  const people = (members ?? []).map((m) => ({ id: m.user_id, role: m.role, p: m.profiles as unknown as { full_name: string | null; phone: string | null } | null })).filter((m) => m.p?.full_name).sort((a, b) => a.p!.full_name!.localeCompare(b.p!.full_name!));
  const list = (pros ?? []).map((p) => { const job = staffJob(p.food_staff), served = orders.filter((o) => o.waiter_id === p.id), rode = orders.filter((o) => o.driver_id === p.id), sold = served.reduce((t, o) => t + o.subtotal_cents, 0);
    return { ...p, job, served: served.length, sold, rode: rode.length, fees: rode.reduce((t, o) => t + o.fee_cents, 0), pay: Math.round((sold * Number(p.commission_pct)) / 100) }; });
  const app = `${systemUrl(s.slug)}/pro`;
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <form action={saveProfessional} className="card flex flex-wrap items-end gap-2"><Hidden f={{ system_id: s.id }} /><div className="min-w-52 flex-1"><label className="label" htmlFor="nn">Nova pessoa na equipe</label><input id="nn" name="name" required placeholder="Nome" className="input" /></div><button className="btn">Adicionar</button></form>
      {!list.length && <Empty>Cadastre garçons, cozinha, caixa e entregadores. Cada um ganha um app só com o que precisa.</Empty>}
      <div className="grid gap-4 lg:grid-cols-2">{list.map((p) => <div key={p.id} className={`card space-y-3 ${p.active ? "" : "opacity-60"}`}>
        <form action={saveProfessional} className="flex gap-2"><Hidden f={{ system_id: s.id, id: p.id }} /><input name="name" required defaultValue={p.name} aria-label="Nome" className="input font-semibold" /><select name="active" defaultValue={p.active ? "on" : "off"} aria-label="Situação" className="input w-28"><option value="on">Ativo</option><option value="off">Inativo</option></select><button className="btn-outline">Salvar</button></form>
        <div className="grid gap-2 sm:grid-cols-2"><form action={saveJob} className="flex gap-2"><Hidden f={{ ...f, id: p.id }} /><select name="job" defaultValue={p.job} aria-label={`Função de ${p.name}`} className="input">{JOBS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn-outline">Função</button></form><form action={saveCommission} className="flex items-center gap-2"><Hidden f={{ system_id: s.id, id: p.id }} /><input name="commission_pct" defaultValue={String(p.commission_pct ?? 0)} aria-label={`Comissão de ${p.name} em %`} className="input" /><span className="text-sm">%</span><button className="btn-outline">Comissão</button></form></div>
        <form action={linkProfessional} className="flex gap-2"><Hidden f={{ system_id: s.id, id: p.id }} /><select name="user_id" defaultValue={p.user_id ?? ""} aria-label={`Conta de ${p.name}`} className="input min-w-0 flex-1"><option value="">Sem acesso ao app</option>{people.map((m) => <option key={m.id} value={m.id}>{m.p!.full_name}{m.p!.phone ? ` · ${m.p!.phone}` : ""}{m.role === "admin" ? " (você)" : ""}</option>)}</select><button className="btn-outline">Dar acesso</button></form>
        <div className="flex items-center justify-between text-xs text-slate-500"><span>{JOBS.find(([k]) => k === p.job)?.[2]}{p.user_id ? " · ✓ usa o app" : ""}</span><form action={deleteProfessional}><Hidden f={{ system_id: s.id, id: p.id }} /><ConfirmButton message={`Remover ${p.name}?`}>Remover</ConfirmButton></form></div></div>)}</div>
      <div className="card space-y-2"><h2 className="font-bold">App da equipe</h2><p className="text-sm text-slate-500">A pessoa cria uma conta no seu site, você escolhe a conta dela aqui em cima e ela entra pelo endereço abaixo. O garçom vê mesas e comandas, a cozinha vê o painel, o caixa vende e o entregador vê as entregas dele.</p><div className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm"><span className="min-w-0 flex-1 truncate">{app}</span><CopyButton text={`Oi! Este é o app da equipe da ${s.name}. Primeiro crie sua conta em ${systemUrl(s.slug)}/entrar?cadastro=1 e depois entre por aqui: ${app}`} label="Copiar convite" /></div></div>
      <div className="card space-y-3 overflow-x-auto"><h2 className="font-bold">Vendas e comissão</h2><form className="flex flex-wrap items-end gap-2"><div><label className="label" htmlFor="de">De</label><input id="de" type="date" name="de" defaultValue={de} className="input" /></div><div><label className="label" htmlFor="ate">Até</label><input id="ate" type="date" name="ate" defaultValue={ate} className="input" /></div><button className="btn-outline">Filtrar</button><a href={`?de=${today}&ate=${today}`} className="btn-outline">Hoje</a></form>
        <table className="w-full text-sm"><thead className="text-left text-slate-500"><tr><th className="pb-2">Pessoa</th><th className="pb-2 text-right">Pedidos</th><th className="pb-2 text-right">Vendeu</th><th className="pb-2 text-right">Comissão</th><th className="pb-2 text-right">Entregas</th><th className="pb-2 text-right">Taxas</th></tr></thead><tbody>{list.map((p) => <tr key={p.id} className="border-t border-slate-100"><td className="py-2 font-medium">{p.name} <span className="text-xs text-slate-500">{jobLabel(p.job)}</span></td><td className="py-2 text-right">{p.served}</td><td className="py-2 text-right">{brl(p.sold)}</td><td className="py-2 text-right font-semibold">{brl(p.pay)}</td><td className="py-2 text-right">{p.rode}</td><td className="py-2 text-right">{brl(p.fees)}</td></tr>)}</tbody></table></div>
    </div>
  );
}
