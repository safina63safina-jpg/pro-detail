/**
 * Генерирует свободные временные слоты для студии на конкретную дату.
 *
 * Алгоритм:
 * 1. Берём рабочие часы из schedule
 * 2. Генерируем все возможные слоты (open_time → close_time, шаг = slot_duration)
 * 3. Убираем заблокированные (blocked_slots)
 * 4. Убираем занятые записями (bookings), учитывая duration_slots услуги
 * 5. Возвращаем оставшиеся
 */
export function generateFreeSlots({ schedule, blockedSlots, bookings, durationSlots = 1 }) {
  if (!schedule || !schedule.is_working) return [];

  // Шаг 1-2: генерируем все слоты дня
  const allSlots = [];
  const [openH, openM] = schedule.open_time.split(':').map(Number);
  const [closeH, closeM] = schedule.close_time.split(':').map(Number);
  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;
  const step = schedule.slot_duration || 60;

  for (let m = openMinutes; m + durationSlots * step <= closeMinutes; m += step) {
    const h = String(Math.floor(m / 60)).padStart(2, '0');
    const min = String(m % 60).padStart(2, '0');
    allSlots.push(`${h}:${min}`);
  }

  // Шаг 3: убираем заблокированные слоты
  const blockedSet = new Set(blockedSlots.map(b => b.blocked_time.slice(0, 5)));

  // Шаг 4: строим множество занятых слотов из записей
  const occupiedSet = new Set();
  for (const booking of bookings) {
    const [bH, bM] = booking.booking_time.split(':').map(Number);
    const startMin = bH * 60 + bM;
    const slots = booking.duration_slots || 1;
    for (let i = 0; i < slots; i++) {
      const m = startMin + i * step;
      const h = String(Math.floor(m / 60)).padStart(2, '0');
      const min = String(m % 60).padStart(2, '0');
      occupiedSet.add(`${h}:${min}`);
    }
  }

  // Шаг 5: фильтруем
  return allSlots.filter(slot => !blockedSet.has(slot) && !occupiedSet.has(slot));
}
