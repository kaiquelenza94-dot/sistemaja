import Link from "next/link";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { Tutoriais } from "@/components/Tutoriais";
import { buscarMarca } from "@/lib/buscarMarca";
import { zap } from "@/lib/marca";
import { tutoriaisDoCliente } from "@/lib/tutoriais";

export default async function TutoriaisDaMarca({ params }: PageProps<"/m/[slug]/tutoriais">) {
  const m = await buscarMarca((await params).slug);
  if (!m.open) return <ForaDoAr m={m} />;
  return <main className="wrap" style={{ paddingBlock: "0 60px", minHeight: "100dvh" }}><div className="top"><div className="row"><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></div><Link className="btn" href={`/m/${m.slug}/chat`}>Abrir o chat</Link></div>
    <div style={{ display: "grid", gap: 20, maxWidth: 820, margin: "24px auto 0" }}><h1>Tutoriais</h1><Tutoriais lista={tutoriaisDoCliente(m.ai_mode)} />{m.whatsapp && <a className="btn sec" style={{ justifySelf: "start" }} href={zap(m.whatsapp, `Olá! Preciso de ajuda para usar a ${m.name}.`)} target="_blank" rel="noreferrer">Pedir ajuda no WhatsApp</a>}</div></main>;
}
