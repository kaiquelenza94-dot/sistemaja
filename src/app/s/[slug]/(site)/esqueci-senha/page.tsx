import { getSystem } from "@/lib/tenant";
import { ForgotForm } from "@/components/PasswordForms";

export default async function TenantEsqueci({ params }: PageProps<"/s/[slug]/esqueci-senha">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  return <main className="flex justify-center p-6"><ForgotForm back="/redefinir-senha" title={`${s.name}: esqueci minha senha`} /></main>;
}
