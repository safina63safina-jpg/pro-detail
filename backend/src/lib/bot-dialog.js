/**
 * Конечный автомат для диалогов бота.
 *
 * Метафора: это как анкета — бот задаёт вопросы по одному,
 * запоминает ответы, и когда анкета заполнена — сохраняет всё в БД.
 *
 * Состояние хранится в памяти (Map). Для продакшена — заменить на Redis.
 * Ключ: telegram_id (number). Значение: { dialog, step, data }
 */

import { supabase } from '../supabase.js';

const state = new Map();

const CATEGORIES = [
  { key: 'wash',       label: 'Мойка' },
  { key: 'polish',     label: 'Полировка' },
  { key: 'interior',   label: 'Салон' },
  { key: 'protection', label: 'Защита' },
  { key: 'complex',    label: 'Комплекс' },
];

// ──────────────────────────────────────────────
// Публичный API модуля
// ──────────────────────────────────────────────

/** Возвращает true если у пользователя есть активный диалог */
export function hasActiveDialog(telegramId) {
  return state.has(telegramId);
}

/** Обрабатывает входящий текст в рамках активного диалога */
export async function handleDialogInput(telegramId, text, studioId, botToken) {
  const s = state.get(telegramId);
  if (!s) return false;

  if (s.dialog === 'add_service') {
    await handleAddServiceStep(telegramId, text, studioId, botToken, s);
    return true;
  }

  return false;
}

/** Запускает диалог добавления услуги */
export async function startAddServiceDialog(telegramId, studioId, botToken) {
  // Проверяем лимит Free-плана
  const { data: studio } = await supabase
    .from('studios')
    .select('plan')
    .eq('id', studioId)
    .single();

  if (studio?.plan === 'free') {
    const { count } = await supabase
      .from('services')
      .select('*', { count: 'exact', head: true })
      .eq('studio_id', studioId)
      .eq('is_active', true);

    if (count >= 5) {
      await send(botToken, telegramId,
        '⛔ На бесплатном тарифе можно иметь не более 5 активных услуг.\n\n' +
        'Чтобы добавить больше, перейдите на платный тариф: /upgrade'
      );
      return;
    }
  }

  state.set(telegramId, { dialog: 'add_service', step: 0, data: {}, studioId });
  await send(botToken, telegramId,
    '➕ <b>Новая услуга</b>\n\n' +
    'Шаг 1 из 6 — Введите <b>название</b> услуги:\n' +
    '(Например: «Комплексная полировка кузова»)\n\n' +
    '/cancel — отменить'
  );
}

// ──────────────────────────────────────────────
// Шаги диалога add_service
// ──────────────────────────────────────────────

async function handleAddServiceStep(telegramId, text, studioId, botToken, s) {
  if (text === '/cancel') {
    state.delete(telegramId);
    return send(botToken, telegramId, '❌ Добавление услуги отменено.');
  }

  switch (s.step) {
    case 0: // Название
      s.data.title = text;
      s.step = 1;
      return send(botToken, telegramId,
        'Шаг 2 из 6 — Выберите <b>категорию</b> (введите номер):\n\n' +
        CATEGORIES.map((c, i) => `${i + 1}. ${c.label}`).join('\n')
      );

    case 1: { // Категория
      const idx = parseInt(text, 10) - 1;
      if (isNaN(idx) || idx < 0 || idx >= CATEGORIES.length) {
        return send(botToken, telegramId, `Введите число от 1 до ${CATEGORIES.length}`);
      }
      s.data.category = CATEGORIES[idx].key;
      s.step = 2;
      return send(botToken, telegramId,
        'Шаг 3 из 6 — Короткое <b>описание</b> для карточки:\n' +
        '(1-2 предложения, или /skip)'
      );
    }

    case 2: // Описание
      s.data.short_desc = text === '/skip' ? null : text;
      s.step = 3;
      return send(botToken, telegramId,
        'Шаг 4 из 6 — <b>Длительность</b> услуги:\n' +
        '(Например: «2-3 часа», «от 4 часов»)\n\n' +
        'И сколько <b>часовых слотов</b> она занимает? (просто число)\n' +
        'Отправьте через запятую: <code>2-3 часа, 3</code>'
      );

    case 3: { // Длительность + слоты
      const parts = text.split(',').map(p => p.trim());
      s.data.duration = parts[0];
      s.data.duration_slots = parseInt(parts[1], 10) || 1;
      s.step = 4;
      return send(botToken, telegramId,
        'Шаг 5 из 6 — <b>Цены</b> по типам авто (через запятую, в рублях):\n\n' +
        '<code>Седан, Хэтчбек, Кроссовер, Внедорожник, Минивэн</code>\n\n' +
        'Пример: <code>990, 890, 1290, 1590, 1890</code>\n' +
        '(если цена одинакова для всех — введите одно число)'
      );
    }

    case 4: { // Цены
      const nums = text.split(',').map(p => parseInt(p.trim(), 10)).filter(n => !isNaN(n));
      if (nums.length === 0) {
        return send(botToken, telegramId, 'Введите хотя бы одну цену числом.');
      }
      const [sedan, hatch, cross, suv, minivan] = nums.length === 1
        ? [nums[0], nums[0], nums[0], nums[0], nums[0]]
        : nums;

      s.data.price_sedan     = sedan     || nums[0];
      s.data.price_hatchback = hatch     || nums[0];
      s.data.price_crossover = cross     || nums[0];
      s.data.price_suv       = suv       || nums[0];
      s.data.price_minivan   = minivan   || nums[0];
      s.step = 5;
      return send(botToken, telegramId,
        'Шаг 6 из 6 — <b>Emoji</b> для услуги:\n' +
        '(Например: ✨ 🚗 💎 🧴 или /skip)'
      );
    }

    case 5: { // Emoji → сохраняем
      s.data.emoji = text === '/skip' ? null : text;

      const { error } = await supabase.from('services').insert({
        studio_id:       s.studioId,
        category:        s.data.category,
        title:           s.data.title,
        short_desc:      s.data.short_desc,
        duration:        s.data.duration,
        duration_slots:  s.data.duration_slots,
        emoji:           s.data.emoji,
        price_sedan:     s.data.price_sedan,
        price_hatchback: s.data.price_hatchback,
        price_crossover: s.data.price_crossover,
        price_suv:       s.data.price_suv,
        price_minivan:   s.data.price_minivan,
      });

      state.delete(telegramId);

      if (error) {
        return send(botToken, telegramId, `❌ Ошибка при сохранении: ${error.message}`);
      }

      return send(botToken, telegramId,
        `✅ Услуга «${s.data.title}» добавлена!\n\n` +
        `Категория: ${CATEGORIES.find(c => c.key === s.data.category)?.label}\n` +
        `Длительность: ${s.data.duration} (${s.data.duration_slots} слот(а))\n` +
        `Цены: от ${Math.min(s.data.price_sedan, s.data.price_hatchback, s.data.price_crossover, s.data.price_suv, s.data.price_minivan)}₽\n\n` +
        `Посмотреть все услуги: /services`
      );
    }
  }
}

// ──────────────────────────────────────────────
// Вспомогательная функция отправки сообщения
// ──────────────────────────────────────────────
export async function send(botToken, chatId, text) {
  await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
  });
}
