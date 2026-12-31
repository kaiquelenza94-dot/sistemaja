import type { Metadata } from "next";
import Link from "next/link";
import { Formulario } from "@/components/Formulario";
import { Porta } from "@/components/Porta";
import { aceitarConvite } from "@/lib/acoes-conta";
import { banco, pega } from "@/lib/banco";
import { resumoDoConvite } from "@/lib/revenda";

export const metadata: Metadata = { title: "Seu painel", robots: { index: false }, referrer: "no-referrer" };

export default async function Convite({ params }: PageProps<"/convite/[codigo]">) {
  const { codigo } = await params, r = await pega<{ nome: string; email: string } | null>(banco().from("revendedores").select("nome, email").eq("convite", resumoDoConvite(codigo)).gt("convite_ate", new Date().toISOString()).maybeSingle());
  if (!r?.email) return <Porta titulo="Este convite não vale mais"><p>Se você já criou a senha, é só <Link href="/entrar">entrar</Link>. Se não, peça um convite novo.</p></Porta>;
  return <Porta titulo={`Oi, ${r.nome.split(" ")[0]}`}><p>Crie a senha do seu painel de vendas. Você entra com <b>{r.email}</b>.</p>
    <Formulario acao={aceitarConvite} botao="Abrir meu painel"><input type="hidden" name="codigo" value={codigo} /><input type="email" name="email" autoComplete="username" value={r.email} readOnly hidden />
      <label className="campo">Senha<input type="password" name="senha" autoComplete="new-password" required minLength={8} /><small>8 letras ou mais. Se este e-mail já tem conta aqui, use a mesma senha.</small></label></Formulario><p><Link href="/esqueci">Esqueci a senha</Link></p></Porta>;
}
