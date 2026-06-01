/* =====================================================
   app.js — вся логика Telegram Mini App ProDetail
   Структура: TG → Состояние → Навигация → Экраны → Запуск
   ===================================================== */

/* ====================================================
   БЛОК 1: ОБЁРТКА TELEGRAM SDK
   Если SDK недоступен (браузер/разработка) — используем
   заглушки, чтобы приложение работало везде.
   ==================================================== */

const TG = {
  wa: window.Telegram?.WebApp || null,

  get available() { return !!this.wa; },

  init() {
    if (!this.available) return;
    this.wa.ready();
    this.wa.expand(); // Раскрыть на полный экран
    // Сообщаем браузеру цветовую схему для meta theme-color
    document.querySelector('meta[name="color-scheme"]')?.setAttribute(
      'content', this.wa.colorScheme === 'dark' ? 'dark' : 'light'
    );
    if (this.wa.colorScheme === 'dark') {
      document.body.classList.add('dark');
    }
    // Применяем themeParams как CSS-переменные
    this._applyTheme();
  },

  _applyTheme() {
    if (!this.wa?.themeParams) return;
    const p = this.wa.themeParams;
    const root = document.documentElement;
    if (p.bg_color)           root.style.setProperty('--tg-theme-bg-color', p.bg_color);
    if (p.secondary_bg_color) root.style.setProperty('--tg-theme-secondary-bg-color', p.secondary_bg_color);
    if (p.text_color)         root.style.setProperty('--tg-theme-text-color', p.text_color);
    if (p.hint_color)         root.style.setProperty('--tg-theme-hint-color', p.hint_color);
    if (p.link_color)         root.style.setProperty('--tg-theme-link-color', p.link_color);
    if (p.button_color)       root.style.setProperty('--tg-theme-button-color', p.button_color);
    if (p.button_text_color)  root.style.setProperty('--tg-theme-button-text-color', p.button_text_color);
  },

  /* Нативная кнопка назад */
  showBack(handler) {
    if (this.available) {
      this.wa.BackButton.show();
      this.wa.BackButton.onClick(handler);
    }
  },

  hideBack() {
    if (this.available) {
      this.wa.BackButton.hide();
    }
  },

  /* Нативная главная кнопка (синяя) */
  showMain(text, handler, enabled = true) {
    if (this.available) {
      this.wa.MainButton.text = text;
      this.wa.MainButton.show();
      if (enabled) this.wa.MainButton.enable();
      else         this.wa.MainButton.disable();
      // Сбрасываем предыдущий обработчик
      this.wa.MainButton.offClick(state._mainHandler);
      state._mainHandler = handler;
      this.wa.MainButton.onClick(handler);
      // Скрываем дублирующую кнопку в DOM
      document.body.classList.add('tg-native');
    }
  },

  hideMain() {
    if (this.available) {
      this.wa.MainButton.hide();
    }
    document.body.classList.remove('tg-native');
  },

  /* Виброотклик */
  haptic(type = 'light') {
    this.wa?.HapticFeedback?.impactOccurred(type);
  },
  hapticSuccess() {
    this.wa?.HapticFeedback?.notificationOccurred('success');
  },
  hapticError() {
    this.wa?.HapticFeedback?.notificationOccurred('error');
  },

  /* Диалоги */
  alert(msg, cb) {
    if (this.available) this.wa.showAlert(msg, cb);
    else { alert(msg); cb?.(); }
  },
  confirm(msg, cb) {
    if (this.available) this.wa.showConfirm(msg, cb);
    else cb(window.confirm(msg));
  },

  /* Данные пользователя */
  getUserName() {
    const u = this.wa?.initDataUnsafe?.user;
    return u ? (u.first_name + (u.last_name ? ' ' + u.last_name : '')) : 'Пользователь';
  },

  /* Запрос контакта (телефон) */
  requestContact(cb) {
    if (this.available && this.wa.requestContact) {
      this.wa.requestContact((ok, contact) => {
        cb(ok ? contact?.phone_number : null);
      });
    } else {
      cb(null); // В браузере — null, пользователь вводит вручную
    }
  },

  /* Открыть внешнюю ссылку */
  openLink(url) {
    if (this.available) this.wa.openLink(url);
    else window.open(url, '_blank');
  },

  /* Открыть внутреннюю ссылку Telegram (t.me/...) */
  openTelegramLink(url) {
    if (this.available && this.wa.openTelegramLink) this.wa.openTelegramLink(url);
    else window.open(url, '_blank');
  },
};

/* ====================================================
   БЛОК 2: СОСТОЯНИЕ ПРИЛОЖЕНИЯ
   ==================================================== */

const state = {
  /* Навигация */
  activeTab:  'catalog',  // текущая вкладка нижнего меню
  navStack:   [],         // стек экранов потока (record flow)
  screen:     'catalog',  // текущий экран

  /* Выбор в потоке записи */
  selectedService: null,  // объект услуги из DATA.services
  booking: {
    carType:   null,   // объект из DATA.carTypes
    dateIndex: 0,      // индекс в массиве дат
    date:      null,   // Date-объект
    time:      null,   // '11:00'
    comment:   '',
    phone:     '',
  },

  /* Пользователь */
  user: {
    name:  '',
    phone: '',
  },

  /* Портфолио */
  portfolioFilter: 'all',

  /* Записи */
  bookingsTab: 'upcoming',
  myBookings:  [...DATA.initialBookings],

  /* Данные с сервера (заполняются в init если ?s= есть в URL) */
  services:   [],   // адаптированные услуги из API
  portfolio:  [],   // адаптированные фото из API
  studioInfo: null, // { studio, heroSlides }

  /* Внутренний: обработчик MainButton (для отписки) */
  _mainHandler: null,
};

/* ====================================================
   БЛОК 2.5: АДАПТЕРЫ API → формат DATA
   Преобразуют ответ бэкенда к формату, который ожидают
   функции рендеринга. Позволяет минимально менять рендер.
   ==================================================== */

function adaptService(s) {
  return {
    id:          s.id,
    category:    s.category,
    title:       s.title,
    shortDesc:   s.short_desc || '',
    description: s.description || '',
    duration:    s.duration || '',
    duration_slots: s.duration_slots || 1,
    emoji:       s.emoji || '✨',
    bg:          s.bg_gradient || 'linear-gradient(135deg,#1a1a2e,#0a0a1a)',
    featured:    s.featured || false,
    includes:    s.includes || [],
    prices: {
      sedan:    s.price_sedan    || 0,
      hatchback:s.price_hatchback|| 0,
      crossover:s.price_crossover|| 0,
      suv:      s.price_suv      || 0,
      minivan:  s.price_minivan  || 0,
    },
    rating:       s.rating       || 0,
    reviewsCount: s.reviews_count|| 0,
  };
}

