import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import { supabase } from './supabase.js';
import { verifyInitData } from './lib/auth.js';
import { studioRoutes } from './routes/studio.js';
import { servicesRoutes } from './routes/services.js';
import { slotsRoutes } from './routes/slots.js';
import { bookingsRoutes } from './routes/bookings.js';
import { portfolioRoutes } from './routes/portfolio.js';
import { webhookRoutes } from './routes/webhook.js';
import { platformWebhookRoutes } from './routes/platform-webhook.js';
import { startCronJobs } from './cron.js';

const fastify = Fastify({ logger: true });

// CORS — разрешаем запросы от Mini App (Telegram открывает его в iframe)
await fastify.register(cors, { origin: true });

// ──────────────────────────────────────────────
// Middleware: авторизация через Telegram initData
// Вешается на все маршруты кроме /webhook и /health
// ──────────────────────────────────────────────
fastify.addHook('preHandler', async (request, reply) => {
  // Пропускаем без авторизации
  if (
    request.url.startsWith('/webhook') ||
    request.url === '/health' ||
    request.method === 'OPTIONS'
  ) return;

  const initData = request.headers['x-telegram-init-data'];
  if (!initData) {
    return reply.code(401).send({ error: 'Missing X-Telegram-Init-Data header' });
  }

  // Получаем bot_token студии по studioId из URL
  const studioId = request.params?.studioId;
  if (!studioId) return reply.code(400).send({ error: 'Missing studioId' });

  const { data: studio } = await supabase
    .from('studios')
    .select('bot_token')
    .eq('id', studioId)
    .eq('is_active', true)
    .single();

  if (!studio) return reply.code(404).send({ error: 'Studio not found' });

  const { ok, user, error } = verifyInitData(initData, studio.bot_token);

  // В режиме разработки пропускаем невалидный initData
  if (!ok && process.env.NODE_ENV === 'production') {
    return reply.code(401).send({ error: error || 'Unauthorized' });
  }

  // Добавляем пользователя в request для использования в роутах
  request.telegramUser = { user: user || { id: 0, first_name: 'Dev' } };
});

// ──────────────────────────────────────────────
// Клиентские роуты: /api/:studioId/...
// ──────────────────────────────────────────────
fastify.register(async (app) => {
  app.register(studioRoutes,   { prefix: '/api/:studioId/studio' });
  app.register(servicesRoutes, { prefix: '/api/:studioId/services' });
  app.register(slotsRoutes,    { prefix: '/api/:studioId/slots' });
  app.register(bookingsRoutes, { prefix: '/api/:studioId/bookings' });
  app.register(portfolioRoutes,{ prefix: '/api/:studioId/portfolio' });
});

// ──────────────────────────────────────────────
// Webhook роуты: /webhook/bot/:studioId (студии)
//                /webhook/platform       (регистрация новых студий)
// ──────────────────────────────────────────────
fastify.register(webhookRoutes,         { prefix: '/webhook/bot' });
fastify.register(platformWebhookRoutes, { prefix: '/webhook/platform' });

// ──────────────────────────────────────────────
// Health check
// ──────────────────────────────────────────────
fastify.get('/health', async () => ({ ok: true, ts: Date.now() }));

// ──────────────────────────────────────────────
// Запуск
// ──────────────────────────────────────────────
const port = parseInt(process.env.PORT || '3000', 10);
try {
  await fastify.listen({ port, host: '0.0.0.0' });
  startCronJobs();
  console.log(`\n🚀 ProDetail backend running on port ${port}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
