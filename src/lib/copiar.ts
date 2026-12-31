/** Copia na hora do toque, antes de a tela trocar para o WhatsApp. */
export function copy(text: string) {
  const t = document.createElement("textarea");
  t.value = text;
  t.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  t.readOnly = true;
  document.body.append(t);
  t.select();
  t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* tenta o jeito novo abaixo */ }
  t.remove();
  if (!ok) navigator.clipboard?.writeText(text).catch(() => {});
}