function adaptPortfolioItem(p) {
  return {
    id:         p.id,
    service:    p.service_category || 'wash',
    label:      p.label  || '',
    car:        p.car_name || '',
    before_url: p.before_url || null,
    after_url:  p.after_url  || null,
    // Для обратной совместимости с рендером через CSS-градиент
    before: '#555,#333',
    after:  '#1a1a2e,#0a0a1a',
  };
}

function adaptBooking(b) {
  return {
    id:           b.id,
    serviceTitle: b.services?.title || b.serviceTitle || '',
    carType:      b.car_type || '',
    date:         b.booking_date   || b.date || '',
    time:         (b.booking_time  || b.time || '').slice(0, 5),
    price:        b.price          || 0,
    status:       b.status         || 'confirmed',
  };
}

/* ====================================================
   БЛОК 3: НАВИГАЦИЯ И ПЕРЕХОДЫ
   ==================================================== */

const container = document.getElementById('screen-container');
const bottomNav  = document.getElementById('bottom-nav');

/* Перейти на экран.
   dir: 'forward' | 'back' | 'tab'  */
function navigate(screenName, dir = 'forward') {
  const prev = container.querySelector('.screen');

  /* Создаём новый экран */
  const next = document.createElement('div');
  next.className = 'screen' + (isFlowScreen(screenName) ? ' flow-screen' : '');

  /* Рендерим контент */
  next.innerHTML = renderScreen(screenName);
  container.appendChild(next);

  /* Анимация входа */
  if (dir === 'forward') {
    next.classList.add('enter-right');
    if (prev) {
      prev.classList.add('leave-left');
      setTimeout(() => prev.remove(), 260);
    }
  } else if (dir === 'back') {
    next.classList.add('enter-left');
    if (prev) {
      prev.classList.add('leave-right');
      setTimeout(() => prev.remove(), 260);
    }
  } else {
    /* tab — fade */
    if (prev) prev.remove();
    next.classList.add('fade-enter');
  }

  /* После анимации убираем класс */
  setTimeout(() => {
    next.classList.remove('enter-right', 'enter-left', 'fade-enter');
  }, 260);

  state.screen = screenName;

  /* Управление bottom nav */
  if (isFlowScreen(screenName)) {
    bottomNav.classList.add('hidden');
    bottomNav.setAttribute('aria-hidden', 'true');
  } else {
    bottomNav.classList.remove('hidden');
    bottomNav.removeAttribute('aria-hidden');
    updateNavTabs();
    TG.hideBack();
    TG.hideMain();
  }

  /* Навешиваем события после рендера */
  setupEvents(screenName, next);
}

/* Имя экрана принадлежит потоку записи или полноэкранному режиму? */
function isFlowScreen(name) {
  return ['onboarding', 'service', 'car-type', 'datetime', 'confirm', 'success'].includes(name);
}

/* Навигация вперёд (с сохранением в стек) */
function goTo(screenName) {
  if (isFlowScreen(screenName) && !isFlowScreen(state.screen)) {
    state.navStack = [state.screen]; // начало потока
  } else if (isFlowScreen(screenName)) {
    state.navStack.push(state.screen);
  }
  navigate(screenName, 'forward');
}

/* Назад */
function goBack() {
  TG.haptic('light');
  const prev = state.navStack.pop();
  if (prev) {
    navigate(prev, 'back');
  } else {
    navigate(state.activeTab, 'tab');
  }
}

/* Переключение вкладки */
function switchTab(tab) {
  if (tab === state.activeTab && !isFlowScreen(state.screen)) return;
  TG.haptic('light');
  state.activeTab = tab;
  state.navStack  = [];
  navigate(tab, 'tab');
  /* Обновляем список записей при открытии вкладки */
  if (tab === 'bookings' && window.API?.studioId) {
    API.getMyBookings()
      .then(data => {
        state.myBookings = data.map(adaptBooking);
        navigate('bookings', 'tab'); // перерендер с актуальными данными
      })
      .catch(() => {});
  }
}

/* Подсвечиваем активную вкладку */
function updateNavTabs() {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
  });
  /* Точка на «Записи» если есть предстоящие */
  const bookingsTab = document.querySelector('[data-tab="bookings"]');
  const upcoming = state.myBookings.filter(b => b.status === 'confirmed');
  const dot = bookingsTab?.querySelector('.badge-dot');
  if (upcoming.length > 0) {
    if (!dot) {
      const d = document.createElement('span');
      d.className = 'badge-dot';
      bookingsTab.appendChild(d);
    }
  } else {
    dot?.remove();
  }
}

/* ====================================================
   БЛОК 4: ДИСПЕТЧЕР РЕНДЕРА
   ==================================================== */

function renderScreen(name) {
  switch (name) {
    case 'onboarding': return renderOnboarding();
    case 'catalog':    return renderCatalog();
    case 'portfolio':  return renderPortfolio();
    case 'bookings':   return renderBookings();
    case 'service':    return renderService();
    case 'car-type':   return renderCarType();
    case 'datetime':   return renderDatetime();
    case 'confirm':    return renderConfirm();
    case 'success':    return renderSuccess();
    default: return '<div class="p-16">Экран не найден</div>';
  }
}

/* ====================================================
   БЛОК 5: ЭКРАН 0 — ОНБОРДИНГ (первое открытие)
   ==================================================== */

function renderOnboarding() {
  const name = state.user.name && state.user.name !== 'Пользователь'
    ? state.user.name : '';
  const greeting = name ? `${name}, добро пожаловать!` : 'Добро пожаловать!';

  return `
    <div class="onb-wrap">
      <div class="onb-top">
        <div class="onb-logo">🚗</div>
        <h1 class="onb-title">${greeting}</h1>
        <p class="onb-sub">ProDetail — профессиональный детейлинг прямо в Telegram</p>
      </div>

      <div class="onb-features">
        <div class="onb-feature">
          <span class="onb-feat-icon">🧴</span>
          <div class="onb-feat-body">
            <div class="onb-feat-title">Выберите услугу</div>
            <div class="onb-feat-sub">Мойка, полировка, химчистка, нанокерамика</div>
          </div>
        </div>
        <div class="onb-feature">
          <span class="onb-feat-icon">📅</span>
          <div class="onb-feat-body">
            <div class="onb-feat-title">Запишитесь онлайн</div>
            <div class="onb-feat-sub">Выберите дату и время без звонков</div>
          </div>
        </div>
        <div class="onb-feature">
          <span class="onb-feat-icon">🔔</span>
          <div class="onb-feat-body">
            <div class="onb-feat-title">Получите напоминание</div>
            <div class="onb-feat-sub">Напомним за день, чтобы не забыть</div>
          </div>
        </div>
      </div>

      <div class="cta-wrap">
        <button class="btn btn-primary" id="onb-start">Начать</button>
      </div>
    </div>
  `;
}

