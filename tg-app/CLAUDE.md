# CLAUDE.md — ProDetail Telegram Mini App

## Структура файлов

```
tg-app/
├── index.html          — точка входа, подключает SDK и скрипты
├── css/
│   └── main.css        — все стили, Telegram-тема, анимации
├── js/
│   ├── data.js         — все данные: услуги, отзывы, портфолио
│   └── app.js          — вся логика: навигация, экраны, события
└── CLAUDE.md           — этот файл
```

---

## Где менять данные

### Название и адрес студии
Файл: `js/data.js`, объект `DATA.studio`
```js
studio: {
  name:    'ProDetail',           // ← название
  address: 'Москва, ул. ...',     // ← адрес
  phone:   '+7 (999) 000-00-00',  // ← телефон
  maps:    'https://...',         // ← ссылка на карту
  workedCount: 1240,              // ← счётчик работ на главной
}
```

### Услуги (добавить, удалить, изменить цены)
Файл: `js/data.js`, массив `DATA.services`

Каждая услуга:
```js
{
  id: 7,                // уникальный id
  category: 'wash',    // wash | polish | interior | protection | complex
  title: 'Название',
  shortDesc: 'Короткое описание',
  description: 'Длинное описание',
  duration: '2–3 часа',
  emoji: '💧',         // иконка-эмодзи на карточке
  bg: 'linear-gradient(135deg, #0a3a5c 0%, #0d1e3a 100%)', // градиент-фон
  featured: true,      // показывать широкой карточкой (только одна!)
  includes: ['...'],   // список включённых работ
  prices: {            // цены по типу авто
    sedan: 990,
    hatchback: 890,
    crossover: 1290,
    suv: 1590,
    minivan: 1890,
  },
  rating: 4.9,
  reviewsCount: 127,
  galleryBgs: [        // фоны для галереи (3–4 штуки)
    'linear-gradient(135deg, ...)',
  ],
}
```

### Отзывы
Файл: `js/data.js`, объект `DATA.reviews`
Ключ — `id` услуги, значение — массив отзывов:
```js
reviews: {
  1: [
    { name: 'Имя', car: 'Марка модель', rating: 5, text: '...' },
  ],
}
```

### Портфолио (до/после)
Файл: `js/data.js`, массив `DATA.portfolio`

Каждый элемент:
```js
{ id: 1, service: 'polish', label: 'Полировка', car: 'BMW 5', 
  before: '#цвет1,#цвет2', after: '#цвет3,#цвет4' }
```
`before` и `after` — два цвета через запятую для CSS-градиента.
- `before`: грязный цвет (коричневый, серый, пыльный)
- `after`: чистый цвет (тёмный, глянцевый)

### Баннер-карусель (главный экран)
Файл: `js/data.js`, массив `DATA.heroSlides`
```js
{ bg: 'linear-gradient(...)', stat: '1 240', label: 'текст под цифрой' }
```

### Начальные записи (для демо)
Файл: `js/data.js`, массив `DATA.initialBookings`
В MVP они хранятся локально. В продакшене — загружать с сервера по `telegram_id`.

---

## Навигация между экранами

### Схема переходов
```
Вкладки (bottom nav — fade):
  catalog   ←→  portfolio  ←→  bookings

Поток записи (slide — сохраняется стек):
  catalog
    └─ service     (карточка услуги)
         └─ car-type   (тип авто, шаг 1/3)
              └─ datetime   (дата/время, шаг 2/3)
                   └─ confirm    (подтверждение, шаг 3/3)
                        └─ success    (готово, BackButton скрыт)
```

### Как добавить новый экран
1. В `app.js` добавь `case 'my-screen':` в функцию `renderScreen()`
2. Создай функцию `renderMyScreen()` → возвращает строку HTML
3. Создай функцию `setupMyScreenEvents(el)` → вешает события
4. Добавь `case 'my-screen': setupMyScreenEvents(el);` в `setupEvents()`
5. Если экран — часть потока записи, добавь его имя в `isFlowScreen()`

### Функции навигации
- `goTo('screen-name')` — вперёд (slide), запоминает в стек
- `goBack()` — назад по стеку, или на вкладку
- `switchTab('catalog')` — переключить нижнюю вкладку (fade)
- `navigate('screen', 'forward'|'back'|'tab')` — низкоуровневая

---

## Telegram SDK

Все вызовы SDK завёрнуты в объект `TG` (файл `app.js`, Блок 1).
В браузере (разработка) — работает без SDK через заглушки.

| Метод | Что делает |
|---|---|
| `TG.showMain(text, cb)` | Показывает синюю кнопку (MainButton) |
| `TG.hideMain()` | Скрывает MainButton |
| `TG.showBack(cb)` | Показывает BackButton в хедере TG |
| `TG.hideBack()` | Скрывает BackButton |
| `TG.haptic('light')` | Лёгкая вибрация |
| `TG.hapticSuccess()` | Вибрация успеха |
| `TG.alert(msg)` | Нативный попап |
| `TG.confirm(msg, cb)` | Нативное подтверждение |
| `TG.requestContact(cb)` | Запрос телефона из Telegram |
| `TG.getUserName()` | Имя из профиля Telegram |
| `TG.openLink(url)` | Открыть ссылку правильно |

---

## Состояние приложения (state)

Объект `state` в `app.js` — единственное хранилище:
```js
state = {
  activeTab:       'catalog',     // текущая вкладка
  screen:          'catalog',     // текущий экран
  navStack:        [],            // стек для кнопки «Назад»
  catalogFilter:   'all',         // фильтр каталога
  selectedService: null,          // выбранная услуга (объект)
  booking: {
    carType:   null,              // объект типа авто
    date:      null,              // Date
    dateIndex: 0,                 // индекс в массиве дат
    time:      null,              // '11:00'
    comment:   '',
    phone:     '',
  },
  user:  { name: '', phone: '' },
  portfolioFilter: 'all',
  bookingsTab:     'upcoming',
  myBookings:      [],            // локальный список записей
}
```

---

## Подключение к реальному бэкенду (v2)

В MVP все данные — мок. Для продакшена:

1. **Услуги**: `GET /api/services` → заменить `DATA.services`
2. **Слоты**: `GET /api/slots?service_id=&date=` → заменить `DATA.getSlots()`
3. **Создание записи**: `POST /api/bookings` → вызвать в `submitBooking()` перед `navigate('success')`
4. **Мои записи**: `GET /api/bookings?tg_id=` → заменить `DATA.initialBookings`
5. **Авторизация**: `Telegram.WebApp.initData` → передавать в заголовке каждого запроса

---

## Что не реализовано в v1

- Оплата онлайн (Telegram Payments)
- Выбор конкретного мастера
- Реальный бэкенд и БД
- Push-уведомления (через бота, не из Mini App)
- Промокоды и скидки
- Полноэкранный просмотр фото в портфолио
- Написание отзывов

---

## Как запустить локально для разработки

```bash
# Простой HTTP-сервер (Python)
cd tg-app
python -m http.server 8080
# Открыть: http://localhost:8080

# Или Live Server в VS Code (правая кнопка → Open with Live Server)
```

Для тестирования в Telegram:
1. Создай бота через @BotFather
2. Выгрузи на любой HTTPS-хостинг (Vercel, Netlify, GitHub Pages)
3. В @BotFather: Bot Settings → Menu Button → URL вашего хостинга
