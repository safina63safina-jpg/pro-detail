/* =====================================================
   data.js — все данные приложения ProDetail
   Чтобы изменить контент — редактируй этот файл.
   Структура описана в CLAUDE.md
   ===================================================== */

window.DATA = {

  /* ----- НАСТРОЙКИ СТУДИИ ----- */
  /* ⚠️ ИЗМЕНИ ЭТИ ДАННЫЕ под свой бизнес */
  studio: {
    name:    'ProDetail',
    tagline: 'Профессиональный детейлинг',
    phone:   '+7 (999) 000-00-00',   // ← твой номер
    address: 'Москва, ул. Автозаводская, 7',  // ← твой адрес
    maps:    'https://yandex.ru/maps/', // ← ссылка на 2GIS или Яндекс.Карты
    workedCount: 1240,   // счётчик выполненных работ на главном экране
    rating:  5.0,
    botUsername: 'YOUR_BOT', // ← юзернейм бота (без @), для ссылки в оффере
  },

  /* ----- ГЕРОЙ-КАРУСЕЛЬ (главный баннер) ----- */
  /* Каждый слайд — одна «цифра» или факт о студии */
  heroSlides: [
    {
      bg:     'linear-gradient(135deg, #0d2137 0%, #1a3d5c 100%)',
      stat:   '1 240',
      label:  'автомобилей обработано',
    },
    {
      bg:     'linear-gradient(135deg, #0d1a2d 0%, #1a2e4a 100%)',
      stat:   '5.0 ★',
      label:  'средний рейтинг на Google',
    },
    {
      bg:     'linear-gradient(135deg, #1a0d2d 0%, #2d1a4a 100%)',
      stat:   '2 года',
      label:  'гарантия на керамику',
    },
    {
      bg:     'linear-gradient(135deg, #0d2d1a 0%, #1a4a2d 100%)',
      stat:   '100%',
      label:  'довольных клиентов',
    },
  ],

  /* ----- УСЛУГИ ----- */
  /* id, category (для фильтра), заголовок, описание, цены по типам авто */
  services: [
    {
      id: 1,
      category: 'wash',
      title: 'Экспресс-мойка',
      shortDesc: 'Бесконтактная мойка кузова',
      description: 'Профессиональная двухфазная бесконтактная мойка. Удаляем дорожную грязь, насекомых и промышленные отложения. Кузов блестит — без царапин от щёток.',
      duration: '1–2 часа',
      emoji: '💧',
      bg: 'linear-gradient(135deg, #0a3a5c 0%, #0d1e3a 100%)',
      includes: [
        'Двухфазная бесконтактная мойка',
        'Продувка порогов и зеркал',
        'Чернение резины',
        'Протирка стёкол',
        'Сушка кузова микрофиброй',
      ],
      prices: { sedan: 990, hatchback: 890, crossover: 1290, suv: 1590, minivan: 1890 },
      rating: 4.8,
      reviewsCount: 89,
      galleryBgs: [
        'linear-gradient(135deg, #0a3a5c, #0d1e3a)',
        'linear-gradient(135deg, #1a2a5c, #0a1a3a)',
        'linear-gradient(135deg, #0d2a4a, #0a1a2d)',
      ],
    },
    {
      id: 2,
      category: 'wash',
      title: 'Комплексная мойка',
      shortDesc: 'Мойка + уборка салона',
      description: 'Полная мойка снаружи и уборка внутри. Пылесос, протирка торпедо и пластика, чистка стёкол изнутри. После — как с завода.',
      duration: '2–3 часа',
      emoji: '🚿',
      bg: 'linear-gradient(135deg, #1a2d5c 0%, #0d1a3a 100%)',
      includes: [
        'Двухфазная бесконтактная мойка',
        'Пылесос и уборка салона',
        'Протирка торпедо и пластика',
        'Чистка стёкол изнутри и снаружи',
        'Чернение резины',
        'Ароматизация салона',
      ],
      prices: { sedan: 1990, hatchback: 1790, crossover: 2490, suv: 2990, minivan: 3490 },
      rating: 4.9,
      reviewsCount: 214,
      galleryBgs: [
        'linear-gradient(135deg, #1a2d5c, #0d1a3a)',
        'linear-gradient(135deg, #0d2a4a, #0a152d)',
        'linear-gradient(135deg, #1a1a4a, #0d0d2d)',
      ],
    },
    {
      id: 3,
      category: 'polish',
      title: 'Полировка кузова',
      shortDesc: 'Убираем царапины, возвращаем блеск',
      description: 'Машинная однофазная или двухфазная полировка. Убираем мелкие царапины, потёртости, следы от щёток. Кузов снова блестит как зеркало.',
      duration: '4–6 часов',
      emoji: '✨',
      bg: 'linear-gradient(135deg, #1a0a4a 0%, #2d0a6e 100%)',
      includes: [
        'Деконтаминация кузова (глина)',
        'Машинная полировка абразивом',
        'Финишная полировка',
        'Нанесение защитного воска',
        'Чернение резины и пластика',
      ],
      prices: { sedan: 3500, hatchback: 3200, crossover: 4500, suv: 5800, minivan: 6500 },
      rating: 4.9,
      reviewsCount: 127,
      galleryBgs: [
        'linear-gradient(135deg, #1a0a4a, #2d0a6e)',
        'linear-gradient(135deg, #0a0a4a, #1a0a5c)',
        'linear-gradient(135deg, #2d0a4a, #1a053d)',
      ],
    },
    {
      id: 4,
      category: 'interior',
      title: 'Химчистка салона',
      shortDesc: 'Глубокая чистка обивки и ковров',
      description: 'Профессиональная химическая чистка всего салона. Выводим пятна, запахи, обрабатываем ткань, кожу и пластик специальными составами.',
      duration: '5–7 часов',
      emoji: '🪑',
      bg: 'linear-gradient(135deg, #3d1a05 0%, #5c2d0a 100%)',
      includes: [
        'Глубокий пылесос салона',
        'Химчистка сидений и ковров',
        'Обработка пластика и торпедо',
        'Чистка потолочного ковра',
        'Дезодорация и ароматизация',
        'Защитная пропитка ткани',
      ],
      prices: { sedan: 4900, hatchback: 4400, crossover: 5900, suv: 7500, minivan: 8900 },
      rating: 4.7,
      reviewsCount: 93,
      galleryBgs: [
        'linear-gradient(135deg, #3d1a05, #5c2d0a)',
        'linear-gradient(135deg, #2d1005, #4a1e07)',
        'linear-gradient(135deg, #4a2005, #3d1508)',
      ],
    },
    {
      id: 5,
      category: 'protection',
      title: 'Керамическое покрытие',
      shortDesc: 'Защита кузова на 2–3 года',
      description: 'Профессиональное нанесение керамического покрытия. Создаёт твёрдую защитную плёнку, отталкивает воду и грязь, сохраняет блеск до 3 лет.',
      duration: '1–2 дня',
      emoji: '🛡️',
      bg: 'linear-gradient(135deg, #0a0a1a 0%, #1a1a2d 100%)',
      includes: [
        'Полная деконтаминация кузова',
        'Машинная полировка (подготовка)',
        'Обезжиривание изопропиловым спиртом',
        'Нанесение керамики в 2 слоя',
        'Полимеризация 24 часа',
        'Гарантия 2 года',
      ],
      prices: { sedan: 12900, hatchback: 11900, crossover: 15900, suv: 19900, minivan: 23900 },
      rating: 5.0,
      reviewsCount: 58,
      galleryBgs: [
        'linear-gradient(135deg, #0a0a1a, #1a1a2d)',
        'linear-gradient(135deg, #050510, #0d0d1a)',
        'linear-gradient(135deg, #0a0510, #150a20)',
      ],
    },
    {
      id: 6,
      category: 'complex',
      featured: true,
      title: 'Комплексный детейлинг',
      shortDesc: 'Полный уход снаружи и внутри',
      description: 'Флагманская процедура: полировка кузова + химчистка салона + обработка всех поверхностей. Ваш автомобиль выйдет как с завода.',
      duration: '8–12 часов',
      emoji: '🏆',
      bg: 'linear-gradient(135deg, #0a1e0a 0%, #152d15 100%)',
      includes: [
        'Машинная полировка кузова',
        'Химчистка всего салона',
        'Обработка кожи или ткани',
        'Чистка двигательного отсека',
        'Нанесение воска на кузов',
        'Полировка и чернение резины',
        'Чистка и полировка дисков',
      ],
      prices: { sedan: 8900, hatchback: 7900, crossover: 10900, suv: 13900, minivan: 16900 },
      rating: 5.0,
      reviewsCount: 176,
      galleryBgs: [
        'linear-gradient(135deg, #0a1e0a, #152d15)',
        'linear-gradient(135deg, #051505, #0d200d)',
        'linear-gradient(135deg, #0a2010, #152d1a)',
      ],
    },
  ],

  /* ----- ТИПЫ АВТОМОБИЛЕЙ ----- */
  carTypes: [
    { id: 'sedan',    label: 'Седан / Купе',  icon: '🚗' },
    { id: 'hatchback',label: 'Хэтчбек',       icon: '🚙' },
    { id: 'crossover',label: 'Кроссовер',      icon: '🚕' },
    { id: 'suv',      label: 'Внедорожник',   icon: '🛻' },
    { id: 'minivan',  label: 'Минивэн',        icon: '🚐' },
  ],

  /* ----- ФИЛЬТРЫ КАТАЛОГА ----- */
  categories: [
    { id: 'all',        label: 'Все' },
    { id: 'wash',       label: 'Мойка' },
    { id: 'polish',     label: 'Полировка' },
    { id: 'interior',   label: 'Химчистка' },
    { id: 'protection', label: 'Защита' },
    { id: 'complex',    label: 'Комплекс' },
  ],

  /* ----- ОТЗЫВЫ (по id услуги) ----- */
  reviews: {
    1: [
      { name: 'Иван К.',    car: 'Toyota Camry',    rating: 5, text: 'Быстро и качественно. Приехал грязный — уехал сверкающий. Буду постоянным клиентом.' },
      { name: 'Марина В.',  car: 'Kia Rio',          rating: 5, text: 'Регулярно езжу сюда раз в две недели. Никаких претензий, всё чисто.' },
    ],
    2: [
      { name: 'Алексей Р.', car: 'BMW X5',           rating: 5, text: 'Салон стал как новый. Пятно от кофе на сиденье убрали полностью — думал, это навсегда.' },
      { name: 'Ольга Н.',   car: 'Hyundai Tucson',  rating: 5, text: 'Приятный персонал, сделали быстро, результат отличный. Рекомендую всем.' },
    ],
    3: [
      { name: 'Дмитрий С.', car: 'Mercedes C200',   rating: 5, text: 'Убрали все мелкие царапины от автомойки. Кузов блестит идеально, работой очень доволен.' },
      { name: 'Сергей П.',  car: 'Audi A6',          rating: 5, text: 'Профессионалы своего дела. Результат превзошёл ожидания — машина выглядит новой.' },
    ],
    4: [
      { name: 'Наталья О.', car: 'VW Tiguan',        rating: 5, text: 'Дети постарались — весь салон в печеньях. Теперь как новый. Спасибо ребятам!' },
      { name: 'Андрей М.',  car: 'Skoda Octavia',    rating: 4, text: 'Хорошая работа, ковры почистили отлично. Запах убрали, хотя думал не получится.' },
    ],
    5: [
      { name: 'Павел Л.',   car: 'Porsche Cayenne',  rating: 5, text: 'Керамика нанесена безупречно. Вода скатывается шариками, грязь смывается от дождя.' },
      { name: 'Елена Д.',   car: 'Lexus RX350',      rating: 5, text: 'Второй год стоит — кузов как новый. Однозначно рекомендую, деньги потрачены не зря.' },
    ],
    6: [
      { name: 'Максим Б.',  car: 'Land Rover Def.',  rating: 5, text: 'Полный комплекс — это то что нужно раз в сезон. Машина как с завода вышла!' },
      { name: 'Анна Т.',    car: 'Toyota RAV4',       rating: 5, text: 'Муж заказал в подарок. Я была в шоке от результата — будто купила новую машину.' },
    ],
  },

  /* ----- ПОРТФОЛИО ----- */
  /* before/after: CSS-градиенты имитируют «грязный» и «чистый» цвет кузова */
  portfolio: [
    { id: 1,  service: 'polish',     label: 'Полировка',   car: 'BMW 5 серии',       before: '#6b5a3d,#4a3d28', after: '#1a1a2e,#0d0d1a' },
    { id: 2,  service: 'interior',   label: 'Химчистка',   car: 'Toyota Camry',      before: '#5c4a3d,#3d2d28', after: '#1a1205,#0d0a03' },
    { id: 3,  service: 'wash',       label: 'Мойка',       car: 'Mercedes GLE',      before: '#4a4a3d,#2d2d28', after: '#1e2a3d,#0d1520' },
    { id: 4,  service: 'protection', label: 'Керамика',    car: 'Porsche 911',       before: '#5a5a2d,#3d3d1a', after: '#0d0d0d,#1a1a1a' },
    { id: 5,  service: 'polish',     label: 'Полировка',   car: 'Audi Q7',           before: '#6b4a3d,#4a2d28', after: '#1e1a2e,#0d0a1a' },
    { id: 6,  service: 'interior',   label: 'Химчистка',   car: 'Kia Sportage',      before: '#4a4a2d,#2d2d1a', after: '#1a2d1a,#0d1a0d' },
    { id: 7,  service: 'complex',    label: 'Детейлинг',   car: 'Land Rover Def.',   before: '#5c4a2d,#3d2d1a', after: '#1a2d1a,#0d200d' },
    { id: 8,  service: 'wash',       label: 'Мойка',       car: 'VW Tiguan',         before: '#3d4a5c,#28354a', after: '#1a2d3d,#0d1a28' },
    { id: 9,  service: 'protection', label: 'Керамика',    car: 'Lexus RX',          before: '#5a5a4a,#3d3d33', after: '#1a1a2e,#0d0d1e' },
    { id: 10, service: 'polish',     label: 'Полировка',   car: 'BMW X6',            before: '#5a3d3d,#3d2828', after: '#1a0d0d,#0d0505' },
    { id: 11, service: 'interior',   label: 'Химчистка',   car: 'Mercedes S',        before: '#4a4a5c,#2d2d3d', after: '#1a1a3d,#0d0d28' },
    { id: 12, service: 'complex',    label: 'Детейлинг',   car: 'Range Rover Sport', before: '#5c4a3a,#3d2d20', after: '#1a2d1e,#0d1a0f' },
  ],

  /* ----- МОК-ЗАПИСИ ПОЛЬЗОВАТЕЛЯ (начальные данные) ----- */
  /* В реальном приложении берётся с сервера по telegram_id */
  initialBookings: [
    {
      id: 'BK-2024-089',
      serviceTitle: 'Полировка кузова',
      carType: 'Кроссовер',
      date: new Date(Date.now() + 3 * 86400000), // через 3 дня
      time: '11:00',
      price: 4500,
      status: 'confirmed',  // confirmed | cancelled | completed
    },
  ],

  /* ----- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ----- */

  /* Генерация списка дат (следующие 14 дней) */
  getDates() {
    const dates = [];
    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      dates.push(d);
    }
    return dates;
  },

  /* Генерация слотов для выбранного дня (часть занята) */
  getSlots(dateIndex) {
    const all = ['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00'];
    const seed = dateIndex + 1;
    return all.map((time, i) => ({
      time,
      busy: (i + seed) % 3 === 0,
    }));
  },

  /* Короткое название дня недели */
  getDayName(date) {
    return ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][date.getDay()];
  },

  /* Форматирование даты для итогов */
  formatDate(date) {
    const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
    return `${date.getDate()} ${months[date.getMonth()]}`;
  },

  /* Форматирование даты для карточек записей */
  formatDateFull(date) {
    const days   = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
    const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
    return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`;
  },

  /* Форматирование цены */
  formatPrice(n) {
    return n.toLocaleString('ru-RU') + ' ₽';
  },
};
