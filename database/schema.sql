-- =============================================================
--  ProDetail SaaS — схема базы данных
--  База: Supabase (PostgreSQL 15)
--  Запускать целиком в: Supabase Dashboard → SQL Editor → New query
-- =============================================================

-- -------------------------------------------------------------
-- ВСПОМОГАТЕЛЬНАЯ ФУНКЦИЯ: генерация ID записи вида BK-123456
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION generate_booking_id()
RETURNS TEXT AS $$
DECLARE
  new_id TEXT;
  exists BOOLEAN;
BEGIN
  LOOP
    new_id := 'BK-' || LPAD(FLOOR(RANDOM() * 900000 + 100000)::TEXT, 6, '0');
    SELECT EXISTS(SELECT 1 FROM bookings WHERE id = new_id) INTO exists;
    EXIT WHEN NOT exists;
  END LOOP;
  RETURN new_id;
END;
$$ LANGUAGE plpgsql;


-- =============================================================
-- 1. USERS — клиенты платформы (по telegram_id)
-- =============================================================
-- Один человек может пользоваться разными студиями на платформе.
-- Запись создаётся при первом обращении клиента к любой студии.

CREATE TABLE IF NOT EXISTS users (
  telegram_id   BIGINT       PRIMARY KEY,
  first_name    TEXT,
  last_name     TEXT,
  username      TEXT,
  phone         TEXT,
  created_at    TIMESTAMPTZ  DEFAULT NOW()
);

COMMENT ON TABLE users IS 'Клиенты Telegram. Один клиент — одна запись на всю платформу.';


-- =============================================================
-- 2. STUDIOS — студии (тенанты)
-- =============================================================
-- Каждая студия — это отдельный бизнес со своим ботом.
-- bot_token хранится зашифрованным на уровне приложения (см. backend).

CREATE TABLE IF NOT EXISTS studios (
  id                      UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name                    TEXT         NOT NULL,
  tagline                 TEXT,
  phone                   TEXT,
  address                 TEXT,
  maps_url                TEXT,
  logo_url                TEXT,
  bot_token               TEXT         UNIQUE NOT NULL,
  bot_username            TEXT         UNIQUE NOT NULL,
  owner_telegram_id       BIGINT       NOT NULL,
  worked_count            INT          DEFAULT 0,
  plan                    TEXT         DEFAULT 'free' CHECK (plan IN ('free', 'paid')),
  plan_expires_at         TIMESTAMPTZ,
  stripe_customer_id      TEXT,
  yukassa_subscription_id TEXT,
  webhook_secret          TEXT,
  is_active               BOOLEAN      DEFAULT TRUE,
  created_at              TIMESTAMPTZ  DEFAULT NOW()
);

COMMENT ON TABLE studios IS 'Студии-тенанты. Каждая — своя витрина с ботом.';
COMMENT ON COLUMN studios.bot_token IS 'Зашифровывать на уровне приложения перед записью.';
COMMENT ON COLUMN studios.plan IS 'free: до 5 услуг и 200 записей/мес. paid: без ограничений.';


-- =============================================================
-- 3. SERVICES — услуги студии
-- =============================================================
-- Free-план: не более 5 активных услуг (проверяется в коде бэкенда).
-- duration_slots — сколько временных слотов занимает услуга (1 слот = 60 мин).

CREATE TABLE IF NOT EXISTS services (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id       UUID         NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  category        TEXT         NOT NULL CHECK (category IN ('wash', 'polish', 'interior', 'protection', 'complex')),
  title           TEXT         NOT NULL,
  short_desc      TEXT,
  description     TEXT,
  duration        TEXT,
  duration_slots  INT          DEFAULT 1,
  emoji           TEXT,
  bg_gradient     TEXT,
  featured        BOOLEAN      DEFAULT FALSE,
  includes        TEXT[]       DEFAULT '{}',
  price_sedan     INT,
  price_hatchback INT,
  price_crossover INT,
  price_suv       INT,
  price_minivan   INT,
  rating          NUMERIC(3,1) DEFAULT 0,
  reviews_count   INT          DEFAULT 0,
  is_active       BOOLEAN      DEFAULT TRUE,
  sort_order      INT          DEFAULT 0,
  created_at      TIMESTAMPTZ  DEFAULT NOW()
);

COMMENT ON TABLE services IS 'Услуги студии. Лимит активных на free-плане = 5 (проверяется в API).';
COMMENT ON COLUMN services.duration_slots IS 'Сколько часовых слотов занимает услуга. 4 часа = 4 слота.';
COMMENT ON COLUMN services.featured IS 'Только одна услуга на студию может быть featured (широкая карточка).';


