// 1. إعداد الاتصال بـ Supabase ومعرّف الورشة
const SUPABASE_URL = 'https://hxcnvvdgwgeekmdkblxo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_XNUxOuEz5CCDknGvQU1miQ_ASTL94Ei';

// اسم دالة Edge Function في Supabase لإرسال إشعارات Web Push عند تأكيد الحجز
const PUSH_EDGE_FUNCTION_NAME = 'clever-responder';

// اختياري: ضعي هنا رابط Webhook إذا أردتِ إشعاراً تلقائياً في الخلفية فور إتمام الحجز
const BOOKING_WEBHOOK_URL = '';

// أيقونات احتياطية حسب معرّف الورشة + أيقونة افتراضية (تُستخدم إذا لم يضف صاحب الورشة شعاراً في الإعدادات)
const WORKSHOP_ICONS = {
  'f7efd1c9-e13e-46aa-a367-f7b7224b4f72': 'https://hxcnvvdgwgeekmdkblxo.supabase.co/storage/v1/object/public/workshop-assets/icons/logo.jpg'
};
const DEFAULT_WORKSHOP_ICON = 'https://hxcnvvdgwgeekmdkblxo.supabase.co/storage/v1/object/public/workshop-assets/icons/logo.jpg';

const DEFAULT_TRACKING_STEPS = [
  'تم تأكيد الحجز',
  'تم استلام السيارة في الورشة',
  'الفحص الفني والكمبيوتر',
  'جاري تنفيذ أعمال الصيانة',
  'الفحص النهائي وتجربة القيادة',
  'السيارة جاهزة للتسليم'
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getRawWorkshopParam() {
  const params = new URLSearchParams(window.location.search);
  return {
    explicitId: (params.get('workshop') || params.get('workshop_id') || '').trim(),
    shortCode: (params.get('w') || '').trim()
  };
}

function getInitialWorkshopId() {
  const { explicitId, shortCode } = getRawWorkshopParam();
  if (explicitId) return explicitId;
  if (UUID_REGEX.test(shortCode)) return shortCode;
  return shortCode;
}

let WORKSHOP_ID = getInitialWorkshopId();
let workshopManagerPhone = '';
let currentWorkshopName = '';
let currentWorkshopLogo = '';
let currentTrackingSteps = Array.isArray(window.workshopTrackingSteps) && window.workshopTrackingSteps.length > 0
  ? [...window.workshopTrackingSteps]
  : [...DEFAULT_TRACKING_STEPS];

function normalizeTrackingSteps(raw) {
  if (!Array.isArray(raw)) return [...DEFAULT_TRACKING_STEPS];
  const cleaned = raw
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        return String(item.label || item.title || item.name || '').trim();
      }
      return '';
    })
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_TRACKING_STEPS];
}

function getWorkshopIconUrl() {
  if (currentWorkshopLogo && isSafeMediaUrl(currentWorkshopLogo)) {
    return currentWorkshopLogo.trim();
  }
  if (WORKSHOP_ID && WORKSHOP_ICONS[WORKSHOP_ID] && isSafeMediaUrl(WORKSHOP_ICONS[WORKSHOP_ID])) {
    return WORKSHOP_ICONS[WORKSHOP_ID].trim();
  }
  return DEFAULT_WORKSHOP_ICON;
}

let supabaseClient = null;
try {
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
} catch (_) {
  supabaseClient = null;
}

async function resolveWorkshopIdIfNeeded() {
  if (!supabaseClient) return WORKSHOP_ID;

  const { explicitId, shortCode } = getRawWorkshopParam();
  if (explicitId) {
    WORKSHOP_ID = explicitId;
    return WORKSHOP_ID;
  }

  if (UUID_REGEX.test(shortCode)) {
    WORKSHOP_ID = shortCode;
    return WORKSHOP_ID;
  }

  if (shortCode) {
    const suffixMatch = shortCode.match(/([a-z0-9]{4,8})$/i);
    const suffix = suffixMatch ? suffixMatch[1].toLowerCase() : '';
    if (suffix) {
      try {
        const { data, error } = await supabaseClient
          .from('workshops')
          .select('id, name');
        if (!error && Array.isArray(data)) {
          const matched = data.find((row) =>
            String(row.id || '').toLowerCase().endsWith(suffix)
          );
          if (matched?.id) {
            WORKSHOP_ID = matched.id;
            return WORKSHOP_ID;
          }
        }
      } catch (_) {}
    }
  }

  return WORKSHOP_ID;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text == null ? '' : String(text);
  return div.innerHTML;
}

