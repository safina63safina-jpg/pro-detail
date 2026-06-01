# BACKEND-PLAN.md — SaaS-платформа для детейлинг-студий

> Архитектурный план. Основан на research.md, brief.md и анализе текущего кода.
> Модель: SaaS, ты хостишь всё. Студии управляют через Telegram-бот (команды).
> Оплата подписки: ЮКасса / Stripe. Расписание — собственное, без Google Calendar.

---

## Концепция одной фразой

Один бэкенд обслуживает сотни студий. Каждая студия — это **тенант** со своим ботом,
своими услугами, своим расписанием и своими клиентами. Клиент видит только свою студию.

---

## Роли и что каждый видит

| Роль | Кто | Что видит / делает |
|---|---|---|
| **Клиент** | Пользователь Telegram | Услуги студии, портфолио, свои записи. Записывается, отменяет. |
| **Владелец студии** | Хозяин бизнеса | Управляет через бота: услуги, расписание, фото, записи. |
| **Платформа (ты)** | Ты | Все студии, тарифы, платежи, статистика. |

---

## Тарифы

### Free (бесплатно, навсегда)
- Максимум **5 активных услуг**
- До **200 записей в месяц**
- Стандартные уведомления (подтверждение + напоминание за 24ч)
- Портфолио: до **20 фото**

### Paid (ежемесячная подписка)
- **Неограниченное** количество услуг
- Неограниченное количество записей
- Кастомные шаблоны напоминаний (своё сообщение)
- Массовая рассылка клиентам (акции, сезонные предложения)
- Скидки постоянным клиентам (с N-го визита)
- Статистика: выручка, популярные услуги, конверсия слотов
- Экспорт записей в CSV
- Портфолио: без ограничений
- Приоритетная поддержка

> **Даунгрейд при неоплате**: услуги сверх 5 скрываются (не удаляются), записи продолжают работать.

---

## База данных — таблицы

### 1. `studios` — тенанты (студии)

```sql
id              UUID PRIMARY KEY
name            TEXT NOT NULL           -- «ProDetail»
tagline         TEXT                    -- «Профессиональный детейлинг»
phone           TEXT
address         TEXT
maps_url        TEXT                    -- ссылка на Яндекс.Карты / 2GIS
logo_url        TEXT                    -- S3/R2 ключ
bot_token       TEXT UNIQUE NOT NULL    -- токен от BotFather (зашифрован)
bot_username    TEXT UNIQUE NOT NULL    -- @username бота
owner_telegram_id BIGINT NOT NULL       -- telegram_id владельца
worked_count    INT DEFAULT 0           -- счётчик выполненных работ (вручную или авто)
plan            TEXT DEFAULT 'free'     -- 'free' | 'paid'
plan_expires_at TIMESTAMPTZ             -- NULL = free навсегда
stripe_customer_id TEXT                 -- для Stripe
yukassa_subscription_id TEXT            -- для ЮКассы
webhook_secret  TEXT                    -- для верификации входящих от Telegram
created_at      TIMESTAMPTZ DEFAULT NOW()
is_active       BOOLEAN DEFAULT TRUE    -- мягкое отключение
```

---

### 2. `services` — услуги студии

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
category        TEXT NOT NULL           -- 'wash' | 'polish' | 'interior' | 'protection' | 'complex'
title           TEXT NOT NULL
short_desc      TEXT
description     TEXT
duration        TEXT                    -- «4–6 часов»
emoji           TEXT                    -- «✨»
bg_gradient     TEXT                    -- CSS linear-gradient строка
featured        BOOLEAN DEFAULT FALSE   -- широкая карточка (только одна на студию)
includes        TEXT[]                  -- массив строк «Что входит»
price_sedan     INT
price_hatchback INT
price_crossover INT
price_suv       INT
price_minivan   INT
rating          NUMERIC(3,1) DEFAULT 0
reviews_count   INT DEFAULT 0
is_active       BOOLEAN DEFAULT TRUE
sort_order      INT DEFAULT 0
created_at      TIMESTAMPTZ DEFAULT NOW()
```

> **Бизнес-правило**: если `plan = 'free'`, то `COUNT(services WHERE is_active = TRUE) <= 5`.
> При попытке добавить 6-ю — бот сообщает о лимите и предлагает купить подписку.

---

### 3. `schedule` — рабочие часы студии

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
day_of_week     INT NOT NULL    -- 0=Вс, 1=Пн, ..., 6=Сб
open_time       TIME            -- '09:00'
close_time      TIME            -- '18:00'
is_working      BOOLEAN DEFAULT TRUE
slot_duration   INT DEFAULT 60  -- минут (30 или 60)
```

> По умолчанию при регистрации студии создаётся стандартное расписание: Пн–Сб 09:00–18:00.

