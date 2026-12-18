// One-command deploy of Master Roadmap to Cloudflare Workers + D1.
//   npm run deploy            full deploy (asks you to log in to Cloudflare the first time)
//   npm run deploy -- --dry-run   builds and checks the Worker without touching Cloudflare
//
// What it does, in order:
//   1. installs dependencies if they are missing, builds the frontend (web/dist);
//   2. logs in to Cloudflare if needed (opens the browser once);
//   3. creates the D1 database "roadmap" if it does not exist and writes its id into wrangler.jsonc;
//   4. applies the migrations to the remote database;
//   5. deploys the Worker (the domain yerbulekov.com is attached by the "routes" entry of wrangler.jsonc);
//   6. creates the SETUP_CODE secret (needed once, to create the owner account) and prints it.
// It is safe to run again: every step checks what already exists. Passwords are never printed or stored.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const worker = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(worker, '..', 'web');
const config = join(worker, 'wrangler.jsonc');
const dry = process.argv.includes('--dry-run');
const ZERO_ID = '00000000-0000-0000-0000-000000000000';
const isWin = process.platform === 'win32';

function run(command, args, { cwd = worker, input, capture = false, allowFail = false } = {}) {
  const result = spawnSync(command, args, { cwd, shell: isWin, encoding: 'utf8', input, stdio: capture ? ['pipe', 'pipe', 'pipe'] : [input ? 'pipe' : 'inherit', 'inherit', 'inherit'] });
  if (result.status !== 0 && !allowFail) { console.error(`\nКоманда не сработала: ${command} ${args.join(' ')}`); process.exit(result.status || 1); }
  return result;
}
const wrangler = (args, options) => run('npx', ['wrangler', ...args], options);
const step = text => console.log('\n== ' + text);

// 1. Dependencies and the frontend build.
step('Сборка сайта');
if (!existsSync(join(worker, 'node_modules'))) run('npm', ['install'], { cwd: worker });
if (!existsSync(join(web, 'node_modules'))) run('npm', ['install'], { cwd: web });
run('npm', ['run', 'build'], { cwd: web });

if (dry) {
  step('Проверка Worker без отправки (--dry-run)');
  wrangler(['deploy', '--dry-run']);
  console.log('\nГотово: сборка и конфигурация в порядке. Для настоящего деплоя запусти: npm run deploy');
  process.exit(0);
}

// 2. Login.
step('Вход в Cloudflare');
const who = wrangler(['whoami'], { capture: true, allowFail: true });
if (!process.env.CLOUDFLARE_API_TOKEN && /not authenticated/i.test((who.stdout || '') + (who.stderr || ''))) {
  console.log('Сейчас откроется браузер: войди в Cloudflare и нажми Allow.');
  wrangler(['login']);
} else console.log('Уже выполнен вход.');

// 3. The D1 database.
step('База данных D1');
let text = readFileSync(config, 'utf8');
const found = /"database_id":\s*"([0-9a-f-]{36})"/.exec(text)?.[1];
if (!found || found === ZERO_ID) {
  const list = wrangler(['d1', 'list', '--json'], { capture: true, allowFail: true });
  let id;
  try { id = JSON.parse(list.stdout).find(db => db.name === 'roadmap')?.uuid; } catch { /* no list: create below */ }
  if (!id) {
    const created = wrangler(['d1', 'create', 'roadmap'], { capture: true });
    id = /"database_id":\s*"([0-9a-f-]{36})"/.exec((created.stdout || '') + (created.stderr || ''))?.[1];
    if (!id) { console.error('Не удалось получить id базы. Выполни: npx wrangler d1 create roadmap и вставь database_id в wrangler.jsonc'); process.exit(1); }
    console.log('База roadmap создана.');
  } else console.log('База roadmap уже есть.');
  text = text.replace(/("database_id":\s*")[0-9a-f-]{36}(")/, `$1${id}$2`);
  writeFileSync(config, text);
  console.log('database_id записан в wrangler.jsonc.');
} else console.log('База уже настроена в wrangler.jsonc.');

// 4. Migrations (tables). Already applied ones are skipped.
step('Миграции');
wrangler(['d1', 'migrations', 'apply', 'roadmap', '--remote', '--force']);

// 5. Deploy.
step('Публикация Worker');
wrangler(['deploy']);

// 6. The secret that protects the creation of the owner account.
step('Код установки (SETUP_CODE)');
const secrets = wrangler(['secret', 'list', '--format', 'json'], { capture: true, allowFail: true });
let haveCode = false;
try { haveCode = JSON.parse(secrets.stdout).some(s => s.name === 'SETUP_CODE'); } catch { /* treat as missing */ }
let printed = '';
if (!haveCode) {
  const code = randomBytes(9).toString('base64url');
  wrangler(['secret', 'put', 'SETUP_CODE'], { input: code + '\n' });
  printed = code;
} else console.log('SETUP_CODE уже задан.');

console.log('\n================ Готово ================');
console.log('Сайт: https://yerbulekov.com (если домен ещё не подключён к Cloudflare, пока работает адрес workers.dev из вывода выше).');
if (printed) {
  console.log('Код установки (покажется один раз, запиши): ' + printed);
  console.log('Открой сайт, введи имя, логин, пароль владельца и этот код. Потом в Настройках создай аккаунт Дамира.');
} else console.log('Если аккаунт владельца ещё не создан, а код потерян: npx wrangler secret put SETUP_CODE (введи новый).');
