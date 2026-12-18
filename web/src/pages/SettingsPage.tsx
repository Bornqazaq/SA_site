import { useRef, useState } from 'react';
import { useApp } from '../store';
import { SHARED_TREES, TREES } from '../shared';
import { PageHeader } from '../components/PageHeader';
import { Avatar } from '../components/Player';
import { AvatarControls } from '../components/AvatarControls';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';
import { openFriend, openPassword, openProfile, openRules } from '../dialogs';
import { play, setSettings, useSoundSettings, type SoundName } from '../sound';
import { introEnabled, reducedMotion, setIntroEnabled } from '../util';

export function SettingsPage() {
  const app = useApp(), owner = app.user.id === 1, friend = app.ranking.players.find(p => p.id === 2);
  const file = useRef<HTMLInputElement>(null);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const links = [['set-profile', 'user', 'Профиль'], ['set-trees', 'tree', 'Мои древа'], ['set-sound', 'volume', 'Звук'], owner && ['set-friend', 'key', 'Аккаунт друга'], ['set-data', 'database', 'Данные'], ['set-rules', 'book', 'Правила Elo']].filter(Boolean) as string[][];

  const restore = async (picked?: File) => {
    if (!picked) return;
    if (picked.size > 4 * 1024 * 1024) throw new Error('Backup больше 4 МБ.');
    let backup: any; try { backup = JSON.parse(await picked.text()); } catch { throw new Error('Не удалось прочитать JSON-файл.'); }
    if (backup.format !== 'master-roadmap' || backup.version !== 1) throw new Error('Нужен backup Last Chance версии 1.');
    if (!await app.confirm('Восстановить backup?', 'Твои навыки, модули и заметки будут заменены. Базовые навыки останутся.', 'Восстановить', true)) return;
    await app.restoreBackup(backup);
  };
  return (
    <>
      <PageHeader>{links.map(([id, icon, label]) => <Button key={id} variant="ghost" small icon={icon} onClick={() => go(id)}>{label}</Button>)}</PageHeader>
      <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5 [&_h3]:mb-3 [&_h3]:uppercase [&_section]:scroll-mt-20">
        <section className="panel flex flex-col gap-3" id="set-profile">
          <h3>Профиль</h3>
          <div className="flex items-center gap-4"><Avatar player={app.me} size="lg" /><div><strong>{app.user.displayName}</strong><div className="text-sm text-muted">@{app.user.username}</div></div></div>
          <AvatarControls />
          <p className="text-sm text-muted">Только фото: PNG, JPEG или WebP. Обрежется до квадрата. Без фото стоит инкогнито.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" icon="edit" onClick={() => openProfile(app)}>Имя и логин</Button>
            <Button variant="ghost" icon="lock" onClick={() => openPassword(app)}>Пароль</Button>
            {(app.authEnabled || app.user.id !== 1) && <Button variant="ghost" icon="logout" onClick={() => app.logout()}>Выйти</Button>}
          </div>
        </section>
        <section className="panel" id="set-trees">
          <h3>Мои древа</h3>
          <p className="mb-3 text-sm text-muted">У каждого древа свой Elo. Новое древо начинает счёт с сегодняшнего дня.</p>
          <form className="grid gap-2 sm:grid-cols-2" onSubmit={e => {
            e.preventDefault();
            const picked = new FormData(e.currentTarget).getAll('trees').map(String).filter(id => !SHARED_TREES.includes(id));
            app.saveTrees([...SHARED_TREES, ...picked]).catch(() => {});
          }}>
            {TREES.map(t => {
              const locked = SHARED_TREES.includes(t.id);
              return (
                <label key={t.id} className="flex cursor-pointer items-center gap-3 rounded border border-line2 bg-bg2 p-3 has-checked:border-accent">
                  <input type="checkbox" name="trees" value={t.id} defaultChecked={app.myTrees.includes(t.id)} disabled={locked} />
                  <Icon name={t.icon} /><span className="flex flex-col"><strong>{t.name}</strong><small className="text-dim">{locked ? 'Общее древо, обязательно для обоих' : 'Необязательное древо'}</small></span>
                </label>);
            })}
            <Button variant="primary" icon="check" type="submit" className="sm:col-span-2 sm:justify-self-start">Сохранить древа</Button>
          </form>
        </section>
        <SoundPanel />
        {owner && <section className="panel" id="set-friend">
          <h3>Аккаунт друга</h3>
          <p className="mb-3 text-sm text-muted">{friend?.active ? friend.displayName + ' · @' + friend.username + ' · аккаунт активен.' : 'Второй аккаунт ещё не создан. Регистрации нет: логин и пароль задаёшь ты.'}</p>
          <Button variant={friend?.active ? 'ghost' : 'primary'} icon="key" onClick={() => openFriend(app)}>{friend?.active ? 'Сменить логин или пароль друга' : 'Создать аккаунт друга'}</Button>
        </section>}
        <section className="panel" id="set-data">
          <h3>Данные</h3>
          <p className="mb-3 text-sm text-muted">Экспорт содержит только твои навыки, модули, заметки и события. Пароли не входят.</p>
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-ghost" href="/api/export" download="master-roadmap-backup.json"><Icon name="download" /><span>Экспорт JSON</span></a>
            <Button variant="ghost" icon="upload" onClick={() => file.current?.click()}>Восстановить</Button>
            <input ref={file} type="file" accept="application/json" className="sr-only"
              onChange={e => { restore(e.target.files?.[0]).catch(err => app.toast(err.message, true)); e.target.value = ''; }} />
          </div>
        </section>
        <section className="panel" id="set-rules"><h3>Правила Elo</h3><Button variant="ghost" icon="book" onClick={() => openRules(app)}>Открыть правила</Button></section>
      </main>
    </>
  );
}

