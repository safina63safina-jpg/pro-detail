import { supabase } from '../supabase.js';
import { hasActiveDialog, handleDialogInput, startAddServiceDialog, send } from '../lib/bot-dialog.js';

export async function webhookRoutes(fastify) {
  // POST /webhook/bot/:studioId — входящие апдейты от Telegram
  fastify.post('/:studioId', async (request, reply) => {
    const { studioId } = request.params;
    const update = request.body;

    const { data: studio } = await supabase
      .from('studios')
      .select('bot_token, owner_telegram_id, plan, plan_expires_at')
      .eq('id', studioId)
      .single();

    if (!studio) return reply.code(404).send({ ok: false });

    const message = update.message || update.edited_message;
    if (!message?.text) return { ok: true };

    const chatId = message.chat.id;
    const text = message.text.trim();
    const isOwner = chatId === studio.owner_telegram_id;

    if (!isOwner) {
      await send(studio.bot_token, chatId,
        'Привет! Запись доступна через приложение. Нажми кнопку меню внизу 👇'
      );
      return { ok: true };
    }

    // Если идёт диалог (add_service и т.д.) — передаём ввод в него
    if (hasActiveDialog(chatId)) {
      await handleDialogInput(chatId, text, studioId, studio.bot_token);
      return { ok: true };
    }

    // Обрабатываем команды
    await handleOwnerCommand(chatId, text, studio, studioId);
    return { ok: true };
  });
}

// ──────────────────────────────────────────────
// Обработчик команд владельца
// ──────────────────────────────────────────────
async function handleOwnerCommand(chatId, text, studio, studioId) {
  const [cmd, ...args] = text.split(' ');

  switch (cmd.toLowerCase()) {

    case '/start':
      return send(studio.bot_token, chatId,
        `👋 <b>Панель управления студией</b>\n\n` +
        `<b>Услуги:</b>\n` +
        `/services — список услуг\n` +
        `/add_service — добавить услугу\n` +
        `/toggle_service N — вкл/выкл услугу\n\n` +
        `<b>Расписание:</b>\n` +
        `/schedule — рабочие часы\n` +
        `/block ДАТА ЧЧ:ММ [причина] — заблокировать слот\n` +
        `/unblock ДАТА ЧЧ:ММ — разблокировать\n\n` +
        `<b>Записи:</b>\n` +
        `/bookings — на сегодня\n` +
        `/bookings ГГГГ-ММ-ДД — на дату\n` +
        `/complete ID — отметить выполненной\n` +
        `/cancel_booking ID — отменить запись\n\n` +
        `<b>Подписка:</b>\n` +
        `/plan — текущий тариф\n` +
        `/upgrade — перейти на Paid`
      );

    case '/add_service':
      return startAddServiceDialog(chatId, studioId, studio.bot_token);

    case '/services':
      return showServices(chatId, studio.bot_token, studioId);

    case '/toggle_service': {
      const n = parseInt(args[0], 10);
      return toggleService(chatId, studio.bot_token, studioId, n, studio.plan);
    }

    case '/schedule':
      return showSchedule(chatId, studio.bot_token, studioId);

    case '/block': {
      // /block 2026-06-15 14:00 Обед
      const [date, time, ...reasonParts] = args;
      return blockSlot(chatId, studio.bot_token, studioId, date, time, reasonParts.join(' '));
    }

    case '/unblock': {
      const [date, time] = args;
      return unblockSlot(chatId, studio.bot_token, studioId, date, time);
    }

    case '/bookings': {
      const date = args[0] || new Date().toISOString().slice(0, 10);
      return showBookings(chatId, studio.bot_token, studioId, date);
    }

    case '/complete': {
      const id = args[0];
      return completeBooking(chatId, studio.bot_token, studioId, id);
    }

    case '/cancel_booking': {
      const id = args[0];
      return cancelBookingByOwner(chatId, studio.bot_token, studioId, id);
    }

    case '/plan':
      return showPlan(chatId, studio.bot_token, studio);

    case '/upgrade':
      return send(studio.bot_token, chatId,
        '💎 <b>Переход на Paid</b>\n\n' +
        'Функция оплаты будет доступна в ближайшем обновлении.\n' +
        'Для подключения напишите администратору платформы.'
      );

    default:
      return send(studio.bot_token, chatId,
        'Команда не распознана. Список команд: /start'
      );
  }
}

