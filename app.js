// 1. إعداد الاتصال بـ Supabase ومعرّف الورشة
const SUPABASE_URL = 'https://hxcnvvdgwgeekmdkblxo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_XNUxOuEz5CCDknGvQU1miQ_ASTL94Ei';
const DEFAULT_WORKSHOP_ID = '6baa29ba-b90d-461d-97c7-37bce896106c';

function getWorkshopId() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = (params.get('workshop') || params.get('workshop_id') || '').trim();
  if (fromQuery) return fromQuery;

  const fromBody = (document.body?.dataset?.workshopId || '').trim();
  if (fromBody) return fromBody;

  return DEFAULT_WORKSHOP_ID;
}

const WORKSHOP_ID = getWorkshopId();

let supabaseClient = null;
try {
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
} catch (_) {
  supabaseClient = null;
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

// 1.5 عرض معرض الصور والفيديوهات الديناميكي من جدول media_gallery
const dynamicGalleryGrid = document.getElementById('dynamicGalleryGrid');

async function loadWorkshopGallery() {
  if (!dynamicGalleryGrid || !supabaseClient) return;

  try {
    let query = supabaseClient
      .from('media_gallery')
      .select('*')
      .order('id', { ascending: false });

    const { data, error } = await query;

    if (error) {
      dynamicGalleryGrid.innerHTML =
        '<p class="text-zinc-400 text-sm col-span-full">تعذر تحميل معرض الصور والفيديوهات حالياً.</p>';
      return;
    }

    const filteredItems = Array.isArray(data)
      ? data.filter((item) => !item.workshop_id || String(item.workshop_id) === String(WORKSHOP_ID))
      : [];

    if (filteredItems.length === 0) {
      dynamicGalleryGrid.innerHTML = `
        <div class="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 text-zinc-400 text-sm col-span-full text-center">
          لا توجد صور أو فيديوهات مضافة في المعرض حالياً. يمكن لصاحب الورشة إضافتها مباشرة من لوحة المدير.
        </div>
      `;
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
            <img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(item.title || 'عمل من أعمال الورشة')}" loading="lazy" class="w-full h-full object-cover" style="width: 100%; height: 100%; object-fit: cover; display: block;">
          </div>
        `;

        return `
        <div class="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col">
          ${mediaBlock}
          <div class="p-4 flex-1 flex flex-col justify-between">
            <div>
              <span class="text-xs text-orange-400 font-bold">${escapeHtml(item.category || 'أعمال الورشة')}</span>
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

// 1.6 تحميل موقع الورشة على خريطة جوجل من جدول workshop_settings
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

async function loadWorkshopMap() {
  if (!supabaseClient) return;

  try {
    const { data, error } = await supabaseClient
      .from('workshop_settings')
      .select('map_url, location_label')
      .eq('workshop_id', WORKSHOP_ID)
      .maybeSingle();

    if (error || !data) return;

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
  } catch (_) {
    // الإبقاء على الرابط الافتراضي عند تعذر الاتصال
  }
}

// 2. إرسال حجز جديد إلى Supabase مرتبط بالورشة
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
    if (!supabaseClient) {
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
      } else if (bookingResult) {
        bookingResult.classList.remove('hidden');
        bookingResult.innerHTML = `
          تم تأكيد حجزك بنجاح!<br>
          رقم التتبع الخاص بك هو: <strong class="text-white text-lg select-all">${escapeHtml(randomCode)}</strong><br>
          احتفظ بهذا الرقم لمتابعة حالة سيارتك.
        `;
        bookingForm.reset();
      }
    } catch (err) {
      alert('تعذر إتمام الحجز بسبب مشكلة في الاتصال.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'تأكيد الحجز';
      }
    }
  });
}

// 3. تتبع حالة السيارة للزوار عبر دالة RPC حسب الورشة
const trackBtn = document.getElementById('trackBtn');
const trackCodeInput = document.getElementById('trackCodeInput');
const trackResult = document.getElementById('trackResult');
const trackError = document.getElementById('trackError');
const stepsContainer = document.getElementById('stepsContainer');

const stages = [
  '1. تم استلام السيارة في الورشة',
  '2. الفحص الفني والكمبيوتر',
  '3. جاري تنفيذ أعمال الصيانة',
  '4. الفحص النهائي وتجربة القيادة',
  '5. السيارة جاهزة للتسليم'
];

