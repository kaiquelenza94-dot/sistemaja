import { isPet } from "@/lib/petshop";
import { redirect } from "next/navigation";
import { lawGate } from "@/lib/advocacia-dados";
import { realtyGate } from "@/lib/imobiliaria-dados";
import Link from "next/link";
import { clinicGate } from "@/lib/clinica-dados";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl, todayBR } from "@/lib/format";
import { sellSessions, consumeSession } from "@/lib/actions/estetica";
import { PAY_METHODS, waLink } from "@/lib/whatsapp";

const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`;

export default async function Sessoes({ params, searchParams }: PageProps<"/s/[slug]/admin/sessoes">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  if (isPet(s.niche_slug)) redirect(`${await tenantBase(slug)}/admin/pacotes`);
  await clinicGate(s);
  await realtyGate(s);
  await lawGate(s);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const [{ data: rows }, { data: services }, { data: members }] = await Promise.all([
    supabase.from("client_sessions").select("*, profiles(full_name, phone), services(name)").eq("system_id", s.id).order("sold_on", { ascending: false }).limit(500),
    supabase.from("services").select("id, name").eq("system_id", s.id).eq("active", true).order("name"),
    supabase.from("system_members").select("user_id, profiles(full_name)").eq("system_id", s.id).eq("role", "client").limit(1000),
  ]);
  const today = todayBR();
  const filtro = typeof sp.f === "string" ? sp.f : "abertos";
  type R = { id: string; client_id: string; name: string; total: number; used: number; price_cents: number; paid_cents: number; sold_on: string; expires_on: string | null; profiles: { full_name: string | null; phone: string | null } | null };
  const all = (rows ?? []) as unknown as R[];
  const isOpen = (r: R) => r.used < r.total && !(r.expires_on && r.expires_on < today);
  const list = all.filter((r) => filtro === "todos" ? true : filtro === "acabando" ? isOpen(r) && r.total - r.used <= 1 : filtro === "receber" ? r.paid_cents < r.price_cents : isOpen(r));
  const opts = (members ?? []).map((m) => ({ id: m.user_id, n: (m.profiles as unknown as { full_name: string | null } | null)?.full_name })).filter((m) => m.n).sort((a, b) => a.n!.localeCompare(b.n!));
  const open = all.filter(isOpen);
  const toReceive = all.reduce((t, r) => t + Math.max(0, r.price_cents - r.paid_cents), 0);
  const remaining = open.reduce((t, r) => t + (r.total - r.used), 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        {[["Pacotes em uso", String(open.length)], ["Sessões a realizar", String(remaining)], ["Acabando", String(open.filter((r) => r.total - r.used <= 1).length)], ["A receber", brl(toReceive)]].map(([l, v]) => (
          <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold">{v}</p></div>
        ))}
      </div>
      <details className="card">
        <summary className="cursor-pointer font-bold">+ Vender pacote de sessões</summary>
        <form action={sellSessions} className="mt-4 grid gap-3 sm:grid-cols-3">
          <input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={`${base}/admin/sessoes`} />
          <div><label className="label">Cliente</label><select name="client_id" required className="input"><option value="">Escolha</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.n}</option>)}</select></div>
          <div><label className="label">Serviço</label><select name="service_id" className="input"><option value="">—</option>{services?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
          <div><label className="label">Nome do pacote</label><input name="name" className="input" placeholder="Ex.: 10 sessões de laser" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Sessões</label><input name="total" type="number" min={1} max={100} defaultValue={10} className="input" /></div>
            <div><label className="label">Validade</label><input name="expires_on" type="date" className="input" /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Preço (R$)</label><input name="price" required className="input" /></div>
            <div><label className="label">Pago agora</label><input name="paid" className="input" placeholder="Tudo" /></div>
          </div>
          <div className="flex items-end gap-2"><select name="method" className="input">{PAY_METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><button className="btn shrink-0">Vender</button></div>
        </form>
      </details>
      <nav className="flex flex-wrap gap-2">
        {[["abertos", "Em uso"], ["acabando", "Acabando"], ["receber", "A receber"], ["todos", "Todos"]].map(([k, l]) => (
          <Link key={k} href={`${base}/admin/sessoes?f=${k}`} className={filtro === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>
        ))}
      </nav>
      {list.length === 0 ? <p className="card text-center text-slate-500">Nada por aqui.</p> : (
        <div className="space-y-2">
          {list.map((r) => {
            const left = r.total - r.used;
            const wa = left <= 1 ? waLink(r.profiles?.phone, `Oi, ${(r.profiles?.full_name ?? "").split(" ")[0]}! Seu pacote "${r.name}" na ${s.name} está acabando (${left} sessão restante). Quer renovar com condição especial?`) : null;
            return (
              <div key={r.id} className="card flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`${base}/admin/clientes/${r.client_id}?aba=sessoes`} className="font-semibold hover:underline">{r.profiles?.full_name || "Cliente"}</Link>
                  <p className="text-sm text-slate-500">{r.name} · vendido {br(r.sold_on)}{r.expires_on ? ` · vence ${br(r.expires_on)}` : ""}{r.paid_cents < r.price_cents ? ` · falta ${brl(r.price_cents - r.paid_cents)}` : ""}</p>
                  <div className="mt-2 h-2 max-w-xs overflow-hidden rounded-full bg-slate-100"><div className="brand-grad h-full rounded-full" style={{ width: `${(r.used / r.total) * 100}%` }} /></div>
                </div>
                <span className="text-sm font-semibold">{r.used}/{r.total}</span>
                {wa && <a href={wa} target="_blank" className="btn-outline py-1.5">Oferecer renovação</a>}
                {r.used < r.total && (
                  <form action={consumeSession}><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="id" value={r.id} /><button className="btn py-1.5">Usar 1 sessão</button></form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