---

### 4. `blocked_slots` — заблокированное время

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
blocked_date    DATE NOT NULL
blocked_time    TIME NOT NULL
reason          TEXT            -- «Выходной», «Технический перерыв» и т.д.
created_at      TIMESTAMPTZ DEFAULT NOW()
```

> Владелец блокирует через бот: `/block 2026-06-15 14:00 Обед`.

---

### 5. `bookings` — записи клиентов

```sql
id              TEXT PRIMARY KEY        -- 'BK-XXXXXX' (6 цифр)
studio_id       UUID REFERENCES studios
user_telegram_id BIGINT NOT NULL
user_name       TEXT
user_phone      TEXT
service_id      UUID REFERENCES services
car_type        TEXT NOT NULL           -- 'sedan' | 'hatchback' | ...
booking_date    DATE NOT NULL
booking_time    TIME NOT NULL
price           INT NOT NULL
comment         TEXT
status          TEXT DEFAULT 'confirmed' -- 'confirmed' | 'cancelled' | 'completed'
reminder_sent   BOOLEAN DEFAULT FALSE   -- флаг: напоминание отправлено
review_requested BOOLEAN DEFAULT FALSE  -- флаг: запрос отзыва отправлен
created_at      TIMESTAMPTZ DEFAULT NOW()
```

---

### 6. `portfolio` — фото работ (до/после)

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
service_category TEXT               -- для фильтра
car_name        TEXT                -- «BMW 5 серии»
label           TEXT                -- «Полировка»
before_url      TEXT                -- URL фото «до» (S3/R2)
after_url       TEXT                -- URL фото «после» (S3/R2)
sort_order      INT DEFAULT 0
created_at      TIMESTAMPTZ DEFAULT NOW()
```

---

### 7. `gallery_images` — фотографии в галерее услуги

```sql
id              UUID PRIMARY KEY
service_id      UUID REFERENCES services
image_url       TEXT NOT NULL
sort_order      INT DEFAULT 0
```

---

### 8. `reviews` — отзывы

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
service_id      UUID REFERENCES services
booking_id      TEXT REFERENCES bookings  -- от реальной записи
user_name       TEXT NOT NULL
car_name        TEXT
rating          INT CHECK (rating BETWEEN 1 AND 5)
text            TEXT
created_at      TIMESTAMPTZ DEFAULT NOW()
is_visible      BOOLEAN DEFAULT TRUE
```

---

### 9. `users` — клиенты (общая таблица)

```sql
telegram_id     BIGINT PRIMARY KEY
first_name      TEXT
last_name       TEXT
username        TEXT
phone           TEXT
created_at      TIMESTAMPTZ DEFAULT NOW()
```

> Один пользователь может пользоваться несколькими студиями на платформе.

---

### 10. `hero_slides` — баннеры главного экрана

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
stat            TEXT        -- «1 240»
label           TEXT        -- «автомобилей обработано»
bg_gradient     TEXT
sort_order      INT DEFAULT 0
```

---

### 11. `subscriptions` — журнал платежей

```sql
id              UUID PRIMARY KEY
studio_id       UUID REFERENCES studios
amount          INT                     -- в копейках/центах
currency        TEXT DEFAULT 'RUB'
provider        TEXT                    -- 'yukassa' | 'stripe'
provider_payment_id TEXT
status          TEXT                    -- 'pending' | 'paid' | 'failed' | 'refunded'
period_start    DATE
period_end      DATE
created_at      TIMESTAMPTZ DEFAULT NOW()
```

---

## API-эндпоинты

### Клиентские (Mini App → сервер)
Авторизация: `initData` из Telegram.WebApp передаётся в заголовке `X-Telegram-Init-Data`.
Сервер верифицирует HMAC-подпись используя `bot_token` студии.

```
GET  /api/:studioId/studio              — данные студии + hero_slides
GET  /api/:studioId/services            — список услуг (с фильтром ?category=)
GET  /api/:studioId/services/:id        — детальная + отзывы + gallery_images
GET  /api/:studioId/slots               — свободные слоты ?date=2026-06-15&service_id=
POST /api/:studioId/bookings            — создать запись
GET  /api/:studioId/bookings/my         — мои записи (по telegram_id из initData)
POST /api/:studioId/bookings/:id/cancel — отменить запись
GET  /api/:studioId/portfolio           — портфолио ?category=
```

### Webhook-эндпоинты

```
POST /webhook/bot/:studioId             — входящие сообщения от Telegram (per-studio webhook)
POST /webhook/payment/yukassa           — уведомления об оплате от ЮКассы
POST /webhook/payment/stripe            — уведомления об оплате от Stripe
```

