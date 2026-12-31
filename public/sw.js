// Só mostra os avisos de pedido e abre a tela certa ao tocar. Não guarda páginas nem dados.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.split("?")[0] === url);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
