import { attachOwnedCourses } from './library.mjs';
import { validateState, TREES } from '../public/core.js';
import { competitionDay } from '../public/rating.js';

// Master roadmap. Coordinates go top-down: prerequisites above, next steps below.
// Columns: Full Stack (x 80-1000), Security (1100-1400), Game Dev (1640-1880), Math (2120-2360).
// Git and algorithms are shared foundations and live on the Full Stack tab.
export function createSeed({ includeTasks = true } = {}) {
  const areas = [
    { id: 'foundation', name: 'Общая основа', icon: 'layers' },
    { id: 'web', name: 'Web Frontend', icon: 'code' },
    { id: 'backend', name: 'Backend', icon: 'database' },
    { id: 'mobile', name: 'Mobile', icon: 'phone' },
    { id: 'game', name: 'Game Dev', icon: 'game' },
    { id: 'security', name: 'Security', icon: 'shield' },
    { id: 'math', name: 'Высшая математика', icon: 'sigma' },
    { id: 'languages', name: 'Языки', icon: 'languages' }
  ];
  const topics = [], tasks = [], dependencies = [];
  const row = n => 120 + n * 230;
  function add(id, title, topicAreas, x, y, icon, description, checklist = [], resources = []) {
    const weight = Math.max(1, Math.round(checklist.reduce((sum, item) => sum + item[1], 0) / 60));
    topics.push({ id, title, areas: topicAreas, x, y: row(y), icon, description, order: topics.length, status: 'Not started', notes: '', repo: '',
      core: true, scope: 'core', weight,
      resources: resources.map(([title, url]) => ({ title, url })) });
    checklist.forEach(([title, estimate, priority = 'normal', status = 'Not started'], i) => tasks.push({
      id: id + '-task-' + i, topicId: id, title, status, priority, estimate,
      dueDate: '', plannedDate: '', completedAt: null, order: i
    }));
  }
  const MDN = ['MDN Web Docs', 'https://developer.mozilla.org/'];

  // Full Stack: frontend
  add('html', 'HTML', ['web'], 260, 0, 'code',
    'Семантика, ссылки, изображения, списки, сущности. Слабые места по экзамену: назначение тегов, сущности, вложенные списки.',
    [['Доделать HTML-часть курса и закрыть слабые места: сущности, вложенные списки, назначение тегов', 300, 'high', 'In progress']], [MDN]);
  add('css', 'CSS', ['web'], 260, 1, 'palette',
    'Селекторы и их сила, классы и ID, Flexbox, Grid, адаптивная вёрстка.',
    [['Дойти до конца курса HTML и CSS (с отметки 26%)', 1500, 'high'], ['Сверстать адаптивную страницу по макету', 600, 'high']], [MDN]);
  add('js', 'JavaScript', ['web', 'mobile'], 260, 2, 'braces',
    'Основы языка, DOM, асинхронность, запросы к API.',
    [['Дойти до конца курса JavaScript (с отметки 13%)', 3600, 'high', 'In progress'], ['Приложение с запросами к API: погода или список задач', 900, 'high']], [MDN]);
  add('ts', 'TypeScript', ['web', 'mobile'], 80, 3, 'braces',
    'Типы, интерфейсы, типизация пропсов. Идёт вместе с React.',
    [['Типы, интерфейсы, типизация пропсов вместе с React', 900, 'normal']], [['TypeScript Handbook', 'https://www.typescriptlang.org/docs/']]);
  add('react', 'React', ['web', 'mobile'], 260, 3, 'react',
    'Компоненты, хуки, роутинг, состояние, формы, API. Серверные компоненты Next.js отложены.',
    [['Пройти курс по React без серверных компонентов Next.js', 4500, 'high'], ['Портфолио 1: веб-приложение на React с реальным API', 1800, 'high'],
      ['Портфолио 2 (клиент): лента, профиль, формы соцсети', 3600, 'high']], [['React Docs', 'https://react.dev/learn']]);
  add('tailwind', 'Tailwind CSS', ['web'], 440, 3, 'wind',
    'Утилитарная вёрстка, идёт вместе с React.',
    [['Освоить Tailwind на проекте React', 600, 'normal']], [['Tailwind Docs', 'https://tailwindcss.com/docs']]);

  // Shared foundation
  add('git', 'Git и GitHub', ['foundation'], 620, 0, 'git',
    'Ветки, коммиты, pull request. Уровень не проверялся.',
    [['Освоить ветки, коммиты и pull request на реальном проекте', 300, 'high']], [['Pro Git', 'https://git-scm.com/book/ru/v2']]);
  add('dsa', 'Алгоритмы и структуры данных', ['foundation'], 620, 1, 'tree',
    'Структуры данных, сложность, задачи на LeetCode. Параллельно с JavaScript или после него.',
    [['Курс по алгоритмам на JS и задачи LeetCode', 6000, 'normal']], [['LeetCode', 'https://leetcode.com/']]);

  // Full Stack: backend
  add('python', 'Python', ['backend', 'security'], 620, 3, 'python',
    'Основы для бэкенда и скриптов безопасности.',
    [['Основы Python для бэкенда и скриптов', 1800, 'normal']], [['Python Tutorial', 'https://docs.python.org/3/tutorial/']]);
  add('sql', 'SQL и PostgreSQL', ['backend'], 860, 2, 'database',
    'Запросы, схема базы, ORM.',
    [['SQL, PostgreSQL, ORM и схема базы соцсети', 1500, 'normal']], [['PostgreSQL Tutorial', 'https://www.postgresql.org/docs/current/tutorial.html']]);
  add('fastapi', 'FastAPI', ['backend'], 860, 4, 'zap',
    'Маршруты, валидация данных, зависимости, документация API.',
    [['Освоить FastAPI: маршруты, валидация, зависимости', 1800, 'normal'], ['Портфолио 2 (API): регистрация, вход, посты, подписки', 2400, 'normal']],
    [['FastAPI Docs', 'https://fastapi.tiangolo.com/']]);
  add('auth', 'JWT и OAuth', ['backend', 'security'], 740, 5, 'key',
    'JWT, сессии, OAuth.',
    [['JWT, сессии, OAuth для API соцсети', 900, 'normal']]);
  add('docker', 'Docker и деплой', ['backend'], 980, 5, 'container',
    'Контейнеры, запуск и публикация проекта.',
    [['Запуск соцсети в контейнере и деплой', 900, 'normal']], [['Docker Docs', 'https://docs.docker.com/get-started/']]);

  // Mobile
  add('native', 'React Native и Expo', ['mobile'], 260, 4, 'phone',
    'React Native, Expo, Expo Router, работа с API, хранение данных, push-уведомления.',
    [['Освоить React Native, Expo, Expo Router', 3000, 'low'], ['Портфолио 3: мобильная версия соцсети (API, push, хранение)', 3300, 'low']],
    [['Expo Docs', 'https://docs.expo.dev/']]);
  add('store', 'Публикация в сторах', ['mobile'], 260, 5, 'store',
    'Сборка и публикация под Android и iOS.',
    [['Сборка и публикация в App Store и Google Play', 900, 'low']]);

  // Security
  add('linux', 'Linux', ['security', 'backend'], 1100, 2, 'terminal',
    'Терминал, файловая система, права, процессы, Bash. Основная среда работы.',
    [['Установить Linux: основная ОС или dual boot', 180, 'low'], ['Терминал, права, процессы, Bash', 1800, 'low']]);
  add('networks', 'Сети', ['security', 'backend'], 1320, 2, 'globe',
    'HTTP и HTTPS, TCP/IP, DNS, порты, TLS. Для геймдева: сеть мультиплеера.',
    [['HTTP и HTTPS, TCP/IP, DNS, порты, TLS', 900, 'low']]);
  add('websecurity', 'Веб-безопасность и OWASP', ['security', 'backend'], 1210, 4, 'shield',
    'OWASP Top 10, инъекции, XSS, CSRF, безопасность API и мобильных приложений.',
    [['OWASP Top 10, затем TryHackMe и Hack The Box', 3600, 'low'], ['Аудит собственного API по OWASP: отчёт и исправления', 1200, 'low']],
    [['OWASP Top 10', 'https://owasp.org/www-project-top-ten/'], ['TryHackMe', 'https://tryhackme.com/'], ['Hack The Box', 'https://www.hackthebox.com/']]);
  add('crypto', 'Криптография', ['security'], 1400, 4, 'lock',
    'Хэши, шифрование, TLS, ключи.',
    [['Хэши, шифрование, TLS, ключи', 900, 'low']]);
  add('clang', 'C, память и реверс', ['security'], 1210, 5, 'cpu',
    'Язык C, указатели, переполнение буфера, основы реверс-инжиниринга. После основ безопасности.',
    [['Основы C: указатели, память, переполнение буфера', 3600, 'low'], ['Основы реверс-инжиниринга', 2400, 'low']]);

  // Game Dev
  add('csharp', 'C# и ООП', ['game'], 1640, 0, 'hash',
    'Язык C# и объектно-ориентированное программирование.',
    [['C# и ООП', 2400, 'low']], [['C# Docs', 'https://learn.microsoft.com/dotnet/csharp/']]);
  add('unity', 'Unity', ['game'], 1640, 1, 'box',
    'Сцены, компоненты, префабы, UI, сборка под Android и iOS.',
    [['Сцены, компоненты, префабы, UI, физика', 2400, 'low'], ['Портфолио 4: маленькая законченная игра, 3-6 месяцев, одна сессия в неделю', 4800, 'low']],
    [['Unity Learn', 'https://learn.unity.com/']]);
  add('gamemath', 'Игровая математика', ['game'], 1880, 0, 'function',
    'Векторы, матрицы, коллизии.',
    [['Векторы, матрицы, коллизии', 1200, 'low']]);
  add('gamephysics', 'Игровая физика', ['game'], 1880, 1, 'activity',
    'Физика и механики в Unity.',
    [['Физика и механики в Unity', 1200, 'low']]);
  add('gameship', 'Оптимизация и релиз игры', ['game'], 1760, 2, 'rocket',
    'Профилирование, Steam, трейлер, сообщество.',
    [['Профилирование, Steam, трейлер', 1200, 'low']]);

  // Math
  const math = [
    ['discrete', 'Дискретная математика', ['math'], 2120, 0, 'Логика, множества, графы, комбинаторика. Идёт первой, вместе с алгоритмами.', 3000],
    ['linalg', 'Линейная алгебра', ['math', 'game'], 2120, 1, 'Векторы, матрицы. Для геймдева и ИИ.', 3000],
    ['calculus', 'Матанализ 1-4', ['math', 'game'], 2120, 2, 'Пределы, производные, интегралы, ряды, многомерный анализ.', 9000],
    ['probability', 'Вероятность и статистика', ['math'], 2120, 3, 'Вероятности, распределения, статистика. Для ИИ.', 3000],
    ['numbertheory', 'Теория чисел', ['math'], 2120, 4, 'Простые числа, модульная арифметика. Основа криптографии.', 1800],
    ['infotheory', 'Теория информации', ['math'], 2120, 5, 'Энтропия, сжатие, основа шифрования.', 1200],
    ['optimization', 'Оптимизация', ['math'], 2120, 6, 'Методы оптимизации для ИИ и машинного обучения.', 1800],
    ['diffeq', 'Дифф. уравнения', ['math', 'game'], 2360, 3, 'Физика в играх и моделирование. По мере нужды.', 2400],
    ['numerical', 'Численные методы', ['math'], 2360, 4, 'Как считает компьютер, ошибки округления. По мере нужды.', 1500],
    ['mathlogic', 'Мат. логика и теория алгоритмов', ['math'], 2360, 5, 'Сложность, вычислимость. По мере нужды.', 1200]
  ];
  const mathIcons = { discrete: 'binary', linalg: 'function', calculus: 'sigma', probability: 'dice', numbertheory: 'pi', infotheory: 'chart', optimization: 'target', diffeq: 'infinity', numerical: 'compass', mathlogic: 'route' };
  for (const [id, title, topicAreas, x, y, description, estimate] of math) add(id, title, topicAreas, x, y, mathIcons[id], description, [[title, estimate, 'low']]);

  // Languages (own tab, own coordinates)
  const languages = [
    ['en', 'English · C2', 180, 'Сейчас B2 (IELTS 6.0, 2021). Главный фокус: документация, подкасты без субтитров, письмо, разговорная практика.',
      'Ежедневно 30 минут: документация, подкасты без субтитров, письмо, разговор', 'normal'],
    ['ru', 'Русский · C2', 440, 'Главный фокус: чтение, письменная речь, грамотность. Уровень не оценивался.', 'Ежедневно 30 минут: чтение и письменная речь', 'normal'],
    ['tr', 'Türkçe · C2', 700, 'Сейчас C1. Фоном, на поддержание.', 'Поддержание: чтение и разговор', 'low'],
    ['kk', 'Қазақша · C2', 960, 'Родной. Фоном, на поддержание. Уровень письма не оценивался.', 'Поддержание: чтение и письмо', 'low']
  ];
  for (const [id, title, x, description, task, priority] of languages) {
    add('lang-' + id, title, ['languages'], x, 0, 'languages', description, [[task, 30, priority, 'In progress']]);
  }

  for (const [from, to] of [
    ['html', 'css'], ['css', 'js'], ['js', 'react'], ['js', 'ts'], ['react', 'native'], ['native', 'store'],
    ['js', 'python'], ['python', 'fastapi'], ['sql', 'fastapi'], ['fastapi', 'auth'], ['fastapi', 'docker'],
    ['linux', 'websecurity'], ['networks', 'websecurity'], ['python', 'websecurity'], ['websecurity', 'clang'],
    ['csharp', 'unity'], ['gamemath', 'gamephysics'], ['unity', 'gameship'],
    ['discrete', 'linalg'], ['linalg', 'calculus'], ['calculus', 'probability'], ['probability', 'numbertheory'],
    ['numbertheory', 'infotheory'], ['infotheory', 'optimization']
  ]) dependencies.push({ from, to });

  const state = { schemaVersion: 1, areas, topics, tasks: includeTasks ? tasks : [], dependencies, logs: [], events: [],
    settings: { treeDirection: 'down', capacityMode: 'normal', normalMinutes: 150, vacationMinutes: 480, intro: true, roadmap: 'master-v2',
      version: 3, trees: TREES.map(t => t.id), treeStart: Object.fromEntries(TREES.map(t => [t.id, competitionDay()])) } };
  return validateState(attachOwnedCourses(state).state);
}