### Платформенный admin (только ты, защищён API-ключом)

```
GET  /admin/studios                     — список всех студий
PATCH /admin/studios/:id/plan           — изменить тариф
GET  /admin/stats                       — общая статистика платформы
POST /admin/studios/:id/message         — отправить сообщение владельцу
```

---

## Управление студией через бота (команды для владельца)

Бот определяет владельца по `telegram_id`. Если `owner_telegram_id` совпадает — открывается admin-режим.

### Регистрация новой студии
```
/start  →  бот спрашивает: это первый запуск? → пошаговый онбординг:
  1. Название студии
  2. Адрес
  3. Телефон
  4. Рабочие часы (пример: Пн-Сб 9-18)
  → Студия создана, мини-кнопка настроена
```

### Управление услугами
```
/services          — список услуг с статусом и количеством
/add_service       — диалог: название → категория → описание → цены → emoji
/edit_service N    — редактировать услугу по номеру
/toggle_service N  — включить / выключить услугу
```

### Управление расписанием
```
/schedule          — показать текущее расписание
/set_hours ПН-ПТ 9:00-18:00 СБ 10:00-16:00
/block ДАТА ВРЕМЯ [причина]    — заблокировать слот
/unblock ДАТА ВРЕМЯ            — разблокировать
```

### Записи
```
/bookings          — записи на сегодня
/bookings ДАТА     — записи на дату (пример: /bookings 2026-06-15)
/complete ID       — пометить запись как выполненную
/cancel_booking ID — отменить запись (с уведомлением клиенту)
```

### Портфолио
```
/portfolio         — показать количество фото по категориям
  → владелец отправляет два фото подряд: бот спрашивает «до» или «после»,
    потом категорию, потом марку авто
```

### Статистика (только paid)
```
/stats             — записей за месяц, выручка, топ-3 услуги
/export            — ссылка на CSV с записями за последний месяц
```

### Подписка
```
/plan              — текущий тариф и дата окончания
/upgrade           — ссылка на оплату (ЮКасса или Stripe)
/billing           — история платежей
```

---

## Как работает расписание (собственный календарь)

```
Запрос свободных слотов для дня D и услуги S:

1. Берём schedule для studio_id: open_time, close_time, slot_duration
2. Генерируем все возможные слоты: [09:00, 10:00, 11:00, ..., 17:00]
3. Убираем слоты из blocked_slots где blocked_date = D
4. Убираем слоты из bookings где booking_date = D AND status != 'cancelled'
   (учитываем что услуга занимает N слотов по длительности)
5. Возвращаем оставшиеся слоты
```

> Длительность услуги определяется из `duration` (например «4–6 часов» → 4 занятых слота при 60-мин сетке).
> В БД хранить `duration_slots INT` — количество слотов, которые занимает услуга.

---

## Как работает уведомления (cron-задачи)

| Задача | Расписание | Действие |
|---|---|---|
| Напоминание | Каждый час | Найти bookings где `booking_date = завтра AND reminder_sent = FALSE` → отправить → поставить флаг |
| Запрос отзыва | Каждые 6 часов | Найти bookings где `status = 'completed' AND review_requested = FALSE AND completed_at < NOW() - 48h` → отправить → поставить флаг |
| Продление подписки | Каждый день | Найти studios где `plan_expires_at < NOW() + 3 days` → предупредить владельца |
| Даунгрейд | Каждый день | Найти studios где `plan = 'paid' AND plan_expires_at < NOW()` → перевести в free |

---

## Многотенантность — как Mini App знает о какой студии речь

Каждая студия настраивает Menu Button своего бота через команду `/start`.
Бэкенд автоматически вызывает `setChatMenuButton` с URL:

```
https://app.yourdomain.com/?s=STUDIO_UUID
```

Mini App при старте читает `?s=` из URL и использует этот `studioId` во всех запросах.

> Один домен — все студии. Frontend код один и тот же, данные — разные.

---

## Загрузка файлов (фото портфолио и лого)

- Хранилище: **Cloudflare R2** (совместим с S3 API, дешевле)
- Загрузка: владелец отправляет фото боту → бот загружает в R2 → сохраняет URL в БД
- URL публичный, с CDN
- Ограничения: max 5MB на фото, форматы JPEG/PNG/WebP
- Автоматическое сжатие: `sharp` (Node.js) → WebP 80% качество, thumbnails 400×300

---

## Авторизация клиентов

Telegram Mini App передаёт `initData` — строку с подписью от Telegram.
Сервер верифицирует её HMAC-SHA256 с помощью `bot_token` нужной студии.

