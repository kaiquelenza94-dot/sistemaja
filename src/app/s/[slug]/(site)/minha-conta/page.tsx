import Link from "next/link";
import { redirect } from "next/navigation";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import { brl, dateTime, daysAgoIso } from "@/lib/format";
import { cancelMyAppointment } from "@/lib/actions/tenant";
import { signOut } from "@/lib/actions/auth";
import ClientPlanForm from "./ClientPlanForm";
import ConfirmButton from "@/components/ConfirmButton";

const SUB: Record<string, string> = { pending: "Aguardando pagamento", active: "Ativo", overdue: "Atrasado", canceled: "Cancelado" };

export default async function MinhaConta({ params, searchParams }: PageProps<"/s/[slug]/minha-conta">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  if (!user) redirect(`${base}/entrar?next=${encodeURIComponent(`${base}/minha-conta${sp.plano ? `?plano=${sp.plano}` : ""}`)}`);
  await supabase.rpc("join_system", { p_system: s.id });

  const [{ data: appts }, { data: subs }, { data: plan }] = await Promise.all([
    supabase.from("appointments").select("*, services(name), professionals(name)").eq("system_id", s.id).eq("client_id", user.id)
      .gte("starts_at", daysAgoIso(30)).order("starts_at", { ascending: false }),
    supabase.from("client_subscriptions").select("*, client_plans(name,price_cents)").eq("system_id", s.id).eq("client_id", user.id).order("created_at", { ascending: false }),
    typeof sp.plano === "string" ? supabase.from("client_plans").select("*").eq("id", sp.plano).eq("system_id", s.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const upcoming = (appts ?? []).filter((a) => a.status === "confirmed" && new Date(a.starts_at) > new Date());
  const past = (appts ?? []).filter((a) => !upcoming.includes(a));

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Minha conta</h1>
        <form action={signOut}><input type="hidden" name="next" value={base || "/"} /><button className="text-sm text-slate-500">Sair</button></form>
      </div>
      {sp.agendado && <div className="card bg-green-50 text-green-800">✅ Horário agendado! Te esperamos.</div>}

      {plan && (
        <div className="card">
          <h2 className="font-bold">Assinar: {plan.name} · {brl(plan.price_cents)}/mês</h2>
          <p className="text-sm text-slate-600">Pague por Pix, boleto ou cartão. Renova todo mês.</p>
          <ClientPlanForm planId={plan.id} />
        </div>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Próximos horários</h2>
          <Link href={`${base}/agendar`} className="btn py-2">Novo agendamento</Link>
        </div>
        {upcoming.length === 0 ? <p className="card text-slate-500">Nenhum horário marcado.</p> : (
          <div className="space-y-2">
            {upcoming.map((a) => (
              <div key={a.id} className="card flex items-center justify-between p-4">
                <div><p className="font-semibold">{a.services?.name}</p><p className="text-sm text-slate-500">{dateTime(a.starts_at)}{a.professionals ? ` · ${a.professionals.name}` : ""}</p></div>
                <form action={cancelMyAppointment}><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Cancelar este horário?">Cancelar</ConfirmButton></form>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Meus planos</h2>
        {(subs ?? []).length === 0 ? <p className="card text-slate-500">Você ainda não tem plano. <Link href={base || "/"} className="brand-text underline">Ver planos</Link></p> : (
          <div className="space-y-2">
            {subs!.map((sub) => (
              <div key={sub.id} className="card flex items-center justify-between p-4">
                <div><p className="font-semibold">{sub.client_plans?.name}</p><p className="text-sm text-slate-500">{brl(sub.client_plans?.price_cents ?? 0)}/mês · {SUB[sub.status]}</p></div>
                {sub.status !== "active" && sub.payment_url && <a href={sub.payment_url} target="_blank" className="btn py-2">Pagar</a>}
              </div>
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Histórico</h2>
          <div className="space-y-1 text-sm text-slate-600">
            {past.map((a) => <p key={a.id}>{dateTime(a.starts_at)} · {a.services?.name} · {a.status === "canceled" ? "cancelado" : "realizado"}</p>)}
          </div>
        </section>
      )}
    </main>
  );
}
