const FALLBACK_LOGO_URL =
  "https://hxcnvvdgwgeekmdkblxo.supabase.co/storage/v1/object/public/workshop-assets/icons/c4d244a0-fe96-11f1-97f8-0931fe97f525.jpg";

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
  const workshopIcon = payload.icon || FALLBACK_LOGO_URL;
  const targetUrl = payload.url || "./admin.html";

  const options = {
    body: payload.body || "تم تأكيد حجز جديد في الورشة.",
    icon: workshopIcon,
    silent: false,
    vibrate: [200, 100, 200],
    tag: "booking-notification",
    renotify: true,
    requireInteraction: true,
    dir: "rtl",
    lang: "ar",
    data: {
      url: targetUrl,
      workshop_id: payload.workshop_id || ""
    },
    actions: [
      { action: "open", title: "فتح" },
      { action: "reply", title: "رد" },
      { action: "delete", title: "حذف" }
    ]
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

self.addEventListener("notificationclick", (event) => {
  const action = event.action;
  const rawUrl = event.notification.data?.url || "./admin.html";

  event.notification.close();

  if (action === "delete") {
    return;
  }

  let finalUrl = rawUrl;
  if (action === "reply") {
    const separator = rawUrl.includes("?") ? "&" : "?";
    finalUrl = `${rawUrl}${separator}action=reply`;
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(finalUrl);
          }
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(finalUrl);
      }
    })
  );
});