/* ====================================================
   БЛОК 6: ЭКРАН 1 — КАТАЛОГ
   ==================================================== */

function renderCatalog() {
  const categories = DATA.categories;
  const services   = state.services.length ? state.services : DATA.services;
  const studio     = state.studioInfo?.studio    || DATA.studio;
  const heroSlides = state.studioInfo?.heroSlides || DATA.heroSlides;
  const cat = state.catalogFilter || 'all';

  /* Фильтрация услуг */
  const filtered = cat === 'all'
    ? services
    : services.filter(s => s.category === cat);

  /* Чипы */
  const chipsHtml = categories.map(c =>
    `<button class="chip${c.id === cat ? ' active' : ''}" data-cat="${c.id}">${c.label}</button>`
  ).join('');

  /* Карточки услуг */
  const cardsHtml = filtered.map(s => {
    const isFeatured = s.featured && cat === 'all';
    const minPrice = Math.min(...Object.values(s.prices));
    return `
    <div class="service-card${isFeatured ? ' service-card-featured' : ''}" data-id="${s.id}">
      ${s.featured ? '<span class="badge-popular">Хит</span>' : ''}
      <div class="service-card-bg" style="background:${s.bg}">
        <span class="service-card-emoji">${s.emoji}</span>
        <div class="service-card-info">
          <div class="service-card-title">${s.title}</div>
          <div class="service-card-price">от ${DATA.formatPrice(minPrice)}</div>
          <div class="service-card-dur">${s.duration}</div>
        </div>
      </div>
    </div>`;
  }).join('');

  /* Слайды карусели */
  const slidesHtml = heroSlides.map((sl, i) =>
    `<div class="hero-slide${i === 0 ? ' active' : ''}" style="background:${sl.bg}">
      <div class="hero-overlay"></div>
      <div class="hero-content">
        <div class="hero-stat">${sl.stat}</div>
        <div class="hero-label">${sl.label}</div>
      </div>
    </div>`
  ).join('');

  const dotsHtml = heroSlides.map((_,i) =>
    `<div class="hero-dot${i === 0 ? ' active' : ''}"></div>`
  ).join('');

  return `
    <!-- Карусель-баннер -->
    <div class="hero" id="hero">
      ${slidesHtml}
      <div class="hero-dots" id="hero-dots">${dotsHtml}</div>
    </div>

    <div class="mb-16 mt-16">
      <!-- Фильтры -->
      <div class="chips-wrap mb-12">
        <div class="chips" id="chips">${chipsHtml}</div>
      </div>

      <!-- Название раздела -->
      <div class="section-title">Услуги</div>

      <!-- Сетка услуг -->
      <div class="catalog-grid">
        ${cardsHtml}
      </div>

      <!-- Адрес студии -->
      <div class="px mt-16 mb-8">
        <div class="card p-16" id="address-card" style="cursor:pointer">
          <div class="flex items-center gap-12">
            <div style="font-size:24px">📍</div>
            <div>
              <div class="h3 mb-4">${studio.name}</div>
              <div class="text-sm text-hint">${studio.address}</div>
            </div>
            <svg style="margin-left:auto;width:18px;height:18px;color:var(--tg-hint)" viewBox="0 0 24 24" fill="none">
              <path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </div>
        </div>
      </div>

      <!-- Поделиться с другом -->
      <div class="px mb-16">
        <button class="btn btn-ghost share-btn" id="share-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <circle cx="18" cy="5" r="3" stroke="currentColor" stroke-width="1.8"/>
            <circle cx="6" cy="12" r="3" stroke="currentColor" stroke-width="1.8"/>
            <circle cx="18" cy="19" r="3" stroke="currentColor" stroke-width="1.8"/>
            <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          Поделиться с другом
        </button>
      </div>
    </div>
  `;
}

/* ====================================================
   БЛОК 6: ЭКРАН 2 — ДЕТАЛЬНАЯ СТРАНИЦА УСЛУГИ
   ==================================================== */

function renderService() {
  const s = state.selectedService;
  if (!s) return renderCatalog();

  const reviews = DATA.reviews[s.id] || [];
  const minPrice = Math.min(...Object.values(s.prices));

  /* Галерея-заглушки (градиентные фоны вместо реальных фото) */
  const gallery = s.galleryBgs || [s.bg];
  const thumbs  = gallery.map((bg, i) =>
    `<div class="gallery-thumb${i === 0 ? ' active' : ''}" data-gi="${i}">
      <div class="gallery-thumb-inner" style="background:${bg}">${s.emoji}</div>
    </div>`
  ).join('');

  /* Включено */
  const includesHtml = s.includes.map(inc =>
    `<li class="includes-item">
      <span class="includes-check">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
      ${inc}
    </li>`
  ).join('');

  /* Отзывы (первые 2) */
  const starsFor = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const reviewsHtml = reviews.slice(0, 2).map(r =>
    `<div class="review-card">
      <div class="review-top">
        <div>
          <div class="review-author">${r.name}</div>
          <div class="review-car">${r.car}</div>
        </div>
        <div class="stars">${starsFor(r.rating)}</div>
      </div>
      <div class="review-text">${r.text}</div>
    </div>`
  ).join('');

  return `
    <!-- Шапка с BackButton-заглушкой для dev-режима -->
    <div class="screen-header">
      <button class="btn-link" id="dev-back" style="padding:0;min-height:36px;width:36px;font-size:20px">‹</button>
      <div class="screen-header-title">${s.title}</div>
    </div>

    <!-- Галерея -->
    <div class="gallery-main" id="gallery-main" style="background:${gallery[0]}">
      <div class="gallery-placeholder" id="gallery-face" style="background:${gallery[0]}">${s.emoji}</div>
      <div class="gallery-nav">
        <button class="gallery-arrow" id="gallery-prev">‹</button>
        <button class="gallery-arrow" id="gallery-next">›</button>
      </div>
      <div class="gallery-counter" id="gallery-counter">1 / ${gallery.length}</div>
    </div>
    <div class="gallery-thumbs">${thumbs}</div>

    <!-- Мета -->
    <div class="px py mb-4">
      <div class="h1 mb-8">${s.title}</div>
      <div class="flex items-center gap-16 mb-4">
        <div class="rating">
          <span class="stars">★★★★★</span>
          <span class="rating-val ml-4">${s.rating.toFixed(1)}</span>
          <span class="rating-cnt">&nbsp;(${s.reviewsCount})</span>
        </div>
        <div class="service-meta-item">
          <svg viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/>
            <path d="M12 7v5l3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          ${s.duration}
        </div>
      </div>
      <div class="text-sm text-hint">${s.description}</div>
    </div>

    <div class="divider mb-16"></div>

    <!-- Что входит -->
    <div class="px mb-20">
      <div class="section-title mb-10">Что входит</div>
      <ul class="includes-list">${includesHtml}</ul>
    </div>

    <!-- Цена -->
    <div class="px mb-16">
      <div class="price-block">
        <div class="price-block-label">Стоимость</div>
        <div class="price-block-value">от ${DATA.formatPrice(minPrice)}</div>
        <div class="price-block-sub">зависит от типа авто — уточним на следующем шаге</div>
      </div>
    </div>

    <!-- Отзывы -->
    ${reviewsHtml ? `
    <div class="px mb-20">
      <div class="section-title mb-10">Отзывы</div>
      <div class="flex flex-col gap-8">${reviewsHtml}</div>
    </div>` : ''}

    <!-- CTA (показывается если не в Telegram-native) -->
    <div class="cta-wrap">
      <button class="btn btn-primary" id="cta-book">Записаться</button>
    </div>
  `;
}

