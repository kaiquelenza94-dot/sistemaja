import { Formulario } from "@/components/Formulario";
import { entrar } from "@/lib/acoes";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const q = await searchParams;
  return <main className="porta"><div className="papel pilha"><h1>Central de Pagamentos</h1>
    {q.sem === "acesso" && <p className="erro" role="alert">Esta conta não tem acesso ao painel.</p>}
    <Formulario acao={entrar} botao="Entrar">
      <label className="campo">E-mail<input type="email" name="email" autoComplete="email" required /></label>
      <label className="campo">Senha<input type="password" name="senha" autoComplete="current-password" required /></label>
    </Formulario></div></main>;
}
