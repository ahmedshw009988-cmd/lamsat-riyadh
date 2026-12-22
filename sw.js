self.addEventListener("push", (event) => {
  let payload = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_) {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || "حجز جديد — النور الساطع";
  const options = {
    body: payload.body || "تم تأكيد حجز جديد في الورشة.",
    icon: "./favicon.ico",
    badge: "./favicon.ico",
    vibrate: [200, 100, 200],
    tag: "booking-notification",
    renotify: true,
    dir: "rtl",
    lang: "ar",
    data: {
      url: payload.url || "./admin.html"
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "./admin.html";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(targetUrl);
          }
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
