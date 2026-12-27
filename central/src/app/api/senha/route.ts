import { NextResponse } from "next/server";
import { login } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

/** Volta do e-mail "esqueci a senha": troca o código por uma sessão e abre a tela da senha nova. */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  const { error } = code ? await (await login()).auth.exchangeCodeForSession(code) : { error: true };
  return NextResponse.redirect(`${enderecoDoSite()}${error ? "/esqueci?link=vencido" : "/nova-senha"}`);
}
