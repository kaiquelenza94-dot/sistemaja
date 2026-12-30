import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Logo from "@/components/Logo";

export const metadata: Metadata = { title: "Senha criada", robots: { index: false } };

/** Depois de criar a senha pelo link: a pessoa já está conectada e tem o botão do sistema dela. */
export default async function SenhaPronta() {
  const { user } = await getUser();
  if (!user) redirect("/entrar");
  // role em ordem alfabética: "admin" vem antes de "staff"
  const { data: m } = await createAdminClient().from("system_members").select("role, systems(slug, name, logo_url, logo_svg, primary_color)")
    .eq("user_id", user.id).in("role", ["admin", "staff"]).order("role").limit(1).maybeSingle();
  const s = m?.systems as unknown as { slug: string; name: string; logo_url: string | null; logo_svg: string | null; primary_color: string } | null;
  const href = s ? `/s/${s.slug}/${m!.role === "staff" ? "pro" : "admin"}` : "/painel";
  return (
    <main className="flex flex-1 items-center justify-center p-6" style={{ ["--brand" as string]: s?.primary_color || "#7c3aed" }}>
      <div className="card w-full max-w-sm space-y-4 text-center">
        {s && <div className="flex justify-center"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={72} /></div>}
        <h1 className="font-display text-2xl font-bold">Senha criada!</h1>
        <p className="text-sm text-slate-500">{s ? <>O sistema <b className="text-slate-900">{s.name}</b> está pronto para usar.</> : "Seu acesso está pronto para usar."} Nas próximas vezes, entre com <b className="break-all text-slate-900">{user.email}</b> e a senha que você criou.</p>
        <a href={href} className="btn w-full justify-center py-3">Acessar meu sistema</a>
      </div>
    </main>
  );
}
