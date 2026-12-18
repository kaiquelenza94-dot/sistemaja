import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getUser } from "@/lib/supabase/server";

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/painel";
  const { user } = await getUser();
  if (user) redirect(next);
  return (
    <main className="flex flex-1 items-center justify-center p-4 sm:p-8" style={{ ["--brand" as string]: "#7c3aed" }}>
      <div className="vitrine-hero grid w-full max-w-5xl items-center gap-10 rounded-[2rem] p-6 sm:p-12 lg:grid-cols-2">
        <div className="hidden lg:block">
          <span className="flex items-center gap-2 text-xl font-extrabold"><span className="brand-grad flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white">SJ</span><span>Sistema<span className="text-[#8b5cf6]">Já</span></span></span>
          <h1 className="font-display text-gradient mt-8 text-5xl font-bold leading-tight">Crie, personalize e venda seus sistemas</h1>
          <ul className="mt-8 space-y-3 text-slate-300">
            {["Sistemas prontos para 6 nichos", "Sua marca, seu preço, sua mensalidade", "Agenda, caixa, estoque e relatórios inclusos"].map((t) => (
              <li key={t} className="flex items-center gap-3"><span className="brand-grad flex h-6 w-6 items-center justify-center rounded-full text-xs text-white">✓</span>{t}</li>
            ))}
          </ul>
        </div>
        <div className="flex justify-center"><AuthForm next={next} title="SistemaJá" subtitle="Entre ou crie sua conta para montar seus sistemas." /></div>
      </div>
    </main>
  );
}
