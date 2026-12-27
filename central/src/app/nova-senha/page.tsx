import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Formulario } from "@/components/Formulario";
import { Porta } from "@/components/Porta";
import { trocarSenha } from "@/lib/acoes-conta";
import { login } from "@/lib/sessao";

export const metadata: Metadata = { title: "Senha nova" };

export default async function NovaSenha() {
  if (!(await (await login()).auth.getUser()).data.user) redirect("/esqueci");
  return <Porta titulo="Crie uma senha nova"><Formulario acao={trocarSenha} botao="Salvar senha"><label className="campo">Senha nova<input type="password" name="senha" autoComplete="new-password" required minLength={8} /><small>8 letras ou mais</small></label></Formulario></Porta>;
}
