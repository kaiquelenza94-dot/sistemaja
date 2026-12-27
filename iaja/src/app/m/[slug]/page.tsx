import Link from "next/link";
import { Amostra, Catalogo, Tom } from "@/components/Desenhos";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { buscarMarca } from "@/lib/buscarMarca";
import { iasDoCliente } from "@/lib/iasDoCliente";
import { brl, zap } from "@/lib/marca";

/** Página de vendas de quem revende. Nasce pronta junto com a marca. Nada aqui cita a StartIA. */
export default async function Loja({ params }: PageProps<"/m/[slug]">) {
  const m = await buscarMarca((await params).slug);
  if (!m.open) return <ForaDoAr m={m} />;
  const ias = await iasDoCliente(m.off, m.ai_mode), parte = m.ai_mode === "client", livres = ias.filter((i) => i.ilimitada), base = `/m/${m.slug}`, quem = <div className="row"><Logo nome={m.name} logo={m.logo} /><b style={{ fontSize: 19, color: "#fff" }}>{m.name}</b></div>;
  const assinar = <Link className="btn" href={`${base}/entrar?modo=criar`}>Assinar por {brl(m.price_cents)} por mês</Link>;
  const falar = m.whatsapp && <a className="btn sec" href={zap(m.whatsapp, `Olá! Quero saber mais sobre a ${m.name}.`)} target="_blank" rel="noreferrer">Tirar dúvidas no WhatsApp</a>;
  const duvidas = [
    ["Preciso instalar alguma coisa?", "Não. Funciona no navegador do celular e do computador."],
    ...(livres.length ? [["O uso ilimitado tem alguma regra?", "O uso é pessoal, com limite de mensagens por minuto, hora, dia e mês para barrar robôs."]] : []),
    parte ? ["O uso das IAs está na mensalidade?", "Não. A mensalidade dá acesso à plataforma, e o uso é pago à parte: você coloca saldo e cada pedido desconta só o que gastou."] : ["E se os créditos acabarem?", livres.length ? "Você continua usando as IAs ilimitadas até os créditos renovarem." : "Eles renovam a cada 30 dias."],
    ["Nunca usei IA. Vou conseguir?", "Sim. Tem tutoriais com o passo a passo de tudo, da primeira pergunta à criação de vídeos."],
  ];
  return (
    <>
      <div className="hero"><div className="wrap">
        <div className="top">{quem}<Link className="btn sec" href={`${base}/entrar`}>Entrar</Link></div>
        <div className="in"><div><h1>{m.tagline || m.name}</h1>
          <p className="big">{ias.length > 1 ? `${ias.length} IAs em uma assinatura só. ` : ""}{livres.length ? "Use as do dia a dia sem gastar créditos e chame as mais potentes quando precisar." : "Texto, imagem, vídeo e voz no mesmo lugar."}{parte && " O uso das IAs é pago à parte, só pelo que você usar."}</p>
          <div className="row">{assinar}{falar}</div></div><Amostra nome={m.name} logo={m.logo} /></div>
      </div></div>
      <div className="wrap"><section className="sec"><h2>O que vem na assinatura</h2><div className="grid vem" style={{ "--w": "280px", marginTop: 24 } as React.CSSProperties}>
        {livres.length > 0 && <div className="card" style={{ "--c": "#34d399" } as React.CSSProperties}><Tom n="raio" c="#34d399" /><h3>IAs ilimitadas</h3><p style={{ margin: "12px 0" }}>Para conversar, escrever, resumir e traduzir.</p><div className="chips">{livres.map((i) => <span key={i.id}>{i.nome}</span>)}</div></div>}
        <div className="card" style={{ "--c": "#fbbf24" } as React.CSSProperties}><Tom n="camadas" c="#fbbf24" /><h3>{parte ? "Pague só pelo que usar" : "2.000 créditos por mês"}</h3><p style={{ marginTop: 12 }}>{parte ? "Coloque saldo a partir de R$ 20 e use em qualquer IA. O saldo não vence enquanto a assinatura estiver ativa." : "Para as IAs mais potentes, imagens, vídeos e voz. Renovam todo mês e não acumulam."}</p></div>
        <div className="card" style={{ "--c": "#38bdf8" } as React.CSSProperties}><Tom n="troca" c="#38bdf8" /><h3>Tudo na mesma conversa</h3><p style={{ marginTop: 12 }}>Troque de IA sem perder o que já foi dito e guarde o histórico.</p></div></div></section>
        <section><h2 style={{ marginBottom: 24 }}>Todas as IAs</h2><Catalogo ias={ias} fim={<div className="nc fim"><h3>Uma assinatura, todas elas</h3><p>{brl(m.price_cents)} por mês{parte ? ", mais o uso das IAs" : ""}.</p><Link className="btn" href={`${base}/entrar?modo=criar`}>Assinar agora</Link></div>} /></section>
        <section className="sec"><h2>Dúvidas</h2><div className="card duv">{duvidas.map(([a, b]) => <details key={a}><summary>{a}</summary><p>{b}</p></details>)}</div></section></div>
      <footer><div className="wrap row sp">{quem}<Link href={`${base}/tutoriais`}>Tutoriais</Link></div></footer>
    </>
  );
}
