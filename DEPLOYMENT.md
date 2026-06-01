# DEPLOYMENT.md — Деплой ProDetail

> Пошаговая инструкция для новичка. Никаких лишних шагов — только то, что нужно для этого проекта.

---

## Схема: что куда едет

```
Клиент                    Сервисы
──────                    ────────
Telegram
  │
  ├─ Mini App ──────────► Vercel          (фронтенд: tg-app/)
  │        ▲                │
  │        │                ▼
  │        └──────────── Beget VPS        (бэкенд: backend/)
  │                         │
  └─ Бот ──────────────► Beget VPS        (webhook + команды)
                            │
                            ▼
                         Supabase         (база данных, облако)
```

**Что уже готово:** Supabase настроен, схема БД залита, бот создан.  
**Что делаем сейчас:** деплоим фронтенд на Vercel, бэкенд на Beget, регистрируем webhooks.

---

## Что нужно иметь

- [ ] Аккаунт на [Vercel](https://vercel.com) — для фронтенда (бесплатно)
- [ ] Аккаунт на [GitHub](https://github.com) — для загрузки кода
- [ ] VPS на Beget с Ubuntu 22.04 — для бэкенда
- [ ] Домен или поддомен для бэкенда (например `api.prodetail.ru`)
- [ ] Все данные из `backend/.env` под рукой

---

## Часть 1 — Фронтенд на Vercel

Фронтенд — это папка `tg-app/`. Там обычные HTML/CSS/JS-файлы.  
Vercel их просто раздаёт как сайт. Никакого сервера не нужно.

### 1.1 Узнать URL бэкенда заранее

Прежде чем деплоить фронтенд, нужно знать, по какому адресу будет работать бэкенд.  
Например: `https://api.prodetail.ru`

Впиши этот адрес в [tg-app/index.html](tg-app/index.html):

```html
<script>
  window.APP_CONFIG = {
    apiUrl: 'https://api.prodetail.ru'   // ← вставь свой адрес бэкенда
  };
</script>
```

### 1.2 Загрузить код на GitHub

Создай репозиторий на GitHub (можно приватный), загрузи туда весь проект.

```bash
# В папке проекта pro-detail/
git init
git add .
git commit -m "initial"
git remote add origin https://github.com/твой-username/pro-detail.git
git push -u origin main
```

### 1.3 Подключить Vercel

1. Зайди на [vercel.com](https://vercel.com) → **Add New Project**
2. Выбери свой репозиторий с GitHub
3. В настройках проекта укажи:
   - **Root Directory:** `tg-app`
   - **Framework Preset:** Other
   - Build Command: *(оставь пустым)*
   - Output Directory: *(оставь пустым)*
4. Нажми **Deploy**

Vercel даст тебе URL вида `https://tg-app-xxx.vercel.app`.  
Это и есть адрес твоего Mini App.

### 1.4 Привязать домен (опционально)

В Vercel → Settings → Domains → добавь свой домен.  
SSL настроится автоматически.

---

## Часть 2 — Бэкенд на Beget VPS

Бэкенд — это папка `backend/`. Node.js-приложение, которое принимает запросы от Mini App и от Telegram.

> **Метафора:** VPS — это компьютер в дата-центре, который работает 24/7. Мы подключаемся к нему по SSH (как TeamViewer, только через терминал) и запускаем на нём сервер.

### 2.1 Подключиться к серверу

```bash
ssh root@IP_АДРЕС_СЕРВЕРА
```

IP-адрес смотри в панели управления Beget → VPS.

### 2.2 Установить Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs
node -v   # должно показать v20.x.x
```

### 2.3 Установить PM2

PM2 — это менеджер процессов. Он следит, чтобы бэкенд работал всегда:  
перезапускает при падении, стартует после перезагрузки сервера.

```bash
npm install -g pm2
```

### 2.4 Установить Nginx

Nginx — это «дверной охранник»: принимает запросы на 443 (HTTPS) и передаёт их на порт 3000, где работает Node.js.

```bash
apt-get install -y nginx
```

### 2.5 Загрузить код на сервер

**Вариант А — через Git (рекомендуется):**

```bash
cd /var/www
git clone https://github.com/твой-username/pro-detail.git
cd pro-detail/backend
npm install --production
```

**Вариант Б — через SCP (с твоего компьютера):**

```bash
# Выполнить на своём компьютере (не на сервере)
scp -r "C:\Users\etern\OneDrive\Документы\pro-detail\backend" root@IP_АДРЕС:/var/www/pro-detail/
```

### 2.6 Создать .env на сервере

```bash
nano /var/www/pro-detail/backend/.env
```

Вставь и заполни:

```env
SUPABASE_URL=https://irlatddelzjbyouatkrq.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJhbG...   # из Supabase → Settings → API

PORT=3000
NODE_ENV=production

PLATFORM_BOT_TOKEN=8693467929:AAEfkM2RoiKSnUd743HvGX_FCvrxIEhq-n4

APP_DOMAIN=https://tg-app-xxx.vercel.app   # URL фронтенда с Vercel
BACKEND_URL=https://api.prodetail.ru       # URL этого сервера
```

Сохрани: `Ctrl+O`, `Enter`, `Ctrl+X`.

### 2.7 Запустить через PM2

```bash
cd /var/www/pro-detail/backend
pm2 start src/server.js --name prodetail-backend
pm2 save                      # запомнить, чтобы стартовал после перезагрузки
pm2 startup                   # выполни команду, которую выведет PM2
```

Проверь, что работает:

```bash
pm2 status
pm2 logs prodetail-backend --lines 20
```

Должно быть `status: online` и в логах `ProDetail backend running on port 3000`.

### 2.8 Настроить Nginx

Создай конфиг для сайта:

```bash
nano /etc/nginx/sites-available/prodetail-api
```

Вставь (замени `api.prodetail.ru` на свой домен):

```nginx
server {
    listen 80;
    server_name api.prodetail.ru;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Активируй и проверь:

```bash
ln -s /etc/nginx/sites-available/prodetail-api /etc/nginx/sites-enabled/
nginx -t          # должно быть: syntax is ok
systemctl reload nginx
```

### 2.9 Подключить HTTPS (SSL)

Telegram требует HTTPS для webhooks. Certbot выдаёт бесплатный сертификат.

```bash
apt-get install -y certbot python3-certbot-nginx
certbot --nginx -d api.prodetail.ru
```

Certbot сам обновит конфиг Nginx и настроит автопродление.

Проверь что работает:

```bash
curl https://api.prodetail.ru/health
# Должно вернуть: {"ok":true,"ts":...}
```

---

## Часть 3 — Регистрация webhooks в Telegram

Теперь нужно сказать Telegram: «когда кто-то пишет нашему платформенному боту — отправляй данные на наш сервер».

### 3.1 Зарегистрировать webhook платформенного бота

Выполни в терминале (на любом компьютере):

```bash
curl -X POST "https://api.telegram.org/bot8693467929:AAEfkM2RoiKSnUd743HvGX_FCvrxIEhq-n4/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://api.prodetail.ru/webhook/platform"}'
```

Должно вернуть: `{"ok":true,"result":true,...}`

### 3.2 Проверить webhook

```bash
curl "https://api.telegram.org/bot8693467929:AAEfkM2RoiKSnUd743HvGX_FCvrxIEhq-n4/getWebhookInfo"
```

В ответе смотри:
- `"url"` — должен быть твой адрес
- `"last_error_message"` — должен быть пустым

### 3.3 Проверить всё вместе

1. Открой Telegram → найди `@prodetail777_bot`
2. Напиши `/start` — должно прийти приветствие платформы
3. Напиши `/register` — бот попросит BOT_TOKEN студии
4. Введи BOT_TOKEN любого тестового бота
5. После завершения диалога — в Supabase → Table Editor → `studios` должна появиться новая запись

---

## Часть 4 — Обновление кода

Когда понадобится обновить бэкенд:

```bash
cd /var/www/pro-detail/backend
git pull                              # скачать новый код
npm install --production              # обновить зависимости (если менялись)
pm2 restart prodetail-backend         # перезапустить
pm2 logs prodetail-backend --lines 30 # проверить логи
```

Когда понадобится обновить фронтенд — Vercel задеплоит автоматически при пуше в GitHub.

---

## Чек-лист перед запуском

```
Supabase
  [ ] Проект создан, схема залита (11 таблиц)
  [ ] Service role key скопирован в .env

Фронтенд
  [ ] APP_CONFIG.apiUrl указывает на реальный бэкенд
  [ ] Задеплоен на Vercel, открывается по HTTPS

Бэкенд
  [ ] .env заполнен всеми значениями
  [ ] PM2 статус: online
  [ ] curl /health возвращает {"ok":true}
  [ ] HTTPS работает (сертификат выдан)

Telegram
  [ ] Webhook платформенного бота зарегистрирован
  [ ] /start отвечает в @prodetail777_bot
  [ ] /register проходит все 4 шага

Тест записи
  [ ] Студия зарегистрирована через /register
  [ ] В боте студии кнопка «Записаться» открывает Mini App с ?s=UUID
  [ ] В Mini App видны услуги этой студии
  [ ] Запись создаётся, уведомление приходит в Telegram
```

---

## Частые ошибки

| Ошибка | Причина | Решение |
|--------|---------|---------|
| `502 Bad Gateway` | PM2 не запущен | `pm2 restart prodetail-backend` |
| Webhook 404 | Неверный URL в setWebhook | Проверь `BACKEND_URL` в .env |
| `401 Unauthorized` | Неверный initData | В dev — убери `NODE_ENV=production` |
| Mini App пустой | Неверный `apiUrl` в index.html | Замени на реальный URL бэкенда |
| Бот не отвечает | Webhook не зарегистрирован | Повтори шаг 3.1 |
| `SUPABASE_URL` ошибка | Неверный ключ | Убедись что это service_role, не anon |
