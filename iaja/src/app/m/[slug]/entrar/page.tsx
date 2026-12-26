import { FormConta } from "@/components/FormConta";
import { ForaDoAr } from "@/components/ForaDoAr";
import { Logo } from "@/components/Marca";
import { buscarMarca } from "@/lib/buscarMarca";

export default async function EntrarNaMarca({ params, searchParams }: PageProps<"/m/[slug]/entrar">) {
  const m = await buscarMarca((await params).slug);
  if (!m.open) return <ForaDoAr m={m} />;
  return <main className="conta-tela"><FormConta inicio={(await searchParams).modo === "criar" ? "criar" : "entrar"} para={`/m/${m.slug}/chat`} marca={<><Logo nome={m.name} logo={m.logo} /><b>{m.name}</b></>} /></main>;
}
