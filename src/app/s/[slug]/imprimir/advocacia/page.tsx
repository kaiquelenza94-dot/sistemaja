import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ALL, CASES, MONEY, lawAccess, lawSettings, uuidOf } from "@/lib/advocacia-dados";
import { contractBody } from "@/lib/advocacia-textos";
import { BILL_COLS, billKind, cnj, longDate, type Bill, type Client, type Contract, type Piece } from "@/lib/advocacia";
import { moneyWords } from "@/lib/clinica";
import { docMask } from "@/lib/imobiliaria";
import { one } from "@/lib/estudio-admin";
import { br } from "@/lib/estudio";
import { brl, todayBR } from "@/lib/format";
import { payLabel } from "@/lib/whatsapp";
import PrintNow from "@/components/food/PrintNow";

export const metadata: Metadata = { title: "Imprimir", robots: { index: false, follow: false } };
/** Peça, contrato, recibo e prestação de contas em A4. Peça sem aprovação de advogado sai marcada como minuta. */
export default async function Imprimir({ params, searchParams }: PageProps<"/s/[slug]/imprimir/advocacia">) {
  const sp = await searchParams, c = await lawAccess((await params).slug, ALL), { s, supabase } = c, st = await lawSettings(supabase, s.id), place = [st.address, [st.city, st.uf].filter(Boolean).join("/")].filter(Boolean).join(", "), firm = st.legal_name || s.name;
  const sheet = (body: React.ReactNode, draft?: boolean) => <div className="min-h-screen bg-white text-black" style={{ background: "#fff", color: "#000" }}><style>{"@page{size:A4;margin:20mm}html,body{background:#fff!important}"}</style><PrintNow auto={sp.auto === "1"} />{draft && <div aria-hidden className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"><span className="-rotate-45 text-[110px] font-bold tracking-widest text-black/10">MINUTA</span></div>}<main className="mx-auto max-w-[170mm] px-4 pb-10 text-[13.5px] leading-relaxed print:px-0"><header className="border-b-2 border-black pb-3 text-center"><p className="text-xl font-bold">{firm}</p><p className="text-xs">{[st.oab_firm && `OAB ${st.oab_firm}`, st.legal_doc && `CPF/CNPJ ${docMask(st.legal_doc)}`, place, s.whatsapp].filter(Boolean).join(" · ")}</p></header>{body}</main></div>;
  const sign = (who: string | null | undefined, l: string) => <div className="mt-14 w-[45%] break-inside-avoid text-center"><p className="border-t border-black pt-1 font-bold">{who || " "}</p><p className="text-xs">{l}</p></div>, clientOf = async (id: string | null) => (id ? ((await supabase.from("law_clients").select("*").eq("id", id).maybeSingle()).data as Client | null) : null);
  const pid = uuidOf(one(sp.peca)), kid = uuidOf(one(sp.contrato)), bid = uuidOf(one(sp.recibo)), sid = uuidOf(one(sp.prestacao));
  if (pid) {
    if (!c.can(CASES)) notFound();
    const p = (await supabase.from("law_pieces").select("*").eq("id", pid).eq("system_id", s.id).maybeSingle()).data as Piece | null;
    if (!p) notFound();
    await supabase.rpc("law_open_piece", { p_piece: pid, p_action: "Abriu a peça para imprimir" });
    const ok = p.status === "aprovado";
    return sheet(<>{!ok && <p className="mt-4 border-2 border-black p-2 text-center font-bold">MINUTA. Falta a revisão e a aprovação de um advogado.</p>}<div className="mt-6 whitespace-pre-line text-justify">{p.body}</div></>, !ok);
  }
  if (kid) {
    const k = (await supabase.from("law_contracts").select("*").eq("id", kid).eq("system_id", s.id).maybeSingle()).data as Contract | null;
    if (!k) notFound();
    const x = await clientOf(k.client_id);
    return sheet(<>{k.status === "cancelado" && <p className="mt-4 border-2 border-black p-2 text-center text-lg font-bold">CONTRATO CANCELADO</p>}<div className="mt-6 whitespace-pre-line text-justify">{k.body ?? (await contractBody(supabase, s.id, k))}</div><div className="flex flex-wrap justify-between">{sign(x?.name, "Contratante")}{sign(firm, "Contratado")}{sign("", "Testemunha")}{sign("", "Testemunha")}</div></>);
  }
  if (!c.can(MONEY)) notFound();
  if (bid) {
    const b = (await supabase.from("law_bills").select(BILL_COLS).eq("id", bid).eq("system_id", s.id).maybeSingle()).data as unknown as Bill | null;
    if (!b?.paid_on || b.dir !== "in") notFound();
    const x = await clientOf(b.client_id), v = b.paid_cents ?? 0;
    return sheet(<><div className="mt-6 flex items-center justify-between"><h1 className="text-lg font-bold uppercase tracking-wide">Recibo</h1><p className="text-xl font-bold">{brl(v)}</p></div><p className="mt-6 text-[15px] leading-8">Recebemos de <b>{x?.name ?? "______________________"}</b>{x?.doc ? `, ${docMask(x.doc)}` : ""}, a quantia de <b>{brl(v)}</b> ({moneyWords(v)}), referente a {b.title}, em {br(b.paid_on)}. Forma de pagamento: {payLabel(b.method)}.</p><div className="flex justify-center">{sign(firm, `${st.city ? `${st.city}, ` : ""}${longDate()}`)}</div></>);
  }
  if (sid) {
    const l = ((await supabase.from("law_bills").select(BILL_COLS).eq("system_id", s.id).eq("settle_id", sid)).data ?? []) as unknown as Bill[], out = l.find((b) => b.kind === "repasse"), fee = l.filter((b) => b.kind === "exito"), x = await clientOf(out?.client_id ?? null);
    if (!out || !x) notFound();
    const paid = fee.reduce((t, b) => t + (b.paid_cents ?? 0), 0), k = (await supabase.from("law_cases").select("title, number, code").eq("id", out.case_id!).maybeSingle()).data;
    return sheet(<><h1 className="my-6 text-center text-lg font-bold uppercase tracking-wide">Prestação de contas</h1><p><b>Cliente:</b> {x.name}{x.doc ? `, ${docMask(x.doc)}` : ""}</p><p><b>Processo:</b> {k ? `${k.title}${k.number ? `, nº ${cnj(k.number)}` : ""}` : out.law_cases?.code ?? ""}</p><table className="mt-6 w-full"><tbody>{([["Valor recebido no processo", out.amount_cents + paid], ...fee.map((b) => [`${billKind(b.kind)} do escritório`, -(b.paid_cents ?? 0)])] as [string, number][]).map(([a, v]) => <tr key={a} className="border-b border-black/20"><td className="py-2">{a}</td><td className="py-2 text-right">{brl(v)}</td></tr>)}<tr><td className="py-3 text-base font-bold">{out.paid_on ? `Repassado em ${br(out.paid_on)}` : `A repassar até ${br(out.due_on)}`}</td><td className="py-3 text-right text-base font-bold">{brl(out.paid_cents ?? out.amount_cents)}</td></tr></tbody></table><p className="mt-4">Declaro que recebi as informações acima{out.paid_on ? " e o valor indicado" : ""}.</p><div className="flex flex-wrap justify-between">{sign(x.name, "Cliente")}{sign(firm, `Emitido em ${br(todayBR())}`)}</div></>);
  }
  notFound();
}
