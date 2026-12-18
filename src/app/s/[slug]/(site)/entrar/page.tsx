import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";

export default async function TenantLogin({ params, searchParams }: PageProps<"/s/[slug]/entrar">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : `${base}/minha-conta`;
  const { user } = await getUser();
  if (user) redirect(next);
  return (
    <main className="flex justify-center p-6">
      <AuthForm next={next} title={s.name} subtitle="Entre ou crie sua conta para agendar." startOnSignup={sp.cadastro === "1"} forgotHref={`${base}/esqueci-senha`} />
    </main>
  );
}