function isSafeMediaUrl(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function cleanPhoneNumber(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits;
}

// تسجيل زيارة للورشة مرة واحدة لكل جلسة فتح في المتصفح
async function recordWorkshopVisitOnce() {
  if (!supabaseClient || !WORKSHOP_ID) return;
  const sessionKey = `ws_visit_recorded_${WORKSHOP_ID}`;
  try {
    if (sessionStorage.getItem(sessionKey)) return;
    const { error } = await supabaseClient.rpc('increment_workshop_visits', {
      p_workshop_id: WORKSHOP_ID
    });
    if (!error) {
      sessionStorage.setItem(sessionKey, '1');
    }
  } catch (_) {}
}

function playBookingAlertSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch (_) {}
}

function triggerPhoneNotification(titleText, bodyText) {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(titleText, { body: bodyText });
    } catch (_) {}
  } else if (Notification.permission !== 'denied') {
    Notification.requestPermission()
      .then((perm) => {
        if (perm === 'granted') {
          try {
            new Notification(titleText, { body: bodyText });
          } catch (_) {}
        }
      })
      .catch(() => {});
  }
}

function showInstantBookingToast(messageText) {
  let toast = document.getElementById('instantBookingToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'instantBookingToast';
    toast.style.cssText = [
      'position:fixed',
      'top:16px',
      'left:16px',
      'right:16px',
      'max-width:460px',
      'margin:0 auto',
      'z-index:9999',
      'background:#18181b',
      'color:#ffffff',
      'border:1px solid #f97316',
      'border-radius:14px',
      'padding:14px 16px',
      'box-shadow:0 12px 30px rgba(0,0,0,0.45)',
      'font-size:14px',
      'line-height:1.6',
      'display:flex',
      'justify-content:space-between',
      'align-items:flex-start',
      'gap:10px'
    ].join(';');
    document.body.appendChild(toast);
  }

  toast.innerHTML = `
    <div>
      <strong style="color:#fbbf24; display:block; margin-bottom:2px;">إشعار حجز جديد</strong>
      <span>${escapeHtml(messageText)}</span>
    </div>
    <button type="button" aria-label="إغلاق" style="background:transparent;color:#a1a1aa;border:none;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;">×</button>
  `;
  toast.style.display = 'flex';

  const closeBtn = toast.querySelector('button');
  if (closeBtn) {
    closeBtn.onclick = () => {
      toast.style.display = 'none';
    };
  }

  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.style.display = 'none';
  }, 8000);
}

