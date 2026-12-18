import { ForgotForm } from "@/components/PasswordForms";

export default function EsqueciSenha() {
  return <main className="flex flex-1 items-center justify-center p-6" style={{ ["--brand" as string]: "#7c3aed" }}><ForgotForm back="/redefinir-senha" title="Esqueci minha senha" /></main>;
}
