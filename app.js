// 1. إعداد الاتصال بـ Supabase
const SUPABASE_URL = 'https://hxcnvvdgwgeekmdkblxo.supabase.co'; // استبدله برابط مشروعك من Project Settings -> API
const SUPABASE_KEY = 'sb_publishable_XNUxOuEz5CCDknGvQU1miQ_ASTL94Ei';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 2. تشغيل حاسبة التكلفة الفورية
const carSize = document.getElementById('carSize');
const servicePrice = document.getElementById('servicePrice');
const totalCost = document.getElementById('totalCost');

function calculatePrice() {
  const total = Math.round(parseFloat(carSize.value) * parseFloat(servicePrice.value));
  totalCost.textContent = `${total} $`;
}
carSize.addEventListener('change', calculatePrice);
servicePrice.addEventListener('change', calculatePrice);

// 3. إرسال حجز جديد إلى Supabase
const bookingForm = document.getElementById('bookingForm');
const submitBtn = document.getElementById('submitBtn');
const bookingResult = document.getElementById('bookingResult');

bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitBtn.disabled = true;
  submitBtn.textContent = 'جاري حفظ الحجز...';

  // توليد كود حجز عشوائي مثل TP-4829
  const randomCode = 'TP-' + Math.floor(1000 + Math.random() * 9000);

  const newBooking = {
    booking_code: randomCode,
    customer_name: document.getElementById('customerName').value,
    phone: document.getElementById('customerPhone').value,
    car_model: document.getElementById('carModel').value,
    service_type: document.getElementById('serviceType').value,
    booking_date: document.getElementById('bookingDate').value,
    notes: document.getElementById('notes').value,
    status_step: 1
  };

  const { data, error } = await supabaseClient
    .from('bookings')
    .insert([newBooking]);

  submitBtn.disabled = false;
  submitBtn.textContent = 'تأكيد الحجز';

  if (error) {
    alert('حدث خطأ أثناء الحجز: ' + error.message);
  } else {
    bookingResult.classList.remove('hidden');
    bookingResult.innerHTML = `
      تم تأكيد حجزك بنجاح!<br>
      رقم التتبع الخاص بك هو: <strong class="text-white text-lg select-all">${randomCode}</strong><br>
      احتفظ بهذا الرقم لمتابعة حالة سيارتك.
    `;
    bookingForm.reset();
  }
});

// 4. تتبع حالة السيارة من Supabase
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

trackBtn.addEventListener('click', async () => {
  const code = trackCodeInput.value.trim().toUpperCase();
  if (!code) return;

  trackBtn.textContent = '...';
  trackResult.classList.add('hidden');
  trackError.classList.add('hidden');

  const { data, error } = await supabaseClient
    .from('bookings')
    .select('*')
    .eq('booking_code', code)
    .single();

  trackBtn.textContent = 'بحث';

  if (error || !data) {
    trackError.classList.remove('hidden');
    trackError.textContent = 'لم يتم العثور على حجز بهذا الرقم. تأكد من كتابته بشكل صحيح.';
    return;
  }

  // عرض بيانات السيارة
  document.getElementById('resCarInfo').textContent = `${data.car_model} - (${data.customer_name})`;
  document.getElementById('resService').textContent = `الخدمة: ${data.service_type} | التاريخ: ${data.booking_date}`;

  // رسم مراحل التقدم
  stepsContainer.innerHTML = stages.map((stage, index) => {
    const stepNum = index + 1;
    const isCompleted = stepNum <= data.status_step;
    return `
      <div class="p-3 rounded-xl border ${isCompleted ? 'bg-orange-500/10 border-orange-500 text-orange-400 font-bold' : 'bg-zinc-950 border-zinc-800 text-zinc-500'}">
        ${isCompleted ? '✔ ' : '○ '} ${stage}
      </div>
    `;
  }).join('');

  trackResult.classList.remove('hidden');
});

