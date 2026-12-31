import QRCode from "qrcode";
import { currentStudent } from "@/lib/aluno";
import { CHECKIN_SOURCE } from "@/lib/estudio";
import { dateTime, todayBR } from "@/lib/format";
import { svgDataUrl } from "@/lib/logo";
import Logo from "@/components/Logo";
import NoStudent from "@/components/estudio/NoStudent";

export default async function Carteirinha({ params }: PageProps<"/s/[slug]/carteirinha">) {
  const { s, supabase, me } = await currentStudent((await params).slug, "/carteirinha");
  if (!me) return <NoStudent />;
  const [{ data: access }, { data: checks }] = await Promise.all([
    supabase.rpc("student_access", { p_student: me.id }),
    supabase.from("checkins").select("id, at, source").eq("student_id", me.id).eq("allowed", true).order("at", { ascending: false }).limit(60),
  ]);
  const ok = (access as { ok: boolean; reason: string | null }[] | null)?.[0];
  const month = (checks ?? []).filter((c) => c.at >= `${todayBR().slice(0, 7)}-01`).length;
  const qr = svgDataUrl(await QRCode.toString(`SJ:${me.checkin_code}`, { type: "svg", margin: 1, color: { dark: "#0b1020", light: "#ffffff" } }));
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="card space-y-4 text-center">
        <div className="flex items-center justify-center gap-3"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={40} /><b>{s.name}</b></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="Seu QR code de entrada" className="mx-auto w-60 rounded-2xl bg-white p-3" />
        <div><p className="text-xl font-bold">{me.name}</p><p className="font-mono text-sm tracking-widest text-slate-500">{me.checkin_code}</p></div>
        <span className={`badge ${ok?.ok ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{ok?.ok ? "Acesso liberado" : ok?.reason ?? "Sem acesso"}</span>
        <p className="text-sm text-slate-500">Mostre este QR code na entrada ou aponte a câmera para o QR code da parede.</p>
      </div>
      <div className="card"><h3 className="font-bold">Suas presenças: {month} neste mês</h3>
        {!checks?.length && <p className="mt-2 text-sm text-slate-500">Seu primeiro check-in aparece aqui.</p>}
        {checks?.slice(0, 10).map((c) => <p key={c.id} className="flex justify-between border-t border-slate-100 py-2.5 text-sm"><span>{dateTime(c.at)}</span><span className="text-slate-400">{CHECKIN_SOURCE[c.source]}</span></p>)}</div>
    </div>
  );
}
