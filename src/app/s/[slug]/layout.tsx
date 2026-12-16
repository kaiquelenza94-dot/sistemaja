import type { Metadata } from "next";
import { getSystem } from "@/lib/tenant";

export async function generateMetadata({ params }: LayoutProps<"/s/[slug]">): Promise<Metadata> {
  const s = await getSystem((await params).slug);
  return { title: s.name, description: s.tagline ?? undefined };
}

export default async function TenantLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const system = await getSystem((await params).slug);
  if (!system.active) {
    return <main className="flex flex-1 items-center justify-center p-6 text-slate-600">Este sistema está temporariamente indisponível.</main>;
  }
  return <div className="tema-escuro flex flex-1 flex-col" style={{ ["--brand" as string]: system.primary_color }}>{children}</div>;
}
