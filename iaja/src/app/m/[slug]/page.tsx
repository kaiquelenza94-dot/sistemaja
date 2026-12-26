import Link from "next/link";
import { ListaIas } from "@/components/ListaIas";
import { Logo } from "@/components/Marca";
import { buscarMarca } from "@/lib/buscarMarca";
import { iasPublicas } from "@/lib/ia/catalogo";
import { brl } from "@/lib/marca";

export default async function Loja({ params }: PageProps<"/m/[slug]">) {
  const m = await buscarMarca((await params).slug);
  const ias = iasPublicas(m.off), livres = ias.filter((i) => i.ilimitada), base = `/m/${m.slug}`;
  return (
    <>
      <div className="hero"><div className="wrap">
        <div className="top"><div className="row"><Logo nome={m.name} logo={m.logo} /><b style={{ fontSize: 19, color: "#fff" }}>{m.name}</b></div><Link className="btn sec" href={`${base}/entrar`}>Entrar</Link></div>
        <div style={{ padding: "36px 0 64px" }}><h1>{m.tagline || m.name}</h1>
          <p className="big">{ias.length} IAs em uma assinatura só. Use as do dia a dia sem gastar créditos e chame as mais potentes quando precisar.</p>
          {m.open ? <Link className="btn" href={`${base}/entrar?modo=criar`}>Assinar por {brl(m.price_cents)} por mês</Link> : <p className="tag warn">As assinaturas abrem em breve</p>}
        </div>
      </div></div>
      <div className="wrap"><section className="sec"><h2>O que vem na assinatura</h2><div className="grid" style={{ "--w": "280px", marginTop: 24 } as React.CSSProperties}>
        {livres.length > 0 && <div className="card"><span className="tag ok">Ilimitadas</span><p style={{ margin: "12px 0" }}>Para conversar, escrever, resumir e traduzir. Uso pessoal, com limite por minuto, hora, dia e mês para barrar robôs.</p><div className="chips">{livres.map((i) => <span key={i.id}>{i.nome}</span>)}</div></div>}
        <div className="card"><span className="tag">2.000 créditos por mês</span><p style={{ marginTop: 12 }}>Para as IAs mais potentes, imagens, vídeos e voz. Os créditos renovam todo mês e não acumulam.</p></div>
        <div className="card"><span className="tag">Tudo na mesma conversa</span><p style={{ marginTop: 12 }}>Troque de IA sem perder o que já foi dito e guarde o histórico.</p></div></div></section>
        <section style={{ paddingBottom: 60 }}><h2 style={{ marginBottom: 24 }}>Todas as IAs</h2><ListaIas ias={ias} /></section></div>
    </>
  );
}
