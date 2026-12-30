"use client";

import MenuKind from "@/components/food/MenuKind";
import { isFood } from "@/lib/restaurante";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { brandLogos } from "@/lib/logo";
import { brandVars } from "@/lib/cores";
import ThemePicker from "@/components/ThemePicker";
import { createSystem, suggestBrand, checkSlug, type CreateState } from "@/lib/actions/painel";

type Niche = { slug: string; name: string; icon: string; description: string; color: string; tagline: string };

function toSlug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}
function svgSrc(svg: string) {
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
}
function monogram(name: string, color: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  const ini = (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "S").slice(0, 2)).toUpperCase().replace(/[<>&"']/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect x="4" y="4" width="112" height="112" rx="28" fill="${color}"/><text x="60" y="61" dominant-baseline="central" text-anchor="middle" font-family="Arial" font-weight="700" font-size="44" fill="#fff">${ini}</text></svg>`;
}

export default function NovoSistemaWizard({ niches, initial, root, wildcard }: { niches: Niche[]; initial?: string; root: string; wildcard: boolean }) {
  // Veio de um cartão da página inicial: o nicho já chega escolhido
  const first = niches.find((n) => n.slug === initial) ?? null;
  const [step, setStep] = useState(first ? 2 : 1);
  const [niche, setNiche] = useState<Niche | null>(first);
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState(first?.tagline ?? "");
  const [customSlug, setCustomSlug] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ slug: string; ok: boolean } | null>(null);
  const [color, setColor] = useState(first ? brandLogos(first.slug, first.name)[0].color : "#7c3aed");
  const [logoSvg, setLogoSvg] = useState("");
  const [logoFile, setLogoFile] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const clearFile = () => { setLogoFile(null); if (fileRef.current) fileRef.current.value = ""; };
  const [pick, setPick] = useState<number | null>(first ? 0 : null);
  const [hint, setHint] = useState("");
  const [ideas, setIdeas] = useState<{ name: string; tagline: string }[]>([]);
  const [aiUsed, setAiUsed] = useState<boolean | null>(null);
  const [generating, startGen] = useTransition();
  const [state, action, pending] = useActionState<CreateState, FormData>(createSystem, {});

  const slug = customSlug ?? toSlug(name);
  const slugOk = slug.length < 3 ? null : checked?.slug === slug ? checked.ok : null;

  useEffect(() => {
    if (slug.length < 3) return;
    const t = setTimeout(() => checkSlug(slug).then((r) => setChecked({ slug, ok: r.ok })), 400);
    return () => clearTimeout(t);
  }, [slug]);

  function pickNiche(n: Niche) {
    setNiche(n); setColor(brandLogos(n.slug, n.name)[0].color); setPick(0); setLogoSvg(""); setTagline(n.tagline); setStep(2);
  }

  function generate() {
    if (!niche) return;
    startGen(async () => {
      const r = await suggestBrand(niche.slug, hint, color);
      setIdeas(r.names); setAiUsed(r.ai);
      if (r.names[0]) { setName(r.names[0].name); if (r.names[0].tagline) setTagline(r.names[0].tagline); }
      setColor(r.color); setLogoSvg(r.ai ? r.logo_svg : ""); setPick(r.ai ? -1 : 0); clearFile();
    });
  }

  const options = useMemo(() => (niche ? brandLogos(niche.slug, name || niche.name) : []), [niche, name]);
  const previewSvg = pick === -1 && logoSvg ? logoSvg : pick !== null && options[pick] ? options[pick].svg : logoSvg || (name ? monogram(name, color) : "");
  const address = wildcard ? `${slug || "seu-negocio"}.${root}` : `${root}/s/${slug || "seu-negocio"}`;

  return (
    <div className="marca-aqui mx-auto max-w-3xl" style={brandVars(color)}>
      <div className="mb-6 flex items-center gap-2 text-sm">
        {["Nicho", "Nome e logo", "Pronto"].map((t, i) => (
          <span key={t} className={`badge ${step >= i + 1 ? "brand-bg text-white" : "bg-slate-200 text-slate-600"}`}>{i + 1}. {t}</span>
        ))}
      </div>

      {step === 1 && (
        <>
          <h1 className="text-2xl font-bold">Qual sistema você quer criar?</h1>
          <p className="mt-1 text-slate-600">Escolha o nicho. Você pode criar outros sistemas depois.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {niches.map((n) => (
              <button key={n.slug} type="button" onClick={() => pickNiche(n)} className="card text-left transition hover:border-slate-400">
                <div className="text-3xl">{n.icon}</div>
                <div className="mt-2 font-bold">{n.name}</div>
                <div className="text-sm text-slate-600">{n.description}</div>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 2 && niche && (
        <form action={action} className="space-y-6">
          <input type="hidden" name="niche" value={niche.slug} />
          <input type="hidden" name="logo_svg" value={logoFile ? "" : previewSvg} />
          <input type="hidden" name="color" value={color} />
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold">{niche.icon} {niche.name}: nome e logo</h1>
            <button type="button" onClick={() => setStep(1)} className="text-sm text-slate-500 underline">Trocar nicho</button>
          </div>

          <div className="card space-y-3 bg-slate-50">
            <p className="font-semibold">✨ Não tem nome ou logo? A IA cria para você.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={hint} onChange={(e) => setHint(e.target.value)} className="input" placeholder="Opcional: estilo, cidade, palavras que gosta..." />
              <button type="button" onClick={generate} disabled={generating} className="btn shrink-0">{generating ? "Criando..." : "Gerar nome e logo"}</button>
            </div>
            {ideas.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {ideas.map((i) => (
                  <button key={i.name} type="button" onClick={() => { setName(i.name); if (i.tagline) setTagline(i.tagline); if (!logoFile) setLogoSvg(""); }}
                    className={`badge border ${name === i.name ? "brand-bg text-white" : "bg-white"}`}>{i.name}</button>
                ))}
              </div>
            )}
            {logoSvg && pick === -1 && (
              <p className="text-xs text-slate-500">Logo criada pela IA selecionada. Veja outras opções abaixo.</p>
            )}
            {aiUsed === false && <p className="text-xs text-slate-500">Sugestões prontas (a IA ainda não foi configurada).</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Nome do negócio</label><input name="name" value={name} onChange={(e) => setName(e.target.value)} required className="input" /></div>
            {isFood(niche.slug) && <MenuKind />}
            <div><label className="label">Frase de destaque</label><input name="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} className="input" /></div>
            <div>
              <label className="label">Endereço do sistema</label>
              <input name="slug" value={slug} onChange={(e) => setCustomSlug(toSlug(e.target.value))} required className="input" />
              <p className={`mt-1 text-xs ${slugOk === false ? "text-red-600" : "text-slate-500"}`}>
                {address} {slugOk === false ? "· já está em uso" : slugOk ? "· disponível ✓" : ""}
              </p>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Tema de cor do sistema</label>
              <ThemePicker value={color} onChange={setColor} />
            </div>
          </div>

          <div className="card space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {logoFile ? <img src={logoFile} alt="logo" className="h-24 w-24 rounded-2xl object-contain" />
                  : previewSvg ? <img src={svgSrc(previewSvg)} alt="logo" className="h-24 w-24" /> : <span className="text-xs text-slate-400">Logo</span>}
              </div>
              <div className="flex-1 text-sm">
                <p className="font-semibold">Sua logo</p>
                <p className="text-slate-600">Escolha um dos modelos abaixo ou envie a sua (PNG, JPG ou WEBP até 2 MB).</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="btn cursor-pointer">
                    Enviar minha logo
                    <input ref={fileRef} type="file" name="logo" accept="image/png,image/jpeg,image/webp" className="sr-only"
                      onChange={(e) => { const f = e.target.files?.[0]; setLogoFile(f ? URL.createObjectURL(f) : null); }} />
                  </label>
                  {logoFile && <button type="button" className="btn-outline" onClick={clearFile}>Remover</button>}
                </div>
              </div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Modelos de logo para {niche.name.toLowerCase()}</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {logoSvg && (
                  <button type="button" onClick={() => setPick(-1)} title="Criada pela IA"
                    className={`rounded-2xl border-2 p-2 ${pick === -1 && !logoFile ? "border-[var(--brand)] bg-slate-50" : "border-slate-200"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={svgSrc(logoSvg)} alt="Logo da IA" className="w-full" />
                    <span className="mt-1 block text-[11px] text-slate-500">✨ IA</span>
                  </button>
                )}
                {options.map((o, i) => (
                  <button key={i} type="button" onClick={() => { setPick(i); setColor(o.color); clearFile(); }} title={o.label}
                    className={`rounded-2xl border-2 p-2 transition hover:border-slate-400 ${pick === i && !logoFile ? "border-[var(--brand)] bg-slate-50" : "border-slate-200"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={svgSrc(o.svg)} alt={o.label} className="w-full" />
                    <span className="mt-1 block text-[11px] text-slate-500">{o.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {state.error && <p className="text-sm text-red-600">{state.error}</p>}
          <button className="btn w-full py-3 text-base" disabled={pending || slugOk === false}>
            {pending ? "Criando seu sistema..." : "Criar meu sistema"}
          </button>
          <p className="text-center text-xs text-slate-500">Já vem com serviços, horários e planos de exemplo. Você ajusta tudo depois.</p>
        </form>
      )}
    </div>
  );
}
