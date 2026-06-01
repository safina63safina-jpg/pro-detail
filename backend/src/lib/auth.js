import { createHmac } from 'crypto';

/**
 * Верифицирует initData от Telegram Mini App.
 * Алгоритм: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * @param {string} initData — строка из Telegram.WebApp.initData
 * @param {string} botToken — токен бота студии
 * @returns {{ ok: boolean, user: object|null, error: string|null }}
 */
export function verifyInitData(initData, botToken) {
  if (!initData) return { ok: false, user: null, error: 'Missing initData' };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, user: null, error: 'Missing hash' };

  // Убираем hash из параметров, сортируем остальные, собираем data-check-string
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  // secret_key = HMAC-SHA256("WebAppData", bot_token)
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (expectedHash !== hash) {
    return { ok: false, user: null, error: 'Invalid hash' };
  }

  // Проверяем свежесть: не старше 24 часов
  const authDate = parseInt(params.get('auth_date') || '0', 10);
  const ageSeconds = Math.floor(Date.now() / 1000) - authDate;
  if (ageSeconds > 86400) {
    return { ok: false, user: null, error: 'initData expired' };
  }

  let user = null;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {
    return { ok: false, user: null, error: 'Invalid user JSON' };
  }

  return { ok: true, user, error: null };
}
