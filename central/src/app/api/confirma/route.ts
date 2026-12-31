import { NextResponse } from "next/server";
import { login } from "@/lib/sessao";
import { enderecoDoSite } from "@/lib/site";

/** Volta do e-mail de confirmação de quem vai revender. */
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  const { error } = code ? await (await login()).auth.exchangeCodeForSession(code) : { error: true };
  // Aberto em outro aparelho, o e-mail já ficou confirmado: basta entrar
  return NextResponse.redirect(`${enderecoDoSite()}${error ? "/entrar?confirmado=1" : "/comecar"}`);
}
