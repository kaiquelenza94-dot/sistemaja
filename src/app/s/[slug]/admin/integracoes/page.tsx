import { foodAccess } from "@/lib/restaurante-dados";
import { dateTime } from "@/lib/format";
import { rootUrl } from "@/lib/tenant";
import { SOURCE } from "@/lib/restaurante";
import { saveMarketplace, savePix, savePrint } from "@/lib/actions/restaurante";
import PaymentsForm from "../configuracoes/PaymentsForm";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";
import { Hidden } from "@/components/food/bits";

const APPS: [string, string][] = [
  ["ifood", "Peça no Portal do Parceiro do iFood a ligação com um sistema de PDV ou integrador."], ["99food", "O 99Food trabalha com o padrão Open Delivery, o mesmo desta porta de entrada."],
  ["keeta", "A Keeta trabalha com o padrão Open Delivery, o mesmo desta porta de entrada."], ["rappi", "Fale com o seu gerente de conta na Rappi para ligar um integrador."], ["outro", "Qualquer app ou integrador que envie pedidos no formato Open Delivery."],
];

/** Pix, pagamento online, impressora e marketplaces. */
export default async function Integracoes({ params, searchParams }: PageProps<"/s/[slug]/admin/integracoes">) {
  const sp = await searchParams;
  const { s, base, supabase, cfg, root } = await foodAccess((await params).slug, "admin");
  const f = { system_id: s.id, back: `${root}/integracoes` }, url = rootUrl("/api/pedidos-externos");
  const { data } = await supabase.from("food_marketplaces").select("provider, enabled, merchant_id, fee_pct, api_key, last_order_at").eq("system_id", s.id);
  const by = new Map((data ?? []).map((m) => [m.provider as string, m]));
  return (
    <div className="space-y-6">
      <Flash sp={sp} />
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={savePix} className="card space-y-3"><Hidden f={f} /><div className="flex items-center justify-between"><h2 className="font-bold">Pix com QR code</h2><span className={`badge ${cfg.pix_key ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{cfg.pix_key ? "Ligado" : "Desligado"}</span></div><p className="text-sm text-slate-500">O cliente vê o QR code e o copia e cola com o valor exato do pedido. O dinheiro cai direto na sua conta, sem taxa. Você confere no banco e marca como pago.</p>
          <div><label className="label" htmlFor="k">Sua chave Pix</label><input id="k" name="pix_key" maxLength={77} defaultValue={cfg.pix_key ?? ""} placeholder="CNPJ, CPF, celular, e-mail ou aleatória" className="input" /></div><div className="grid grid-cols-2 gap-2"><div><label className="label" htmlFor="kn">Nome da conta</label><input id="kn" name="pix_name" maxLength={25} defaultValue={cfg.pix_name ?? s.name.slice(0, 25)} className="input" /></div><div><label className="label" htmlFor="kc">Cidade</label><input id="kc" name="pix_city" maxLength={15} defaultValue={cfg.pix_city ?? ""} className="input" /></div></div><button className="btn">Salvar Pix</button></form>
        <div className="card space-y-3"><div className="flex items-center justify-between"><h2 className="font-bold">Pagamento no site (cartão e Pix com baixa automática)</h2><span className={`badge ${s.payments_enabled ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>{s.payments_enabled ? "Ligado" : "Desligado"}</span></div>
          {s.payments_enabled ? <p className="text-sm text-slate-500">O cliente paga pelo link seguro do Asaas e o pedido é marcado como pago sozinho. O valor cai na sua conta Asaas.</p> : <><p className="text-sm text-slate-500">Criamos uma conta Asaas no seu nome para receber por cartão e Pix. O Asaas pede a confirmação dos documentos por e-mail.</p><PaymentsForm systemId={s.id} /></>}</div>
      </div>
      <form action={savePrint} className="card grid gap-3 sm:grid-cols-3 sm:items-end"><Hidden f={f} /><h2 className="font-bold sm:col-span-3">Impressora de pedidos</h2><p className="text-sm text-slate-500 sm:col-span-3">Funciona com qualquer impressora térmica instalada no computador ou celular. Ligue a impressão automática, abra a tela Pedidos no aparelho da impressora e toque em “Imprimir neste aparelho”. O navegador pergunta antes de imprimir; no Chrome do computador dá para tirar essa pergunta abrindo com a opção --kiosk-printing.</p>
        <div><label className="label" htmlFor="pw">Largura do papel</label><select id="pw" name="print_width" defaultValue={cfg.print_width} className="input"><option value={80}>80 mm</option><option value={58}>58 mm</option></select></div><label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" name="auto_print" defaultChecked={cfg.auto_print} /> Imprimir sozinho quando aceitar o pedido</label><div className="flex gap-2"><button className="btn flex-1">Salvar</button><a href={`${base}/imprimir?teste=1`} target="_blank" className="btn-outline">Testar</a></div></form>
      <div className="card space-y-4"><h2 className="font-bold">iFood, 99Food, Keeta e Rappi</h2><p className="text-sm text-slate-500">Os pedidos dos apps entram no mesmo quadro, vão para a cozinha e baixam o estoque. A porta de entrada já está pronta: para ligar, o app precisa autorizar o restaurante ou um integrador, que envia os pedidos para o endereço abaixo com a chave de cada app. Use o mesmo código do produto aqui e no app para o estoque bater. A taxa serve para mostrar em Vendas por canal quanto sobra de cada aplicativo.</p><p className="brand-soft rounded-xl p-3 text-sm">Enquanto a ligação não sai, você já consegue controlar: no PDV escolha o aplicativo em “De onde veio a venda”, ou lance o total do dia em Vendas por canal.</p>
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm"><span className="min-w-0 flex-1 truncate">{url}</span><CopyButton text={url} label="Copiar endereço" /></div>
        {APPS.map(([k, d]) => { const m = by.get(k); return <form key={k} action={saveMarketplace} className="space-y-2 border-t border-slate-100 pt-4"><Hidden f={{ ...f, provider: k }} /><div className="flex flex-wrap items-center gap-3"><b className="flex-1">{SOURCE[k]}</b>{m?.last_order_at && <span className="text-xs text-slate-500">último pedido {dateTime(m.last_order_at)}</span>}<label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={m?.enabled} /> Receber pedidos</label></div><p className="text-xs text-slate-500">{d}</p><div className="flex flex-wrap gap-2"><input name="merchant_id" maxLength={80} defaultValue={m?.merchant_id ?? ""} placeholder="Código da loja no app" aria-label={`Código da loja no ${SOURCE[k]}`} className="input min-w-40 flex-1" /><input name="fee_pct" inputMode="decimal" defaultValue={Number(m?.fee_pct) ? String(m?.fee_pct).replace(".", ",") : ""} placeholder="Taxa do app %" aria-label={`Taxa do ${SOURCE[k]} em %`} className="input w-36" /><button className="btn-outline">Salvar</button>{m?.enabled && <CopyButton text={m.api_key} label="Copiar chave" className="btn-outline" />}</div></form>; })}</div>
    </div>
  );
}