const SAMPLES: [SoundName, string][] = [['eloUp', 'Elo растёт'], ['eloDown', 'Elo падает'], ['check', 'Модуль'], ['skill', 'Навык'], ['achievement', 'Ачивка'], ['levelup', 'Новый уровень'], ['leveldown', 'Уровень вниз'], ['treeDone', 'Древо закрыто'], ['shot', 'Выстрел']];

// Interface sounds: on/off, volume, the start screen, and a button to hear each sound.
function SoundPanel() {
  const sound = useSoundSettings();
  const [intro, setIntro] = useState(introEnabled());
  return (
    <section className="panel flex flex-col gap-3" id="set-sound">
      <h3>Звук</h3>
      <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={sound.enabled} onChange={e => { setSettings({ enabled: e.target.checked }); if (e.target.checked) play('toast', { force: true }); }} />
        <span>Звуки интерфейса</span></label>
      <label className="field max-w-sm"><span>Громкость: {Math.round(sound.volume * 100)}%</span>
        <input type="range" min={0} max={100} step={5} value={Math.round(sound.volume * 100)} disabled={!sound.enabled} aria-label="Громкость звуков"
          onChange={e => setSettings({ volume: Number(e.target.value) / 100 })} onPointerUp={() => play('toast')} onKeyUp={() => play('toast')} /></label>
      <label className="flex cursor-pointer items-center gap-3"><input type="checkbox" checked={intro} onChange={e => { setIntro(e.target.checked); setIntroEnabled(e.target.checked); }} />
        <span>Заставка при запуске (револьвер)</span></label>
      <div className="flex flex-wrap gap-2" aria-label="Проверить звуки">
        {SAMPLES.map(([name, label]) => <Button key={name} variant="ghost" small icon="volume" disabled={!sound.enabled} onClick={() => play(name, { force: true })}>{label}</Button>)}
      </div>
      <p className="text-sm text-muted">Звуки включаются после первого нажатия на странице: так требует браузер. Громкость и выбор хранятся в этом браузере.
        {reducedMotion() ? ' Включён режим «уменьшить движение»: навигационные звуки и заставка отключены, награды звучат.' : ' Если в системе включено «уменьшить движение», навигационные звуки и заставка отключаются, награды остаются.'}</p>
    </section>);
}
