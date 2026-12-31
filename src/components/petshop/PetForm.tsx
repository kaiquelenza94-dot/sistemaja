import { COATS, PET_STATUS, SEXES, SIZE_HINT, SIZES, SPECIES, TEMPERS, type Pet } from "@/lib/petshop";
import { Field, Options } from "./bits";

/** Campos da ficha do pet. O tutor preenche os dele no site; a equipe vê também cuidados e situação. */
export default function PetForm({ pet, staff }: { pet?: Partial<Pet>; staff?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Nome do pet"><input name="name" defaultValue={pet?.name} required maxLength={60} className="input" /></Field>
      <Field label="Espécie"><select name="species" defaultValue={pet?.species ?? "cao"} className="input"><Options list={SPECIES} /></select></Field>
      <Field label="Raça"><input name="breed" defaultValue={pet?.breed ?? ""} maxLength={60} placeholder="Ex.: Shih-tzu ou sem raça definida" className="input" /></Field>
      <Field label="Porte"><select name="size" defaultValue={pet?.size ?? "pequeno"} className="input">{SIZES.map(([k, l]) => <option key={k} value={k}>{l} ({SIZE_HINT[k]})</option>)}</select></Field>
      <Field label="Pelo"><select name="coat" defaultValue={pet?.coat ?? ""} className="input"><Options list={COATS} empty="Não sei" /></select></Field>
      <Field label="Peso (kg)"><input name="weight_kg" inputMode="decimal" defaultValue={pet?.weight_kg != null ? String(pet.weight_kg).replace(".", ",") : ""} placeholder="Ex.: 6,5" className="input" /></Field>
      <Field label="Sexo"><select name="sex" defaultValue={pet?.sex ?? ""} className="input"><Options list={SEXES} empty="Não informado" /></select></Field>
      <Field label="Castrado"><select name="neutered" defaultValue={pet?.neutered == null ? "" : pet.neutered ? "sim" : "nao"} className="input"><Options list={[["sim", "Sim"], ["nao", "Não"]]} empty="Não informado" /></select></Field>
      <Field label="Nascimento"><input type="date" name="birthday" defaultValue={pet?.birthday ?? ""} className="input" /></Field>
      <Field label="Temperamento"><select name="temperament" defaultValue={pet?.temperament ?? "tranquilo"} className="input"><Options list={TEMPERS} /></select></Field>
      {staff && <><Field label="Cor"><input name="color" defaultValue={pet?.color ?? ""} maxLength={60} className="input" /></Field><Field label="Microchip"><input name="microchip" defaultValue={pet?.microchip ?? ""} maxLength={40} className="input" /></Field></>}
      <Field label="Alergias, doenças e remédios" className="sm:col-span-2 lg:col-span-3"><textarea name="health" rows={2} maxLength={500} defaultValue={pet?.health ?? ""} placeholder="Ex.: alergia a perfume, toma remédio para o coração" className="input" /></Field>
      {staff && <><Field label="Como gosta do banho e da tosa (só a equipe vê)" className="sm:col-span-2"><textarea name="grooming" rows={2} maxLength={500} defaultValue={pet?.grooming ?? ""} placeholder="Ex.: tosa na máquina 7, orelha arredondada, sem laço" className="input" /></Field>
        {pet?.id && <Field label="Situação"><select name="status" defaultValue={pet.status} className="input"><Options list={PET_STATUS} /></select></Field>}</>}
      <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-3"><input type="checkbox" name="photo_ok" defaultChecked={pet?.photo_ok} /> {staff ? "O tutor autorizou usar as fotos na divulgação" : "Autorizo a loja a usar as fotos do meu pet na divulgação"}</label>
    </div>
  );
}
