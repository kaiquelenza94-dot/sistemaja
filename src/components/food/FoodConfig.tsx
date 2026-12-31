import Link from "next/link";
import { foodAccess, type SP } from "@/lib/restaurante-dados";
import { WEEKDAYS, brl } from "@/lib/format";
import { saveHoursFood, savePage, saveRules } from "@/lib/actions/restaurante";
import Flash from "@/components/estudio/Flash";
import ProductPhoto from "./ProductPhoto";
import { Hidden } from "./bits";

const money = (c: number | null) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
/** Horários e regras da casa (parte de Configurações que só o restaurante tem). */
export default async function FoodConfig({ slug, sp }: { slug: string; sp: SP }) {
  const { s, base, cfg, root } = await foodAccess(slug, "admin");
  const f = { system_id: s.id, back: `${root}/configuracoes` };
  const box = (name: string, l: string, d: string, on: boolean) => <label className="flex items-start gap-2 text-sm"><input type="checkbox" name={name} defaultChecked={on} className="mt-1" /><span><b>{l}</b><span className="block text-xs text-slate-500">{d}</span></span></label>;
  return (
    <>
      <Flash sp={sp} />
      <form action={savePage} className="card space-y-3"><Hidden f={f} /><h2 className="font-bold">Sua página</h2><p className="text-sm text-slate-500">A capa e a apresentação aparecem no topo do cardápio. Nome, logo e cor ficam em Marca e contato.</p>
        <ProductPhoto key={cfg.cover_url} cover systemId={s.id} value={cfg.cover_url} />
        <div><label className="label" htmlFor="about">Apresentação da casa</label><textarea id="about" name="about" rows={3} maxLength={400} defaultValue={cfg.about ?? ""} placeholder="Ex.: Hambúrguer artesanal feito na brasa desde 2015." className="input" /></div>
        <div className="flex flex-wrap gap-2"><button className="btn">Salvar página</button><a href={base || "/"} target="_blank" className="btn-outline">Ver minha página</a></div></form>
      <form action={saveHoursFood} className="card space-y-3"><Hidden f={f} /><h2 className="font-bold">Horário de funcionamento</h2><p className="text-sm text-slate-500">Fora do horário o site mostra o cardápio, mas não recebe pedidos. Fecha depois da meia-noite? É só colocar, por exemplo, 18:00 às 01:00. O segundo horário é para quem fecha entre o almoço e o jantar.</p>
        {WEEKDAYS.map((d, i) => { const h = cfg.hours[i] ?? []; return <div key={d} className="flex flex-wrap items-center gap-2 text-sm"><label className="flex w-28 items-center gap-2"><input type="checkbox" name={`open_${i}`} defaultChecked={h.length > 0} /> {d}</label>{[1, 2].map((n) => <span key={n} className="flex items-center gap-1.5"><input type="time" name={`a${n}_${i}`} defaultValue={h[n - 1]?.[0] ?? (n === 1 ? "18:00" : "")} aria-label={`${d}: abre (${n})`} className="input w-28" />às<input type="time" name={`b${n}_${i}`} defaultValue={h[n - 1]?.[1] ?? (n === 1 ? "23:00" : "")} aria-label={`${d}: fecha (${n})`} className="input w-28" />{n === 1 && <span className="px-1 text-slate-400">e</span>}</span>)}</div>; })}<button className="btn">Salvar horários</button></form>
      <form action={saveRules} className="card grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Hidden f={f} /><h2 className="font-bold sm:col-span-2 lg:col-span-3">Pedidos e atendimento</h2>
        {box("accept_delivery", "Entrega", "O cliente escolhe o bairro e paga a taxa.", cfg.accept_delivery)}{box("accept_pickup", "Retirada no balcão", "Pede pelo site e busca.", cfg.accept_pickup)}{box("accept_table", "Pedido por QR code na mesa", "Cai direto na comanda da mesa.", cfg.accept_table)}
        {box("auto_accept", "Aceitar pedidos sozinho", "Vai para a cozinha sem você confirmar.", cfg.auto_accept)}{box("block_no_stock", "Esconder o que acabou no estoque", "Usa a ficha técnica para marcar esgotado.", cfg.block_no_stock)}
        <div><label className="label" htmlFor="hr">Preço quando divide em mais de um sabor</label><select id="hr" name="half_rule" defaultValue={cfg.half_rule} className="input"><option value="maior">Vale o sabor mais caro</option><option value="media">Média dos sabores</option></select></div>
        <div><label className="label" htmlFor="mo">Pedido mínimo da entrega (R$)</label><input id="mo" name="min_order" inputMode="decimal" defaultValue={money(cfg.min_order_cents)} placeholder="sem mínimo" className="input" /></div><div><label className="label" htmlFor="fo">Entrega grátis a partir de (R$)</label><input id="fo" name="free_over" inputMode="decimal" defaultValue={money(cfg.free_over_cents)} placeholder="nunca" className="input" /></div><div><label className="label" htmlFor="pm">Tempo de preparo (min)</label><input id="pm" name="prep_min" type="number" min={0} max={240} defaultValue={cfg.prep_min} className="input" /></div><div><label className="label" htmlFor="sv">Taxa de serviço nas mesas (%)</label><input id="sv" name="service_pct" inputMode="decimal" defaultValue={String(cfg.service_pct).replace(".", ",")} className="input" /></div>
        <button className="btn sm:col-span-2 lg:col-span-3">Salvar regras</button></form>
      <div className="card flex flex-wrap items-center justify-between gap-3"><p className="text-sm"><b>Fidelidade:</b> {cfg.loyalty_on ? `${cfg.loyalty_every} selos valem ${brl(cfg.loyalty_reward_cents)}` : "desligada"}. <b>Pix:</b> {cfg.pix_key ? "ligado" : "falta cadastrar a chave"}.</p><div className="flex gap-2"><Link href={`${root}/cupons`} className="btn-outline">Cupons e fidelidade</Link><Link href={`${root}/integracoes`} className="btn-outline">Pagamentos e impressora</Link></div></div>
    </>
  );
}