async function sendBackgroundBookingWebhook(payload) {
  if (!BOOKING_WEBHOOK_URL || !isSafeMediaUrl(BOOKING_WEBHOOK_URL)) return;
  try {
    await fetch(BOOKING_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (_) {}
}

async function sendPushNotificationForBooking(pushPayload) {
  if (!supabaseClient || !PUSH_EDGE_FUNCTION_NAME) return;
  try {
    const iconUrl = pushPayload?.icon || getWorkshopIconUrl();
    await supabaseClient.functions.invoke(PUSH_EDGE_FUNCTION_NAME, {
      body: {
        ...pushPayload,
        icon: iconUrl
      }
    });
  } catch (_) {}
}

// 1.3 عرض بطاقات العروض والخصم الفعالة من جدول discount_cards حسب الورشة
async function loadWorkshopDiscountCards() {
  if (!supabaseClient || !WORKSHOP_ID) return;
  const cardsGrid = document.getElementById('dynamicDiscountCardsGrid');
  if (!cardsGrid) return;

  try {
    const { data, error } = await supabaseClient
      .from('discount_cards')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .eq('is_active', true)
      .order('id', { ascending: false });

    if (error) return;
    const cards = Array.isArray(data) ? data : [];

    if (cards.length === 0) {
      cardsGrid.innerHTML = '';
      return;
    }

    cardsGrid.innerHTML = cards.map((card) => {
      const safeCode = card.code ? escapeHtml(card.code) : '';
      const safeTitle = escapeHtml(card.title || '');
      const safeDiscount = escapeHtml(card.discount_text || '');
      return `
        <div style="position:relative; background:#141417; border:1px solid #27272a; border-top:4px solid #f97316; border-radius:18px; padding:22px 20px 18px; display:flex; flex-direction:column; justify-content:space-between; gap:14px; box-shadow:0 12px 28px rgba(0,0,0,0.38);">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <span style="display:inline-flex; align-items:center; gap:6px; background:rgba(249,115,22,0.12); color:#fb923c; border:1px solid rgba(249,115,22,0.28); font-size:11px; font-weight:800; padding:4px 10px; border-radius:8px;">
              عرض خاص
            </span>
            <div style="background:linear-gradient(135deg, #f97316, #ea580c); color:#09090b; font-weight:900; font-size:15px; padding:6px 14px; border-radius:12px; line-height:1.1; box-shadow:0 6px 16px rgba(249,115,22,0.28);">
              ${safeDiscount}
            </div>
          </div>

          <div>
            <h3 style="color:#ffffff; font-size:18px; font-weight:900; margin:0 0 6px; line-height:1.4;">${safeTitle}</h3>
            <div style="color:#a1a1aa; font-size:12px; display:flex; align-items:center; gap:6px;">
              <span>${card.expires_at ? `ينتهي العرض: <strong style="color:#fbbf24;">${escapeHtml(card.expires_at)}</strong>` : ''}</span>
            </div>
          </div>

          <div style="background:#0c0c0f; border:1px dashed #3f3f46; border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            ${
              safeCode
                ? `<button type="button" class="copy-promo-btn" data-code="${safeCode}" title="اضغط لنسخ كود العرض" style="font-family:monospace; color:#fbbf24; font-weight:800; font-size:13px; background:transparent; border:none; padding:0; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                    <span>كود: <strong>${safeCode}</strong></span>
                    <span style="font-family:'Cairo',sans-serif; font-size:11px; background:#1f1f24; color:#e4e4e7; padding:2px 8px; border-radius:6px;">نسخ</span>
                  </button>`
                : `<span></span>`
            }
            <a
              href="#booking"
              class="claim-offer-btn"
              data-title="${safeTitle}"
              data-discount="${safeDiscount}"
              data-code="${safeCode}"
              style="background:#f97316; color:#09090b; font-size:12px; font-weight:900; padding:6px 12px; border-radius:8px; text-decoration:none; transition:0.2s;"
            >
              استفد من العرض
            </a>
          </div>
        </div>
      `;
    }).join('');

    cardsGrid.querySelectorAll('.copy-promo-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const codeToCopy = btn.getAttribute('data-code') || '';
        if (!codeToCopy) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(codeToCopy);
          }
          const origHtml = btn.innerHTML;
          btn.innerHTML = `<span style="color:#34d399;">✔ تم نسخ الكود: ${escapeHtml(codeToCopy)}</span>`;
          setTimeout(() => {
            btn.innerHTML = origHtml;
          }, 1800);
        } catch (_) {}
      });
    });

    cardsGrid.querySelectorAll('.claim-offer-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const offerTitle = btn.getAttribute('data-title') || '';
        const offerDiscount = btn.getAttribute('data-discount') || '';
        const offerCode = btn.getAttribute('data-code') || '';
        const notesEl = document.getElementById('notes');
        const bookingSection = document.getElementById('booking');

        const offerSummary = [
          'استفادة من عرض:',
          offerTitle,
          offerDiscount ? `(${offerDiscount})` : '',
          offerCode ? `- كود: ${offerCode}` : ''
        ]
          .filter(Boolean)
          .join(' ');

        if (notesEl && offerSummary) {
          const existing = notesEl.value.trim();
          if (!existing.includes(offerTitle)) {
            notesEl.value = existing ? `${existing}\n${offerSummary}` : offerSummary;
          }
        }

        if (bookingSection) {
          bookingSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });
  } catch (_) {}
}

