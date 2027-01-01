const FALLBACK_LOGO_URL =
  "https://hxcnvvdgwgeekmdkblxo.supabase.co/storage/v1/object/public/workshop-assets/icons/c4d244a0-fe96-11f1-97f8-0931fe97f525.jpg";

const CACHE_NAME = "workshops-pwa-v1";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./style.css",
  "./app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.hostname.includes("supabase.co")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && url.origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => cached || caches.match("./index.html"))
      )
  );
});

self.addEventListener("push", (event) => {
  let payload = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (_) {
      payload = { body: event.data.text() };
    }
  }

  const isDiscount = payload.type === "discount";
  const workshopIcon = payload.icon || FALLBACK_LOGO_URL;
  const workshopBadge = payload.badge || workshopIcon;

  const title =
    payload.title ||
    (isDiscount ? "عرض خصم جديد" : "حجز جديد");

  const defaultUrl = isDiscount
    ? `./index.html${payload.workshop_id ? `?workshop=${encodeURIComponent(payload.workshop_id)}` : ""}#discount-cards`
    : "./admin.html";

  const targetUrl = payload.url || defaultUrl;

  const options = {
    body:
      payload.body ||
      (isDiscount
        ? "تمت إضافة باقة خصم جديدة في الورشة."
        : "تم تأكيد حجز جديد في الورشة."),
    icon: workshopIcon,
    badge: workshopBadge,
    silent: false,
    vibrate: [200, 100, 200],
    tag: isDiscount
      ? `discount-${payload.workshop_id || "general"}-${Date.now()}`
      : "booking-notification",
    renotify: true,
    requireInteraction: true,
    dir: "rtl",
    lang: "ar",
    data: {
      url: targetUrl,
      type: isDiscount ? "discount" : "booking",
      workshop_id: payload.workshop_id || ""
    },
    actions: isDiscount
      ? [
          { action: "open", title: "عرض الخصم" },
          { action: "delete", title: "إغلاق" }
        ]
      : [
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
