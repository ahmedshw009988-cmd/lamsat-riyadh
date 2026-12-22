self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (_) {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "حجز جديد!";
  const options = {
    body: data.body || "تم تأكيد حجز جديد في ورشتك.",
    icon: "./favicon.ico",
    badge: "./favicon.ico",
    vibrate: [200, 100, 200],
    dir: "rtl",
    lang: "ar",
    data: { url: data.url || "./admin.html" }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "./admin.html";
  event.waitUntil(clients.openWindow(targetUrl));
});