-- =============================================================
-- 4. SCHEDULE — рабочие часы студии
-- =============================================================
-- 7 строк на студию (по одной на каждый день недели).
-- Создаются автоматически при регистрации студии.

CREATE TABLE IF NOT EXISTS schedule (
  id              UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id       UUID    NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  day_of_week     INT     NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  open_time       TIME,
  close_time      TIME,
  is_working      BOOLEAN DEFAULT TRUE,
  slot_duration   INT     DEFAULT 60,
  UNIQUE (studio_id, day_of_week)
);

COMMENT ON TABLE schedule IS 'Рабочие часы. 0=Вс, 1=Пн, ..., 6=Сб. 7 строк на студию.';
COMMENT ON COLUMN schedule.slot_duration IS 'Длина одного слота в минутах (30 или 60).';


-- =============================================================
-- 5. BLOCKED_SLOTS — заблокированное время
-- =============================================================
-- Владелец ставит блок на конкретную дату+время через бота.
-- Пример: обед, отпуск, технический перерыв.

CREATE TABLE IF NOT EXISTS blocked_slots (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id     UUID        NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  blocked_date  DATE        NOT NULL,
  blocked_time  TIME        NOT NULL,
  reason        TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (studio_id, blocked_date, blocked_time)
);

COMMENT ON TABLE blocked_slots IS 'Заблокированные слоты. Не отображаются как свободные.';


-- =============================================================
-- 6. BOOKINGS — записи клиентов
-- =============================================================
-- Центральная таблица. ID в формате BK-123456 для читаемости.
-- completed_at нужен для крон-задачи запроса отзыва (через 48ч).

