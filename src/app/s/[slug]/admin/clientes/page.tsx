import { isShop } from "@/lib/comercio";
import LawClients from "@/components/advocacia/Clients";
import { isLaw } from "@/lib/advocacia";
import { isRealty } from "@/lib/imobiliaria";
import RealtyPeople from "@/components/imobiliaria/People";
import { redirect } from "next/navigation";
import { isPet } from "@/lib/petshop";
import { TutorList } from "@/components/petshop/Tutors";
import Link from "next/link";
import { isClinic } from "@/lib/clinica";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { isStudio } from "@/lib/estudio";
import { isFood } from "@/lib/restaurante";
import { FoodCustomers } from "@/components/food/FoodCustomers";
import GuestNotice from "@/components/agenda/GuestNotice";
import { canSaveClients } from "@/lib/agenda-regras";
import ClientButton from "@/components/agenda/ClientForm";
import { isNutri } from "@/lib/nutricao";
import WhatsAppButton from "@/components/WhatsAppButton";

const SUB: Record<string, string> = { pending: "Aguardando pagamento", active: "Ativo", overdue: "Atrasado", canceled: "Cancelado" };
type P = { full_name: string | null; phone: string | null; birthday: string | null } | null;

export default async function Clientes({ params, searchParams }: PageProps<"/s/[slug]/admin/clientes">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const sp = await searchParams;
  if (isShop(s.niche_slug)) redirect(`${await tenantBase(s.slug)}/admin/loja/clientes`);
  if (isPet(s.niche_slug)) return <TutorList slug={slug} sp={sp} />;
  if (isLaw(s.niche_slug)) return <LawClients slug={s.slug} sp={await searchParams} />;
  if (isRealty(s.niche_slug)) return <RealtyPeople slug={s.slug} sp={await searchParams} />;
  if (isStudio(s.niche_slug)) redirect(`${base}/admin/alunos`);
  if (isClinic(s.niche_slug)) redirect(`${base}/admin/pacientes`);
  if (isFood(s.niche_slug)) return <FoodCustomers slug={slug} sp={sp} />;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const filtro = typeof sp.f === "string" ? sp.f : "";
  const supabase = await createClient();
  const [{ data: members }, { data: subs }, { data: visits }] = await Promise.all([
    supabase.from("system_members").select("user_id, created_at, profiles(full_name, phone, birthday)").eq("system_id", s.id).eq("role", "client").order("created_at", { ascending: false }),
    supabase.from("client_subscriptions").select("client_id, status, client_plans(name, price_cents)").eq("system_id", s.id).neq("status", "canceled"),
    supabase.from("appointments").select("client_id, starts_at").eq("system_id", s.id).eq("status", "done").not("client_id", "is", null).order("starts_at", { ascending: false }).limit(5000),
  ]);
  const last = new Map<string, string>();
  const count = new Map<string, number>();
  for (const v of visits ?? []) { if (!last.has(v.client_id!)) last.set(v.client_id!, v.starts_at); count.set(v.client_id!, (count.get(v.client_id!) ?? 0) + 1); }
  const subBy = new Map((subs ?? []).map((x) => [x.client_id, x]));
  const month = String(new Date().getMonth() + 1).padStart(2, "0");
  const now = new Date().getTime();
  const days = (iso?: string) => (iso ? Math.floor((now - new Date(iso).getTime()) / 86400000) : null);

  const list = (members ?? []).filter((m) => {
    const p = m.profiles as unknown as P;
    if (q && !`${p?.full_name ?? ""} ${p?.phone ?? ""}`.toLowerCase().includes(q)) return false;
    const d = days(last.get(m.user_id));
    if (filtro === "inativos") return d !== null && d >= 30;
    if (filtro === "aniversario") return p?.birthday?.slice(5, 7) === month;
    if (filtro === "assinantes") return subBy.get(m.user_id)?.status === "active";
    return true;
  });
  const tabs: [string, string][] = [["", "Todos"], ["inativos", "Sumidos há 30+ dias"], ["aniversario", "Aniversariantes do mês"], ["assinantes", "Assinantes"]];

  return (
    <div className="space-y-4">
      {!isNutri(s.niche_slug) && <ClientButton systemId={s.id} className="btn w-full sm:w-auto" />}
      {canSaveClients(s.niche_slug) && <GuestNotice systemId={s.id} />}
      <form className="flex gap-2 sm:hidden">
        <input name="q" defaultValue={q} placeholder="Buscar por nome ou telefone" aria-label="Buscar cliente" className="input min-w-0 flex-1" />
        <button className="btn-outline">Buscar</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <Link key={k} href={`?f=${k}`} className={filtro === k ? "btn py-1.5" : "btn-outline py-1.5"}>{l}</Link>)}
      </div>
      {filtro === "inativos" && <p className="text-sm text-slate-500">Clientes que não voltam há mais de 30 dias. Use o botão do WhatsApp para chamar de volta.</p>}
      <div className="card divide-y divide-slate-100 p-0 sm:hidden">
        {list.length === 0 && <p className="p-6 text-center text-sm text-slate-500">{q || filtro ? "Nenhum cliente encontrado." : "Ainda não há clientes."}</p>}
        {list.map((m) => {
          const p = m.profiles as unknown as P;
          const first = (p?.full_name ?? "").split(" ")[0];
          const d = days(last.get(m.user_id));
          const msg = filtro === "aniversario" ? `Feliz aniversário, ${first}! 🎉 A equipe da ${s.name} deseja um dia incrível.`
            : filtro === "inativos" ? `Oi, ${first}! Sentimos sua falta aqui na ${s.name} 😊 Que tal agendar seu próximo horário?` : `Oi, ${first}! Aqui é da ${s.name}. `;
          return (
            <div key={m.user_id} className="flex items-center gap-3 p-3">
              <Link href={`${base}/admin/clientes/${m.user_id}`} className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p?.full_name || "—"}</p>
                <p className="text-xs text-slate-500">{p?.phone ?? "sem telefone"} · {count.get(m.user_id) ?? 0} visitas{d !== null ? ` · última ${d === 0 ? "hoje" : `há ${d} dias`}` : ""}</p>
              </Link>
              <WhatsAppButton href={waLink(p?.phone, msg)} compact />
            </div>
          );
        })}
      </div>
      <div className="card hidden overflow-x-auto p-0 sm:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500"><tr><th className="p-3">Cliente</th><th className="p-3">WhatsApp</th><th className="p-3">Visitas</th><th className="p-3">Última visita</th><th className="p-3">Plano</th><th className="p-3" /></tr></thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">{q || filtro ? "Nenhum cliente encontrado." : "Ainda não há clientes. Divulgue o link do seu sistema!"}</td></tr>}
            {list.map((m) => {
              const p = m.profiles as unknown as P;
              const sub = subBy.get(m.user_id);
              const plan = sub?.client_plans as unknown as { name: string; price_cents: number } | null;
              const d = days(last.get(m.user_id));
              const first = (p?.full_name ?? "").split(" ")[0];
              const msg = filtro === "aniversario"
                ? `Feliz aniversário, ${first}! 🎉 A equipe da ${s.name} deseja um dia incrível. Passa aqui para comemorar com a gente!`
                : filtro === "inativos" ? `Oi, ${first}! Sentimos sua falta aqui na ${s.name} 😊 Que tal agendar seu próximo horário? É só responder aqui.`
                : `Oi, ${first}! Aqui é da ${s.name}. `;
              const wa = waLink(p?.phone, msg);
              return (
                <tr key={m.user_id} className="border-t border-slate-100">
                  <td className="p-3 font-medium"><Link href={`${base}/admin/clientes/${m.user_id}`} className="hover:underline">{p?.full_name || "—"}</Link></td>
                  <td className="p-3">{p?.phone ?? "—"}</td>
                  <td className="p-3">{count.get(m.user_id) ?? 0}</td>
                  <td className="p-3 text-slate-500">{d === null ? "—" : d === 0 ? "hoje" : `há ${d} dias`}</td>
                  <td className="p-3">{plan ? `${plan.name} (${brl(plan.price_cents)}) · ${SUB[sub!.status]}` : "—"}</td>
                  <td className="p-3 text-right"><WhatsAppButton href={wa} label={filtro === "aniversario" ? "Dar parabéns" : "WhatsApp"} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