// 1.4 عرض الخدمات الديناميكية من جدول services وتعبئة قوائم الحجز والتقييم حسب الورشة
async function loadWorkshopServices() {
  if (!supabaseClient || !WORKSHOP_ID) return;
  const servicesGrid = document.getElementById('dynamicServicesGrid');
  const serviceSelect = document.getElementById('serviceType');
  const reviewServiceSelect = document.getElementById('revService');

  try {
    const { data, error } = await supabaseClient
      .from('services')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .order('id', { ascending: false });

    if (error) return;
    const items = Array.isArray(data) ? data : [];

    if (servicesGrid) {
      if (items.length === 0) {
        servicesGrid.innerHTML = '';
      } else {
        servicesGrid.innerHTML = items.map((srv) => `
          <div class="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <h3 class="text-base font-bold text-white">${escapeHtml(srv.title)}</h3>
              ${srv.description ? `<p class="text-zinc-400 text-xs mt-2 leading-relaxed">${escapeHtml(srv.description)}</p>` : ''}
            </div>
            ${srv.price ? `<div class="text-orange-400 font-bold text-sm mt-3">${escapeHtml(srv.price)}</div>` : ''}
          </div>
        `).join('');
      }
    }

    if (items.length > 0) {
      const optionsHtml = items
        .map((srv) => `<option value="${escapeHtml(srv.title)}">${escapeHtml(srv.title)}</option>`)
        .join('');

      if (serviceSelect) {
        serviceSelect.innerHTML = `<option value="" disabled selected>اختر الخدمة المطلوبة</option>${optionsHtml}`;
      }
      if (reviewServiceSelect) {
        reviewServiceSelect.innerHTML = `<option value="" disabled selected>اختر الخدمة</option>${optionsHtml}`;
      }
    }
  } catch (_) {}
}

// 1.5 عرض معرض الصور والفيديوهات الديناميكي من جدول media_gallery حسب الورشة
const dynamicGalleryGrid = document.getElementById('dynamicGalleryGrid');

async function loadWorkshopGallery() {
  if (!dynamicGalleryGrid || !supabaseClient || !WORKSHOP_ID) return;

  try {
    const { data, error } = await supabaseClient
      .from('media_gallery')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .order('id', { ascending: false });

    if (error) {
      dynamicGalleryGrid.innerHTML =
        '<p class="text-zinc-400 text-sm col-span-full">تعذر تحميل معرض الصور والفيديوهات حالياً.</p>';
      return;
    }

    const filteredItems = Array.isArray(data) ? data : [];

    if (filteredItems.length === 0) {
      dynamicGalleryGrid.innerHTML = '';
      return;
    }

    dynamicGalleryGrid.innerHTML = filteredItems
      .map((item) => {
        const safeUrl = isSafeMediaUrl(item.media_url) ? item.media_url.trim() : '';
        const mediaBlock =
          item.media_type === 'video'
            ? `
          <div class="aspect-video bg-zinc-950" style="aspect-ratio: 16 / 9; overflow: hidden;">
            <video controls preload="metadata" class="w-full h-full object-cover" style="width: 100%; height: 100%; object-fit: cover; display: block;">
              <source src="${escapeHtml(safeUrl)}" type="video/mp4">
              متصفحك لا يدعم تشغيل الفيديو.
            </video>
          </div>
        `
            : `
          <div class="h-52 bg-zinc-950 overflow-hidden" style="height: 210px; overflow: hidden;">
            <img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(item.title || '')}" loading="lazy" class="w-full h-full object-cover" style="width: 100%; height: 100%; object-fit: cover; display: block;">
          </div>
        `;

        return `
        <div class="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col">
          ${mediaBlock}
          <div class="p-4 flex-1 flex flex-col justify-between">
            <div>
              ${item.category ? `<span class="text-xs text-orange-400 font-bold">${escapeHtml(item.category)}</span>` : ''}
              <h3 class="text-base font-bold text-white mt-1">${escapeHtml(item.title || '')}</h3>
              ${item.description ? `<p class="text-zinc-400 text-xs mt-1 leading-relaxed">${escapeHtml(item.description)}</p>` : ''}
            </div>
          </div>
        </div>
      `;
      })
      .join('');
  } catch (_) {
    dynamicGalleryGrid.innerHTML =
      '<p class="text-zinc-400 text-sm col-span-full">تعذر تحميل المعرض بسبب مشكلة في الاتصال.</p>';
  }
}

