import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { realtyAccess, realtySettings } from "@/lib/imobiliaria-dados";
import { contractText, docMask, fullAddress, payoutOf, rentTotal, type Contract, type Person, type Property, type Rent } from "@/lib/imobiliaria";
import { moneyWords } from "@/lib/clinica";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { payLabel } from "@/lib/whatsapp";
import PrintNow from "@/components/food/PrintNow";

export const metadata: Metadata = { title: "Imprimir", robots: { index: false, follow: false } };
/** Contrato, recibo de aluguel e demonstrativo de repasse em A4. */
export default async function Imprimir({ params, searchParams }: PageProps<"/s/[slug]/imprimir/imobiliaria">) {
  const sp = await searchParams, { s, supabase } = await realtyAccess((await params).slug, ["gerente", "corretor", "financeiro"]), rid = one(sp.aluguel) || one(sp.repasse), is = (v: string) => /^[0-9a-f-]{36}$/.test(v);
  let rent: Rent | null = null, cid = one(sp.contrato);
  if (rid) { if (!is(rid)) notFound(); rent = (await supabase.from("realty_rents").select("*").eq("system_id", s.id).eq("id", rid).maybeSingle()).data as Rent | null; cid = rent?.contract_id ?? ""; }
  if (!is(cid)) notFound();
  const x = (await supabase.from("realty_contracts").select("*").eq("system_id", s.id).eq("id", cid).maybeSingle()).data as Contract | null;
  if (!x) notFound();
  const [{ data: pr }, { data: ps }, st] = await Promise.all([supabase.from("realty_properties").select("*").eq("id", x.property_id).single(), supabase.from("realty_people").select("*").in("id", [x.client_id, x.owner_id].filter(Boolean) as string[]), realtySettings(supabase, s.id)]);
  const p = pr as Property, owner = ((ps ?? []) as Person[]).find((y) => y.id === x.owner_id) ?? null, client = ((ps ?? []) as Person[]).find((y) => y.id === x.client_id) ?? null;
  const sheet = (body: React.ReactNode) => <div className="min-h-screen bg-white text-black" style={{ background: "#fff", color: "#000" }}><style>{"@page{size:A4;margin:18mm}html,body{background:#fff!important}"}</style><PrintNow auto={sp.auto === "1"} /><main className="mx-auto max-w-[174mm] px-4 pb-10 text-[13px] leading-relaxed print:px-0"><header className="flex items-end justify-between border-b-2 border-black pb-3"><p className="text-xl font-bold">{st.legal_name || s.name}</p><p className="text-right">{[st.legal_doc && `CPF/CNPJ ${st.legal_doc}`, st.creci && (/creci/i.test(st.creci) ? st.creci : `CRECI ${st.creci}`), s.whatsapp].filter(Boolean).join(" · ")}</p></header>{body}</main></div>;
  const sign = (who: string | null | undefined, l: string) => <div className="mt-14 w-[45%] break-inside-avoid text-center"><p className="border-t border-black pt-1 font-bold">{who || " "}</p><p className="text-xs">{l}</p></div>;
  if (!rent) return sheet(<>{x.status === "cancelado" && <p className="mt-4 border-2 border-black p-2 text-center text-lg font-bold">CONTRATO CANCELADO</p>}<h1 className="my-6 text-center text-lg font-bold uppercase tracking-wide">{x.kind === "venda" ? "Compromisso de compra e venda" : "Contrato de locação"} nº {x.number}</h1><div className="whitespace-pre-line text-justify text-[13.5px]">{x.body ?? contractText(x, owner, client, p, st, s.name)}</div><p className="mt-10">{p.city ?? ""}, {x.signed_on ? br(x.signed_on) : "____/____/________"}</p><div className="flex flex-wrap justify-between">{sign(owner?.name, x.kind === "venda" ? "Vendedor" : "Locador")}{sign(client?.name, x.kind === "venda" ? "Comprador" : "Locatário")}{sign(st.legal_name || s.name, x.kind === "venda" ? "Intermediadora" : "Administradora")}{sign("", "Testemunha")}</div></>);
  if (one(sp.repasse)) return sheet(<><h1 className="my-6 text-center text-lg font-bold uppercase tracking-wide">Demonstrativo de repasse</h1><p><b>Proprietário:</b> {owner?.name}{owner?.doc ? `, ${docMask(owner.doc)}` : ""}</p><p><b>Imóvel:</b> {p.code}, {fullAddress(p)}</p><p><b>Locatário:</b> {client?.name}</p><p><b>Aluguel com vencimento em:</b> {br(rent.due_on)}{rent.paid_on ? `, recebido em ${br(rent.paid_on)}` : ", ainda não recebido"}</p>
    <table className="mt-6 w-full"><tbody>{([["Aluguel", rent.rent_cents], ...(rent.extras_cents ? [[x.extras_label || "Encargos", rent.extras_cents]] : []), ...((rent.paid_cents ?? 0) !== rentTotal(rent) && rent.paid_cents ? [["Multa, juros ou diferença", rent.paid_cents - rentTotal(rent)]] : []), ["Taxa da imobiliária", -rent.fee_cents]] as [string, number][]).map(([l, v]) => <tr key={l} className="border-b border-black/20"><td className="py-2">{l}</td><td className="py-2 text-right">{brl(v)}</td></tr>)}<tr><td className="py-3 text-base font-bold">{rent.payout_on ? `Repassado em ${br(rent.payout_on)}` : "A repassar"}</td><td className="py-3 text-right text-base font-bold">{brl(rent.payout_cents ?? payoutOf(rent))}</td></tr></tbody></table>{rent.payout_on && rent.payout_cents !== payoutOf(rent) && <p>O valor repassado inclui um ajuste de {brl((rent.payout_cents ?? 0) - payoutOf(rent))}.</p>}</>);
  if (!rent.paid_on) notFound();
  return sheet(<><div className="mt-6 flex items-center justify-between"><h1 className="text-lg font-bold uppercase tracking-wide">Recibo de aluguel</h1><p className="text-xl font-bold">{brl(rent.paid_cents ?? 0)}</p></div><p className="mt-6 text-[15px] leading-8">Recebemos de <b>{client?.name}</b>{client?.doc ? `, ${docMask(client.doc)}` : ""}, a quantia de <b>{brl(rent.paid_cents ?? 0)}</b> ({moneyWords(rent.paid_cents ?? 0)}), referente ao aluguel com vencimento em <b>{br(rent.due_on)}</b>, parcela {rent.seq} de {x.months}, do imóvel situado em {fullAddress(p)}, contrato nº {x.number}. Forma de pagamento: {payLabel(rent.method)}.</p><div className="flex justify-center">{sign(st.legal_name || s.name, `Emitido em ${br(todayBR())}`)}</div></>);
}
