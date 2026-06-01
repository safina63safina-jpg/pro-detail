/**
 * Cron-задачи платформы.
 *
 * Метафора: это как будильники — каждый срабатывает по расписанию
 * и выполняет фоновую работу без участия пользователя.
 */

import cron from 'node-cron';
import { supabase } from './supabase.js';

async function sendTelegramMessage(botToken, chatId, text) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
  } catch (e) {
    console.error('[cron] Telegram send error:', e.message);
  }
}

// ──────────────────────────────────────────────
// Каждый час: напоминание клиентам за 24 часа до записи
// ──────────────────────────────────────────────
function startReminderCron() {
  cron.schedule('0 * * * *', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().slice(0, 10);

    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, booking_time, user_telegram_id, user_name, car_type, price, studios(bot_token, name), services(title)')
      .eq('booking_date', tomorrowStr)
      .eq('status', 'confirmed')
      .eq('reminder_sent', false);

    if (!bookings?.length) return;
    console.log(`[cron] Reminders: sending ${bookings.length} for ${tomorrowStr}`);

    for (const b of bookings) {
      const text =
        `🔔 <b>Напоминание о записи</b>\n\n` +
        `Завтра у вас запись в <b>${b.studios.name}</b>\n` +
        `📋 ${b.services?.title || 'Услуга'}\n` +
        `⏰ ${b.booking_time.slice(0, 5)}\n` +
        `🚗 ${b.car_type} · ${b.price}₽\n` +
        `🆔 ${b.id}\n\n` +
        `Для отмены откройте приложение.`;

      await sendTelegramMessage(b.studios.bot_token, b.user_telegram_id, text);

      await supabase.from('bookings').update({ reminder_sent: true }).eq('id', b.id);
    }
  });
}

// ──────────────────────────────────────────────
// Каждые 6 часов: запрос отзыва (через 48ч после завершения)
// ──────────────────────────────────────────────
function startReviewRequestCron() {
  cron.schedule('0 */6 * * *', async () => {
    const threshold = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, user_telegram_id, studios(bot_token, name), services(title)')
      .eq('status', 'completed')
      .eq('review_requested', false)
      .lt('completed_at', threshold);

    if (!bookings?.length) return;
    console.log(`[cron] Review requests: sending ${bookings.length}`);

    for (const b of bookings) {
      const text =
        `⭐ Как прошло обслуживание?\n\n` +
        `Вы посетили <b>${b.studios.name}</b>.\n` +
        `Услуга: ${b.services?.title || '?'}\n\n` +
        `Оставьте отзыв в приложении — это поможет другим клиентам.`;

      await sendTelegramMessage(b.studios.bot_token, b.user_telegram_id, text);
      await supabase.from('bookings').update({ review_requested: true }).eq('id', b.id);
    }
  });
}

// ──────────────────────────────────────────────
// Каждый день в 03:00: даунгрейд истёкших подписок
// ──────────────────────────────────────────────
function startSubscriptionCron() {
  cron.schedule('0 3 * * *', async () => {
    const now = new Date().toISOString();

    // Предупреждение за 3 дня до истечения
    const in3days = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const { data: expiringSoon } = await supabase
      .from('studios')
      .select('id, owner_telegram_id, plan_expires_at, bot_token')
      .eq('plan', 'paid')
      .lt('plan_expires_at', in3days)
      .gt('plan_expires_at', now);

    for (const s of expiringSoon || []) {
      const exp = new Date(s.plan_expires_at).toLocaleDateString('ru-RU');
      await sendTelegramMessage(s.bot_token, s.owner_telegram_id,
        `⚠️ Ваша подписка истекает ${exp}.\n\nДля продления: /upgrade`
      );
    }

    // Даунгрейд истёкших
    const { data: expired } = await supabase
      .from('studios')
      .select('id, owner_telegram_id, bot_token')
      .eq('plan', 'paid')
      .lt('plan_expires_at', now);

    for (const s of expired || []) {
      await supabase.from('studios').update({
        plan: 'free',
        plan_expires_at: null,
      }).eq('id', s.id);

      await sendTelegramMessage(s.bot_token, s.owner_telegram_id,
        `❌ Подписка истекла. Тариф переведён на Free.\n\n` +
        `Услуги сверх 5 скрыты (не удалены). Для возобновления: /upgrade`
      );

      // Деактивируем услуги сверх лимита (оставляем 5 по sort_order)
      const { data: services } = await supabase
        .from('services')
        .select('id')
        .eq('studio_id', s.id)
        .eq('is_active', true)
        .order('sort_order')
        .range(5, 9999);

      if (services?.length) {
        const ids = services.map(sv => sv.id);
        await supabase.from('services').update({ is_active: false }).in('id', ids);
      }
    }

    if (expired?.length) {
      console.log(`[cron] Downgraded ${expired.length} studios to free`);
    }
  });
}

// ──────────────────────────────────────────────
// Запуск всех задач
// ──────────────────────────────────────────────
export function startCronJobs() {
  startReminderCron();
  startReviewRequestCron();
  startSubscriptionCron();
  console.log('[cron] All jobs scheduled');
}