// 1.6 تحميل إعدادات الورشة وموقعها على خريطة جوجل ومراحل التتبع من جدول workshop_settings
const openGoogleMapsBtn = document.getElementById('openGoogleMapsBtn');
const mapLocationLabel = document.getElementById('mapLocationLabel');

function buildGoogleMapsLink(rawLocationOrUrl) {
  const val = String(rawLocationOrUrl || '').trim();
  if (!val) return null;

  if (isSafeMediaUrl(val)) {
    return val;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(val)}`;
}

async function loadWorkshopSettings() {
  if (!supabaseClient || !WORKSHOP_ID) return;

  try {
    const { data, error } = await supabaseClient
      .from('workshop_settings')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .maybeSingle();

    if (error || !data) {
      currentTrackingSteps = [...DEFAULT_TRACKING_STEPS];
      return;
    }

    currentTrackingSteps = normalizeTrackingSteps(data.tracking_steps);
    window.workshopTrackingSteps = currentTrackingSteps;

    const wLogo = String(data.logo_url || data.icon_url || '').trim();
    if (wLogo && isSafeMediaUrl(wLogo)) {
      currentWorkshopLogo = wLogo;
    }

    const wName = String(data.workshop_name || data.name || '').trim();
    if (wName) {
      currentWorkshopName = wName;
      document.title = wName;
      document.querySelectorAll('[data-workshop-name], .workshop-name-text').forEach((el) => {
        el.textContent = wName;
      });
    }

    const wTagline = String(data.tagline || data.subtitle || '').trim();
    if (wTagline) {
      document.querySelectorAll('[data-workshop-tagline]').forEach((el) => {
        el.textContent = wTagline;
      });
    }

    const wHeroBadge = String(data.hero_badge || '').trim();
    if (wHeroBadge) {
      document.querySelectorAll('[data-workshop-badge]').forEach((el) => {
        el.textContent = wHeroBadge;
      });
    }

    const wHeroTitle = String(data.hero_title || '').trim();
    if (wHeroTitle) {
      document.querySelectorAll('[data-workshop-hero-title]').forEach((el) => {
        el.textContent = wHeroTitle;
      });
    }

    const wHeroDesc = String(data.hero_desc || '').trim();
    if (wHeroDesc) {
      document.querySelectorAll('[data-workshop-hero-desc]').forEach((el) => {
        el.textContent = wHeroDesc;
      });
    }

    const wPhone = String(data.phone || data.whatsapp || '').trim();
    if (wPhone) {
      const digits = cleanPhoneNumber(wPhone);
      workshopManagerPhone = digits;
      const phoneEl = document.getElementById('footerPhoneLink');
      const waEl = document.getElementById('footerWhatsappLink');
      if (phoneEl) {
        phoneEl.textContent = wPhone;
        if (digits) phoneEl.href = `tel:+${digits}`;
      }
      if (waEl && digits) {
        waEl.href = `https://wa.me/${digits}`;
      }
    }

    if (data.location_label) {
      if (mapLocationLabel) mapLocationLabel.textContent = data.location_label;
      document.querySelectorAll('[data-workshop-location], .workshop-location-text').forEach((el) => {
        el.textContent = data.location_label;
      });
    }

    const mapsLink = buildGoogleMapsLink(data.map_url || data.location_label);
    if (mapsLink && openGoogleMapsBtn && isSafeMediaUrl(mapsLink)) {
      openGoogleMapsBtn.href = mapsLink;
    }
  } catch (_) {}
}

