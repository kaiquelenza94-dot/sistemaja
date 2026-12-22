import { loadMember } from "@/lib/portal";
import { updateProfile } from "@/lib/actions/tenant";
import { signOut } from "@/lib/actions/auth";
import PlaceFields from "@/components/PlaceFields";

export default async function Perfil({ params }: PageProps<"/s/[slug]/perfil">) {
  const m = await loadMember((await params).slug, "/perfil");
  return (
    <div className="max-w-xl space-y-6">
      <form action={updateProfile} className="card grid gap-3">
        <h2 className="font-bold text-slate-900">Meus dados</h2>
        <div><label className="label">Nome</label><input name="full_name" defaultValue={m.profile?.full_name ?? ""} className="input" /></div>
        <div><label className="label">WhatsApp</label><input name="phone" defaultValue={m.profile?.phone ?? ""} placeholder="(11) 99999-9999" className="input" /></div>
        <PlaceFields key={`${m.profile?.uf}${m.profile?.city}`} uf={m.profile?.uf} city={m.profile?.city} />
        <div><label className="label">Aniversário</label><input type="date" name="birthday" defaultValue={m.profile?.birthday ?? ""} className="input" /></div>
        <div><label className="label">E-mail</label><input value={m.user.email ?? ""} disabled className="input opacity-60" /></div>
        <button className="btn">Salvar</button>
      </form>
      <form action={signOut}><input type="hidden" name="next" value={m.base || "/"} /><button className="btn-outline">Sair da conta</button></form>
    </div>
  );
}