/* ====================================================
   БЛОК 7: ЭКРАН 3 — ВЫБОР ТИПА АВТО
   ==================================================== */

function renderCarType() {
  const s   = state.selectedService;
  const sel = state.booking.carType;

  const carsHtml = DATA.carTypes.map((ct, i) => {
    const isWide  = ct.id === 'minivan';
    const isSel   = sel?.id === ct.id;
    return `
    <div class="car-card${isWide ? ' car-card-wide' : ''}${isSel ? ' selected' : ''}" data-cid="${ct.id}">
      <span class="car-icon">${ct.icon}</span>
      <span class="car-label">${ct.label}</span>
    </div>`;
  }).join('');

  const price = sel && s ? DATA.formatPrice(s.prices[sel.id]) : '—';

  return `
    <div class="screen-header">
      <button class="btn-link" id="dev-back" style="padding:0;min-height:36px;width:36px;font-size:20px">‹</button>
      <div class="screen-header-title">Тип автомобиля</div>
      <div class="screen-header-step">1/3</div>
    </div>

    <!-- Индикатор шагов -->
    <div class="steps">
      <div class="step-dot active"></div>
      <div class="step-dot"></div>
      <div class="step-dot"></div>
    </div>

    <div class="px py">
      <div class="text-sm text-hint mb-16">Цена услуги зависит от размера автомобиля</div>
      <div class="car-grid mb-20">${carsHtml}</div>

      <!-- Блок цены -->
      <div class="price-block mb-4" id="price-block">
        <div class="price-block-label">${s?.title || 'Услуга'}</div>
        <div class="price-block-value" id="price-val">${price}</div>
        <div class="price-block-sub" id="price-dur">${s?.duration || ''}</div>
      </div>
    </div>

    <div class="cta-wrap">
      <button class="btn btn-primary" id="cta-next" ${!sel ? 'disabled' : ''}>Далее →</button>
    </div>
  `;
}

/* ====================================================
   БЛОК 8: ЭКРАН 4 — ДАТА И ВРЕМЯ
   ==================================================== */

function renderDatetime() {
  const dates = DATA.getDates();
  const di    = state.booking.dateIndex ?? 0;
  const slots = DATA.getSlots(di);
  const selT  = state.booking.time;

  /* Полоса дат */
  const datesHtml = dates.map((d, i) =>
    `<div class="date-item${i === di ? ' selected' : ''}" data-di="${i}">
      <div class="date-name">${DATA.getDayName(d)}</div>
      <div class="date-num">${d.getDate()}</div>
    </div>`
  ).join('');

  /* Слоты */
  const slotsHtml = slots.map(sl =>
    `<div class="time-slot${sl.busy ? ' busy' : (sl.time === selT ? ' selected' : '')}"
          data-time="${sl.time}"
          ${sl.busy ? 'aria-disabled="true"' : ''}>
      ${sl.time}
    </div>`
  ).join('');

  /* Сколько слотов свободно */
  const freeCount = slots.filter(sl => !sl.busy).length;
  const urgency   = freeCount <= 3;

  return `
    <div class="screen-header">
      <button class="btn-link" id="dev-back" style="padding:0;min-height:36px;width:36px;font-size:20px">‹</button>
      <div class="screen-header-title">Дата и время</div>
      <div class="screen-header-step">2/3</div>
    </div>

    <div class="steps py">
      <div class="step-dot done"></div>
      <div class="step-dot active"></div>
      <div class="step-dot"></div>
    </div>

    <div class="section-title mb-8">Выберите дату</div>
    <div class="date-strip mb-20" id="date-strip">${datesHtml}</div>

    ${urgency ? `
    <div class="px mb-12">
      <div class="urgency">
        <svg viewBox="0 0 24 24" fill="none">
          <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div class="urgency-text">На этот день осталось ${freeCount} ${freeCount === 1 ? 'слот' : 'слота'}</div>
      </div>
    </div>` : ''}

    <div class="section-title mb-8">Выберите время</div>
    <div class="time-grid mb-20" id="time-grid">${slotsHtml}</div>

    <div class="cta-wrap">
      <button class="btn btn-primary" id="cta-next" ${!selT ? 'disabled' : ''}>Далее →</button>
    </div>
  `;
}

/* ====================================================
   БЛОК 9: ЭКРАН 5 — ПОДТВЕРЖДЕНИЕ
   ==================================================== */

