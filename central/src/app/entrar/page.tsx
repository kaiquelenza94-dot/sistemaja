import Link from "next/link";
import { Formulario } from "@/components/Formulario";
import { Porta } from "@/components/Porta";
import { entrar } from "@/lib/acoes";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const q = await searchParams;
  return <Porta titulo="Entrar">
    {q.sem === "acesso" && <p className="erro" role="alert">Esta conta não tem acesso ao painel.</p>}
    {q.sem === "acesso" && <p>Quer ser parceiro ou revender? <Link href="/comecar">Complete o seu cadastro</Link>.</p>}{q.confirmado && <p role="status">Entre com o e-mail e a senha que você criou.</p>}
    <Formulario acao={entrar} botao="Entrar">
      <label className="campo">E-mail<input type="email" name="email" autoComplete="email" required /></label>
      <label className="campo">Senha<input type="password" name="senha" autoComplete="current-password" required /></label>
    </Formulario><p><Link href="/esqueci">Esqueci a senha</Link></p></Porta>;
}
