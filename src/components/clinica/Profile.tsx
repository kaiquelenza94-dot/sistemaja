import { currentPatient } from "@/lib/paciente";
import { clinicSite } from "@/lib/clinica-dados";
import { cpfMask } from "@/lib/clinica";
import { saveMyPatient } from "@/lib/actions/clinica";
import { signOut } from "@/lib/actions/auth";
import { dateTime } from "@/lib/format";
import Flash from "@/components/estudio/Flash";
import { Field, Hidden } from "@/components/clinica/bits";
import { NoPatient } from "@/components/clinica/Home";

export default async function Profile({ slug, sp }: { slug: string; sp: Record<string, string | string[] | undefined> }) {
  const { s, base, me } = await currentPatient(slug, "/perfil");
  if (!me) return <NoPatient base={base} team />;
  const site = await clinicSite(s.id);
  return (
    <div className="max-w-3xl space-y-5"><Flash sp={sp} />
      <form action={saveMyPatient} className="card grid gap-3 sm:grid-cols-2"><Hidden v={{ system_id: s.id, back: `${base}/perfil` }} /><h2 className="font-bold sm:col-span-2">Meus dados</h2>
        <Field label="Nome completo"><input name="name" defaultValue={me.name} required className="input" /></Field><Field label="CPF"><input name="cpf" defaultValue={cpfMask(me.cpf)} inputMode="numeric" className="input" /></Field><Field label="Nascimento"><input type="date" name="birthday" defaultValue={me.birthday ?? ""} className="input" /></Field><Field label="Sexo"><select name="sex" defaultValue={me.sex ?? ""} className="input"><option value="">Prefiro não informar</option><option value="F">Feminino</option><option value="M">Masculino</option><option value="outro">Outro</option></select></Field>
        <Field label="WhatsApp"><input name="phone" defaultValue={me.phone ?? ""} placeholder="(11) 99999-9999" className="input" /></Field><Field label="E-mail"><input type="email" name="email" defaultValue={me.email ?? ""} className="input" /></Field><Field label="Endereço" className="sm:col-span-2"><input name="address" defaultValue={me.address ?? ""} className="input" /></Field><Field label="Responsável (se for menor de idade)" className="sm:col-span-2"><input name="guardian_name" defaultValue={me.guardian_name ?? ""} className="input" /></Field>
        <Field label="Convênio"><select name="insurer_id" defaultValue={me.insurer_id ?? ""} className="input"><option value="">Particular</option>{site.insurers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field><div className="grid grid-cols-2 gap-3"><Field label="Carteirinha"><input name="card_number" defaultValue={me.card_number ?? ""} className="input" /></Field><Field label="Validade"><input type="date" name="card_valid" defaultValue={me.card_valid ?? ""} className="input" /></Field></div>
        <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" name="reminders_ok" defaultChecked={me.reminders_ok} /> Quero receber confirmações e lembretes no WhatsApp</label>
        {!me.consent_at && <label className="flex items-start gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" name="consent" className="mt-1" /> <span>{site.privacy_text}</span></label>}
        <div className="sm:col-span-2"><button className="btn">Salvar</button></div></form>
      {me.consent_at && <p className="card text-sm text-slate-500">Você aceitou o termo de privacidade em {dateTime(me.consent_at)}. Para pedir cópia, correção ou exclusão dos seus dados, fale com a recepção.</p>}
      <form action={signOut}><input type="hidden" name="next" value={base || "/"} /><button className="btn-outline">Sair da conta</button></form></div>
  );
}