function renderConfirm() {
  const { selectedService: s, booking } = state;
  const ct    = booking.carType;
  const price = s && ct ? DATA.formatPrice(s.prices[ct.id]) : '—';
  const name  = state.user.name || TG.getUserName();

  return `
    <div class="screen-header">
      <button class="btn-link" id="dev-back" style="padding:0;min-height:36px;width:36px;font-size:20px">‹</button>
      <div class="screen-header-title">Подтверждение</div>
      <div class="screen-header-step">3/3</div>
    </div>

    <div class="steps py">
      <div class="step-dot done"></div>
      <div class="step-dot done"></div>
      <div class="step-dot active"></div>
    </div>

    <!-- Итог -->
    <div class="px mb-16">
      <div class="section-title mb-10">Ваша запись</div>
      <div class="summary">
        <div class="summary-row">
          <div class="summary-icon">🔧</div>
          <div class="summary-col">
            <div class="summary-key">Услуга</div>
            <div class="summary-val">${s?.title || '—'}</div>
          </div>
        </div>
        <div class="summary-row">
          <div class="summary-icon">${ct?.icon || '🚗'}</div>
          <div class="summary-col">
            <div class="summary-key">Тип авто</div>
            <div class="summary-val">${ct?.label || '—'}</div>
          </div>
        </div>
        <div class="summary-row">
          <div class="summary-icon">📅</div>
          <div class="summary-col">
            <div class="summary-key">Дата и время</div>
            <div class="summary-val">
              ${booking.date ? DATA.formatDate(booking.date) : '—'}${booking.time ? ', ' + booking.time : ''}
            </div>
          </div>
        </div>
        <div class="summary-row">
          <div class="summary-icon">💰</div>
          <div class="summary-col">
            <div class="summary-key">Стоимость</div>
            <div class="summary-val accent">${price}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Форма -->
    <div class="px mb-20">
      <div class="section-title mb-10">Ваши данные</div>

      <div class="mb-12">
        <label class="form-label" for="f-name">Имя</label>
        <input class="form-field" id="f-name" type="text" value="${name}"
          autocomplete="given-name" placeholder="Ваше имя">
      </div>

      <div class="mb-4">
        <label class="form-label" for="f-phone">Телефон</label>
        <input class="form-field" id="f-phone" type="tel"
          value="${state.booking.phone}"
          autocomplete="tel" placeholder="+7 (999) 000-00-00">
        <button class="tg-phone-btn" id="tg-phone-btn">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"
              stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          Взять номер из Telegram
        </button>
      </div>

      <div class="mb-4">
        <label class="form-label" for="f-comment">Комментарий <span class="text-hint">(необязательно)</span></label>
        <textarea class="form-field" id="f-comment" rows="3"
          placeholder="Марка, модель авто или пожелания">${state.booking.comment}</textarea>
      </div>
    </div>

    <div class="cta-wrap">
      <button class="btn btn-primary" id="cta-confirm">Подтвердить запись ✓</button>
    </div>
  `;
}

/* ====================================================
   БЛОК 10: ЭКРАН 6 — УСПЕХ
   ==================================================== */

function renderSuccess() {
  const { selectedService: s, booking } = state;
  const ct    = booking.carType;
  const price = s && ct ? DATA.formatPrice(s.prices[ct.id]) : '';
  const bookId = 'BK-' + Date.now().toString().slice(-6);

  return `
    <div style="min-height:100vh;display:flex;flex-direction:column;justify-content:center">
      <div class="success-wrap">

        <!-- Анимированная галочка -->
        <div class="success-icon">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="white" stroke-width="3"
              stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>

        <div class="success-title">Запись подтверждена!</div>
        <div class="success-sub">
          Номер записи: <strong>${bookId}</strong>
        </div>

        <!-- Детали -->
        <div class="success-details">
          <div class="summary">
            <div class="summary-row">
              <div class="summary-icon">🔧</div>
              <div class="summary-col">
                <div class="summary-key">Услуга</div>
                <div class="summary-val">${s?.title || '—'}</div>
              </div>
            </div>
            <div class="summary-row">
              <div class="summary-icon">📅</div>
              <div class="summary-col">
                <div class="summary-key">Дата и время</div>
                <div class="summary-val">
                  ${booking.date ? DATA.formatDate(booking.date) : '—'}${booking.time ? ', ' + booking.time : ''}
                </div>
              </div>
            </div>
            <div class="summary-row">
              <div class="summary-icon">💰</div>
              <div class="summary-col">
                <div class="summary-key">Стоимость</div>
                <div class="summary-val accent">${price}</div>
              </div>
            </div>
          </div>

          <!-- Уведомление -->
          <div class="success-notify mt-16">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"
                stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <div class="success-notify-text">
              Мы напомним вам в Telegram за <strong>24 часа</strong> до визита
            </div>
          </div>

          <!-- Кнопка «Мои записи» -->
          <button class="btn btn-ghost mt-16" id="go-bookings">Посмотреть мои записи</button>
        </div>
      </div>
    </div>

    <div class="cta-wrap">
      <button class="btn btn-primary" id="cta-home">На главную</button>
    </div>
  `;
}

/* ====================================================
   БЛОК 11: ЭКРАН 7 — ПОРТФОЛИО
   ==================================================== */

function renderPortfolio() {
  const filter  = state.portfolioFilter || 'all';
  const allItems = state.portfolio.length ? state.portfolio : DATA.portfolio;
  const items    = allItems.filter(p => filter === 'all' || p.service === filter);

  /* Фильтры */
  const filterDefs = [
    { id: 'all', label: 'Все' },
    { id: 'wash', label: 'Мойка' },
    { id: 'polish', label: 'Полировка' },
    { id: 'interior', label: 'Химчистка' },
    { id: 'protection', label: 'Керамика' },
    { id: 'complex', label: 'Детейлинг' },
  ];

  const chipsHtml = filterDefs.map(f =>
    `<button class="chip${f.id === filter ? ' active' : ''}" data-pf="${f.id}">${f.label}</button>`
  ).join('');

  /* Карточки портфолио с эффектом до/после */
  const itemsHtml = items.map(p => {
    const beforeStyle = p.before_url
      ? `background:url(${p.before_url}) center/cover no-repeat`
      : `background:linear-gradient(135deg,${(p.before || '#555,#333').split(',')[0]},${(p.before || '#555,#333').split(',')[1]})`;
    const afterStyle = p.after_url
      ? `background:url(${p.after_url}) center/cover no-repeat`
      : `background:linear-gradient(135deg,${(p.after || '#1a1a2e,#0a0a1a').split(',')[0]},${(p.after || '#1a1a2e,#0a0a1a').split(',')[1]})`;
    return `
    <div class="portfolio-item" data-pid="${p.id}">
      <div class="p-before" style="${beforeStyle}"></div>
      <div class="p-after"  style="${afterStyle}"></div>
      <div class="p-divider"></div>
      <div class="p-car">${p.car || ''}</div>
      <div class="p-badge">${p.label || ''}</div>
      <div class="p-label p-label-before">До</div>
      <div class="p-label p-label-after">После</div>
    </div>`;
  }).join('');

  const emptyHtml = !items.length
    ? `<div class="empty" style="grid-column:1/-1">
        <div class="empty-icon">📷</div>
        <div class="empty-title">Нет работ</div>
        <div class="empty-text">По этой категории пока нет фото</div>
       </div>`
    : '';

  return `
    <div class="screen-header" style="border-bottom:none">
      <div class="screen-header-title">${DATA.studio.name} — Наши работы</div>
    </div>

    <div class="chips-wrap py">
      <div class="chips" id="portfolio-chips">${chipsHtml}</div>
    </div>

    <div class="portfolio-grid" id="portfolio-grid">
      ${itemsHtml}
      ${emptyHtml}
    </div>
  `;
}

/* ====================================================
   БЛОК 12: ЭКРАН 8 — МОИ ЗАПИСИ
   ==================================================== */

