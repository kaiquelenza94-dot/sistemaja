import Link from "next/link";
import { one } from "@/lib/estudio-admin";
import { loadNotices, NOTICE_KINDS, petAdmin, type SP } from "@/lib/petshop-dados";
import { dateTime } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import { Empty } from "./bits";
import SendButton from "./SendButton";

/** Avisos prontos: quem precisa de um recado hoje e por quê. */
export default async function Notices({ slug, sp }: { slug: string; sp: SP }) {
  const { s, a, supabase } = await petAdmin(slug), all = await loadNotices(supabase, s), t = one(sp.t), list = t ? all.filter((n) => n.kind === t) : all, n = (k: string) => all.filter((x) => x.kind === k).length;
  const tab = (k: string, l: string, c: number) => <Link key={k} href={k ? `${a}/retornos?t=${k}` : `${a}/retornos`} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${t === k ? "brand-bg text-white" : "border border-slate-200"}`}>{l} · {c}</Link>;
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500">O sistema separa sozinho quem precisa de um recado. Toque no botão verde, o WhatsApp abre com a mensagem pronta e é só enviar. Pets inativos ou falecidos nunca aparecem.</p>
      <div className="flex flex-wrap gap-2">{tab("", "Tudo", all.length)}{NOTICE_KINDS.map(([k, l]) => tab(k, l, n(k)))}</div>
      {!list.length ? <div className="card"><Empty>Ninguém para avisar agora. 🎉</Empty></div> : <div className="card divide-y divide-slate-100 p-0">{list.slice(0, 300).map((x) => <div key={x.key} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{x.petId ? <Link href={`${a}/pets/${x.petId}`} className="hover:underline">{x.pet}</Link> : x.pet} <span className="font-normal text-slate-500">de {x.tutor}</span></p><p className="text-sm text-slate-600">{x.title}</p><p className="text-xs text-slate-400">{x.detail}{x.told ? ` · avisado ${dateTime(x.told)}` : ""}</p></div><SendButton href={waLink(x.phone, x.message)} label="Avisar" kind={x.kind === "vacina" ? "vacina" : x.ref ? "pet" : ""} refId={x.ref} /></div>)}</div>}
    </div>
  );
}
