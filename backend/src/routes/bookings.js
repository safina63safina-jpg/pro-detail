import { supabase } from '../supabase.js';

async function notifyClient(botToken, telegramId, booking, serviceName, studioName) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramId,
        parse_mode: 'HTML',
        text:
          `✅ <b>Запись подтверждена!</b>\n\n` +
          `🏢 ${studioName}\n` +
          `📋 ${serviceName}\n` +
          `📅 ${booking.booking_date} в ${booking.booking_time.slice(0, 5)}\n` +
          `🚗 ${booking.car_type} · ${booking.price}₽\n` +
          `🆔 ${booking.id}\n\n` +
          `Напоминание придёт за 24 часа. Для отмены — откройте приложение.`,
      }),
    });
  } catch { /* не мешаем записи если Telegram недоступен */ }
}

export async function bookingsRoutes(fastify) {
  // POST /api/:studioId/bookings — создать запись
  fastify.post('/', async (request, reply) => {
    const { studioId } = request.params;
    const { user } = request.telegramUser;
    const { service_id, car_type, booking_date, booking_time, comment, phone } = request.body;

    if (!service_id || !car_type || !booking_date || !booking_time) {
      return reply.code(400).send({ error: 'Missing required fields' });
    }

    // Получаем цену услуги для выбранного типа авто
    const { data: service } = await supabase
      .from('services')
      .select('title, price_sedan, price_hatchback, price_crossover, price_suv, price_minivan')
      .eq('id', service_id)
      .eq('studio_id', studioId)
      .eq('is_active', true)
      .single();

    if (!service) return reply.code(404).send({ error: 'Service not found' });

    const priceMap = {
      sedan: service.price_sedan,
      hatchback: service.price_hatchback,
      crossover: service.price_crossover,
      suv: service.price_suv,
      minivan: service.price_minivan,
    };
    const price = priceMap[car_type];
    if (!price) return reply.code(400).send({ error: 'Invalid car_type' });

    // Создаём/обновляем пользователя
    await supabase.from('users').upsert({
      telegram_id: user.id,
      first_name: user.first_name,
      last_name: user.last_name || null,
      username: user.username || null,
      phone: phone || null,
    }, { onConflict: 'telegram_id' });

    // Создаём запись
    const { data: booking, error } = await supabase
      .from('bookings')
      .insert({
        studio_id: studioId,
        user_telegram_id: user.id,
        user_name: `${user.first_name}${user.last_name ? ' ' + user.last_name : ''}`,
        user_phone: phone || null,
        service_id,
        car_type,
        booking_date,
        booking_time,
        price,
        comment: comment || null,
      })
      .select('id, booking_date, booking_time, price, status')
      .single();

    if (error) return reply.code(500).send({ error: error.message });

    // Уведомляем клиента в Telegram (не блокируем ответ)
    const { data: studioInfo } = await supabase
      .from('studios')
      .select('bot_token, name')
      .eq('id', studioId)
      .single();

    if (studioInfo) {
      notifyClient(studioInfo.bot_token, user.id, booking, service.title, studioInfo.name);
    }

    return reply.code(201).send(booking);
  });

  // GET /api/:studioId/bookings/my — мои записи
  fastify.get('/my', async (request, reply) => {
    const { studioId } = request.params;
    const { user } = request.telegramUser;

    const { data, error } = await supabase
      .from('bookings')
      .select('id, booking_date, booking_time, price, status, comment, car_type, services(title, emoji)')
      .eq('studio_id', studioId)
      .eq('user_telegram_id', user.id)
      .order('booking_date', { ascending: false })
      .limit(50);

    if (error) return reply.code(500).send({ error: error.message });
    return data || [];
  });

  // POST /api/:studioId/bookings/:bookingId/cancel — отменить запись
  fastify.post('/:bookingId/cancel', async (request, reply) => {
    const { studioId, bookingId } = request.params;
    const { user } = request.telegramUser;

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, status, user_telegram_id')
      .eq('id', bookingId)
      .eq('studio_id', studioId)
      .single();

    if (!booking) return reply.code(404).send({ error: 'Booking not found' });
    if (booking.user_telegram_id !== user.id) return reply.code(403).send({ error: 'Forbidden' });
    if (booking.status !== 'confirmed') return reply.code(400).send({ error: 'Cannot cancel this booking' });

    const { error } = await supabase
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId);

    if (error) return reply.code(500).send({ error: error.message });
    return { ok: true };
  });
}