// 5. لوحة إدارة الحجوزات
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
  if (!adminBookingsList) return;
  adminBookingsList.innerHTML = '<p style="color:#a1a1aa;">جاري تحميل الحجوزات...</p>';

  const { data, error } = await supabaseClient
    .from('bookings')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    adminBookingsList.innerHTML = `<p style="color:#f87171;">تعذر جلب الحجوزات: ${error.message}</p>`;
    return;
  }

  if (!data || data.length === 0) {
    adminBookingsList.innerHTML = '<p style="color:#a1a1aa;">لا توجد حجوزات مسجلة حالياً.</p>';
    return;
  }

  adminBookingsList.innerHTML = '';

  data.forEach((booking) => {
    const card = document.createElement('div');
    card.className = 'booking-item';

    const currentStep = Number(booking.status_step) || 1;

    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <strong style="color:#fbbf24; font-size:15px;">كود التتبع: ${booking.booking_code}</strong>
        <span style="font-size:12px; color:#a1a1aa;">التاريخ: ${booking.booking_date || '-'}</span>
      </div>
      <div style="font-size:14px; color:#f4f4f5;">
        <strong>العميل:</strong> ${booking.customer_name} | <strong>الجوال:</strong> ${booking.phone}
      </div>
      <div style="font-size:14px; color:#d4d4d8;">
        <strong>السيارة:</strong> ${booking.car_model} — <strong>الخدمة:</strong> ${booking.service_type}
      </div>
      ${booking.notes ? `<div style="font-size:13px; color:#a1a1aa;"><strong>ملاحظات:</strong> ${booking.notes}</div>` : ''}

      <div class="row-actions" style="margin-top:4px;">
        <select class="step-select" data-id="${booking.id}" style="flex:1; min-width:210px;">
          ${[1, 2, 3, 4, 5]
            .map(
              (num) =>
                `<option value="${num}" ${currentStep === num ? 'selected' : ''}>${STEPS_LABELS[num]}</option>`
            )
            .join('')}
        </select>
        <button type="button" class="save-step-btn btn-orange" data-id="${booking.id}">حفظ الحالة</button>
        <button type="button" class="delete-booking-btn btn-danger" data-id="${booking.id}">حذف</button>
      </div>
      <p class="row-status" data-id="${booking.id}" style="font-size:12px; margin:0;"></p>
    `;

    adminBookingsList.appendChild(card);
  });

  bindAdminActions();
}

function bindAdminActions() {
  document.querySelectorAll('.save-step-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const selectEl = adminBookingsList.querySelector(`.step-select[data-id="${id}"]`);
      const statusMsg = adminBookingsList.querySelector(`.row-status[data-id="${id}"]`);
      const newStep = Number(selectEl.value);

      btn.disabled = true;
      btn.textContent = 'جاري الحفظ...';

      const { error } = await supabaseClient
        .from('bookings')
        .update({ status_step: newStep })
        .eq('id', id);

      btn.disabled = false;
      btn.textContent = 'حفظ الحالة';

      if (error) {
        statusMsg.style.color = '#f87171';
        statusMsg.textContent = `فشل التحديث: ${error.message}`;
      } else {
        statusMsg.style.color = '#4ade80';
        statusMsg.textContent = `تم تحديث الحالة إلى: ${STEPS_LABELS[newStep]}`;
      }
    });
  });

  document.querySelectorAll('.delete-booking-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const confirmDelete = confirm('هل أنت متأكد من حذف هذا الحجز نهائياً؟');
      if (!confirmDelete) return;

      btn.disabled = true;
      btn.textContent = 'جاري الحذف...';

      const { error } = await supabaseClient
        .from('bookings')
        .delete()
        .eq('id', id);

      if (error) {
        btn.disabled = false;
        btn.textContent = 'حذف';
        alert(`تعذر الحذف: ${error.message}`);
      } else {
        loadAllBookings();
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

// 6. نظام تقييمات العملاء التفاعلي عبر Supabase
const reviewsList = document.getElementById('reviewsList');
const reviewForm = document.getElementById('reviewForm');
const revMessage = document.getElementById('revMessage');

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function loadReviews() {
  if (!reviewsList || typeof supabaseClient === 'undefined') return;

  const { data, error } = await supabaseClient
    .from('reviews')
    .select('*')
    .order('created_at', { ascending: false })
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
}

if (reviewForm) {
  reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('revSubmitBtn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'جاري النشر...';
    }

    const payload = {
      customer_name: document.getElementById('revName').value.trim(),
      service_type: document.getElementById('revService').value,
      rating: parseInt(document.getElementById('revRating').value, 10),
      comment: document.getElementById('revComment').value.trim()
    };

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

    if (btn) {
      btn.disabled = false;
      btn.textContent = 'نشر التقييم';
    }
  });
}

loadReviews();
