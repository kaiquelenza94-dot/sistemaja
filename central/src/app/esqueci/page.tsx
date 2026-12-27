import type { Metadata } from "next";
import Link from "next/link";
import { Formulario } from "@/components/Formulario";
import { Porta } from "@/components/Porta";
import { pedirSenha } from "@/lib/acoes-conta";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default async function Esqueci({ searchParams }: PageProps<"/esqueci">) {
  const q = await searchParams;
  return <Porta titulo="Esqueci a senha">{q.link === "vencido" && <p className="erro" role="alert">Este link venceu ou já foi usado. Peça outro.</p>}
    <Formulario acao={pedirSenha} botao="Mandar link"><label className="campo">E-mail<input type="email" name="email" autoComplete="email" required /></label></Formulario><p><Link href="/entrar">Voltar</Link></p></Porta>;
}
