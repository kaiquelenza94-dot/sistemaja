import { FormSenha } from "./FormSenha";
import { caminho } from "@/lib/marca";

export default async function NovaSenha({ searchParams }: PageProps<"/nova-senha">) {
  return <main className="conta-tela"><FormSenha para={caminho((await searchParams).para, "/painel")} /></main>;
}