// 2. إرسال حجز جديد إلى Supabase مرتبط بالورشة مع إشعار فوري وصوت وإشعار هاتف وخلفية
const bookingForm = document.getElementById('bookingForm');
const submitBtn = document.getElementById('submitBtn');
const bookingResult = document.getElementById('bookingResult');
const bookingDateInput = document.getElementById('bookingDate');

if (bookingDateInput) {
  const today = new Date().toISOString().split('T')[0];
  bookingDateInput.min = today;
}

if (bookingForm) {
  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabaseClient || !WORKSHOP_ID) {
      alert('تعذر الاتصال بقاعدة البيانات حالياً.');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'جاري حفظ الحجز...';
    }

    const randomCode = 'TP-' + Math.floor(1000 + Math.random() * 9000);

    const newBooking = {
      workshop_id: WORKSHOP_ID,
      booking_code: randomCode,
      customer_name: document.getElementById('customerName').value.trim(),
      phone: document.getElementById('customerPhone').value.trim(),
      car_model: document.getElementById('carModel').value.trim(),
      service_type: document.getElementById('serviceType').value,
      booking_date: document.getElementById('bookingDate').value,
      notes: document.getElementById('notes').value.trim(),
      status_step: 1
    };

    try {
      const { error } = await supabaseClient
        .from('bookings')
        .insert([newBooking]);

      if (error) {
        alert('حدث خطأ أثناء الحجز: ' + error.message);
      } else {
        const workshopLabel = currentWorkshopName || WORKSHOP_ID;
        const workshopIcon = getWorkshopIconUrl();
        const noticeLines = [
          `إشعار حجز جديد (${workshopLabel})`,
          `العميل: ${newBooking.customer_name}`,
          `الجوال: ${newBooking.phone}`,
          `السيارة: ${newBooking.car_model}`,
          `الخدمة: ${newBooking.service_type}`,
          `التاريخ: ${newBooking.booking_date}`,
          `كود التتبع: ${newBooking.booking_code}`
        ].join('\n');

        const summaryText = `تم تسجيل حجز جديد باسم ${newBooking.customer_name} للسيارة (${newBooking.car_model}) بكود ${newBooking.booking_code}.`;

        showInstantBookingToast(summaryText);
        playBookingAlertSound();
        triggerPhoneNotification(workshopLabel, summaryText);

        await sendPushNotificationForBooking({
          workshop_id: WORKSHOP_ID,
          workshop_name: workshopLabel,
          icon: workshopIcon,
          booking: newBooking,
          title: `حجز جديد — ${workshopLabel}`,
          body: `العميل: ${newBooking.customer_name} | السيارة: ${newBooking.car_model} | الخدمة: ${newBooking.service_type} | كود: ${newBooking.booking_code}`,
          url: `./admin.html?workshop=${encodeURIComponent(WORKSHOP_ID)}`
        });

        sendBackgroundBookingWebhook({
          event: 'new_booking',
          workshop_id: WORKSHOP_ID,
          workshop_name: workshopLabel,
          icon: workshopIcon,
          manager_phone: workshopManagerPhone || null,
          booking: newBooking,
          message: noticeLines,
          created_at: new Date().toISOString()
        });

        const waUrl = workshopManagerPhone
          ? `https://wa.me/${workshopManagerPhone}?text=${encodeURIComponent(noticeLines)}`
          : '';

        if (bookingResult) {
          bookingResult.classList.remove('hidden');
          bookingResult.innerHTML = `
            تم تأكيد حجزك بنجاح وإرسال الإشعار!<br>
            رقم التتبع الخاص بك هو: <strong class="text-white text-lg select-all">${escapeHtml(randomCode)}</strong><br>
            احتفظ بهذا الرقم لمتابعة حالة سيارتك.
            ${
              waUrl
                ? `<br><a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="inline-block mt-2 bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-bold px-4 py-2 rounded-lg transition">إرسال إشعار واتساب للمدير</a>`
                : ''
            }
          `;
        }
        bookingForm.reset();
      }
    } catch (_) {
      alert('تعذر إتمام الحجز بسبب مشكلة في الاتصال.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'تأكيد الحجز';
      }
    }
  });
}

