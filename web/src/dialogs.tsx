// All form windows. Each open* function shows a dialog through app.show and saves through app.mutate or the API.
import type { App } from './store';
import type { CalEvent, Player, Task, Topic } from './types';
import { FormDialog, Field, Button, Modal, ScopeChoice } from './components/ui';
import { Avatar, LevelBadge } from './components/Player';
import { AvatarControls } from './components/AvatarControls';
import { RULES, LEVEL_TEN, TREE_POOL, inTree, topicTasks, treeById, uid, today, wouldCycle } from './shared';
import { STATUS_LABELS } from './util';

const ICON_CHOICES = [['code', 'Код'], ['braces', 'Скобки'], ['palette', 'Палитра'], ['layout', 'Макет'], ['layers', 'Слои'], ['database', 'База'], ['server', 'Сервер'],
  ['container', 'Контейнер'], ['zap', 'Молния'], ['key', 'Ключ'], ['lock', 'Замок'], ['shield', 'Щит'], ['terminal', 'Терминал'], ['globe', 'Сеть'], ['cpu', 'Процессор'],
  ['phone', 'Телефон'], ['game', 'Игра'], ['box', 'Куб'], ['rocket', 'Ракета'], ['sigma', 'Сигма'], ['function', 'Функция'], ['book', 'Книга'], ['target', 'Цель'],
  ['languages', 'Язык'], ['puzzle', 'Пазл'], ['flame', 'Огонь']];
const LOGIN_PATTERN = '[a-zA-Z0-9_][a-zA-Z0-9_.\\-]{2,31}';
const text = (data: FormData, name: string) => String(data.get(name) ?? '');

