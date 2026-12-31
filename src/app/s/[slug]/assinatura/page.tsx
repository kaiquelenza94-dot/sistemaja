import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import Logo from "@/components/Logo";
import ActionButton from "@/components/pagamento/ActionButton";
import PaymentList, { dateBR, type PaymentRow } from "@/components/pagamento/PaymentList";
import { cancelSystem, refreshSystem } from "@/lib/actions/pagamentos";
import { signOut } from "@/lib/actions/auth";
import { brl, todayBR } from "@/lib/format";
import { getUser } from "@/lib/supabase/server";
import { getSystem, rootUrl, tenantBase } from "@/lib/tenant";
import PayForm from "./PayForm";

/** Mensalidade que o negócio paga pelo sistema. É também a tela que aparece quando o painel está bloqueado. */
export default async function MinhaAssinatura({ params, searchParams }: PageProps<"/s/[slug]/assinatura">) {
  const { slug } = await params, sp = await searchParams;
  const s = await getSystem(slug), base = await tenantBase(slug);
  const { supabase, user } = await getUser();
  // O login fica aqui mesmo: com o sistema bloqueado, a página /entrar do site também está fora do ar
  if (!user) return <main className="flex flex-1 items-center justify-center p-6"><AuthForm loginOnly next={`${base}/assinatura`} title={s.name} subtitle="Entre para ver sua assinatura e abrir o painel." forgotHref={rootUrl("/esqueci-senha")} /></main>;
  const [{ data: role }, { data: block }, { data: profile }] = await Promise.all([
    supabase.rpc("system_role", { sid: s.id }), supabase.rpc("panel_block", { p_slug: slug }),
    supabase.from("profiles").select("cpf_cnpj").eq("id", user.id).single(),
  ]);
  if (!role || role === "client") redirect(base || "/");
  if (!s.offer_id && !block) redirect(`${base}/admin`);

  const boss = role === "admin", today = todayBR();
  const [{ data: bill }, { data: pays }] = s.offer_id && boss
    ? await Promise.all([supabase.from("client_billing").select("asaas_subscription_id, due_on, payment_url, value_cents").eq("system_id", s.id).maybeSingle(), supabase.rpc("my_system_payments", { p_system: s.id })])
    : [{ data: null }, { data: null }];
  const has = !!bill?.asaas_subscription_id, late = !!bill?.due_on && bill.due_on < today;
  const until = s.client_expires_at ? new Date(s.client_expires_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : null;
  const text = !boss ? "O acesso está pausado. Avise o responsável pelo negócio."
    : !s.offer_id ? "O plano da plataforma não está em dia. Regularize para abrir o painel desta unidade."
    : late ? (block ? "O sistema está bloqueado por falta de pagamento. Pague a cobrança em aberto e ele volta sozinho." : `Sua mensalidade venceu em ${dateBR(bill!.due_on)}. Pague para o sistema não ser bloqueado.`)
    : has ? (s.client_status === "pending" ? "Aguardando o pagamento. Assim que cair, o sistema abre sozinho." : `Tudo certo.${bill?.due_on ? ` Próxima cobrança em ${dateBR(bill.due_on)}.` : ""}`)
    : s.client_status === "pending" ? "Falta só pagar a primeira mensalidade para abrir o sistema."
    : s.client_status === "canceled" ? "A assinatura foi cancelada. Seus dados continuam guardados: assine de novo para voltar."
    : block ? "Seu período de acesso terminou. Assine para o sistema voltar. Seus dados continuam guardados."
    : until ? `Seu acesso atual vale até ${until}. Assinando agora, a primeira cobrança só vence nesse dia.` : "Seu acesso está liberado.";
  const wa = !has && boss && s.offer_id;
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 py-10 sm:p-8">
      <div className="flex items-center gap-3"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={48} /><div><h1 className="text-xl font-bold">{s.name}</h1><p className="text-sm text-slate-500">Minha assinatura</p></div></div>
      {sp.ok && <div role="status" className="card border-green-200 bg-green-50 text-green-800">Assinatura criada! Ela renova sozinha todo mês.</div>}
      <div className={`card space-y-4 ${block || late ? "border-amber-500/50" : ""}`}>
        <p className="font-semibold">{text}</p>
        {s.offer_id && boss && <p className="text-3xl font-extrabold">{brl((has ? bill!.value_cents : s.client_price_cents) ?? 0)}<span className="text-sm font-normal text-slate-500">/mês</span></p>}
        {has && (
          <div className="flex flex-wrap items-start gap-3">
            {bill!.payment_url && <a href={bill!.payment_url} target="_blank" rel="noreferrer" className="btn">{late || s.client_status === "pending" ? "Pagar agora" : "Ver próxima cobrança"}</a>}
            <ActionButton action={refreshSystem} busy="Conferindo..." fields={{ system_id: s.id }}>Já paguei, conferir</ActionButton>
            <ActionButton action={cancelSystem} fields={{ system_id: s.id }} confirm="Cancelar a assinatura? O período já pago continua valendo e depois o sistema é bloqueado.">Cancelar assinatura</ActionButton>
          </div>
        )}
        {wa && <PayForm systemId={s.id} cpf={profile?.cpf_cnpj ?? ""} />}
        {!s.offer_id && boss && <a href={rootUrl("/painel/assinatura")} className="btn">Ver meu plano</a>}
      </div>
      {!!(pays as PaymentRow[] | null)?.length && <div className="card space-y-3"><h2 className="font-bold">Suas cobranças</h2><PaymentList rows={pays as PaymentRow[]} today={today} /></div>}
      <div className="flex flex-wrap gap-4 text-sm">
        {!block && <a href={`${base}/admin`} className="brand-text hover:underline">← Voltar ao painel</a>}
        <form action={signOut}><input type="hidden" name="next" value={base || "/"} /><button className="text-slate-500 hover:underline">Sair</button></form>
      </div>
    </main>
  );
}
