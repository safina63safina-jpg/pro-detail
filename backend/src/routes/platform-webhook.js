/**
 * platform-webhook.js — входящие сообщения платформенного бота.
 *
 * Это "рецепция" платформы. Новая студия пишет сюда /register,
 * проходит 4 шага диалога — и получает личный каталог.
 *
 * URL: POST /webhook/platform
 * Бот: PLATFORM_BOT_TOKEN из .env
 */

import { hasRegisterDialog, startRegisterDialog, handleRegisterInput } from '../lib/register-dialog.js';

async function send(chatId, text) {
  const token = process.env.PLATFORM_BOT_TOKEN;
  if (!token) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
    });
  } catch { /* временно недоступен Telegram */ }
}

export async function platformWebhookRoutes(fastify) {
  fastify.post('/', async (request, reply) => {
    const update = request.body;
    const message = update.message || update.edited_message;
    if (!message?.text) return { ok: true };

    const chatId   = message.chat.id;
    const text     = message.text.trim();

    // Если идёт диалог регистрации — передаём ввод в него
    if (hasRegisterDialog(chatId)) {
      await handleRegisterInput(chatId, text);
      return { ok: true };
    }

    // Команды
    if (text === '/start' || text.startsWith('/start ')) {
      await send(chatId,
        `👋 <b>Добро пожаловать на ProDetail!</b>\n\n` +
        `Платформа онлайн-записи для детейлинг-студий.\n\n` +
        `Подключите своего бота — и ваши клиенты смогут записываться ` +
        `прямо через Telegram без звонков и переписки.\n\n` +
        `<b>Как это работает:</b>\n` +
        `1. Вы создаёте бота через @BotFather\n` +
        `2. Регистрируете его здесь командой /register\n` +
        `3. Клиент нажимает кнопку в вашем боте → видит ваш каталог\n\n` +
        `/register — начать подключение`
      );
      return { ok: true };
    }

    if (text === '/register') {
      await startRegisterDialog(chatId);
      return { ok: true };
    }

    await send(chatId, `Для подключения студии используйте: /register`);
    return { ok: true };
  });
}
