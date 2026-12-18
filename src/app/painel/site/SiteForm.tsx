"use client";

import { useActionState, useState } from "react";
import { saveSubscriberSite, type SiteState } from "@/lib/actions/divulgacao";
import ThemePicker from "@/components/ThemePicker";

type Site = { slug: string; name: string; tagline: string | null; about: string | null; whatsapp: string | null; instagram: string | null; email: string | null; primary_color: string; logo_url: string | null; published: boolean };

export default function SiteForm({ site, suggestion }: { site: Site | null; suggestion: string }) {
  const [state, action, pending] = useActionState<SiteState, FormData>(saveSubscriberSite, {});
  const [color, setColor] = useState(site?.primary_color ?? "#7c3aed");
  return (
    <form action={action} className="card grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="primary_color" value={color} />
      <input type="hidden" name="logo_url" value={site?.logo_url ?? ""} />
      <div><label className="label">Nome da sua empresa</label><input name="name" required defaultValue={site?.name ?? ""} placeholder="Ex.: Agência Ponto" className="input" /></div>
      <div><label className="label">Endereço do site</label>
        <div className="flex items-center gap-1 text-sm text-slate-500">/loja/<input name="slug" defaultValue={site?.slug ?? suggestion} className="input" /></div></div>
      <div className="sm:col-span-2"><label className="label">Frase de destaque</label><input name="tagline" defaultValue={site?.tagline ?? ""} placeholder="Sistemas prontos para o seu negócio crescer" className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Sobre você</label><textarea name="about" rows={3} defaultValue={site?.about ?? ""} placeholder="Conte quem você é, quem atende e por que confiar." className="input" /></div>
      <div><label className="label">WhatsApp</label><input name="whatsapp" defaultValue={site?.whatsapp ?? ""} placeholder="(11) 90000-0000" className="input" /></div>
      <div><label className="label">Instagram</label><input name="instagram" defaultValue={site?.instagram ? `@${site.instagram}` : ""} placeholder="@suaempresa" className="input" /></div>
      <div><label className="label">E-mail de contato</label><input name="email" type="email" defaultValue={site?.email ?? ""} className="input" /></div>
      <div><label className="label">Logo (opcional)</label><input name="logo" type="file" accept="image/*" className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Cor</label><ThemePicker value={color} onChange={setColor} /></div>
      <div className="flex items-center justify-between gap-2 sm:col-span-2">
        <select name="published" defaultValue={site?.published === false ? "off" : "on"} className="input w-48"><option value="on">Site no ar</option><option value="off">Site fora do ar</option></select>
        <div className="flex items-center gap-3">
          {state.error && <span className="text-sm text-red-500">{state.error}</span>}
          {state.ok && <span className="text-sm text-green-500">Site salvo.</span>}
          <button disabled={pending} className="btn">{pending ? "Salvando..." : "Salvar site"}</button>
        </div>
      </div>
    </form>
  );
}
