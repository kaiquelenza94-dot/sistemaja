import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulario } from "@/components/Formulario";
import { Marca } from "@/components/Marca";
import { criarContaDeRevenda } from "@/lib/acoes-conta";
import { config } from "@/lib/banco";
import { brl, comCor } from "@/lib/formato";
import { ofertas, suaParte } from "@/lib/revenda";
import { login } from "@/lib/sessao";

export const metadata: Metadata = { title: "Seja parceiro" };

/** Página aberta para quem quer vender um sistema do dono como parceiro: quanto ganha, como funciona e a criação da conta, sem convite. */
export default async function Revender({ params }: PageProps<"/parceiro/[sistema]">) {
  const [o] = await ofertas((await params).sistema);
  if (!o) notFound();
  const { s, comComissao, deRevenda } = o, c = await config(), { data: { user } } = await (await login()).auth.getUser();
  const propria = !!(s.logo || s.cor), maior = Math.max(0, ...comComissao.map((p) => suaParte(p)));
  return <main className="balcao vitrine marca" style={comCor(s.cor || c.cor)}>
    <div className="topo-loja"><div className="placa"><Marca nome={propria ? s.nome : c.nome} logo={s.logo || (s.cor ? "" : c.logo)} /></div></div>
    <section className="papel conta-loja pilha"><h1>{maior ? `Venda o ${s.nome} e ganhe todo mês` : `Revenda o ${s.nome}`}</h1>
      <p>{maior ? <>Seja parceiro: mande o seu link e receba <b>até {brl(maior)} por mês de cada cliente</b>, enquanto ele continuar assinando.</> : "Crie os seus sistemas, coloque a sua marca e venda pelo seu preço."}</p>
      <a className="btn" href="#conta">{maior ? "Quero ser parceiro" : "Quero revender"}</a></section>
    {comComissao.length > 0 && <section className="papel conta-loja pilha"><h2>O que você pode vender</h2><p className="mut">Ser parceiro é grátis. Você não paga nada para vender estes planos.</p>
      <ul className="ofertas">{comComissao.map((p) => <li key={p.id}><span><b>{p.nome}</b><small>{brl(p.centavos)} por mês</small></span><span className="n"><small>você recebe perto de</small><b>{brl(suaParte(p))} por mês</b></span></li>)}</ul></section>}
    {deRevenda.length > 0 && <section className="papel conta-loja pilha"><h2>Prefere revender com a sua marca?</h2><p className="mut">Com um plano de revenda, você cria os seus próprios sistemas no {s.nome}, com o seu nome, a sua logo e o seu preço.</p>
      <ul className="ofertas">{deRevenda.map((p) => <li key={p.id}><span><b>{p.nome}</b><small>{p.vagas === 1 ? "1 sistema seu" : `até ${p.vagas} sistemas seus`}, {brl(p.centavos)} por mês</small></span><Link className="btn sec" href={`/assinar/${s.slug}/${p.codigo}`}>Assinar</Link></li>)}</ul></section>}
    <section className="papel conta-loja pilha"><h2>Como funciona</h2><ol className="passos"><li>Crie a sua conta e confirme o e-mail.</li><li>Preencha os dados para receber.</li><li>Copie o seu link e mande para os clientes. O acesso deles é liberado sozinho.</li><li>Acompanhe clientes e ganhos, e saque pelo seu painel.</li></ol></section>
    <section className="papel conta-loja pilha" id="conta"><h2>{user ? "Você já está na sua conta" : "Crie a sua conta"}</h2>
      {user ? <Link className="btn" href="/comecar">Continuar</Link> : <><Formulario acao={criarContaDeRevenda} botao="Criar conta grátis"><label className="campo">E-mail<input type="email" name="email" autoComplete="email" required maxLength={200} /></label>
        <label className="campo">Crie uma senha<input type="password" name="senha" autoComplete="new-password" required minLength={8} /><small>8 letras ou mais.</small></label></Formulario><p>Já tem conta? <Link href="/entrar">Entrar</Link></p></>}</section>
  </main>;
}
