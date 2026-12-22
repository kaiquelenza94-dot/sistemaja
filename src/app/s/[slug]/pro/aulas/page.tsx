import { tenantBase } from "@/lib/tenant";
import { currentPro } from "@/lib/pro";
import { one } from "@/lib/estudio-admin";
import { isDate, isStudio } from "@/lib/estudio";
import { loadClassDay, loadStudents } from "@/lib/estudio-dados";
import { todayBR } from "@/lib/format";
import ClassDay from "@/components/estudio/ClassDay";
import Flash from "@/components/estudio/Flash";

export default async function MinhasAulas({ params, searchParams }: PageProps<"/s/[slug]/pro/aulas">) {
  const { slug } = await params;
  const sp = await searchParams;
  const { s, supabase, pro } = await currentPro(slug);
  if (!pro || !isStudio(s.niche_slug)) return null;
  const date = isDate(one(sp.dia)) ? one(sp.dia) : todayBR();
  const [day, students] = await Promise.all([loadClassDay(supabase, s.id, date, pro.id), loadStudents(supabase, s.id)]);
  return <div className="space-y-4"><Flash sp={sp} /><ClassDay systemId={s.id} systemName={s.name} path={`${await tenantBase(slug)}/pro/aulas`} date={date} day={day} students={students} /></div>;
}
