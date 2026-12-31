import QRCode from "qrcode";
import Link from "next/link";
import { studioAdmin } from "@/lib/estudio-admin";
import { loadSettings } from "@/lib/estudio-dados";
import { newWallQr, setGate } from "@/lib/actions/estudio";
import { rootUrl, systemUrl } from "@/lib/tenant";
import { svgDataUrl } from "@/lib/logo";
import ConfirmButton from "@/components/ConfirmButton";
import CopyButton from "@/components/CopyButton";
import Flash from "@/components/estudio/Flash";

export default async function Acesso({ params, searchParams }: PageProps<"/s/[slug]/admin/acesso">) {
  const { s, supabase, a } = await studioAdmin((await params).slug);
  const cfg = await loadSettings(supabase, s.id);
  const qr = svgDataUrl(await QRCode.toString(`${systemUrl(s.slug)}/checkin?k=${cfg.checkin_token}`, { type: "svg", margin: 1, color: { dark: "#0b1020", light: "#ffffff" } }));
  const hid = <><input type="hidden" name="system_id" value={s.id} /><input type="hidden" name="back" value={`${a}/acesso`} /></>;
  return (
    <div className="space-y-5">
      <Flash sp={await searchParams} />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className="card space-y-3 text-center"><h2 className="font-bold">QR code da parede</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code de check-in do estúdio" className="mx-auto w-52 rounded-xl bg-white p-2" />
          <a href={qr} download={`checkin-${s.slug}.svg`} className="btn w-full">Baixar para imprimir</a>
          <form action={newWallQr}>{hid}<ConfirmButton message="Criar um QR code novo? O que está impresso para de funcionar.">Trocar o QR code</ConfirmButton></form></div>
        <div className="card space-y-3"><h2 className="font-bold">Três jeitos de fazer check-in</h2>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-500"><li><b className="text-slate-900">O aluno lê o QR da parede</b> com a câmera do celular e a presença entra sozinha.</li><li><b className="text-slate-900">A recepção lê o QR do aluno</b>, que fica no app dele, em <Link href={`${a}/checkin`} className="underline">Check-in</Link>.</li><li><b className="text-slate-900">Pelo nome</b>, para quem esqueceu o celular.</li></ol>
          <p className="text-sm text-slate-500">Quem está com matrícula vencida ou mensalidade atrasada além da tolerância aparece como não liberado. Mude a regra em <Link href={`${a}/mensalidades`} className="underline">Mensalidades</Link>.</p>
          <p className="text-xs text-slate-400">Dica: se alguém fizer check-in de casa com foto do QR, troque o QR code de tempos em tempos.</p></div>
      </div>
      <div className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Catraca <span className="badge ml-1 bg-amber-100 text-amber-700">Preparado</span></h2>
          <form action={setGate}>{hid}<input type="hidden" name="on" value={cfg.gate_enabled ? "0" : "1"} /><button className="btn-outline py-1.5">{cfg.gate_enabled ? "Desligar" : "Gerar chave de acesso"}</button></form></div>
        <p className="text-sm text-slate-500">O sistema já responde se o aluno pode entrar. Falta o instalador da catraca (Control iD, Henry, Topdata e outras) configurar o equipamento para consultar o endereço abaixo.</p>
        {cfg.gate_enabled && <dl className="space-y-2 text-sm">{([["Endereço (POST)", rootUrl("/api/acesso")], ["Cabeçalho x-chave", cfg.gate_key], ["Corpo", '{"codigo":"CODIGO_DO_ALUNO"}']] as const).map(([l, v]) => <div key={l} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3"><dt className="text-slate-500">{l}</dt><dd className="min-w-0 flex-1 truncate font-mono text-xs">{v}</dd><CopyButton text={v.startsWith("/") ? rootUrl(v) : v} /></div>)}</dl>}</div>
    </div>
  );
}
