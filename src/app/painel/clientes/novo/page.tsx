import Link from "next/link";
import { loadSubscriber } from "@/lib/assinante";
import { registerClient } from "@/lib/actions/venda";
import { brl } from "@/lib/format";
import RegisterForm from "@/components/RegisterForm";
import PlaceFields from "@/components/PlaceFields";

export default async function NovoClientePage() {
  const { products, limits } = await loadSubscriber();
  if (!products.length) return <div className="card text-center">Crie um sistema primeiro em <Link href="/painel/sistemas" className="brand-text underline">Meus sistemas</Link>.</div>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Você usa {limits.used_clients} de {limits.max_clients} clientes do seu plano. Para o cliente se cadastrar sozinho, mande o link de venda.</p>
      <RegisterForm action={registerClient} submit="Cadastrar e gerar link de senha">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Nome do negócio</label><input name="business" required className="input" placeholder="Ex.: Barbearia do Zé" /></div>
          <div><label className="label">Nome do responsável</label><input name="name" className="input" /></div>
          <div><label className="label">E-mail (vira o usuário)</label><input name="email" type="email" required className="input" /></div>
          <div><label className="label">Telefone / WhatsApp</label><input name="phone" className="input" placeholder="(11) 99999-9999" /></div>
          <PlaceFields className="grid gap-3 sm:col-span-2 sm:grid-cols-2" />
          <div><label className="label">Sistema</label><select name="product" className="input">{products.map((p) => <option key={p.id} value={p.id}>{p.name} · {brl(p.price_cents)}/mês</option>)}</select></div>
          <div><label className="label">Acesso liberado por</label><select name="days" defaultValue="30" className="input">{[7, 15, 30, 60, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}</select></div>
        </div>
      </RegisterForm>
    </div>
  );
}
