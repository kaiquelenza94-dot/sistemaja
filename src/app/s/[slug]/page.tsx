import Link from "next/link";
import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import Logo from "@/components/Logo";

export default async function TenantHome({ params }: PageProps<"/s/[slug]">) {
  const { slug } = await params;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const [{ data: services }, { data: plans }] = await Promise.all([
    supabase.from("services").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("client_plans").select("*").eq("system_id", s.id).eq("active", true).order("sort"),
  ]);
  const wa = s.whatsapp?.replace(/\D/g, "");

  return (
    <main>
      <section className="brand-bg px-5 py-14 text-center text-white">
        <div className="mx-auto flex max-w-2xl flex-col items-center">
          <div className="rounded-2xl bg-white p-2"><Logo url={s.logo_url} svg={s.logo_svg} name={s.name} size={88} /></div>
          <h1 className="mt-4 text-3xl font-extrabold">{s.name}</h1>
          {s.tagline && <p className="mt-2 text-lg opacity-90">{s.tagline}</p>}
          <div className="mt-6 flex gap-3">
            <Link href={`${base}/agendar`} className="rounded-xl bg-white px-6 py-3 font-semibold brand-text">Agendar horário</Link>
            {wa && <a href={`https://wa.me/55${wa}`} target="_blank" className="rounded-xl border border-white/60 px-6 py-3 font-semibold">WhatsApp</a>}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-10">
        <h2 className="mb-4 text-xl font-bold">Serviços</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {services?.map((sv) => (
            <Link key={sv.id} href={`${base}/agendar?servico=${sv.id}`} className="card flex items-center justify-between hover:border-slate-400">
              <div><p className="font-semibold">{sv.name}</p><p className="text-sm text-slate-500">{sv.duration_min} min</p></div>
              <p className="font-bold">{sv.price_cents ? brl(sv.price_cents) : "Grátis"}</p>
            </Link>
          ))}
        </div>
      </section>

      {plans && plans.length > 0 && (
        <section className="mx-auto max-w-5xl px-5 pb-12">
          <h2 className="mb-4 text-xl font-bold">Planos mensais</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="card flex flex-col">
                <h3 className="text-lg font-bold">{p.name}</h3>
                {p.description && <p className="text-sm text-slate-600">{p.description}</p>}
                <p className="mt-3 text-2xl font-extrabold brand-text">{brl(p.price_cents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
                <ul className="mt-3 flex-1 space-y-1 text-sm text-slate-600">{(p.benefits as string[]).map((b) => <li key={b}>✓ {b}</li>)}</ul>
                <Link href={`${base}/minha-conta?plano=${p.id}`} className="btn mt-4">Quero esse plano</Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
