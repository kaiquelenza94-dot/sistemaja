import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getUser } from "@/lib/supabase/server";

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/painel";
  const { user } = await getUser();
  if (user) redirect(next);
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <AuthForm next={next} title="SistemaJá" subtitle="Entre ou crie sua conta para montar seus sistemas." />
    </main>
  );
}