// 3. تتبع حالة السيارة للزوار عبر دالة RPC حسب الورشة ومراحلها المخصصة
const trackBtn = document.getElementById('trackBtn');
const trackCodeInput = document.getElementById('trackCodeInput');
const trackResult = document.getElementById('trackResult');
const trackError = document.getElementById('trackError');
const stepsContainer = document.getElementById('stepsContainer');

async function resolveWorkshopTrackingSteps(targetWorkshopId) {
  if (targetWorkshopId && supabaseClient) {
    try {
      const { data, error } = await supabaseClient
        .from('workshop_settings')
        .select('tracking_steps')
        .eq('workshop_id', targetWorkshopId)
        .maybeSingle();

      if (!error && data) {
        const parsed = normalizeTrackingSteps(data.tracking_steps);
        if (targetWorkshopId === WORKSHOP_ID) {
          currentTrackingSteps = parsed;
        }
        return parsed;
      }
    } catch (_) {}
  }

  return currentTrackingSteps.length > 0 ? currentTrackingSteps : [...DEFAULT_TRACKING_STEPS];
}

async function handleTrackSearch() {
  if (!trackCodeInput || !supabaseClient || !WORKSHOP_ID) return;
  const code = trackCodeInput.value.trim().toUpperCase();
  if (!code) return;

  if (trackBtn) trackBtn.textContent = '...';
  trackResult?.classList.add('hidden');
  trackError?.classList.add('hidden');

  try {
    const { data, error } = await supabaseClient.rpc('get_booking_tracking', {
      p_workshop_id: WORKSHOP_ID,
      p_booking_code: code
    });

    const booking = Array.isArray(data) ? data[0] : data;

    if (error || !booking) {
      if (trackError) {
        trackError.classList.remove('hidden');
        trackError.textContent = 'لم يتم العثور على حجز بهذا الرقم في هذه الورشة. تأكد من كتابته بشكل صحيح.';
      }
      return;
    }

    const targetWorkshopId = String(booking.workshop_id || WORKSHOP_ID || '').trim();
    const stages = await resolveWorkshopTrackingSteps(targetWorkshopId);

    const resCarInfo = document.getElementById('resCarInfo');
    const resService = document.getElementById('resService');
    if (resCarInfo) {
      resCarInfo.textContent = `${booking.car_model || ''} - (${booking.customer_name || ''})`;
    }
    if (resService) {
      resService.textContent = `الخدمة: ${booking.service_type || ''} | التاريخ: ${booking.booking_date || '-'}`;
    }

    const currentStep = Math.min(Math.max(Number(booking.status_step) || 1, 1), stages.length);
    if (stepsContainer) {
      stepsContainer.innerHTML = stages.map((stage, index) => {
        const stepNum = index + 1;
        const isCompleted = stepNum <= currentStep;
        return `
          <div class="p-3 rounded-xl border ${isCompleted ? 'bg-orange-500/10 border-orange-500 text-orange-400 font-bold' : 'bg-zinc-950 border-zinc-800 text-zinc-500'}">
            ${isCompleted ? '✔ ' : '○ '} ${escapeHtml(`${stepNum}. ${stage}`)}
          </div>
        `;
      }).join('');
    }

    trackResult?.classList.remove('hidden');
  } catch (_) {
    if (trackError) {
      trackError.classList.remove('hidden');
      trackError.textContent = 'تعذر البحث حالياً بسبب مشكلة في الاتصال.';
    }
  } finally {
    if (trackBtn) trackBtn.textContent = 'بحث';
  }
}

