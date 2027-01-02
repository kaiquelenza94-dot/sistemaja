import { isShop } from "@/lib/comercio";
import { shopGate } from "@/lib/comercio-dados";
import { isNutri } from "@/lib/nutricao";
import { isLaw } from "@/lib/advocacia";
import { lawGate } from "@/lib/advocacia-dados";
import { isRealty } from "@/lib/imobiliaria";
import { realtyGate } from "@/lib/imobiliaria-dados";
import { isPet } from "@/lib/petshop";
import QRCode from "qrcode";
import { clinicGate } from "@/lib/clinica-dados";
import { isClinic } from "@/lib/clinica";
import { getSystem, systemUrl } from "@/lib/tenant";
import { createClient } from "@/lib/supabase/server";
import { saveSystemSocial } from "@/lib/actions/divulgacao";
import { svgDataUrl } from "@/lib/logo";
import { isGym } from "@/lib/musculacao";
import { isStudio } from "@/lib/estudio";
import { nicheEmoji } from "@/lib/vendas";
import { isFood } from "@/lib/restaurante";
import CopyButton from "@/components/CopyButton";

/** Tudo que o estabelecimento precisa para divulgar: site, página de links, QR code e textos prontos. */
export default async function Divulgar({ params }: PageProps<"/s/[slug]/admin/divulgar">) {
  const s = await getSystem((await params).slug);
  await clinicGate(s, ["recepcao"]);
  await realtyGate(s, ["gerente", "atendimento"]);
  if (isShop(s.niche_slug)) await shopGate(s, "dono");
  else await lawGate(s, ["socio", "secretaria"]);
  const supabase = await createClient();
  const { data: promo } = await supabase.from("campaigns").select("title, discount_pct, coupon").eq("system_id", s.id).eq("show_on_site", true).eq("active", true).limit(1).maybeSingle();
  const site = systemUrl(s.slug);
  const links = `${site}/links`;
  const studio = isStudio(s.niche_slug), food = isFood(s.niche_slug), clinic = isClinic(s.niche_slug), realty = isRealty(s.niche_slug), law = isLaw(s.niche_slug), gym = isGym(s.niche_slug), nutri = isNutri(s.niche_slug), pet = isPet(s.niche_slug), shop = isShop(s.niche_slug), cta = food || shop ? site : `${site}/${law ? "contato" : realty ? "imoveis" : gym ? "cadastro" : studio ? "experimental" : "agendar"}`;
  const qr = await QRCode.toString(cta, { type: "svg", margin: 1, color: { dark: "#0b1020", light: "#ffffff" } });
  const textos = shop ? [
    ["Bio do Instagram", `🛍️ ${s.tagline || s.name}\n📲 Veja os produtos e peça pelo WhatsApp\nVitrine 👇\n${links}`],
    ["Status do WhatsApp", `Os produtos da ${s.name} agora estão no site, com foto e preço. Escolha e mande o pedido em 1 minuto: ${site}`],
    ["Resposta automática do WhatsApp", `Oi! Obrigado por chamar a ${s.name} 😊 Enquanto a gente te atende, veja os produtos e os preços aqui: ${site}`],
    ["Para quem já é cliente", `Oi! Chegaram novidades na ${s.name}. Dá uma olhada e separe a sua: ${site}`],
  ] : pet ? [
    ["Bio do Instagram", `🐾 ${s.tagline || s.name}\n🛁 Banho, tosa e cuidado com hora marcada\nAgende aqui 👇\n${links}`],
    ["Status do WhatsApp", `Agenda aberta na ${s.name}! Cadastre o seu pet, veja o preço pelo porte e escolha o horário: ${cta}`],
    ["Resposta automática do WhatsApp", `Oi! Obrigado por chamar a ${s.name} 🐶🐱 Para ver o preço certo do seu pet e marcar em 1 minuto: ${cta}`],
    ["Para quem já é cliente", `Oi! Agora você acompanha tudo do seu pet na ${s.name}: carteirinha de vacina, fotos, pacotes e até a etapa do banho ao vivo. Crie o seu acesso: ${site}/cadastro`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Agende: ${cta}`]] : []),
  ] : nutri ? [
    ["Bio do Instagram", `🥗 ${s.tagline || s.name}\n📲 Diário alimentar com proteína e calorias\nComece por aqui 👇\n${links}`],
    ["Status do WhatsApp", `Você sabe quanta proteína comeu hoje? Na ${s.name} você anota as refeições no celular e vê na hora: ${site}/diario`],
    ["Para quem já é cliente", `Oi! O seu diário alimentar da ${s.name} está pronto. Anote o que comer e a gente acompanha por aqui: ${site}/diario`],
    ["Para marcar consulta", `A agenda da ${s.name} está aberta. Escolha o dia e o horário: ${site}/agendar`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Agende: ${site}/agendar`]] : []),
  ] : law ? [
    ["Bio do Instagram", `⚖️ ${s.name}\nAdvocacia\nInformações e contato 👇\n${links}`],
    ["Status do WhatsApp", `A ${s.name} tem um novo canal de contato. Conheça as áreas de atuação e fale com a equipe: ${site}`],
    ["Resposta automática do WhatsApp", `Olá! Você falou com a ${s.name}. Para agilizar o atendimento, deixe o seu nome e o assunto aqui, sem detalhes sigilosos: ${cta}. Se recebeu uma intimação, diga a data em que ela chegou.`],
    ["Para quem já é cliente", `Olá! Agora você acompanha o seu processo, os compromissos e os documentos na área do cliente da ${s.name}. Peça o seu convite à equipe. Depois é só entrar em ${site}/entrar`],
  ] : realty ? [
    ["Bio do Instagram", `🏠 ${s.tagline || s.name}\n🔑 Compra, venda e aluguel\nVeja os imóveis 👇\n${links}`],
    ["Status do WhatsApp", `Procurando imóvel? Veja as fotos e os valores no site da ${s.name} e já escolha o dia da visita: ${cta}`],
    ["Resposta automática do WhatsApp", `Olá! Obrigado por falar com a ${s.name}. Enquanto um corretor te atende, veja os imóveis disponíveis: ${cta}`],
    ["Para captar proprietários", `Quer vender ou alugar o seu imóvel? A ${s.name} avalia, fotografa e anuncia. Deixe o contato aqui: ${site}/anunciar`],
    ["Para inquilinos e proprietários", `Agora você acompanha aluguel, contrato e repasse pelo site da ${s.name}. Peça o seu convite e entre em ${site}/entrar`],
  ] : food ? [
    ["Bio do Instagram", `🍽️ ${s.tagline || s.name}\n🛵 Peça direto com a gente, sem app\nCardápio e pedido 👇\n${links}`],
    ["Status do WhatsApp", `Já estamos aceitando pedidos! Veja o cardápio com fotos e peça em 1 minuto: ${cta}`],
    ["Resposta automática do WhatsApp", `Oi! Obrigado por chamar a ${s.name} 😊 Para agilizar, faça o pedido pelo nosso cardápio: ${cta}`],
    ["Para quem pede pelo aplicativo", `Peça direto com a ${s.name} e junte selos que viram desconto. O cardápio é o mesmo e o pedido vem direto para a nossa cozinha: ${cta}`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Peça aqui: ${cta}`]] : []),
  ] : gym ? [
    ["Bio do Instagram", `🏋️ ${s.tagline || s.name}\n📲 Seu treino da semana montado em 1 minuto\nComece agora 👇\n${links}`],
    ["Status do WhatsApp", `Quer treinar e não sabe por onde começar? No ${s.name} você diz o objetivo e os dias, e o app monta a semana e ensina cada exercício: ${cta}`],
    ["Para quem quer emagrecer", `Quer emagrecer e não sabe o que fazer na academia? O ${s.name} monta o seu treino com musculação e cardio, e um boneco mostra como fazer cada exercício: ${cta}`],
    ["Para quem quer ganhar massa", `Chega de treinar sem saber se está certo. O ${s.name} divide os músculos nos seus dias, mostra onde cada exercício pega e guarda as suas cargas: ${cta}`],
    ["Para os clientes indicarem", `Estou treinando com o ${s.name}: ele monta a semana e mostra como fazer cada exercício. Entra também: ${cta}`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Comece por aqui: ${cta}`]] : []),
  ] : studio ? [
    ["Bio do Instagram", `💪 ${s.tagline || s.name}\n📲 Treino, aulas e evolução no app\nAula experimental 👇\n${links}`],
    ["Status do WhatsApp", `Vagas abertas na ${s.name}! Peça a sua aula experimental em 1 minuto: ${cta}`],
    ["Para ex-alunos", `Oi! A ${s.name} está de cara nova: agora você tem treino, avaliação física e reserva de aulas no celular. Que tal voltar com uma aula por nossa conta? ${cta}`],
    ["Para os alunos indicarem", `Treino na ${s.name} e estou gostando muito! Marca uma aula experimental e vem comigo: ${cta}`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Comece por aqui: ${cta}`]] : []),
  ] : clinic ? [
    ["Bio do Instagram", `🩺 ${s.tagline || s.name}\n📅 Marque a sua consulta online 👇\n${links}`],
    ["Status do WhatsApp", `Agenda aberta na ${s.name}. Escolha o profissional e o horário em 1 minuto: ${cta}`],
    ["Resposta automática do WhatsApp", `Olá! Obrigado por falar com a ${s.name}. Para marcar, escolha o melhor horário aqui: ${cta}. Em caso de emergência, ligue 192 ou procure um pronto-socorro.`],
    ["Para quem já é paciente", `Olá! Agora a ${s.name} tem agendamento online. Na sua área você também encontra receitas, pedidos de exame e recibos. ${site}/entrar?cadastro=1`],
  ] : [
    ["Bio do Instagram", `${nicheEmoji(s.niche_slug)} ${s.tagline || s.name}\n📅 Agende online 👇\n${links}`],
    ["Status do WhatsApp", `Agenda aberta na ${s.name}! Escolha o seu horário em 1 minuto: ${site}/agendar`],
    ["Para quem já é cliente", `Oi! Agora a ${s.name} tem agendamento online: você escolhe o dia, o horário e o profissional, e recebe a confirmação no WhatsApp. ${site}/agendar`],
    ...(promo ? [["Promoção ativa", `🎁 ${promo.title}${promo.discount_pct ? `: ${promo.discount_pct}% de desconto` : ""}${promo.coupon ? ` com o cupom ${promo.coupon}` : ""}. Agende: ${site}/agendar`]] : []),
  ];
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-2">
        {[["Seu site", site, law ? "Áreas de atuação, advogados com OAB, formulário de contato e área do cliente. Nenhum dado de processo." : realty ? "Busca de imóveis com fotos e valores, pedido de visita, simulador, corretores e atendente automático." : food ? "Cardápio com fotos, carrinho, entrega, retirada e pagamento." : gym ? "Apresentação do app, exemplo de semana, exercícios com o boneco, planos e cadastro." : studio ? "Grade de aulas, planos, professores e pedido de aula experimental." : clinic ? "Profissionais com registro, serviços, convênios, unidades e agendamento online. Nenhum dado de paciente." : pet ? "Serviços com preço pelo porte, planos, avaliações, hotel, agendamento online e área do tutor." : "Serviços, preços, planos, avaliações e agendamento online."], ["Página de links (bio)", links, law ? "Para a bio do Instagram: contato, seu site, WhatsApp, área do cliente e como chegar." : realty ? "Para a bio do Instagram: ver imóveis, anunciar imóvel, seu site, WhatsApp, área do cliente e como chegar." : food ? "Para a bio do Instagram: cardápio, WhatsApp, promoção e como chegar." : gym ? "Para a bio do Instagram: montar o treino, seu site, planos, WhatsApp e entrar na conta." : studio ? "Para a bio do Instagram: aula experimental, seu site, grade, planos, WhatsApp e app do aluno." : clinic ? "Para a bio do Instagram: marcar consulta, seu site, WhatsApp, área do paciente e como chegar." : "Para a bio do Instagram: agendar, seu site, WhatsApp, planos, promoção e como chegar."]].map(([t, u, d]) => (
          <div key={t} className="card space-y-2">
            <h2 className="font-bold">{t}</h2>
            <p className="text-sm text-slate-500">{d}</p>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 pl-3 text-sm">
              <span className="flex-1 truncate">{u.replace(/^https?:\/\//, "")}</span>
              <CopyButton text={u} label="Copiar" className="btn px-3 py-1.5 text-xs" />
              <a href={u} target="_blank" className="btn-outline px-3 py-1.5 text-xs">Abrir</a>
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="card space-y-2 text-center">
          <h2 className="font-bold">{food ? "QR code do cardápio" : law ? "QR code do contato" : realty ? "QR code dos imóveis" : "QR code para o balcão"}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={svgDataUrl(qr)} alt={food ? "QR code do cardápio" : law ? "QR code do contato" : realty ? "QR code dos imóveis" : gym ? "QR code para criar a conta" : studio ? "QR code da aula experimental" : "QR code para agendar"} className="mx-auto w-48 rounded-xl bg-white p-2" />
          <p className="text-xs text-slate-500">{food ? "Imprima e coloque na sacola, no panfleto e na vitrine. O QR code de cada mesa fica em Mesas e comandas." : law ? "Imprima e coloque na recepção, no cartão ou no papel timbrado. Leva direto para o formulário de contato." : realty ? "Imprima e coloque na vitrine, na placa e no panfleto. Leva direto para a busca de imóveis." : gym ? "Imprima ou poste. Leva direto para a criação da conta." : studio ? "Imprima e cole na recepção ou na vitrine. Leva direto para o pedido de aula experimental." : "Imprima e cole no balcão ou na recepção. Leva direto para o agendamento."}</p>
          <a href={svgDataUrl(qr)} download={`qrcode-${s.slug}.svg`} className="btn-outline px-3 py-1.5 text-xs">Baixar QR code</a>
        </div>
        <div className="card space-y-3">
          <h2 className="font-bold">Textos prontos para copiar</h2>
          {textos.map(([t, x]) => (
            <div key={t} className="space-y-1 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between gap-2"><b className="text-sm">{t}</b><CopyButton text={x} label="Copiar" /></div>
              <p className="whitespace-pre-line text-sm text-slate-500">{x}</p>
            </div>
          ))}
        </div>
      </div>
      {law && <p className="card text-sm text-slate-500">Publicidade de advogado segue o Provimento 205/2021 da OAB: só informação, com discrição. Não anuncie preço, desconto, consulta grátis nem resultado de casos, e não mande mensagem em massa para quem não pediu. Os textos acima já seguem isso. Confira também as regras da sua seccional.</p>}
      {clinic && <p className="card text-sm text-slate-500">Antes de anunciar, confira as regras de publicidade do seu conselho (CFM, CFO, CFP e outros). Em geral a divulgação deve trazer nome, registro e especialidade, sem prometer resultado.</p>}
      <form action={saveSystemSocial} className="card grid gap-3 sm:grid-cols-3">
        <input type="hidden" name="system_id" value={s.id} />
        <h2 className="font-bold sm:col-span-3">Suas redes (aparecem no site e na página de links)</h2>
        <div><label className="label">WhatsApp</label><input name="whatsapp" defaultValue={s.whatsapp ?? ""} placeholder="(11) 90000-0000" className="input" /></div>
        <div><label className="label">Instagram</label><input name="instagram" defaultValue={s.instagram ? `@${s.instagram}` : ""} placeholder="@seunegocio" className="input" /></div>
        <div><label className="label">Frase do site</label><input name="tagline" defaultValue={s.tagline ?? ""} className="input" /></div>
        <div className="sm:col-span-3 text-right"><button className="btn">Salvar</button></div>
      </form>
    </div>
  );
}