function renderBookings() {
  const tab      = state.bookingsTab || 'upcoming';
  const upcoming = state.myBookings.filter(b => b.status === 'confirmed');
  const past     = state.myBookings.filter(b => b.status !== 'confirmed');

  const list = tab === 'upcoming' ? upcoming : past;

  /* Карточка записи */
  const statusLabel = { confirmed: 'Подтверждена', cancelled: 'Отменена', completed: 'Завершена' };
  const statusClass = { confirmed: 'confirmed', cancelled: 'cancelled', completed: 'completed' };

  const cardsHtml = list.map(b => {
    const dateStr = b.date ? `${DATA.formatDate(b.date)}, ${b.time}` : b.time || '';
    return `
    <div class="booking-card" data-bid="${b.id}">
      <div class="booking-head">
        <div class="booking-title">${b.serviceTitle}</div>
        <div class="booking-status ${statusClass[b.status] || 'confirmed'}">
          ${statusLabel[b.status] || b.status}
        </div>
      </div>
      <div class="booking-info">
        <div class="booking-info-row">
          <svg viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="17" rx="2" stroke="currentColor" stroke-width="1.8"/>
            <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          ${dateStr}
        </div>
        <div class="booking-info-row">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          ${b.carType} · ${DATA.formatPrice(b.price)}
        </div>
      </div>
      <div class="booking-actions">
        ${b.status === 'confirmed'
          ? `<button class="btn btn-danger btn-sm" id="cancel-${b.id}">Отменить</button>`
          : `<button class="btn btn-ghost btn-sm" id="repeat-${b.id}">Записаться снова</button>`
        }
      </div>
    </div>`;
  }).join('');

  /* Empty state */
  const emptyHtml = !list.length ? `
    <div class="empty">
      <div class="empty-icon">${tab === 'upcoming' ? '📋' : '🕐'}</div>
      <div class="empty-title">${tab === 'upcoming' ? 'Нет предстоящих записей' : 'История пуста'}</div>
      <div class="empty-text">
        ${tab === 'upcoming'
          ? 'Запишитесь на детейлинг — машина скажет спасибо'
          : 'Здесь будет история ваших визитов'}
      </div>
      ${tab === 'upcoming'
        ? `<button class="btn btn-primary" style="max-width:220px" id="go-catalog">Выбрать услугу</button>`
        : ''}
    </div>` : '';

  return `
    <div class="screen-header">
      <div class="screen-header-title">Мои записи</div>
    </div>

    <!-- Внутренние вкладки -->
    <div class="inner-tabs">
      <button class="inner-tab${tab === 'upcoming' ? ' active' : ''}" data-bst="upcoming">
        Предстоящие ${upcoming.length > 0 ? `(${upcoming.length})` : ''}
      </button>
      <button class="inner-tab${tab === 'past' ? ' active' : ''}" data-bst="past">
        Прошедшие
      </button>
    </div>

    <div class="px py flex flex-col gap-12" id="bookings-list">
      ${cardsHtml}
      ${emptyHtml}
    </div>
  `;
}

/* ====================================================
   БЛОК 13: ОБРАБОТЧИКИ СОБЫТИЙ
   ==================================================== */

function setupEvents(screenName, el) {
  switch (screenName) {
    case 'onboarding': setupOnboardingEvents(el); break;
    case 'catalog':    setupCatalogEvents(el);    break;
    case 'service':    setupServiceEvents(el);    break;
    case 'car-type':   setupCarTypeEvents(el);    break;
    case 'datetime':   setupDatetimeEvents(el);   break;
    case 'confirm':    setupConfirmEvents(el);     break;
    case 'success':    setupSuccessEvents(el);    break;
    case 'portfolio':  setupPortfolioEvents(el);  break;
    case 'bookings':   setupBookingsEvents(el);   break;
  }
}

/* --- Онбординг --- */
function setupOnboardingEvents(el) {
  TG.hideBack();

  function startApp() {
    localStorage.setItem('prodetail_onboarding_shown', '1');
    TG.haptic('medium');
    TG.hideMain();
    state.navStack  = [];
    state.activeTab = 'catalog';
    navigate('catalog', 'tab');
  }

  el.querySelector('#onb-start')?.addEventListener('click', startApp);
  TG.showMain('Начать', startApp);
}

/* --- Каталог --- */
function setupCatalogEvents(el) {
  TG.hideBack();
  TG.hideMain();

  /* Карусель */
  startHeroCarousel(el);

  /* Фильтры */
  el.querySelectorAll('.chip[data-cat]').forEach(btn => {
    btn.addEventListener('click', () => {
      TG.haptic('light');
      state.catalogFilter = btn.dataset.cat;
      navigate('catalog', 'tab');
    });
  });

  /* Карточки услуг */
  el.querySelectorAll('.service-card[data-id]').forEach(card => {
    card.addEventListener('click', () => {
      TG.haptic('light');
      const id = card.dataset.id;
      const allSvcs = state.services.length ? state.services : DATA.services;
      state.selectedService = allSvcs.find(s => String(s.id) === id);
      state.booking = { carType: null, dateIndex: 0, date: null, time: null, comment: '', phone: '' };
      goTo('service');
    });
  });

  /* Адрес студии */
  el.querySelector('#address-card')?.addEventListener('click', () => {
    TG.haptic('light');
    TG.openLink(DATA.studio.maps);
  });

  /* Поделиться с другом */
  el.querySelector('#share-btn')?.addEventListener('click', () => {
    TG.haptic('light');
    const bot  = DATA.studio.botUsername || 'YOUR_BOT';
    const text = encodeURIComponent('Записывайся на детейлинг без очередей и звонков — прямо в Telegram!');
    const url  = encodeURIComponent(`https://t.me/${bot}`);
    TG.openTelegramLink(`https://t.me/share/url?url=${url}&text=${text}`);
  });
}

/* Автоматическая карусель баннера */
let _heroTimer = null;
function startHeroCarousel(el) {
  clearInterval(_heroTimer);
  let current = 0;
  const slides = el.querySelectorAll('.hero-slide');
  const dots   = el.querySelectorAll('.hero-dot');
  if (slides.length <= 1) return;

  _heroTimer = setInterval(() => {
    slides[current].classList.remove('active');
    dots[current].classList.remove('active');
    current = (current + 1) % slides.length;
    slides[current].classList.add('active');
    dots[current].classList.add('active');
  }, 3500);
}

