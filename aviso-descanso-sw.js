/*
 * Aviso de fin de descanso (parte del service worker; lo carga vite.config.js
 * con importScripts). La página se congela al minuto de estar oculta, así que
 * la cuenta atrás se lleva AQUÍ: `waitUntil` mantiene vivo el service worker
 * hasta el final (Chrome lo permite hasta 5 min por mensaje; el descanso más
 * largo del plan son 3).
 *
 * Mensajes desde src/utiles/avisoDescanso.js:
 *   descanso-programar { fin, texto, prueba }  · sustituye al anterior
 *   descanso-ya        { fin, texto, prueba }  · refuerzo de la página
 *   descanso-cancelar                          · «Saltar», finalizar…
 *   descanso-visto                             · Jose ya ha vuelto a la app
 */
(() => {
  const ETIQUETA = "forja-descanso";
  let espera = null; // { id, soltar }
  let ultimoAvisado = null;

  const anular = () => {
    if (!espera) return;
    clearTimeout(espera.id);
    espera.soltar();
    espera = null;
  };

  const cerrar = async () => {
    for (const n of await self.registration.getNotifications({ tag: ETIQUETA })) n.close();
  };

  const avisar = async ({ fin, texto, prueba }) => {
    if (ultimoAvisado === fin) return;
    ultimoAvisado = fin;
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Con la app delante ya se ve «¡Ya!» y vibra: no hace falta notificación.
    if (!prueba && ventanas.some((v) => v.visibilityState === "visible")) return;
    await self.registration.showNotification(prueba ? "Prueba: el aviso funciona" : "¡Ya! Siguiente serie", {
      body: texto || "Descanso terminado",
      tag: ETIQUETA,
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 150, 300, 150, 600],
      icon: "iconos/icono-192.png",
      badge: "iconos/icono-monocromo-512.png",
      timestamp: fin,
    });
  };

  self.addEventListener("message", (e) => {
    const m = e.data;
    if (m?.tipo === "descanso-programar") {
      anular();
      e.waitUntil(cerrar());
      e.waitUntil(new Promise((soltar) => {
        const id = setTimeout(() => {
          espera = null;
          avisar(m).catch(() => {}).then(soltar);
        }, Math.max(0, m.fin - Date.now()));
        espera = { id, soltar };
      }));
    } else if (m?.tipo === "descanso-ya") {
      anular();
      e.waitUntil(avisar(m).catch(() => {}));
    } else if (m?.tipo === "descanso-cancelar") {
      anular();
      e.waitUntil(cerrar());
    } else if (m?.tipo === "descanso-visto") {
      e.waitUntil(cerrar());
    }
  });

  self.addEventListener("notificationclick", (e) => {
    if (e.notification.tag !== ETIQUETA) return;
    e.notification.close();
    e.waitUntil((async () => {
      const [ventana] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (ventana) await ventana.focus();
      else await self.clients.openWindow("./");
    })());
  });
})();
