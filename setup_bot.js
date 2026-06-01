/**
 * setup_bot.js — настройка Telegram-бота через Bot API
 * Запуск: node setup_bot.js
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

/* Читаем токен из .env */
const envPath = path.join(__dirname, '.env');
const envText = fs.readFileSync(envPath, 'utf8');
const token   = envText.match(/BOT_TOKEN=(.+)/)?.[1]?.trim();

if (!token) {
  console.error('❌ BOT_TOKEN не найден в .env');
  process.exit(1);
}

const BASE = `https://api.telegram.org/bot${token}`;
const APP_URL = 'https://tg-app-flame.vercel.app';

/* Вспомогательная функция для вызова API */
function tgCall(method, body) {
  return new Promise((resolve, reject) => {
    const json   = JSON.stringify(body);
    const url    = new URL(`${BASE}/${method}`);
    const opts   = {
      hostname: url.hostname,
      path:     url.pathname,
      method:   'POST',
      headers:  {
        'Content-Type':   'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(json),
      },
    };

    const req = https.request(opts, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve({ ok: false, raw: data }); }
      });
    });

    req.on('error', reject);
    req.write(json);
    req.end();
  });
}

async function main() {
  console.log('🤖 Настройка бота ProDetail...\n');

  /* 1. Описание бота */
  const r1 = await tgCall('setMyDescription', {
    description: 'ProDetail — каталог детейлинг-услуг прямо в Telegram. Записывайтесь на мойку, полировку, химчистку и нанокерамику за пару минут без звонков. Нажмите кнопку ниже — выберите услугу, дату и время.',
    language_code: 'ru',
  });
  console.log(`1. Описание бота:         ${r1.ok ? '✅' : '❌ ' + r1.description}`);

  /* 2. Короткое описание */
  const r2 = await tgCall('setMyShortDescription', {
    short_description: 'Запись на детейлинг — быстро и без звонков 🚗✨',
    language_code: 'ru',
  });
  console.log(`2. Короткое описание:     ${r2.ok ? '✅' : '❌ ' + r2.description}`);

  /* 3. Команды бота */
  const r3 = await tgCall('setMyCommands', {
    commands: [
      { command: 'start', description: 'Открыть приложение ProDetail' },
      { command: 'help',  description: 'Помощь — как пользоваться и связаться с нами' },
    ],
    language_code: 'ru',
  });
  console.log(`3. Команды /start /help:  ${r3.ok ? '✅' : '❌ ' + r3.description}`);

  /* 4. Кнопка меню — открывает Mini App */
  const r4 = await tgCall('setChatMenuButton', {
    menu_button: {
      type:    'web_app',
      text:    'Открыть',
      web_app: { url: APP_URL },
    },
  });
  console.log(`4. Кнопка меню (Mini App): ${r4.ok ? '✅' : '❌ ' + r4.description}`);

  console.log('\n✨ Готово! Открой бота в Telegram и проверь.');
}

main().catch(err => {
  console.error('❌ Ошибка:', err.message);
  process.exit(1);
});