/* --- Детальная страница услуги --- */
function setupServiceEvents(el) {
  const s = state.selectedService;

  /* Dev Back button */
  el.querySelector('#dev-back')?.addEventListener('click', goBack);

  /* Telegram Back Button */
  TG.showBack(goBack);

  /* Галерея */
  let gi = 0;
  const gallery = s?.galleryBgs || [s?.bg];
  const face    = el.querySelector('#gallery-face');
  const counter = el.querySelector('#gallery-counter');
  const thumbs  = el.querySelectorAll('.gallery-thumb');

  function setGallery(i) {
    gi = i;
    if (face) {
      face.style.background = gallery[i];
      face.textContent = s?.emoji;
    }
    if (counter) counter.textContent = `${i+1} / ${gallery.length}`;
    thumbs.forEach((t, ti) => t.classList.toggle('active', ti === i));
  }

  el.querySelector('#gallery-prev')?.addEventListener('click', () => {
    TG.haptic('light');
    setGallery((gi - 1 + gallery.length) % gallery.length);
  });
  el.querySelector('#gallery-next')?.addEventListener('click', () => {
    TG.haptic('light');
    setGallery((gi + 1) % gallery.length);
  });
  thumbs.forEach((t, ti) => t.addEventListener('click', () => {
    TG.haptic('light');
    setGallery(ti);
  }));

  /* CTA */
  const book = () => {
    TG.haptic('medium');
    goTo('car-type');
  };

  el.querySelector('#cta-book')?.addEventListener('click', book);
  TG.showMain('Записаться', book);
}