// ──────────────────────────────────────────────
// Вспомогательные функции команд
// ──────────────────────────────────────────────

async function showServices(chatId, botToken, studioId) {
  const { data } = await supabase
    .from('services')
    .select('id, title, is_active, category, price_sedan')
    .eq('studio_id', studioId)
    .order('sort_order');

  if (!data?.length) {
    return send(botToken, chatId, 'Услуг пока нет. Добавьте первую: /add_service');
  }

  const lines = data.map((s, i) =>
    `${i + 1}. ${s.is_active ? '✅' : '❌'} ${s.title} (от ${s.price_sedan}₽)`
  );
  return send(botToken, chatId,
    `🔧 <b>Услуги студии (${data.length}):</b>\n\n${lines.join('\n')}\n\n` +
    `Вкл/выкл: /toggle_service N\nДобавить: /add_service`
  );
}

async function toggleService(chatId, botToken, studioId, n, plan) {
  if (!n || isNaN(n)) {
    return send(botToken, chatId, 'Укажите номер услуги: /toggle_service 2');
  }

  const { data: services } = await supabase
    .from('services')
    .select('id, title, is_active')
    .eq('studio_id', studioId)
    .order('sort_order');

  const service = services?.[n - 1];
  if (!service) return send(botToken, chatId, `Услуга №${n} не найдена.`);

  // Проверяем лимит при включении
  if (!service.is_active && plan === 'free') {
    const activeCount = services.filter(s => s.is_active).length;
    if (activeCount >= 5) {
      return send(botToken, chatId,
        `⛔ Достигнут лимит 5 активных услуг на Free-плане.\n` +
        `Отключите другую услугу или перейдите на Paid: /upgrade`
      );
    }
  }

  const newStatus = !service.is_active;
  await supabase.from('services').update({ is_active: newStatus }).eq('id', service.id);

  return send(botToken, chatId,
    `${newStatus ? '✅ Включена' : '❌ Отключена'}: «${service.title}»`
  );
}

async function showSchedule(chatId, botToken, studioId) {
  const { data } = await supabase
    .from('schedule')
    .select('*')
    .eq('studio_id', studioId)
    .order('day_of_week');

  const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const lines = data?.map(s =>
    `${days[s.day_of_week]}: ${s.is_working ? `${s.open_time.slice(0,5)}–${s.close_time.slice(0,5)}` : 'выходной'}`
  ) || [];

  return send(botToken, chatId,
    `📅 <b>Расписание:</b>\n\n${lines.join('\n')}\n\n` +
    `Для блокировки слота: /block ДАТА ЧЧ:ММ [причина]`
  );
}

async function blockSlot(chatId, botToken, studioId, date, time, reason) {
  if (!date || !time) {
    return send(botToken, chatId,
      'Формат: /block 2026-06-15 14:00 Обед\nВремя в формате ЧЧ:ММ'
    );
  }

  const { error } = await supabase.from('blocked_slots').insert({
    studio_id: studioId,
    blocked_date: date,
    blocked_time: time,
    reason: reason || null,
  });

  if (error?.code === '23505') {
    return send(botToken, chatId, `Слот ${date} ${time} уже заблокирован.`);
  }
  if (error) return send(botToken, chatId, `Ошибка: ${error.message}`);

  return send(botToken, chatId,
    `🔒 Слот заблокирован: ${date} в ${time}${reason ? ` (${reason})` : ''}`
  );
}

