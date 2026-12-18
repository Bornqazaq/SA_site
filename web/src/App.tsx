import { useEffect, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { useApp } from './store';
import type { View } from './types';
import { Icon } from './components/Icon';
import { Logo } from './components/Logo';
import { Moments, Toasts } from './components/Moments';
import { AuthPage } from './pages/AuthPage';
import { RatingPage } from './pages/RatingPage';
import { TreePage } from './pages/TreePage';
import { CalendarPage } from './pages/CalendarPage';
import { SettingsPage } from './pages/SettingsPage';
import { Button } from './components/ui';
import { cx, introEnabled, playerColor } from './util';
import { play } from './sound';
import { playIntro } from '../../public/logo.js';

const NAV: [View, string, string][] = [['rating', 'trophy', 'Рейтинг'], ['tree', 'tree', 'Древо'], ['calendar', 'calendar', 'Календарь'], ['settings', 'settings', 'Настройки']];
const PAGES = { rating: RatingPage, tree: TreePage, calendar: CalendarPage, settings: SettingsPage };

export function App() {
  const app = useApp();
  // Start screen (revolver, shot, title) once per page load, after the data is ready. Skippable; can be turned off in Settings.
  const intro = useRef(false);
  useEffect(() => {
    if (app.phase !== 'ready' || intro.current) return;
    intro.current = true;
    if (introEnabled()) playIntro({ onCue: (cue: string) => play(cue as any, { early: true }) });
  }, [app.phase]);
  return (
    // reducedMotion="user": Framer Motion turns movement off when the OS asks for reduced motion.
    <MotionConfig reducedMotion="user">
      {app.phase === 'ready' ? <Shell /> : app.phase === 'login' || app.phase === 'setup' ? <AuthPage setup={app.phase === 'setup'} />
        : app.phase === 'error' ? <Centered><h1 className="text-2xl">Не удалось открыть сайт</h1><p className="text-muted">{app.loadError}</p><Button variant="primary" onClick={app.init}>Повторить</Button></Centered>
        : <Centered><p className="text-muted">Загрузка…</p></Centered>}
      <AnimatePresence>{app.dialogs.map(d => <div key={d.id}>{d.render(d.close)}</div>)}</AnimatePresence>
      <Moments />
      <Toasts />
    </MotionConfig>
  );
}

const Centered = ({ children }: { children: React.ReactNode }) => <main className="grid min-h-svh place-items-center p-6"><section className="panel flex max-w-md flex-col gap-4 text-center">{children}</section></main>;

function Shell() {
  const app = useApp();
  const Page = PAGES[app.view];
  const order = NAV.map(n => n[0]);
  return (
    <div className="flex min-h-svh" style={{ ['--color-me' as string]: playerColor(app.me), ['--color-rival' as string]: playerColor(app.rival) }}>
      <aside className="sticky top-0 hidden h-svh w-[84px] flex-none flex-col items-center gap-2 border-r border-line bg-bg2 py-3 md:flex" aria-label="Главное меню">
        <button type="button" className="mb-3 rounded p-1 hover:bg-panel2" title="На главную: Рейтинг" aria-label="Last Chance, на главную" onClick={() => app.setView('rating')}><Logo /></button>
        <nav className="flex flex-col gap-1">
          {NAV.map(([id, icon, name]) => (
            <button key={id} type="button" aria-current={app.view === id ? 'page' : undefined} onClick={() => app.setView(id)}
              className={cx('relative flex w-[72px] flex-col items-center gap-1 rounded py-2 text-[0.7rem] font-semibold uppercase tracking-wide',
                app.view === id ? 'bg-panel2 text-text' : 'text-muted hover:text-text')}>
              {app.view === id && <motion.span layoutId="rail-active" className="absolute inset-y-1 left-0 w-0.5 bg-accent" />}
              <Icon name={icon} size={20} />{name}
            </button>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1 pb-16 md:pb-0">
        {/* A new page slides in by menu order. */}
        <AnimatePresence mode="wait" initial={false} custom={order.indexOf(app.view)}>
          <motion.div key={app.view} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}>
            <Page />
          </motion.div>
        </AnimatePresence>
      </div>
      {/* Phone: the menu is a bar at the bottom. */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg2 pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Главное меню">
        {NAV.map(([id, icon, name]) => (
          <button key={id} type="button" aria-current={app.view === id ? 'page' : undefined} onClick={() => app.setView(id)}
            className={cx('relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.65rem] font-semibold uppercase tracking-wide', app.view === id ? 'text-text' : 'text-muted')}>
            {app.view === id && <span className="absolute inset-x-4 top-0 h-0.5 bg-accent" />}
            <Icon name={icon} size={20} />{name}
          </button>))}
      </nav>
    </div>
  );
}
