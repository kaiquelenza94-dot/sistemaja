import Link from "next/link";
import type { Metadata } from "next";
import { getSystem, tenantBase } from "@/lib/tenant";
import { getUser } from "@/lib/supabase/server";
import Logo from "@/components/Logo";

export async function generateMetadata({ params }: LayoutProps<"/s/[slug]">): Promise<Metadata> {
  const s = await getSystem((await params).slug);
  return { title: s.name, description: s.tagline ?? undefined };
}

export default async function TenantLayout({ children, params }: LayoutProps<"/s/[slug]">) {
  const { slug } = await params;
  const system = await getSystem(slug);
  const base = await tenantBase(slug);
  const { user } = await getUser();
  if (!system.active) {
    return <main className="flex flex-1 items-center justify-center p-6 text-slate-600">Este sistema está temporariamente indisponível.</main>;
  }
  return (
    <div className="flex flex-1 flex-col" style={{ ["--brand" as string]: system.primary_color }}>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-3">
          <Link href={base || "/"} className="flex min-w-0 items-center gap-2">
            <Logo url={system.logo_url} svg={system.logo_svg} name={system.name} size={36} />
            <span className="truncate font-bold">{system.name}</span>
          </Link>
          <nav className="flex shrink-0 items-center gap-3 text-sm">
            <Link href={`${base}/agendar`} className="btn py-2">Agendar</Link>
            <Link href={user ? `${base}/minha-conta` : `${base}/entrar`} className="text-slate-700">{user ? "Minha conta" : "Entrar"}</Link>
          </nav>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="py-6 text-center text-xs text-slate-400">{system.name}{system.address ? ` · ${system.address}` : ""}</footer>
    </div>
  );
}