```
Заголовок: X-Telegram-Init-Data: query_id=...&user=...&auth_date=...&hash=...

Сервер:
1. Берёт bot_token из studios WHERE id = :studioId
2. Проверяет HMAC
3. Извлекает telegram_id, first_name
4. Создаёт/обновляет запись в users
5. Запрос авторизован
```

> Токены JWT не нужны — Telegram сам гарантирует подлинность initData.

---

## Онбординг новой студии — полный сценарий

```
1. Студия создаёт бота через @BotFather → получает BOT_TOKEN
2. Пишет нашему платформенному боту: /register
3. Вводит BOT_TOKEN своего бота
4. Платформа:
   - Создаёт запись в studios
   - Устанавливает webhook: POST /webhook/bot/:studioId
   - Настраивает Menu Button бота студии
   - Создаёт дефолтное расписание (Пн-Сб 9-18)
5. Владелец пишет /start своему боту → видит приветствие
6. Заполняет: название, адрес, телефон, добавляет первые услуги
7. Mini App доступен по ссылке бота — клиенты видят студию
```

---

## Технический стек

| Слой | Технология | Обоснование |
|---|---|---|
| **Backend** | Node.js + Fastify | Быстрый, легковесный, хорошо подходит для Telegram webhooks |
| **БД** | PostgreSQL | Надёжность, поддержка JSON-полей, транзакции |
| **ORM** | Prisma | Типизация, миграции, удобный API |
| **Файлы** | Cloudflare R2 | Дешевле S3, CDN включён |
| **Изображения** | sharp | Сжатие и конвертация в WebP на лету |
| **Платежи** | ЮКасса + Stripe | ЮКасса — РФ студии, Stripe — остальные |
| **Cron** | node-cron | Напоминания и обслуживающие задачи |
| **Хостинг** | Railway или Render | PaaS, PostgreSQL включён, легко масштабировать |
| **Frontend** | Текущий (HTML+JS) | Параметризовать studioId — минимальные изменения |

---

## Порядок разработки (этапы)

### Этап 1 — Ядро (7–10 дней)
- [ ] Инициализация проекта: Fastify + Prisma + PostgreSQL
- [ ] Таблицы: studios, services, users, bookings, schedule, blocked_slots
- [ ] POST /webhook/bot/:studioId — получение сообщений от Telegram
- [ ] /start — регистрация студии (ввод BOT_TOKEN + базовые данные)
- [ ] Клиентские API: /studio, /services, /slots, /bookings (CRUD)
- [ ] Авторизация через initData HMAC
- [ ] Параметризация фронтенда: читать studioId из ?s= URL-параметра

### Этап 2 — Управление через бота (5–7 дней)
- [ ] /add_service, /edit_service, /toggle_service
- [ ] /schedule, /block, /unblock
- [ ] /bookings — просмотр записей владельцем
- [ ] Лимит 5 услуг для Free + сообщение о лимите
- [ ] Бот-уведомление клиенту после записи

### Этап 3 — Расписание и уведомления (4–5 дней)
- [ ] Алгоритм генерации слотов (schedule + blocked_slots + bookings)
- [ ] Cron: напоминание за 24ч
- [ ] Cron: запрос отзыва через 48ч после визита
- [ ] /complete — пометить запись выполненной

### Этап 4 — Медиа (3–4 дня)
- [ ] Cloudflare R2: подключение, загрузка через бота
- [ ] portfolio: добавление через диалог в боте
- [ ] gallery_images: добавление к услугам
- [ ] Таблица hero_slides: редактирование

### Этап 5 — Подписка и оплата (5–7 дней)
- [ ] Таблица subscriptions
- [ ] ЮКасса: создание ссылки на оплату + webhook
- [ ] Stripe: создание checkout session + webhook
- [ ] Cron: проверка истечения плана + даунгрейд
- [ ] /plan, /upgrade, /billing команды
- [ ] Paid-функции: кастомные напоминания, рассылка, статистика, экспорт CSV

### Этап 6 — Полировка (3–4 дня)
- [ ] /register через платформенный бот (онбординг)
- [ ] Admin API для управления платформой
- [ ] Rate limiting (защита от злоупотреблений)
- [ ] Логирование и мониторинг
- [ ] Документация для студий (как запустить с нуля)

---

## Что НЕ строим (намеренно)

| Функция | Причина |
|---|---|
| Google Calendar | Решили сделать собственный — проще для студий |
| Онлайн-оплата клиентами | В v1 — оплата на месте. В v2 через Telegram Payments |
| Мобильное приложение | Telegram Mini App заменяет его |
| Выбор мастера | Усложняет flow. Студия = один мастер или команда без разделения |
| Маркетплейс (поиск студий) | Каждая студия — изолированная витрина |
| Веб-сайт для клиентов | Только Telegram Mini App |
| Сложная аналитика | Базовая статистика достаточна на старте |
