import { brandVars } from "@/lib/cores";
import { isLight, themeClass } from "@/lib/tema";
import { ForgotForm } from "@/components/PasswordForms";

export const metadata = { title: "Esqueci minha senha", description: "Esqueci minha senha" };

export default async function EsqueciSenha() {
  return <main className={`${themeClass(await isLight())} flex flex-1 items-center justify-center p-6`} style={brandVars("#7c3aed")}><ForgotForm back="/redefinir-senha" title="Esqueci minha senha" /></main>;
}
