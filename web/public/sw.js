// Сервис-воркер: показывает push-уведомления, в том числе когда сайт закрыт.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch {
    data = null;
  }
  const title = (data && data.title) || "Белые Ночи";
  const body = (data && data.body) || "Новое уведомление";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: "chat", // одно уведомление вместо кучи
      renotify: true,
      icon: "/favicon.ico",
      data: { url: (data && data.url) || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
