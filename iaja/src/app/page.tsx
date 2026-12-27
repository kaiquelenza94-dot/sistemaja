import Link from "next/link";
import { connection } from "next/server";
import { Amostra, Catalogo, Fam, FAMILIAS, Tom, type NomeIcone } from "@/components/Desenhos";
import { MarcaStartia } from "@/components/Marca";
import { iasPublicas } from "@/lib/ia/catalogo";
import { brl } from "@/lib/marca";
import { createClient } from "@/lib/supabase/server";

const PASSOS: [NomeIcone, string, string, string][] = [
  ["pincel", "#34d399", "Dê o seu nome", "Escolha o nome, a cor e a logo. A plataforma já nasce pronta."],
  ["copia", "#60a5fa", "Divulgue o seu link", "Sua página de vendas sai junto, com o seu preço e a sua marca."],
  ["din", "#fbbf24", "Receba todo mês", "Seu cliente paga pelo seu link e entra sozinho. A sua parte cai direto na sua conta."],
];
const DUVIDAS = [
  ["O que está na mensalidade?", "A sua plataforma com nome, cor e logo, a página de vendas, a área para cuidar dos clientes e os tutoriais."],
  ["Meu cliente fica sabendo da StartIA?", "A página de vendas e o chat mostram só a sua marca."],
  ["Quem paga o uso das IAs?", "Você escolhe. Com a IA incluída, o uso dos seus clientes desconta do saldo que você coloca, e o painel mostra o gasto de cada um. Com a IA à parte, cada cliente coloca o próprio saldo."],
  ["Como recebo dos meus clientes?", "Eles pagam pela sua página, por Pix, cartão ou boleto. A sua parte vai direto para a sua conta de recebimento, que você cria aqui dentro. Quem não paga perde o acesso, e volta sozinho quando pagar."],
  ["O que acontece se eu parar de pagar?", "A sua plataforma e o acesso dos seus clientes ficam pausados. Nada é apagado: quando a mensalidade é paga, tudo volta."],
];

export default async function Inicio() {
  await connection(); // a lista depende das chaves ligadas no servidor
  const ias = iasPublicas(), db = await createClient(), [{ data: preco }, { data: taxa }] = await Promise.all([db.rpc("platform_price"), db.rpc("client_fee")]);
  const duvidas = [...DUVIDAS.slice(0, 1), ...(taxa == null ? [] : [["A StartIA fica com parte das vendas?", `Sim, ${taxa}% de cada mensalidade que o seu cliente paga. Já inclui a taxa do pagamento e cobre a cobrança, o bloqueio e a liberação automáticos.`]]), ...DUVIDAS.slice(1)];
  const criar = <Link className="btn" href="/entrar?modo=criar">Criar minha plataforma</Link>;
  return (
    <>
      <div className="hero"><div className="wrap">
        <div className="top"><MarcaStartia /><Link className="btn sec" href="/entrar">Entrar</Link></div>
        <div className="in"><div><h1>Venda inteligência artificial com a sua marca</h1>
          <p className="big">Coloque seu nome, sua cor e sua logo. Seu cliente assina com você e usa GPT, Claude, Gemini, imagens, vídeos e voz no mesmo lugar.</p>
          {criar}{preco && <p style={{ marginTop: 12 }}><small>{brl(preco)} por mês. O uso das IAs é à parte.</small></p>}</div><Amostra nome="Nova Mente IA" logo="" /></div>
      </div></div>
      <div className="faixa"><div className="wrap">{Object.keys(FAMILIAS).filter((f) => FAMILIAS[f].id).map((f) => <span key={f}><Fam f={f} />{f}</span>)}</div></div>
      <div className="wrap">
        <section className="sec"><h2>Como funciona</h2><div className="grid vem" style={{ "--w": "280px", marginTop: 24 } as React.CSSProperties}>{PASSOS.map(([i, c, t, p]) => <div className="card" style={{ "--c": c } as React.CSSProperties} key={t}><Tom n={i} c={c} /><h3>{t}</h3><p style={{ marginTop: 12 }}>{p}</p></div>)}</div></section>
        {ias.length > 0 && <section><h2>{ias.length} IAs prontas para vender</h2><p className="mut" style={{ margin: "10px 0 24px" }}>Você escolhe quais aparecem para o seu cliente.</p><Catalogo ias={ias} fim={<div className="nc fim"><h3>Tudo isso com o seu nome</h3><p>Escolha a cor, suba a logo e a sua loja está no ar.</p>{criar}</div>} /></section>}
        <section className="sec"><h2>Dúvidas</h2><div className="card duv">{duvidas.map(([a, b]) => <details key={a}><summary>{a}</summary><p>{b}</p></details>)}</div></section>
      </div>
      <footer><div className="wrap row sp"><MarcaStartia /><Link href="/entrar">Entrar</Link></div></footer>
    </>
  );
}
