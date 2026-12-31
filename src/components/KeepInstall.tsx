// O navegador pode oferecer a instalação antes de o React carregar: guarda a oferta para o botão usar.
const KEEP_PROMPT = `window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();var m=document.querySelector("link[rel=manifest]");e.manifesto=m?m.href:"";window.__instalar=e;window.dispatchEvent(new Event("instalar-pronto"))})`;

export default function KeepInstall() {
  return <script dangerouslySetInnerHTML={{ __html: KEEP_PROMPT }} />;
}
