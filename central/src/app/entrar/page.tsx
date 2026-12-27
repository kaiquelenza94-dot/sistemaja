import Link from "next/link";
import { Formulario } from "@/components/Formulario";
import { Porta } from "@/components/Porta";
import { entrar } from "@/lib/acoes";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const q = await searchParams;
  return <Porta titulo="Entrar">
    {q.sem === "acesso" && <p className="erro" role="alert">Esta conta não tem acesso ao painel.</p>}
    <Formulario acao={entrar} botao="Entrar">
      <label className="campo">E-mail<input type="email" name="email" autoComplete="email" required /></label>
      <label className="campo">Senha<input type="password" name="senha" autoComplete="current-password" required /></label>
    </Formulario><p><Link href="/esqueci">Esqueci a senha</Link></p></Porta>;
}
