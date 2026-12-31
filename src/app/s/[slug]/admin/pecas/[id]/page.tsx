import Link from "next/link";
import { notFound } from "next/navigation";
import { CASES, lawAccess, uuidOf } from "@/lib/advocacia-dados";
import { PIECE_COLS, PIECE_STATUS, REVIEW_NOTE, caseLine, gaps, templateKind, type Piece } from "@/lib/advocacia";
import { savePiece } from "@/lib/actions/advocacia";
import { br } from "@/lib/estudio";
import { dateTime, todayBR } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import { Act, Badge, Day, Text } from "@/components/advocacia/bits";

/** Editor da peça: rascunho, revisão e aprovação por advogado. Sem aprovação ela sai impressa como minuta. */
export default async function Peca({ params, searchParams }: PageProps<"/s/[slug]/admin/pecas/[id]">) {
  const { slug, id } = await params, c = await lawAccess(slug, CASES), { s, a, base, supabase } = c, back = `${a}/pecas/${id}`;
  if (!uuidOf(id)) notFound();
  const p = (await supabase.from("law_pieces").select(PIECE_COLS).eq("id", id).eq("system_id", s.id).maybeSingle()).data as unknown as Piece | null;
  if (!p) notFound();
  await supabase.rpc("law_open_piece", { p_piece: id });
  const miss = gaps(p.body), v = { system_id: s.id, id, back }, ok = p.status === "aprovado";
  return (
    <div className="space-y-5"><Flash sp={await searchParams} />
      <div className="card flex flex-wrap items-center gap-3"><div className="min-w-60 flex-1"><p className="text-sm text-slate-500">{templateKind(p.kind)}{p.law_cases && <> · <Link href={`${a}/processos/${p.case_id}?t=pecas`} className="brand-text">{caseLine(p.law_cases)}</Link></>}</p><h2 className="text-xl font-bold">{p.title}</h2><p className="text-xs text-slate-500">{ok ? `Aprovada por ${p.approved_name}, ${p.approved_at && dateTime(p.approved_at)}` : `Escrita por ${p.professionals?.name ?? "escritório"}, última mudança ${dateTime(p.updated_at)}`}{p.filed_on ? ` · protocolada em ${br(p.filed_on)}` : ""}</p></div>{p.ai && <span className="badge bg-violet-100 text-violet-700">Com apoio de IA</span>}<Badge t={PIECE_STATUS[p.status]} /><Link href={`${base}/imprimir/advocacia?peca=${id}`} target="_blank" className="btn-outline">{ok ? "Imprimir ou salvar PDF" : "Imprimir minuta"}</Link></div>
      {!ok && <p className="card border-amber-300 text-sm">{p.ai ? "Texto feito com apoio de IA. " : ""}{REVIEW_NOTE}</p>}{p.review_note && <p className="card text-sm"><b>Pedido de ajuste:</b> {p.review_note}</p>}
      {miss.length > 0 && <div className="card text-sm"><b>Falta completar ({miss.length})</b><p className="mt-2 flex flex-wrap gap-2">{miss.slice(0, 30).map((g) => <span key={g} className="badge bg-amber-100 text-amber-700">{g}</span>)}</p></div>}
      <form action={savePiece} className="card space-y-3"><Hidden v={v} /><Text name="title" label="Título" required max={160} value={p.title} /><Field label="Texto"><textarea name="body" required rows={26} defaultValue={p.body} className="input leading-relaxed" /></Field>{ok && <p className="text-xs text-slate-500">Se você mudar o texto, a peça volta para rascunho e precisa ser aprovada de novo.</p>}<div className="flex flex-wrap gap-2"><button name="step" value="salvar" className="btn">Salvar</button>{p.status === "rascunho" && <button name="step" value="revisao" className="btn-outline">Enviar para revisão</button>}{!ok && c.lawyer && <button name="step" value="aprovar" className="btn-outline">Revisei e aprovo</button>}</div>{!ok && !c.lawyer && <p className="text-xs text-slate-500">Só advogado com OAB no cadastro aprova.</p>}</form>
      <div className="flex flex-wrap items-end gap-3">{p.status === "revisao" && <form action={savePiece} className="card flex flex-1 flex-wrap items-end gap-2"><Hidden v={{ ...v, step: "devolver" }} /><Text name="review_note" label="Devolver com um pedido de ajuste" max={500} required className="min-w-60 flex-1" /><button className="btn-outline">Devolver</button></form>}{ok && !p.filed_on && <form action={savePiece} className="card flex flex-wrap items-end gap-2"><Hidden v={{ ...v, step: "protocolar" }} /><Day name="filed_on" label="Protocolada em" value={todayBR()} /><button className="btn">Anotar protocolo</button></form>}{!ok && <Act action={savePiece} v={{ ...v, step: "apagar" }} sure="Apagar essa peça?" className="btn-danger">Apagar peça</Act>}</div>
    </div>
  );
}
