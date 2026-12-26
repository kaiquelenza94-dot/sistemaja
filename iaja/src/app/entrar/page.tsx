import { FormConta } from "@/components/FormConta";
import { MarcaStartia } from "@/components/Marca";
import { caminho } from "@/lib/marca";

export default async function Entrar({ searchParams }: PageProps<"/entrar">) {
  const q = await searchParams;
  return <main className="conta-tela"><FormConta inicio={q.modo === "criar" ? "criar" : "entrar"} para={caminho(q.para, "/painel")} marca={<MarcaStartia />} /></main>;
}