export function openSkill(app: App, topic: Topic | null = null, onCreated?: (id: string) => void) {
  const canDelete = topic && !topic.core && (topic.scope !== 'shared' || topic.owner === app.user.id);
  const remove = async (close: () => void) => {
    if (!topic || !await app.confirm('Удалить навык?', topic.title + ': модули и заметки навыка будут удалены' + (topic.scope === 'shared' ? ' у обоих.' : '.'), 'Удалить', true)) return;
    await app.mutate(s => {
      s.topics = s.topics.filter(t => t.id !== topic.id); s.tasks = s.tasks.filter(t => t.topicId !== topic.id);
      s.dependencies = s.dependencies.filter(d => d.from !== topic.id && d.to !== topic.id);
      s.courses.forEach(c => { c.topicIds = c.topicIds.filter(id => id !== topic.id); });
      s.logs.forEach(l => { if (l.topicId === topic.id) l.topicId = ''; });
    }, 'Навык удалён');
    close(); app.closeAllDialogs();
  };
  const close = app.show(close => (
    <FormDialog title={topic ? 'Изменить навык' : 'Новый навык'} close={close}
      extra={canDelete && <Button variant="ghost" icon="trash" onClick={() => remove(close)}>Удалить</Button>}
      onSave={async data => {
        const values = { title: text(data, 'title').trim(), description: text(data, 'description'), icon: text(data, 'icon') };
        if (topic) return app.mutate(s => { Object.assign(s.topics.find(t => t.id === topic.id)!, values); }, 'Навык обновлён');
        const id = uid(), treeId = text(data, 'tree'), area = treeById(treeId).areas.at(-1)!;
        const siblings = app.state.topics.filter(t => inTree(t, treeId));
        const maxY = siblings.length ? Math.max(...siblings.map(t => t.y)) : 120;
        const x = siblings.length ? Math.round(siblings.reduce((sum, t) => sum + t.x, 0) / siblings.length) : 260;
        await app.mutate(s => { s.topics.push({ id, ...values, areas: [area], x: Math.max(60, Math.min(4000, x + 180)), y: Math.min(4000, maxY + 230), order: s.topics.length,
          status: 'Not started', notes: '', repo: '', resources: [], scope: text(data, 'scope') === 'shared' ? 'shared' : 'personal', owner: app.user.id }); }, 'Навык добавлен');
        app.setTree(treeId); onCreated?.(id);
      }}>
      <Field label="Название"><input className="input" name="title" required maxLength={120} placeholder="Например, Next.js" autoFocus defaultValue={topic?.title} /></Field>
      <Field label="Описание"><textarea className="input" name="description" maxLength={3000} placeholder="Что входит в навык" defaultValue={topic?.description} /></Field>
      {!topic && <Field label="Древо"><select className="input" name="tree" defaultValue={app.tree}>{app.myTrees.map(id => <option key={id} value={id}>{treeById(id).name}</option>)}</select></Field>}
      <Field label="Значок"><select className="input" name="icon" defaultValue={topic?.icon || 'code'}>{ICON_CHOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      {topic?.core
        ? <p className="text-sm text-dim">Базовый навык древа: его нельзя удалить, очки за него фиксированы.</p>
        : <div className="field"><span>Кто видит навык</span><ScopeChoice name="scope" value={topic?.scope || 'personal'} disabled={!!topic}
            options={[['personal', 'Личный', 'Видишь только ты. Elo не даёт.'], ['shared', 'Общий', 'Появится у обоих. Elo не даёт.']]} /></div>}
    </FormDialog>
  ));
  return close;
}

export function openModule(app: App, task: Task | null, topicId?: string) {
  const topic = app.state.topics.find(t => t.id === (task?.topicId || topicId))!;
  const remove = async (close: () => void) => {
    if (!task || !await app.confirm('Удалить модуль?', task.title, 'Удалить', true)) return;
    await app.mutate(s => { s.tasks = s.tasks.filter(t => t.id !== task.id); }, 'Модуль удалён'); close();
  };
  app.show(close => (
    <FormDialog title={task ? 'Модуль' : 'Новый модуль · ' + topic.title} close={close}
      extra={task && <Button variant="ghost" icon="trash" onClick={() => remove(close)}>Удалить</Button>}
      onSave={async data => {
        const status = text(data, 'status') as Task['status'];
        if (status === 'Completed' && !await app.allowStart(topic.id)) throw new Error('Действие отменено.');
        const values = { title: text(data, 'title').trim(), status, estimate: Number(data.get('estimate')), dueDate: text(data, 'dueDate'), plannedDate: text(data, 'plannedDate') };
        await app.mutate(s => {
          if (task) Object.assign(s.tasks.find(t => t.id === task.id)!, values);
          else s.tasks.push({ id: uid(), topicId: topic.id, priority: 'normal', completedAt: null, order: topicTasks(s, topic.id).length, ...values });
        }, task ? 'Модуль сохранён' : 'Модуль добавлен');
      }}>
      <Field label="Модуль"><input className="input" name="title" required maxLength={300} placeholder="Например, Section 5: Flexbox" autoFocus defaultValue={task?.title} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Оценка, минут"><input className="input" type="number" name="estimate" min={0} max={20000} step={5} required defaultValue={task?.estimate ?? 60} /></Field>
        <Field label="Статус"><select className="input" name="status" defaultValue={task?.status || 'Not started'}>
          {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="План на день"><input className="input" type="date" name="plannedDate" defaultValue={task?.plannedDate} /></Field>
        <Field label="Дедлайн" help={'Просрочка: −' + RULES.overdue + ' Elo'}><input className="input" type="date" name="dueDate" defaultValue={task?.dueDate} /></Field>
      </div>
    </FormDialog>
  ));
}

export function openBulkModules(app: App, topicId: string) {
  const topic = app.state.topics.find(t => t.id === topicId)!;
  app.show(close => (
    <FormDialog title={'Модули списком · ' + topic.title} close={close} submit="Добавить" onSave={async data => {
      const lines = text(data, 'lines').split('\n').map(l => l.trim()).filter(Boolean).slice(0, 300);
      if (!lines.length) throw new Error('Добавь хотя бы одну строку.');
      await app.mutate(s => {
        let order = topicTasks(s, topicId).length;
        for (const title of lines) s.tasks.push({ id: uid(), topicId, title: title.slice(0, 300), status: 'Not started', priority: 'normal',
          estimate: Number(data.get('estimate')), dueDate: '', plannedDate: '', completedAt: null, order: order++ });
      }, 'Добавлено модулей: ' + lines.length);
    }}>
      <Field label="Каждая строка — отдельный модуль"><textarea className="input" name="lines" required rows={12} maxLength={20000}
        placeholder={'Section 1: Welcome\nSection 2: HTML Fundamentals\nSection 3: CSS Fundamentals'} /></Field>
      <Field label="Оценка на каждый модуль, минут"><input className="input" type="number" name="estimate" min={0} max={20000} step={5} required defaultValue={60} /></Field>
      <p className="text-sm text-dim">Очки навыка не меняются: они просто делятся на большее число модулей.</p>
    </FormDialog>
  ));
}

export function openLink(app: App, from?: string) {
  const options = app.state.topics.filter(t => inTree(t, app.tree));
  if (options.length < 2) { app.toast('Для связи нужны два навыка.'); return; }
  const first = from || options[0].id;
  app.show(close => (
    <FormDialog title="Связать навыки" close={close} onSave={async data => {
      const a = text(data, 'from'), b = text(data, 'to');
      if (app.state.dependencies.some(d => d.from === a && d.to === b)) throw new Error('Такая связь уже есть.');
      if (wouldCycle(app.state.dependencies, a, b)) throw new Error('Такая связь создаёт цикл.');
      await app.mutate(s => { s.dependencies.push({ from: a, to: b }); }, 'Связь добавлена');
    }}>
      <Field label="Сначала"><select className="input" name="from" defaultValue={first}>{options.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
      <Field label="Потом"><select className="input" name="to" defaultValue={options.find(t => t.id !== first)?.id}>{options.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
      <p className="text-sm text-dim">Связь задаёт рекомендуемый порядок. Циклы не допускаются.</p>
    </FormDialog>
  ));
}

export function openResource(app: App, topicId: string) {
  app.show(close => (
    <FormDialog title="Полезная ссылка" close={close} onSave={data => app.mutate(s => {
      s.topics.find(t => t.id === topicId)!.resources.push({ title: text(data, 'title').trim(), url: text(data, 'url') });
    }, 'Ссылка добавлена')}>
      <Field label="Название"><input className="input" name="title" required maxLength={160} placeholder="Документация, курс, статья" autoFocus /></Field>
      <Field label="URL"><input className="input" name="url" type="url" required maxLength={2000} placeholder="https://…" /></Field>
    </FormDialog>
  ));
}

export function openProfile(app: App) {
  app.show(close => (
    <FormDialog title="Мой профиль" close={close} onSave={async data => {
      const result = await app.api('/api/profile', 'POST', { username: text(data, 'username'), displayName: text(data, 'displayName') });
      await app.updateUser(result.user); app.toast('Профиль обновлён');
    }}>
      <Field label="Имя"><input className="input" name="displayName" required maxLength={60} autoFocus defaultValue={app.user.displayName} /></Field>
      <Field label="Логин"><input className="input" name="username" required minLength={3} maxLength={32} pattern={LOGIN_PATTERN} defaultValue={app.user.username} /></Field>
    </FormDialog>
  ));
}

export function openFriend(app: App) {
  const friend = app.ranking.players.find(p => p.id === 2);
  app.show(close => (
    <FormDialog title="Аккаунт друга" close={close} submit="Сохранить аккаунт" onSave={async data => {
      await app.api('/api/friend', 'POST', { username: text(data, 'username'), displayName: text(data, 'displayName'), password: text(data, 'password') });
      await app.refreshRanking(); app.toast('Аккаунт друга готов');
    }}>
      <Field label="Имя"><input className="input" name="displayName" required maxLength={60} autoFocus defaultValue={friend?.active ? friend.displayName : 'Дамир'} /></Field>
      <Field label="Логин"><input className="input" name="username" required minLength={3} maxLength={32} pattern={LOGIN_PATTERN} defaultValue={friend?.active ? friend.username : 'damir'} /></Field>
      <Field label="Пароль" help="От 10 символов. Передай другу лично."><input className="input" name="password" required minLength={10} maxLength={256} autoComplete="off" /></Field>
      <p className="text-sm text-dim">Всего два аккаунта. Регистрации нет. Если друг уже входил, его сессии завершатся.</p>
    </FormDialog>
  ));
}

export function openPassword(app: App) {
  app.show(close => (
    <FormDialog title="Изменить пароль" close={close} onSave={async data => {
      if (data.get('password') !== data.get('confirm')) throw new Error('Пароли не совпадают.');
      await app.api('/api/password', 'POST', { currentPassword: text(data, 'currentPassword'), password: text(data, 'password') });
      app.toast('Пароль изменён. Остальные сессии завершены.');
    }}>
      <Field label="Текущий пароль"><input className="input" type="password" name="currentPassword" required autoComplete="current-password" /></Field>
      <Field label="Новый пароль"><input className="input" type="password" name="password" required minLength={10} maxLength={256} autoComplete="new-password" /></Field>
      <Field label="Повтори новый пароль"><input className="input" type="password" name="confirm" required minLength={10} autoComplete="new-password" /></Field>
    </FormDialog>
  ));
}

// Calendar event: personal events live in the user's state, shared ones go through /api/events.
export function openEvent(app: App, ev: CalEvent | null = null, preset: Partial<CalEvent> = {}) {
  const remove = async (close: () => void) => {
    if (!ev || !await app.confirm('Удалить событие?', ev.title + (ev.kind === 'shared' ? ' исчезнет у обоих.' : ''), 'Удалить', true)) return;
    if (ev.kind === 'shared') { await app.api('/api/events?id=' + encodeURIComponent(ev.id), 'DELETE'); await app.refreshShared(); app.toast('Событие удалено'); }
    else await app.mutate(s => { s.events = s.events.filter(x => x.id !== ev.id); }, 'Событие удалено');
    close();
  };
  app.show(close => (
    <FormDialog title={ev ? (ev.kind === 'shared' ? 'Общее событие' : 'Личное событие') : 'Новое событие'} close={close}
      extra={ev && <Button variant="ghost" icon="trash" onClick={() => remove(close)}>Удалить</Button>}
      onSave={async data => {
        const values = { title: text(data, 'title').trim(), date: text(data, 'date'), start: text(data, 'start').slice(0, 5), end: text(data, 'end').slice(0, 5), note: text(data, 'note') };
        if (values.end < values.start) throw new Error('Конец раньше начала.');
        const kind = ev ? ev.kind : text(data, 'kind');
        if (kind === 'shared') { await app.api('/api/events', 'POST', { ...values, id: ev?.id }); await app.refreshShared(); app.toast(ev ? 'Событие сохранено' : 'Общее событие добавлено'); }
        else await app.mutate(s => { if (ev) Object.assign(s.events.find(x => x.id === ev.id)!, values); else s.events.push({ id: uid(), ...values }); }, ev ? 'Событие сохранено' : 'Событие добавлено');
      }}>
      <Field label="Событие"><input className="input" name="title" required maxLength={200} placeholder="Дедлайн, созвон, экзамен…" autoFocus defaultValue={ev?.title} /></Field>
      <Field label="Дата"><input className="input" type="date" name="date" required defaultValue={ev?.date || preset.date || today()} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Начало"><input className="input" type="time" name="start" required step={300} defaultValue={ev?.start || preset.start || '10:00'} /></Field>
        <Field label="Конец"><input className="input" type="time" name="end" required step={300} defaultValue={ev?.end || preset.end || '11:00'} /></Field>
      </div>
      <Field label="Заметка"><textarea className="input" name="note" maxLength={2000} rows={3} defaultValue={ev?.note} /></Field>
      {!ev && <div className="field"><span>Кто видит</span><ScopeChoice name="kind" value={preset.kind || 'personal'}
        options={[['personal', 'Личное', 'Только ты'], ['shared', 'Общее', 'Видят оба']]} /></div>}
    </FormDialog>
  ));
}

export function openPlayer(app: App, player: Player) {
  app.show(close => (
    <Modal title={player.displayName} close={close}>
      <div className="mb-4 flex items-center gap-4"><Avatar player={player} size="lg" />
        <div><strong>{player.displayName}</strong><div className="text-sm text-muted">@{player.username}</div></div></div>
      {player.id === app.user.id && <AvatarControls />}
      <div className="mt-4 flex flex-col gap-3">
        {(player.trees || []).map(id => {
          const r = player.ratings?.[id];
          return <div key={id} className="flex items-center gap-3"><LevelBadge level={r?.level || 1} size="sm" />
            <div><strong>{treeById(id).name}</strong><div className="text-sm text-muted">{(r?.score ?? 0) + ' Elo · пройдено ' + (r?.percent ?? 0) + '%' + (r?.done ? ' · закрыто' : '')}</div></div></div>;
        })}
      </div>
    </Modal>
  ));
}

export function openRules(app: App) {
  app.show(close => (
    <Modal title="Как считается Elo" close={close}>
      <div className="flex flex-col gap-2 text-[0.95rem] text-[#d4d4d4] [&_h4]:mt-3 [&_h4]:text-accent [&_h4]:uppercase [&_ul]:list-disc [&_ul]:pl-5">
        <p>У каждого древа свой Elo, свой уровень и своя активность. Древа не влияют друг на друга.</p>
        <h4>Очки</h4>
        <ul>
          <li>Всё древо стоит {TREE_POOL} очков. Каждый базовый навык получает долю по объёму, доля делится поровну между его модулями.</li>
          <li>Добавление или удаление модулей очков не даёт и не отнимает, доли просто пересчитываются.</li>
          <li>Свои личные и общие навыки очков не дают, но считаются активностью (личные видишь только ты).</li>
        </ul>
        <h4>Бонусы</h4>
        <ul>
          <li>Серия дней подряд: +{RULES.streakPerDay} за каждый день серии, до +{RULES.streakCap} в день.</li>
          <li>3 и больше модулей за день: +{RULES.busy3}. 5 и больше: +{RULES.busy5}.</li>
          <li>Все модули, запланированные на неделю, закрыты: +{RULES.week}.</li>
        </ul>
        <h4>Штрафы</h4>
        <ul>
          <li>День без активности: −{RULES.idleBase}, каждый следующий пустой день подряд на {RULES.idleStep} больше. Потолка нет.</li>
          <li>Просроченный модуль: −{RULES.overdue} один раз.</li>
          <li>Ниже нуля Elo не опускается.</li>
        </ul>
        <h4>Конец древа</h4>
        <ul>
          <li>Закрыл последний навык и у тебя меньше {LEVEL_TEN}: получаешь ровно столько, сколько не хватает до 10 уровня.</li>
          <li>Если 10 уровень уже набран бонусами: +{RULES.treeDone}.</li>
          <li>После этого штрафы в этом древе не действуют, Elo продолжает расти.</li>
        </ul>
        <p className="text-sm text-muted">Уровни как на FACEIT: 1 до 500, 2 от 501, 3 от 751, 4 от 901, 5 от 1051, 6 от 1201, 7 от 1351, 8 от 1531, 9 от 1751, 10 от 2001. Сутки по Asia/Qyzylorda.</p>
      </div>
    </Modal>
  ));
}
