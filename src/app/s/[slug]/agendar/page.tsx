import { getSystem, tenantBase } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { todayBR } from "@/lib/format";
import Booking from "./Booking";

export default async function AgendarPage({ params, searchParams }: PageProps<"/s/[slug]/agendar">) {
  const { slug } = await params;
  const sp = await searchParams;
  const s = await getSystem(slug);
  const base = await tenantBase(slug);
  const supabase = await createClient();
  const [{ data: services }, { data: pros }, { data: hours }] = await Promise.all([
    supabase.from("services").select("id,name,duration_min,price_cents").eq("system_id", s.id).eq("active", true).order("sort"),
    supabase.from("professionals").select("id,name").eq("system_id", s.id).eq("active", true),
    supabase.from("working_hours").select("weekday").eq("system_id", s.id),
  ]);
  return (
    <main className="mx-auto max-w-3xl px-5 py-8">
      <h1 className="mb-6 text-2xl font-bold">Agendar horário</h1>
      <Booking
        systemId={s.id} base={base} today={todayBR()}
        services={services ?? []} pros={pros ?? []}
        openDays={[...new Set((hours ?? []).map((h) => h.weekday))]}
        initialService={typeof sp.servico === "string" ? sp.servico : undefined}
      />
    </main>
  );
}
