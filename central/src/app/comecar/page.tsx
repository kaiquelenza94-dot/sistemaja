import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DadosParaReceber } from "@/components/DadosParaReceber";
import { Porta } from "@/components/Porta";
import { banco, pega } from "@/lib/banco";
import { ofertas } from "@/lib/revenda";
import { login } from "@/lib/sessao";

export const metadata: Metadata = { title: "Complete o seu cadastro" };

/** Depois de confirmar o e-mail: os dados para receber. Quem ainda não tem conta é levado à página de parceiros. */
export default async function Comecar() {
  const { data: { user } } = await (await login()).auth.getUser(), abertas = await ofertas();
  if (!user) {
    return <Porta titulo="Comece a vender"><p>Crie a sua conta grátis ou entre com a que você já tem. Se você acabou de assinar um plano, use o mesmo e-mail da compra.</p>
      {abertas.map(({ s }) => <Link className="btn" key={s.id} href={`/parceiro/${s.slug}#conta`}>Criar conta em {s.nome}</Link>)}<Link className="btn sec" href="/entrar">Já tenho conta</Link></Porta>;
  }
  if (await pega(banco().from("donos").select("user_id").eq("user_id", user.id).maybeSingle())) redirect("/painel");
  if (await pega(banco().from("revendedores").select("id").eq("user_id", user.id).maybeSingle())) redirect("/revendedor");
  if (!abertas.length) return <Porta titulo="Inscrições fechadas"><p>As inscrições ainda não estão abertas.</p></Porta>;
  return <Porta titulo="Seus dados para receber"><p>É para esta conta que vai a sua parte de cada venda. Ela fica no seu nome, com o e-mail <b>{user.email}</b>.</p><DadosParaReceber /></Porta>;
}
