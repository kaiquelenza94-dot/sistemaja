import { Logo } from "@/components/Marca";
import { zap, type MarcaPublica } from "@/lib/marca";

/** A plataforma de quem revende está bloqueada. O cliente não precisa saber o motivo. */
export function ForaDoAr({ m }: { m: MarcaPublica }) {
  return <main className="conta-tela"><div className="card"><div className="row"><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></div><h1>Fora do ar no momento</h1>
    <p>A {m.name} está pausada. Suas conversas continuam guardadas e voltam quando ela for reativada.</p>{m.whatsapp && <a className="btn" href={zap(m.whatsapp, `Olá! A ${m.name} está fora do ar para mim.`)} target="_blank" rel="noreferrer">Falar no WhatsApp</a>}</div></main>;
}