async function handleTrackSearch() {
  if (!trackCodeInput || !supabaseClient) return;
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

    const resCarInfo = document.getElementById('resCarInfo');
    const resService = document.getElementById('resService');
    if (resCarInfo) {
      resCarInfo.textContent = `${booking.car_model || ''} - (${booking.customer_name || ''})`;
    }
    if (resService) {
      resService.textContent = `الخدمة: ${booking.service_type || ''} | التاريخ: ${booking.booking_date || '-'}`;
    }

    const currentStep = Number(booking.status_step) || 1;
    if (stepsContainer) {
      stepsContainer.innerHTML = stages.map((stage, index) => {
        const stepNum = index + 1;
        const isCompleted = stepNum <= currentStep;
        return `
          <div class="p-3 rounded-xl border ${isCompleted ? 'bg-orange-500/10 border-orange-500 text-orange-400 font-bold' : 'bg-zinc-950 border-zinc-800 text-zinc-500'}">
            ${isCompleted ? '✔ ' : '○ '} ${escapeHtml(stage)}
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

// 4. لوحة إدارة الحجوزات (إذا كانت عناصرها موجودة في الصفحة)
const ADMIN_PASSCODE = 'shaima';

const STEPS_LABELS = {
  1: '1. تم استلام السيارة في الورشة',
  2: '2. الفحص الفني والكمبيوتر',
  3: '3. جاري تنفيذ أعمال الصيانة',
  4: '4. الفحص النهائي وتجربة القيادة',
  5: '5. السيارة جاهزة للتسليم'
};

const adminLoginBox = document.getElementById('adminLoginBox');
const adminPassInput = document.getElementById('adminPassInput');
const adminLoginBtn = document.getElementById('adminLoginBtn');
const adminLoginError = document.getElementById('adminLoginError');
const adminPanelContent = document.getElementById('adminPanelContent');
const adminLogoutBtn = document.getElementById('adminLogoutBtn');
const refreshBookingsBtn = document.getElementById('refreshBookingsBtn');
const adminBookingsList = document.getElementById('adminBookingsList');

function showAdminError(msg) {
  if (!adminLoginError) return;
  adminLoginError.textContent = msg;
  adminLoginError.classList.remove('hidden');
}

function hideAdminError() {
  if (!adminLoginError) return;
  adminLoginError.textContent = '';
  adminLoginError.classList.add('hidden');
}

async function loadAllBookings() {
  if (!adminBookingsList || !supabaseClient) return;
  adminBookingsList.innerHTML = '<p style="color:#a1a1aa;">جاري تحميل الحجوزات...</p>';

  try {
    const { data, error } = await supabaseClient
      .from('bookings')
      .select('*')
      .eq('workshop_id', WORKSHOP_ID)
      .order('id', { ascending: false });

    if (error) {
      adminBookingsList.innerHTML = `<p style="color:#f87171;">تعذر جلب الحجوزات: ${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data || data.length === 0) {
      adminBookingsList.innerHTML = '<p style="color:#a1a1aa;">لا توجد حجوزات مسجلة حالياً لهذه الورشة.</p>';
      return;
    }

    adminBookingsList.innerHTML = '';

    data.forEach((booking) => {
      const card = document.createElement('div');
      card.className = 'booking-item';

      const currentStep = Number(booking.status_step) || 1;

      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <strong style="color:#fbbf24; font-size:15px;">كود التتبع: ${escapeHtml(booking.booking_code)}</strong>
          <span style="font-size:12px; color:#a1a1aa;">التاريخ: ${escapeHtml(booking.booking_date || '-')}</span>
        </div>
        <div style="font-size:14px; color:#f4f4f5;">
          <strong>العميل:</strong> ${escapeHtml(booking.customer_name)} | <strong>الجوال:</strong> ${escapeHtml(booking.phone)}
        </div>
        <div style="font-size:14px; color:#d4d4d8;">
          <strong>السيارة:</strong> ${escapeHtml(booking.car_model)} — <strong>الخدمة:</strong> ${escapeHtml(booking.service_type)}
        </div>
        ${booking.notes ? `<div style="font-size:13px; color:#a1a1aa;"><strong>ملاحظات:</strong> ${escapeHtml(booking.notes)}</div>` : ''}

        <div class="row-actions" style="margin-top:4px;">
          <select class="step-select" data-id="${escapeHtml(booking.id)}" style="flex:1; min-width:210px;">
            ${[1, 2, 3, 4, 5]
              .map(
                (num) =>
                  `<option value="${num}" ${currentStep === num ? 'selected' : ''}>${escapeHtml(STEPS_LABELS[num])}</option>`
              )
              .join('')}
          </select>
          <button type="button" class="save-step-btn btn-orange" data-id="${escapeHtml(booking.id)}">حفظ الحالة</button>
          <button type="button" class="delete-booking-btn btn-danger" data-id="${escapeHtml(booking.id)}">حذف</button>
        </div>
        <p class="row-status" data-id="${escapeHtml(booking.id)}" style="font-size:12px; margin:0;"></p>
      `;

      adminBookingsList.appendChild(card);
    });

    bindAdminActions();
  } catch (_) {
    adminBookingsList.innerHTML = '<p style="color:#f87171;">تعذر تحميل الحجوزات بسبب مشكلة في الاتصال.</p>';
  }
}

function bindAdminActions() {
  if (!adminBookingsList || !supabaseClient) return;

  adminBookingsList.querySelectorAll('.save-step-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const selectEl = adminBookingsList.querySelector(`.step-select[data-id="${id}"]`);
      const statusMsg = adminBookingsList.querySelector(`.row-status[data-id="${id}"]`);
      const newStep = Number(selectEl?.value) || 1;

      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';

      try {
        const { error } = await supabaseClient
          .from('bookings')
          .update({ status_step: newStep })
          .eq('id', id)
          .eq('workshop_id', WORKSHOP_ID);

        if (statusMsg) {
          if (error) {
            statusMsg.style.color = '#f87171';
            statusMsg.textContent = `فشل التحديث: ${error.message}`;
          } else {
            statusMsg.style.color = '#4ade80';
            statusMsg.textContent = `تم تحديث الحالة إلى: ${STEPS_LABELS[newStep]}`;
          }
        }
      } catch (_) {
        if (statusMsg) {
          statusMsg.style.color = '#f87171';
          statusMsg.textContent = 'تعذر حفظ الحالة بسبب مشكلة في الاتصال.';
        }
      } finally {
        btn.disabled = false;
        btn.textContent = 'حفظ الحالة';
      }
    });
  });

  adminBookingsList.querySelectorAll('.delete-booking-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const confirmDelete = confirm('هل أنت متأكد من حذف هذا الحجز نهائياً؟');
      if (!confirmDelete) return;

      btn.disabled = true;
      btn.textContent = 'جاري الحذف...';

      try {
        const { error } = await supabaseClient
          .from('bookings')
          .delete()
          .eq('id', id)
          .eq('workshop_id', WORKSHOP_ID);

        if (error) {
          btn.disabled = false;
          btn.textContent = 'حذف';
          alert(`تعذر الحذف: ${error.message}`);
        } else {
          loadAllBookings();
        }
      } catch (_) {
        btn.disabled = false;
        btn.textContent = 'حذف';
        alert('تعذر حذف الحجز بسبب مشكلة في الاتصال.');
      }
    });
  });
}

if (adminLoginBtn) {
  adminLoginBtn.addEventListener('click', () => {
    hideAdminError();
    const entered = (adminPassInput?.value || '').trim();
    if (entered === ADMIN_PASSCODE) {
      adminLoginBox?.classList.add('hidden');
      adminPanelContent?.classList.remove('hidden');
      loadAllBookings();
    } else {
      showAdminError('رمز الدخول غير صحيح.');
    }
  });
}

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener('click', () => {
    if (adminPassInput) adminPassInput.value = '';
    adminPanelContent?.classList.add('hidden');
    adminLoginBox?.classList.remove('hidden');
  });
}

if (refreshBookingsBtn) {
  refreshBookingsBtn.addEventListener('click', loadAllBookings);
}

// 5. نظام تقييمات العملاء التفاعلي عبر Supabase حسب الورشة
const reviewsList = document.getElementById('reviewsList');
const reviewForm = document.getElementById('reviewForm');
const revMessage = document.getElementById('revMessage');

async function loadReviews() {
  if (!reviewsList || !supabaseClient) return;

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
  } catch (_) {
    // تجاهل خطأ الشبكة عند تحميل التقييمات حتى تبقى الصفحة تعمل بسلاسة
  }
}

if (reviewForm) {
  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!supabaseClient) return;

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

loadWorkshopGallery();
loadWorkshopMap();
loadReviews();
