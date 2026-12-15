import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { signOut } from "@/lib/actions/auth";

export default async function PainelLayout({ children }: LayoutProps<"/painel">) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/entrar?next=/painel");
  const { data: profile } = await supabase.from("profiles").select("full_name,is_platform_owner").eq("id", user.id).single();
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Link href="/painel" className="text-lg font-extrabold">Sistema<span className="brand-text">Já</span></Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/painel">Meus sistemas</Link>
            <Link href="/painel/assinatura">Assinatura</Link>
            {profile?.is_platform_owner && <Link href="/admin" className="font-semibold brand-text">Dono</Link>}
            <span className="hidden text-slate-500 sm:inline">{profile?.full_name || user.email}</span>
            <form action={signOut}><input type="hidden" name="next" value="/" /><button className="text-slate-500 hover:text-slate-900">Sair</button></form>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
