import { getUser } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import SubscribeForm from "./SubscribeForm";
import PlaceFields from "@/components/PlaceFields";
import { saveMyPlace } from "@/lib/actions/painel";

export default async function AssinaturaPage({ searchParams }: PageProps<"/painel/assinatura">) {
  const sp = await searchParams;
  const { supabase, user } = await getUser();
  const [{ data: plans }, { data: sub }, { data: profile }] = await Promise.all([
    supabase.from("platform_plans").select("*").eq("active", true).order("sort"),
    supabase.from("platform_subscriptions").select("*").eq("user_id", user!.id).maybeSingle(),
    supabase.from("profiles").select("cpf_cnpj,uf,city").eq("id", user!.id).single(),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Assinatura</h1>
      {sp.ok && <div className="card bg-green-50 text-green-800">Cobrança criada! Assim que o pagamento cair, sua assinatura fica ativa.</div>}
      <p className="text-slate-600">Pague por Pix, boleto ou cartão. A cobrança se repete todo mês e você pode cancelar quando quiser.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {plans?.map((p) => (
          <div key={p.id} className={`card flex flex-col ${sub?.plan_id === p.id ? "ring-2 ring-[var(--brand)]" : ""}`}>
            <h3 className="text-lg font-bold">{p.name}</h3>
            <p className="mt-2 text-3xl font-extrabold">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
            <ul className="mt-4 flex-1 space-y-1 text-sm text-slate-600">
              {(p.features as string[]).map((f) => <li key={f}>✓ {f}</li>)}
            </ul>
            {sub?.plan_id === p.id && sub.status === "active"
              ? <p className="mt-5 text-center text-sm font-semibold text-green-700">Seu plano atual</p>
              : <SubscribeForm planId={p.id} cpf={profile?.cpf_cnpj ?? ""} />}
          </div>
        ))}
      </div>
      <form action={saveMyPlace} className="card flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1"><h2 className="font-bold">Sua localização</h2><p className="text-sm text-slate-500">Estado e cidade onde você trabalha.</p></div>
        <PlaceFields key={`${profile?.uf}${profile?.city}`} uf={profile?.uf} city={profile?.city} className="grid flex-[2] gap-3 sm:grid-cols-2" /><button className="btn">Salvar</button>
      </form>
    </div>
  );
}
