self.addEventListener("install", (evento) => evento.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (evento) => evento.waitUntil(self.clients.claim()));

function caminhoAviso(destino) {
  if (destino === "/dashboard" || destino === "/inicio" || destino === "/retrospectiva") return destino;
  return "/feed";
}

self.addEventListener("push", (evento) => {
  let aviso = {};
  try {
    aviso = evento.data?.json() ?? {};
  } catch {
    // Alguns serviços de push podem entregar o evento sem JSON.
  }
  const { titulo, mensagem, destino, tag } = aviso;
  evento.waitUntil(self.registration.showNotification(titulo || "CHOPP BI", {
    body: mensagem || "Há novidades na festa.",
    icon: "/icon.png",
    tag,
    data: { destino: caminhoAviso(destino) },
  }));
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  const caminho = caminhoAviso(evento.notification.data?.destino);
  const endereco = new URL(caminho, self.location.origin).href;
  evento.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existente = janelas.find((janela) => janela.url === endereco);
    if (existente) await existente.focus();
    else await self.clients.openWindow(endereco);
  })());
});
