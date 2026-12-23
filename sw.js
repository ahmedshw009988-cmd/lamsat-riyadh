const FALLBACK_LOGO_URL =
  "https://hxcnvvdgwgeekmdkblxo.supabase.co/storage/v1/object/public/workshop-assets/icons/logo.jpg";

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
  const baseBody = payload.body || "تم تأكيد حجز جديد في الورشة.";

  const options = {
    body: `${baseBody}\n[icon: ${workshopIcon}]`,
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
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});