/* --- Выбор типа авто --- */
function setupCarTypeEvents(el) {
  el.querySelector('#dev-back')?.addEventListener('click', goBack);
  TG.showBack(goBack);

  const nextBtn = el.querySelector('#cta-next');
  const priceEl = el.querySelector('#price-val');

  function updatePrice() {
    const ct = state.booking.carType;
    const s  = state.selectedService;
    if (ct && s) {
      priceEl.textContent = DATA.formatPrice(s.prices[ct.id]);
    }
    if (nextBtn) nextBtn.disabled = !ct;
  }

  /* Выбор карточки авто */
  el.querySelectorAll('.car-card[data-cid]').forEach(card => {
    card.addEventListener('click', () => {
      TG.haptic('medium');
      const id = card.dataset.cid;
      state.booking.carType = DATA.carTypes.find(ct => ct.id === id);

      el.querySelectorAll('.car-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      updatePrice();

      /* Обновляем MainButton */
      TG.showMain('Далее →', goNextCarType, true);
    });
  });

  function goNextCarType() {
    TG.haptic('medium');
    goTo('datetime');
  }

  nextBtn?.addEventListener('click', goNextCarType);
  TG.showMain('Далее →', goNextCarType, !!state.booking.carType);
}

/* --- Дата и время --- */
function setupDatetimeEvents(el) {
  el.querySelector('#dev-back')?.addEventListener('click', goBack);
  TG.showBack(goBack);

  const dates   = DATA.getDates();
  const nextBtn = el.querySelector('#cta-next');

  function updateNextBtn() {
    if (nextBtn) nextBtn.disabled = !state.booking.time;
    TG.showMain('Далее →', goNextDatetime, !!state.booking.time);
  }

  /* Смена даты — перерисовываем слоты */
  async function renderSlots(di) {
    const timeGrid = el.querySelector('#time-grid');
    if (!timeGrid) return;
    state.booking.time = null;

    if (window.API?.studioId && state.selectedService) {
      timeGrid.innerHTML = '<div class="time-slot busy" style="opacity:.5">Загрузка...</div>';
      try {
        const date    = (state.booking.date instanceof Date)
          ? state.booking.date.toISOString().slice(0, 10)
          : state.booking.date;
        const { slots } = await API.getSlots(date, state.selectedService.id);
        timeGrid.innerHTML = slots.length
          ? slots.map(sl => `<div class="time-slot" data-time="${sl}">${sl}</div>`).join('')
          : '<div style="grid-column:1/-1;text-align:center;color:var(--tg-theme-hint-color);padding:16px">Нет свободных слотов</div>';
      } catch {
        const fallback = DATA.getSlots(di);
        timeGrid.innerHTML = fallback.map(sl =>
          `<div class="time-slot${sl.busy ? ' busy' : ''}" data-time="${sl.time}">${sl.time}</div>`
        ).join('');
      }
    } else {
      const slots = DATA.getSlots(di);
      timeGrid.innerHTML = slots.map(sl =>
        `<div class="time-slot${sl.busy ? ' busy' : ''}" data-time="${sl.time}">${sl.time}</div>`
      ).join('');
    }
    bindSlots();
    updateNextBtn();
  }

  function bindSlots() {
    el.querySelectorAll('.time-slot:not(.busy)').forEach(slot => {
      slot.addEventListener('click', () => {
        TG.haptic('medium');
        el.querySelectorAll('.time-slot').forEach(s => s.classList.remove('selected'));
        slot.classList.add('selected');
        state.booking.time = slot.dataset.time;
        updateNextBtn();
      });
    });
    el.querySelectorAll('.time-slot.busy').forEach(slot => {
      slot.addEventListener('click', () => TG.hapticError());
    });
  }

  /* Выбор даты */
  el.querySelectorAll('.date-item').forEach(item => {
    item.addEventListener('click', () => {
      TG.haptic('light');
      el.querySelectorAll('.date-item').forEach(d => d.classList.remove('selected'));
      item.classList.add('selected');
      const di = parseInt(item.dataset.di);
      state.booking.dateIndex = di;
      state.booking.date      = dates[di];
      renderSlots(di);
    });
  });

  /* Инициализируем начальную дату */
  if (!state.booking.date) {
    state.booking.date      = dates[0];
    state.booking.dateIndex = 0;
  }

  function goNextDatetime() {
    TG.haptic('medium');
    goTo('confirm');
  }

  nextBtn?.addEventListener('click', goNextDatetime);
  bindSlots();
  updateNextBtn();
}

/* --- Подтверждение --- */
function setupConfirmEvents(el) {
  el.querySelector('#dev-back')?.addEventListener('click', goBack);
  TG.showBack(goBack);

  const phoneInput = el.querySelector('#f-phone');
  const nameInput  = el.querySelector('#f-name');

  /* Кнопка взять телефон из Telegram */
  el.querySelector('#tg-phone-btn')?.addEventListener('click', () => {
    TG.haptic('light');
    TG.requestContact(phone => {
      if (phone) {
        state.booking.phone = phone;
        if (phoneInput) phoneInput.value = phone;
      }
    });
  });

  /* Подтверждение записи */
  async function submitBooking() {
    const name    = nameInput?.value.trim();
    const phone   = phoneInput?.value.trim();
    const comment = el.querySelector('#f-comment')?.value.trim();

    if (!name)  { TG.alert('Введите ваше имя');         return; }
    if (!phone) { TG.alert('Введите номер телефона');   return; }

    TG.haptic('medium');
    state.user.name       = name;
    state.booking.phone   = phone;
    state.booking.comment = comment;

    if (window.API?.studioId) {
      TG.showMain('Отправляю...', null, false);
      try {
        const date    = state.booking.date;
        const dateStr = date instanceof Date ? date.toISOString().slice(0, 10) : date;
        const booking = await API.createBooking({
          service_id:   state.selectedService?.id,
          car_type:     state.booking.carType?.id,
          booking_date: dateStr,
          booking_time: state.booking.time,
          comment:      comment || null,
          phone,
        });
        state.myBookings.unshift(adaptBooking({ ...booking, services: { title: state.selectedService?.title } }));
        TG.hapticSuccess();
        navigate('success', 'forward');
      } catch (e) {
        TG.alert('Ошибка при записи: ' + e.message);
        TG.showMain('Подтвердить запись ✓', submitBooking);
      }
    } else {
      /* Fallback: локальная запись (разработка без API) */
      const s  = state.selectedService;
      const ct = state.booking.carType;
      state.myBookings.unshift({
        id:           'BK-' + Date.now().toString().slice(-6),
        serviceTitle: s?.title || '',
        carType:      ct?.label || '',
        date:         state.booking.date,
        time:         state.booking.time,
        price:        s && ct ? s.prices[ct.id] : 0,
        status:       'confirmed',
      });
      TG.hapticSuccess();
      navigate('success', 'forward');
    }
  }

  el.querySelector('#cta-confirm')?.addEventListener('click', submitBooking);
  TG.showMain('Подтвердить запись ✓', submitBooking);
}

/* --- Успех --- */
function setupSuccessEvents(el) {
  TG.hideBack();

  function toHome() {
    TG.haptic('light');
    state.navStack  = [];
    state.activeTab = 'catalog';
    navigate('catalog', 'tab');
  }

  el.querySelector('#cta-home')?.addEventListener('click', toHome);
  el.querySelector('#go-bookings')?.addEventListener('click', () => {
    TG.haptic('light');
    state.navStack  = [];
    state.activeTab = 'bookings';
    navigate('bookings', 'tab');
  });

  TG.showMain('На главную', toHome);
}

/* --- Портфолио --- */
function setupPortfolioEvents(el) {
  TG.hideBack();
  TG.hideMain();

  el.querySelectorAll('.chip[data-pf]').forEach(btn => {
    btn.addEventListener('click', () => {
      TG.haptic('light');
      state.portfolioFilter = btn.dataset.pf;
      navigate('portfolio', 'tab');
    });
  });

  /* Tap на карточку — пока просто haptic (в v2 — fullscreen) */
  el.querySelectorAll('.portfolio-item').forEach(item => {
    item.addEventListener('click', () => TG.haptic('light'));
  });
}

/* --- Мои записи --- */
function setupBookingsEvents(el) {
  TG.hideBack();
  TG.hideMain();

  /* Смена вкладки */
  el.querySelectorAll('.inner-tab[data-bst]').forEach(btn => {
    btn.addEventListener('click', () => {
      TG.haptic('light');
      state.bookingsTab = btn.dataset.bst;
      navigate('bookings', 'tab');
    });
  });

  /* Кнопка «Выбрать услугу» в empty state */
  el.querySelector('#go-catalog')?.addEventListener('click', () => {
    switchTab('catalog');
  });

  /* Отмена записи */
  state.myBookings.forEach(b => {
    el.querySelector(`#cancel-${b.id}`)?.addEventListener('click', () => {
      TG.confirm('Отменить запись?', ok => {
        if (!ok) return;
        TG.haptic('medium');
        b.status = 'cancelled';
        navigate('bookings', 'tab');
      });
    });

    /* Записаться снова */
    el.querySelector(`#repeat-${b.id}`)?.addEventListener('click', () => {
      TG.haptic('light');
      const svc = DATA.services.find(s => s.title === b.serviceTitle);
      if (svc) state.selectedService = svc;
      state.booking = { carType: null, dateIndex: 0, date: null, time: null, comment: '', phone: '' };
      state.navStack = ['bookings'];
      navigate('service', 'forward');
    });
  });
}

/* ====================================================
   БЛОК 14: ЭКРАН-ОФФЕР (показывается один раз)
   Хранит факт показа в localStorage — не беспокоит повторно.
   ==================================================== */

function showOffer() {
  /* Уже видел — не показываем */
  if (localStorage.getItem('prodetail_offer_shown')) return;

  const overlay = document.getElementById('offer-overlay');
  if (!overlay) return;

  /* Небольшая задержка — даём каталогу отрендериться */
  setTimeout(() => {
    overlay.removeAttribute('hidden');
    TG.haptic('light');
  }, 700);

  function closeOffer() {
    localStorage.setItem('prodetail_offer_shown', '1');
    overlay.classList.add('offer-closing');
    setTimeout(() => overlay.setAttribute('hidden', ''), 290);
  }

  /* Кнопка «Получить скидку» — открывает бота и закрывает оффер */
  document.getElementById('offer-cta')?.addEventListener('click', () => {
    TG.haptic('medium');
    closeOffer();
    const bot = DATA.studio.botUsername || 'YOUR_BOT';
    TG.openLink(`https://t.me/${bot}?start=from_app`);
  });

  /* «Пропустить» */
  document.getElementById('offer-skip')?.addEventListener('click', () => {
    TG.haptic('light');
    closeOffer();
  });

  /* Клик по фону — закрыть */
  overlay.addEventListener('click', e => {
    if (e.target === overlay) {
      TG.haptic('light');
      closeOffer();
    }
  });
}

/* ====================================================
   БЛОК 15 (бывший 14): НИЖНЯЯ НАВИГАЦИЯ — КЛИКИ
   ==================================================== */

document.querySelectorAll('.nav-tab[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

/* ====================================================
   БЛОК 15: ЗАПУСК ПРИЛОЖЕНИЯ
   ==================================================== */

async function init() {
  /* Инициализируем Telegram SDK */
  TG.init();

  /* Имя пользователя из Telegram */
  state.user.name = TG.getUserName();

  /* Загружаем данные с бэкенда если ?s= есть в URL */
  if (window.API?.studioId) {
    try {
      const [studioRes, services, portfolio, myBookings] = await Promise.all([
        API.getStudio(),
        API.getServices(),
        API.getPortfolio(),
        API.getMyBookings(),
      ]);
      state.studioInfo = studioRes;
      state.services   = services.map(adaptService);
      state.portfolio  = portfolio.map(adaptPortfolioItem);
      state.myBookings = myBookings.map(adaptBooking);
    } catch (e) {
      console.warn('[API] Загрузка не удалась, используем мок-данные:', e.message);
    }
  }

  /* Онбординг — показывается один раз при первом открытии */
  const onboardingDone = localStorage.getItem('prodetail_onboarding_shown');
  if (onboardingDone) {
    navigate('catalog', 'tab');
    updateNavTabs();
    showOffer();
  } else {
    navigate('onboarding', 'tab');
  }
}

/* Запускаем после загрузки DOM */
document.addEventListener('DOMContentLoaded', init);
