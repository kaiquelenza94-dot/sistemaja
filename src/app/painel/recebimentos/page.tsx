import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { brl, todayBR } from "@/lib/format";
import { connectAccount } from "@/lib/actions/pagamentos";
import PaymentsForm from "@/app/s/[slug]/admin/configuracoes/PaymentsForm";
import PaymentList from "@/components/pagamento/PaymentList";

/** Conta em que o assinante recebe as mensalidades dos clientes dele, com cobrança, bloqueio e liberação automáticos. */
export default async function RecebimentosPage() {
  const { supabase, user } = await getUser();
  const [{ data: account }, { data: cfg }, { data: pays }] = await Promise.all([
    supabase.from("subscriber_accounts").select("created_at").eq("user_id", user!.id).maybeSingle(),
    supabase.from("platform_settings").select("client_fee_cents, grace_days").maybeSingle(),
    supabase.from("billing_payments").select("due_on, paid_on, value_cents, fee_cents, state, url, systems(name)").eq("user_id", user!.id).eq("kind", "client").neq("state", "deleted").order("due_on", { ascending: false }).limit(100),
  ]);
  const today = todayBR(), month = today.slice(0, 7), fee = cfg?.client_fee_cents ?? 0;
  const paid = (pays ?? []).filter((p) => p.state === "paid" && p.paid_on?.startsWith(month));
  const sum = (k: "value_cents" | "fee_cents") => paid.reduce((t, p) => t + p[k], 0);
  return (
    <div className="space-y-6">
      <div className="card space-y-2">
        <h2 className="font-bold">Como funciona</h2>
        <p className="text-sm text-slate-600">Seu cliente assina dentro do sistema dele, por Pix, boleto ou cartão. O dinheiro cai na sua conta Asaas. Se ele atrasar mais de {cfg?.grace_days ?? 3} dias, o sistema dele bloqueia sozinho, e volta sozinho quando ele pagar.</p>
        {fee > 0 && <p className="text-sm text-slate-600">A plataforma fica com {brl(fee)} de cada mensalidade paga. Cliente em teste ou que não pagou não gera taxa. As tarifas do Asaas são cobradas à parte por ele.</p>}
      </div>
      {account ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[["Recebido neste mês", brl(sum("value_cents"))], ["Taxa da plataforma", brl(sum("fee_cents"))], ["Mensalidades pagas", String(paid.length)]].map(([l, v]) => (
              <div key={l} className="card"><p className="text-sm text-slate-500">{l}</p><p className="mt-1 text-2xl font-bold text-slate-900">{v}</p></div>
            ))}
          </div>
          <div className="card space-y-3">
            <h2 className="font-bold">Mensalidades dos seus clientes</h2>
            <PaymentList today={today} payer={false} empty="Nenhuma cobrança ainda. Quando um cliente assinar, ela aparece aqui."
              rows={(pays ?? []).map((p) => ({ ...p, fee: p.fee_cents, label: (p.systems as unknown as { name: string } | null)?.name ?? "Sistema apagado" }))} />
          </div>
          <p className="text-xs text-slate-400">Para receber na sua conta do banco, confirme seus documentos pelo e-mail que o Asaas mandou.</p>
        </>
      ) : (
        <div className="card">
          <h2 className="font-bold">Ligar os recebimentos</h2>
          <p className="mt-1 text-sm text-slate-600">Abrimos uma conta Asaas no seu nome. O Asaas vai pedir seus documentos por e-mail. Enquanto não ligar, você pode combinar o pagamento por fora e liberar cada cliente em <Link href="/painel/clientes" className="brand-text underline">Clientes</Link>.</p>
          <PaymentsForm save={connectAccount} />
        </div>
      )}
    </div>
  );
}
