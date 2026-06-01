import { supabase } from '../supabase.js';
import { generateFreeSlots } from '../lib/slots.js';

export async function slotsRoutes(fastify) {
  // GET /api/:studioId/slots?date=2026-06-15&service_id=uuid
  fastify.get('/', async (request, reply) => {
    const { studioId } = request.params;
    const { date, service_id } = request.query;

    if (!date) return reply.code(400).send({ error: 'date is required (YYYY-MM-DD)' });

    const dayOfWeek = new Date(date).getDay(); // 0=Вс, 1=Пн, ..., 6=Сб

    // Получаем расписание, заблокированные слоты и существующие записи параллельно
    const [scheduleRes, blockedRes, bookingsRes, serviceRes] = await Promise.all([
      supabase.from('schedule').select('*').eq('studio_id', studioId).eq('day_of_week', dayOfWeek).single(),
      supabase.from('blocked_slots').select('blocked_time').eq('studio_id', studioId).eq('blocked_date', date),
      supabase.from('bookings')
        .select('booking_time, service_id')
        .eq('studio_id', studioId)
        .eq('booking_date', date)
        .neq('status', 'cancelled'),
      service_id
        ? supabase.from('services').select('duration_slots').eq('id', service_id).single()
        : Promise.resolve({ data: null }),
    ]);

    if (scheduleRes.error || !scheduleRes.data) {
      return reply.code(404).send({ error: 'Schedule not found for this day' });
    }

    // Для каждой записи получаем duration_slots услуги
    const bookingsWithDuration = await Promise.all(
      (bookingsRes.data || []).map(async (b) => {
        if (!b.service_id) return { ...b, duration_slots: 1 };
        const { data } = await supabase.from('services').select('duration_slots').eq('id', b.service_id).single();
        return { ...b, duration_slots: data?.duration_slots || 1 };
      })
    );

    const freeSlots = generateFreeSlots({
      schedule: scheduleRes.data,
      blockedSlots: blockedRes.data || [],
      bookings: bookingsWithDuration,
      durationSlots: serviceRes.data?.duration_slots || 1,
    });

    return { date, slots: freeSlots };
  });
}
