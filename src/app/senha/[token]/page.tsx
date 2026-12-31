import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { readPasswordLink } from "@/lib/senha-link";
import { FirstPasswordForm } from "@/components/PasswordForms";

export const metadata: Metadata = { title: "Crie sua senha", robots: { index: false }, referrer: "no-referrer" };

/** Destino do link que o assinante manda. Abrir não gasta o link: só vale quando a senha é salva. */
export default async function CriarSenha({ params }: PageProps<"/senha/[token]">) {
  const { token } = await params;
  const user = await readPasswordLink(createAdminClient(), token);
  return (
    <main className="flex flex-1 items-center justify-center p-6" style={{ ["--brand" as string]: "#7c3aed" }}>
      {user ? <FirstPasswordForm token={token} email={user.email!} /> : (
        <div className="card max-w-sm space-y-3 text-sm">
          <p>Este link venceu ou já foi usado.</p>
          <p>Se você já criou a senha, é só <a className="brand-text underline" href="/entrar">entrar</a>. Se não, peça um link novo para quem te mandou este.</p>
        </div>
      )}
    </main>
  );
}