CREATE TABLE IF NOT EXISTS bookings (
  id                TEXT        PRIMARY KEY DEFAULT generate_booking_id(),
  studio_id         UUID        NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  user_telegram_id  BIGINT      NOT NULL REFERENCES users(telegram_id),
  user_name         TEXT,
  user_phone        TEXT,
  service_id        UUID        REFERENCES services(id) ON DELETE SET NULL,
  car_type          TEXT        NOT NULL CHECK (car_type IN ('sedan', 'hatchback', 'crossover', 'suv', 'minivan')),
  booking_date      DATE        NOT NULL,
  booking_time      TIME        NOT NULL,
  price             INT         NOT NULL,
  comment           TEXT,
  status            TEXT        DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  reminder_sent     BOOLEAN     DEFAULT FALSE,
  review_requested  BOOLEAN     DEFAULT FALSE,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE bookings IS 'Записи клиентов. ID вида BK-123456.';
COMMENT ON COLUMN bookings.completed_at IS 'Устанавливается при /complete. Нужно для крон-запроса отзыва (48ч).';


-- =============================================================
-- 7. PORTFOLIO — фото работ (до/после)
-- =============================================================
-- before_url и after_url — публичные URL из Cloudflare R2.

CREATE TABLE IF NOT EXISTS portfolio (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id         UUID        NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  service_category  TEXT,
  car_name          TEXT,
  label             TEXT,
  before_url        TEXT,
  after_url         TEXT,
  sort_order        INT         DEFAULT 0,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE portfolio IS 'Пары фото до/после. Free: до 20 штук. Paid: без ограничений.';


-- =============================================================
-- 8. GALLERY_IMAGES — галерея фото в карточке услуги
-- =============================================================

CREATE TABLE IF NOT EXISTS gallery_images (
  id          UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id  UUID  NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  image_url   TEXT  NOT NULL,
  sort_order  INT   DEFAULT 0
);

COMMENT ON TABLE gallery_images IS 'Фотографии в карточке конкретной услуги.';


-- =============================================================
-- 9. REVIEWS — отзывы клиентов
-- =============================================================
-- Привязаны к реальной записи, чтобы нельзя было оставить
-- отзыв без посещения.

CREATE TABLE IF NOT EXISTS reviews (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id   UUID        NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  service_id  UUID        REFERENCES services(id) ON DELETE SET NULL,
  booking_id  TEXT        REFERENCES bookings(id) ON DELETE SET NULL,
  user_name   TEXT        NOT NULL,
  car_name    TEXT,
  rating      INT         NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text        TEXT,
  is_visible  BOOLEAN     DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE reviews IS 'Отзывы только от реальных клиентов (booking_id обязателен в API).';


-- =============================================================
-- 10. HERO_SLIDES — баннеры главного экрана Mini App
-- =============================================================

CREATE TABLE IF NOT EXISTS hero_slides (
  id          UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id   UUID  NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  stat        TEXT,
  label       TEXT,
  bg_gradient TEXT,
  sort_order  INT   DEFAULT 0
);

COMMENT ON TABLE hero_slides IS 'Карточки-баннеры на главном экране (карусель).';


-- =============================================================
-- 11. SUBSCRIPTIONS — журнал платежей
-- =============================================================
-- Каждая оплата подписки — отдельная строка.
-- amount в наименьших единицах валюты (копейки для RUB, центы для USD).

CREATE TABLE IF NOT EXISTS subscriptions (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_id           UUID        NOT NULL REFERENCES studios(id) ON DELETE CASCADE,
  amount              INT         NOT NULL,
  currency            TEXT        DEFAULT 'RUB',
  provider            TEXT        NOT NULL CHECK (provider IN ('yukassa', 'stripe')),
  provider_payment_id TEXT,
  status              TEXT        DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  period_start        DATE,
  period_end          DATE,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

COMMENT ON TABLE subscriptions IS 'Журнал платежей. 1 строка = 1 транзакция.';


-- =============================================================
-- ИНДЕКСЫ — ускоряют частые запросы
-- =============================================================
-- Без индексов PostgreSQL перебирает всю таблицу при каждом запросе.
-- С индексами — находит данные за миллисекунды.

-- Бэкенд часто ищет услуги и записи по studio_id
CREATE INDEX IF NOT EXISTS idx_services_studio_id   ON services(studio_id);
CREATE INDEX IF NOT EXISTS idx_bookings_studio_id   ON bookings(studio_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_studio_id  ON portfolio(studio_id);
CREATE INDEX IF NOT EXISTS idx_hero_slides_studio_id ON hero_slides(studio_id);
CREATE INDEX IF NOT EXISTS idx_reviews_studio_id    ON reviews(studio_id);
CREATE INDEX IF NOT EXISTS idx_schedule_studio_id   ON schedule(studio_id);
CREATE INDEX IF NOT EXISTS idx_blocked_slots_studio_id ON blocked_slots(studio_id);

-- Крон-задача: поиск записей на завтра для напоминаний
CREATE INDEX IF NOT EXISTS idx_bookings_date_reminder
  ON bookings(booking_date, reminder_sent)
  WHERE reminder_sent = FALSE AND status = 'confirmed';

-- Крон-задача: поиск завершённых записей для запроса отзыва
CREATE INDEX IF NOT EXISTS idx_bookings_completed_review
  ON bookings(completed_at, review_requested)
  WHERE review_requested = FALSE AND status = 'completed';

-- Клиент смотрит свои записи
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_telegram_id);

-- Слоты: поиск занятых на конкретную дату
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(studio_id, booking_date);
CREATE INDEX IF NOT EXISTS idx_blocked_slots_date ON blocked_slots(studio_id, blocked_date);

-- Подписки: история платежей студии
CREATE INDEX IF NOT EXISTS idx_subscriptions_studio_id ON subscriptions(studio_id);

-- Крон: истекающие подписки
CREATE INDEX IF NOT EXISTS idx_studios_plan_expires ON studios(plan_expires_at)
  WHERE plan = 'paid';


-- =============================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================
-- RLS — это охранник внутри базы данных.
-- Наш бэкенд использует service_role (мастер-ключ) и обходит RLS.
-- RLS защищает от прямого доступа к БД в обход API (anon ключ).

ALTER TABLE users             ENABLE ROW LEVEL SECURITY;
ALTER TABLE studios           ENABLE ROW LEVEL SECURITY;
ALTER TABLE services          ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule          ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_slots     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings          ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio         ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_images    ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews           ENABLE ROW LEVEL SECURITY;
ALTER TABLE hero_slides       ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions     ENABLE ROW LEVEL SECURITY;

-- Запрещаем любой прямой доступ через anon-ключ (публичный ключ Supabase).
-- Весь доступ только через наш Fastify API (который использует service_role).

CREATE POLICY "deny_anon_users"          ON users          FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_studios"        ON studios        FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_services"       ON services       FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_schedule"       ON schedule       FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_blocked_slots"  ON blocked_slots  FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_bookings"       ON bookings       FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_portfolio"      ON portfolio      FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_gallery"        ON gallery_images FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_reviews"        ON reviews        FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_hero_slides"    ON hero_slides    FOR ALL TO anon USING (FALSE);
CREATE POLICY "deny_anon_subscriptions"  ON subscriptions  FOR ALL TO anon USING (FALSE);


-- =============================================================
-- ПРОВЕРКА: список созданных таблиц
-- =============================================================
-- Выполни эту строку отдельно после запуска схемы:
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
