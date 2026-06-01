/**
 * register-dialog.js — диалог регистрации новой студии через платформенного бота.
 *
 * Метафора: это как стойка регистрации в гостинице.
 * Новый мастер подходит, называет имя бота, название студии, адрес — и получает ключ
 * (ссылку на свой личный каталог). Мы за кулисами всё настраиваем сами.
 *
 * Состояние диалога живёт в Map (ключ: telegram_id владельца).
 */

import { supabase } from '../supabase.js';

const state = new Map();

// ──────────────────────────────────────────────
// Отправка сообщения через платформенного бота
// ──────────────────────────────────────────────

async function send(chatId, text) {
  const token = process.env.PLATFORM_BOT_TOKEN;
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
  } catch { /* сеть временно недоступна — не падаем */ }
}

// ──────────────────────────────────────────────
// Telegram API: проверка токена и настройка бота
// ──────────────────────────────────────────────

async function validateBotToken(token) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await res.json();
    return data.ok ? data.result : null; // { id, username, first_name }
  } catch {
    return null;
  }
}

async function setBotWebhook(botToken, studioId) {
  const backendUrl = process.env.BACKEND_URL;
  await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: `${backendUrl}/webhook/bot/${studioId}` }),
  });
}

async function setMenuButton(botToken, studioId) {
  const appUrl = process.env.APP_DOMAIN;
  await fetch(`https://api.telegram.org/bot${botToken}/setChatMenuButton`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      menu_button: {
        type: 'web_app',
        text: 'Записаться',
        web_app: { url: `${appUrl}/?s=${studioId}` },
      },
    }),
  });
}

async function createDefaultSchedule(studioId) {
  // Пн–Сб рабочие (09:00–18:00), Вс — выходной
  const rows = [0, 1, 2, 3, 4, 5, 6].map(day => ({
    studio_id: studioId,
    day_of_week: day,
    open_time: '09:00',
    close_time: '18:00',
    is_working: day !== 0,
    slot_duration: 60,
  }));
  await supabase.from('schedule').insert(rows);
}

// ──────────────────────────────────────────────
// Публичный API модуля
// ──────────────────────────────────────────────

export function hasRegisterDialog(telegramId) {
  return state.has(telegramId);
}

export async function startRegisterDialog(telegramId) {
  // Если у этого telegram_id уже есть студия — не даём дублировать
  const { data: existing } = await supabase
    .from('studios')
    .select('id, name')
    .eq('owner_telegram_id', telegramId)
    .single();

  if (existing) {
    await send(telegramId,
      `✅ Ваша студия «${existing.name}» уже зарегистрирована.\n\n` +
      `Управляйте ею через вашего бота.`
    );
    return;
  }

  state.set(telegramId, { step: 0, data: {} });
  await send(telegramId,
    `🚀 <b>Регистрация студии</b>\n\n` +
    `Шаг 1 из 4 — Вставьте <b>BOT_TOKEN</b> вашего бота.\n\n` +
    `Если у вас нет бота — создайте через @BotFather командой /newbot\n` +
    `Токен выглядит так: <code>123456789:ABCdef-Gh...</code>\n\n` +
    `/cancel — отменить`
  );
}

export async function handleRegisterInput(telegramId, text) {
  const s = state.get(telegramId);
  if (!s) return false;

  if (text === '/cancel') {
    state.delete(telegramId);
    await send(telegramId, '❌ Регистрация отменена.');
    return true;
  }

  switch (s.step) {

    case 0: { // BOT_TOKEN → проверяем через Telegram API
      await send(telegramId, '⏳ Проверяю токен...');

      const botInfo = await validateBotToken(text);
      if (!botInfo) {
        await send(telegramId,
          `❌ Токен не подошёл. Проверьте и попробуйте снова.\n\n` +
          `Формат: <code>123456789:ABCdef-Gh...</code>`
        );
        return true;
      }

      // Токен уже зарегистрирован?
      const { data: taken } = await supabase
        .from('studios')
        .select('id')
        .eq('bot_token', text)
        .single();

      if (taken) {
        await send(telegramId, `⚠️ Этот бот уже зарегистрирован на платформе.`);
        return true;
      }

      s.data.bot_token = text;
      s.data.bot_username = botInfo.username;
      s.step = 1;
      await send(telegramId,
        `✅ Бот @${botInfo.username} подтверждён!\n\n` +
        `Шаг 2 из 4 — Введите <b>название</b> вашей студии:\n` +
        `(Например: «ProDetail», «AutoSpa», «CleanCar»)`
      );
      return true;
    }

    case 1: { // Название студии
      if (text.length < 2) {
        await send(telegramId, 'Название слишком короткое. Введите ещё раз:');
        return true;
      }
      s.data.name = text;
      s.step = 2;
      await send(telegramId,
        `Шаг 3 из 4 — Введите <b>адрес</b> студии:\n` +
        `(Или /skip — добавить позже)`
      );
      return true;
    }

    case 2: { // Адрес
      s.data.address = text === '/skip' ? null : text;
      s.step = 3;
      await send(telegramId,
        `Шаг 4 из 4 — Введите <b>телефон</b> для записи клиентов:\n` +
        `(Или /skip — добавить позже)`
      );
      return true;
    }

    case 3: { // Телефон → создаём всё
      s.data.phone = text === '/skip' ? null : text;
      state.delete(telegramId);

      await send(telegramId, '⏳ Создаю студию и настраиваю бота...');

      const { data: studio, error } = await supabase
        .from('studios')
        .insert({
          name:              s.data.name,
          address:           s.data.address,
          phone:             s.data.phone,
          bot_token:         s.data.bot_token,
          bot_username:      s.data.bot_username,
          owner_telegram_id: telegramId,
        })
        .select('id')
        .single();

      if (error) {
        await send(telegramId, `❌ Ошибка при создании студии: ${error.message}`);
        return true;
      }

      // Параллельно: webhook + кнопка меню + расписание по умолчанию
      await Promise.all([
        setBotWebhook(s.data.bot_token, studio.id),
        setMenuButton(s.data.bot_token, studio.id),
        createDefaultSchedule(studio.id),
      ]);

      const appUrl = process.env.APP_DOMAIN;
      await send(telegramId,
        `🎉 <b>Студия «${s.data.name}» подключена!</b>\n\n` +
        `Бот: @${s.data.bot_username}\n` +
        `Тариф: Free (до 5 услуг)\n\n` +
        `<b>Что сделала платформа за вас:</b>\n` +
        `✅ Webhook бота настроен\n` +
        `✅ Кнопка «Записаться» добавлена в бот\n` +
        `✅ Расписание Пн–Сб 09:00–18:00 создано\n\n` +
        `<b>Что делать дальше:</b>\n` +
        `1. Перейдите в @${s.data.bot_username}\n` +
        `2. Напишите /start\n` +
        `3. Добавьте услуги: /add_service\n\n` +
        `Ссылка на каталог:\n${appUrl}/?s=${studio.id}`
      );
      return true;
    }
  }

  return true;
}