async function unblockSlot(chatId, botToken, studioId, date, time) {
  if (!date || !time) {
    return send(botToken, chatId, 'Формат: /unblock 2026-06-15 14:00');
  }

  const { error } = await supabase.from('blocked_slots')
    .delete()
    .eq('studio_id', studioId)
    .eq('blocked_date', date)
    .eq('blocked_time', time);

  if (error) return send(botToken, chatId, `Ошибка: ${error.message}`);
  return send(botToken, chatId, `🔓 Слот разблокирован: ${date} в ${time}`);
}

async function showBookings(chatId, botToken, studioId, date) {
  const { data } = await supabase
    .from('bookings')
    .select('id, booking_time, user_name, user_phone, car_type, services(title), price, status')
    .eq('studio_id', studioId)
    .eq('booking_date', date)
    .neq('status', 'cancelled')
    .order('booking_time');

  if (!data?.length) {
    return send(botToken, chatId, `📅 На ${date} записей нет.`);
  }

  const lines = data.map(b =>
    `⏰ <b>${b.booking_time.slice(0, 5)}</b> — ${b.services?.title || '?'}\n` +
    `👤 ${b.user_name}${b.user_phone ? ' · ' + b.user_phone : ''}\n` +
    `🚗 ${b.car_type} · ${b.price}₽ · ${b.id}`
  );

  return send(botToken, chatId,
    `📋 <b>Записи на ${date} (${data.length}):</b>\n\n${lines.join('\n\n')}\n\n` +
    `Отметить выполненной: /complete ID`
  );
}

async function completeBooking(chatId, botToken, studioId, id) {
  if (!id) return send(botToken, chatId, 'Укажите ID записи: /complete BK-123456');

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, status, services(title)')
    .eq('id', id)
    .eq('studio_id', studioId)
    .single();

  if (!booking) return send(botToken, chatId, `Запись ${id} не найдена.`);
  if (booking.status === 'completed') return send(botToken, chatId, 'Запись уже отмечена как выполненная.');
  if (booking.status === 'cancelled') return send(botToken, chatId, 'Нельзя завершить отменённую запись.');

  await supabase.from('bookings').update({
    status: 'completed',
    completed_at: new Date().toISOString(),
  }).eq('id', id);

  // Увеличиваем счётчик работ студии
  await supabase.rpc('increment_worked_count', { studio_id_param: studioId });

  return send(botToken, chatId,
    `✅ Запись ${id} отмечена как выполненная.\n` +
    `Клиент получит запрос на отзыв через 48 часов.`
  );
}

async function cancelBookingByOwner(chatId, botToken, studioId, id) {
  if (!id) return send(botToken, chatId, 'Укажите ID записи: /cancel_booking BK-123456');

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, status, user_telegram_id, studios(bot_token)')
    .eq('id', id)
    .eq('studio_id', studioId)
    .single();

  if (!booking) return send(botToken, chatId, `Запись ${id} не найдена.`);
  if (booking.status !== 'confirmed') return send(botToken, chatId, 'Эту запись нельзя отменить.');

  await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id);

  // Уведомляем клиента
  await send(botToken, booking.user_telegram_id,
    `❌ Ваша запись ${id} была отменена студией.\n` +
    `Для записи снова откройте приложение.`
  );

  return send(botToken, chatId, `Запись ${id} отменена, клиент уведомлён.`);
}

async function showPlan(chatId, botToken, studio) {
  const isPaid = studio.plan === 'paid';
  const expires = studio.plan_expires_at
    ? new Date(studio.plan_expires_at).toLocaleDateString('ru-RU')
    : null;

  const msg = isPaid
    ? `💎 <b>Тариф: PAID</b>\nДействует до: ${expires}\n\nДля продления: /upgrade`
    : `🆓 <b>Тариф: FREE</b>\nОграничения: 5 активных услуг, 200 записей/мес\n\nЧтобы снять ограничения: /upgrade`;

  return send(botToken, chatId, msg);
}
