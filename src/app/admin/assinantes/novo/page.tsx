import { getUser } from "@/lib/supabase/server";
import { registerSubscriber } from "@/lib/actions/venda";
import { brl } from "@/lib/format";
import RegisterForm from "@/components/RegisterForm";
import PlaceFields from "@/components/PlaceFields";

export default async function NovoAssinante() {
  const { supabase } = await getUser();
  const { data: plans } = await supabase.from("platform_plans").select("id,name,price_cents").eq("active", true).order("sort");
  return (
    <RegisterForm action={registerSubscriber} submit="Cadastrar e gerar link de senha">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Nome</label><input name="name" required className="input" /></div>
        <div><label className="label">Telefone / WhatsApp</label><input name="phone" className="input" /></div>
        <div className="sm:col-span-2"><label className="label">E-mail (vira o usuário)</label><input name="email" type="email" required className="input" /></div>
        <PlaceFields className="grid gap-3 sm:col-span-2 sm:grid-cols-2" />
        <div><label className="label">Plano</label><select name="plan" className="input">{plans?.map((p) => <option key={p.id} value={p.id}>{p.name} · {brl(p.price_cents)}</option>)}</select></div>
        <div><label className="label">Acesso liberado por</label><select name="days" defaultValue="30" className="input">{[7, 15, 30, 60, 90, 365].map((d) => <option key={d} value={d}>{d} dias</option>)}</select></div>
      </div>
    </RegisterForm>
  );
}
