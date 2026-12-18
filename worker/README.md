# Master Roadmap: бэкенд на Cloudflare Workers + D1

Тот же API, что у `../server.mjs` (эндпоинты, ответы, тексты ошибок), но для хостинга:
Hono на Cloudflare Workers, данные в D1 (SQLite у Cloudflare). Бесплатный тариф, домен yerbulekov.com.
Фронтенд (`../web/dist`) раздаёт тот же Worker как статику, `/api/*` идёт в код.

## Файлы

- `src/index.ts` — все маршруты `/api/*`, сессии, лимит попыток входа, заголовки безопасности.
- `src/accounts.ts` — два аккаунта, рабочие пространства, правила навыков, рейтинг, календарь.
  Логика Elo не скопирована: используется та же `../public/rating.js` и `../public/core.js`.
- `src/password.ts` — хеш паролей (см. ниже).
- `src/avatars.ts` — фото профиля в D1.
- `src/upgrade.ts` — перевод старого состояния (v1, v2) в v3 при импорте.
- `src/db.ts` — транзакции через `db.batch()`.
- `migrations/` — схема D1. `scripts/backup-to-sql.ts` — JSON-бэкап в SQL.
- `test/` — тесты vitest (D1 подменяется на node:sqlite в памяти).

## Запуск локально

```
cd worker
npm install
cd ../web && npm run build && cd ../worker   # собрать фронтенд
npm run dev                                   # миграции локальной D1 + wrangler dev на http://localhost:8787
npm test
npm run check
```

Локальная база лежит в `worker/.wrangler/` и не связана с `data/roadmap.sqlite`.
Вход включён (`AUTH_ENABLED=1` в `wrangler.jsonc`). Для локального режима без пароля: `npx wrangler dev --var AUTH_ENABLED:0`.

## Пароли

Node-сервер использует scrypt. В Workers есть только WebCrypto, где scrypt нет, поэтому здесь
PBKDF2-HMAC-SHA256 со 100 000 итераций (максимум, который Cloudflare разрешает). Хеш хранится как
`pbkdf2-sha256$100000$<hex>`, число итераций можно поменять позже, старые пароли продолжат работать.
Старые scrypt-хеши из `data/roadmap.sqlite` здесь не подходят: пароли задаются заново.

На бесплатном тарифе у Worker 10 мс CPU на запрос. Одна проверка пароля может занять больше,
Cloudflare обычно это прощает, потому что вход редкий. Если вход начнёт падать с ошибкой лимита CPU,
уменьши `ITERATIONS` в `src/password.ts` (например до 50 000).

## Отличия от Node-сервера

- Нет проверки «только localhost»: сайт публичный, вход обязателен. Запросы с чужих Origin отклоняются.
- Cookie с флагом `Secure` (сайт работает по HTTPS).
- Лимит попыток входа хранится в D1, а не в памяти.
- Фото профиля до 1,5 МБ (одна строка D1 вмещает не больше 2 МБ).
- `/api/import` принимает состояние v1 и v2 и сам переводит его в v3.

## Деплой (делает владелец)

Самый короткий путь, из корня проекта: `npm run setup`, затем `npm run deploy` (`scripts/deploy.mjs`, режим проверки `npm run deploy:dry`).
Скрипт: собирает `../web`, проверяет `wrangler whoami` (при необходимости `wrangler login`), создаёт D1 `roadmap` и вписывает `database_id` в `wrangler.jsonc`,
применяет миграции (`d1 migrations apply roadmap --remote --force`), выкладывает Worker и создаёт секрет `SETUP_CODE`.

Условие: домен `yerbulekov.com` добавлен в Cloudflare. Маршрут `custom_domain` описан в `wrangler.jsonc`, при `deploy` домен привязывается сам; сайт также открывается на `*.workers.dev`.

### Код установки (SETUP_CODE)

Первый вход создаёт владельца, поэтому `/api/setup` требует секрет `SETUP_CODE`. Если секрета нет, создание владельца закрыто (403). Задать или сменить вручную: `npx wrangler secret put SETUP_CODE`.
Локально код берётся из `worker/.dev.vars` (скопируй из `.dev.vars.example`; файл в .gitignore).

### Вручную

1. `npx wrangler login`
2. `npx wrangler d1 create roadmap`, вставить `database_id` в `wrangler.jsonc`.
3. `npx wrangler d1 migrations apply roadmap --remote`
4. `cd ../web && npm run build` (в сборку входят шрифты и `_headers` с CSP; `/assets` берётся из `../public/assets`).
5. `npx wrangler secret put SETUP_CODE`
6. `npx wrangler deploy`
7. Открыть сайт, ввести имя, логин, пароль и код установки; в Настройках создать друга (всего два аккаунта).
8. Старые данные: экспорт JSON в локальной версии, затем Настройки → Восстановить на сайте
   (или `node scripts/backup-to-sql.ts 1 backup.json > import.sql` и `npx wrangler d1 execute roadmap --remote --file import.sql`).