if (trackBtn) {
  trackBtn.addEventListener('click', handleTrackSearch);
}
if (trackCodeInput) {
  trackCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleTrackSearch();
    }
  });
}

// 4. نظام تقييمات العملاء التفاعلي عبر Supabase حسب الورشة
const reviewsList = document.getElementById('reviewsList');
const reviewForm = document.getElementById('reviewForm');
const revMessage = document.getElementById('revMessage');

async function loadReviews() {
  if (!reviewsList || !supabaseClient || !WORKSHOP_ID) return;

  try {
    const { data, error } = await supabaseClient
      .from('reviews')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .order('id', { ascending: false })
      .limit(6);

    if (error || !data || data.length === 0) return;

    reviewsList.innerHTML = data.map((rev) => {
      const ratingNum = Math.min(5, Math.max(1, parseInt(rev.rating, 10) || 5));
      const stars = '★'.repeat(ratingNum) + '☆'.repeat(5 - ratingNum);
      return `
        <div style="background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 24px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
            <span style="color: #f97316; font-size: 15px;">${stars}</span>
            <span style="color: #71717a; font-size: 12px;">${escapeHtml(rev.service_type || '')}</span>
          </div>
          <p style="color: #d4d4d8; font-size: 14px; margin: 0 0 16px 0;">${escapeHtml(rev.comment || '')}</p>
          <div style="color: #ffffff; font-weight: 800; font-size: 14px;">${escapeHtml(rev.customer_name || '')}</div>
        </div>
      `;
    }).join('');

    const avg = (data.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / data.length).toFixed(1);
    const avgEl = document.getElementById('avgRating');
    const countEl = document.getElementById('reviewsCount');
    if (avgEl) avgEl.textContent = `★ ${avg}`;
    if (countEl) countEl.textContent = `من ${data.length} تقييم`;
  } catch (_) {}
}

if (reviewForm) {
  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabaseClient || !WORKSHOP_ID) return;

    const btn = document.getElementById('revSubmitBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'جاري النشر...';
    }

    const payload = {
      workshop_id: WORKSHOP_ID,
      customer_name: document.getElementById('revName').value.trim(),
      service_type: document.getElementById('revService').value,
      rating: parseInt(document.getElementById('revRating').value, 10),
      comment: document.getElementById('revComment').value.trim()
    };

    try {
      const { error } = await supabaseClient.from('reviews').insert([payload]);

      if (revMessage) {
        revMessage.classList.remove('hidden');
        if (error) {
          revMessage.style.background = 'rgba(239, 68, 68, 0.1)';
          revMessage.style.color = '#f87171';
          revMessage.textContent = `تعذر إرسال التقييم: ${error.message}`;
        } else {
          revMessage.style.background = 'rgba(16, 185, 129, 0.1)';
          revMessage.style.color = '#34d399';
          revMessage.textContent = 'شكراً لك! تم نشر تقييمك بنجاح.';
          reviewForm.reset();
          await loadReviews();
        }
      }
    } catch (_) {
      if (revMessage) {
        revMessage.classList.remove('hidden');
        revMessage.style.background = 'rgba(239, 68, 68, 0.1)';
        revMessage.style.color = '#f87171';
        revMessage.textContent = 'تعذر إرسال التقييم بسبب مشكلة في الاتصال.';
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'نشر التقييم';
      }
    }
  });
}

(async () => {
  await resolveWorkshopIdIfNeeded();
  await recordWorkshopVisitOnce();
  await Promise.all([
    loadWorkshopDiscountCards(),
    loadWorkshopServices(),
    loadWorkshopGallery(),
    loadWorkshopSettings(),
    loadReviews()
  ]);
})();
