import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';
import { achievementMetrics, achievementProgress, competitionDay, isRecommendedLocked, prerequisites, rewardEvents, topicStatus, treeById } from './shared';
import { installSound, play } from './sound';
import type { CalEvent, Player, Ranking, State, User, View } from './types';
import { ConfirmDialog } from './components/ui';

// One place for everything the pages need: data from the API, UI choices, and actions.
// Saving: every change is applied to a copy of the state and sent with PUT /api/state, one change at a time (a queue).
// The server answers with the new state and revision. Changes the user makes by clicking (modules) are also shown
// at once (optimistic) and rolled back to the server state if saving fails.

export interface SkillEvent { id: string; title: string; icon: string; points: number }
export type Moment =
  | { kind: 'level'; level: number; tree: string }
  | { kind: 'done'; level: number; tree: string }
  | { kind: 'idle'; tree: string; days: number }
  | { kind: 'leveldown'; level: number; from: number; tree: string }
  | { kind: 'skill'; tree: string; topics: SkillEvent[]; gained: number; level: number; percent: number; remaining: number; next: number | null; achievements: Reward[] }
  | { kind: 'achievements'; tree: string; achievements: Reward[] };
export interface Reward { id: string; title: string; text: string; icon: string; tier: 'bronze' | 'silver' | 'gold' }
export type ToastTone = 'info' | 'pos' | 'neg' | 'err';
type Toast = { id: number; text: string; tone: ToastTone };
type DialogRender = (close: () => void) => ReactNode;

let prefs: { view?: View; tree?: string } = {};
try { prefs = JSON.parse(localStorage.getItem('roadmap.ui') || '{}'); } catch { /* ignore */ }

// Small per-user memory in the browser: achievements already shown and the last seen Elo of every tree.
const memory = {
  read<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) || '') ?? fallback; } catch { return fallback; } },
  write(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } }
};
const signedElo = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + ' Elo';

function useAppState() {
  const [state, setState] = useState<State | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ranking, setRanking] = useState<Ranking | null>(null);
  const [shared, setShared] = useState<CalEvent[]>([]);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [phase, setPhase] = useState<'loading' | 'login' | 'setup' | 'ready' | 'error'>('loading');
  const [authInfo, setAuthInfo] = useState<{ setupCode: boolean }>({ setupCode: false });
  const [loadError, setLoadError] = useState('');
  const [view, setViewState] = useState<View>(prefs.view && ['rating', 'tree', 'calendar', 'settings'].includes(prefs.view) ? prefs.view : 'rating');
  const [tree, setTreeState] = useState(prefs.tree || 'stack');
  const [pending, setPending] = useState(0);
  const [saved, setSaved] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialogs, setDialogs] = useState<{ id: number; render: DialogRender; close: () => void }[]>([]);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [known, setKnown] = useState<string[]>([]); // ids of achievements already unlocked on this device
  const [editing, setEditing] = useState(false); // true while notes have unsaved edits or the map is in move mode: pauses polling

  // Refs keep the latest values for async code (the save queue and polling).
  const live = useRef({ state, revision: 0, user, ranking, tree, known: [] as string[] });
  live.current.state = live.current.state ?? state; live.current.user = user; live.current.ranking = ranking; live.current.tree = tree;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const allowed = useRef(new Set<string>());
  const nextId = useRef(1);

  const myTrees = state?.settings.trees || ['stack'];
  const currentTree = myTrees.includes(tree) ? tree : myTrees[0];
  const me = ranking?.players.find(p => p.id === user?.id);
  const rival = ranking?.players.find(p => p.id !== user?.id);

  const toast = useCallback((text: string, tone: ToastTone | boolean = 'info') => {
    const kind: ToastTone = tone === true ? 'err' : tone === false ? 'info' : tone;
    const id = nextId.current++;
    setToasts(list => [...list.slice(-3), { id, text, tone: kind }]);
    if (kind === 'err') play('error');
    setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), kind === 'err' ? 7500 : 4500);
  }, []);
  const show = useCallback((render: DialogRender) => {
    const id = nextId.current++;
    const close = () => setDialogs(list => list.filter(d => d.id !== id));
    setDialogs(list => [...list, { id, render, close }]);
    return close;
  }, []);
  const closeAllDialogs = useCallback(() => setDialogs([]), []);
  const confirm = useCallback((title: string, message: string, accept = 'Продолжить', danger = false) => new Promise<boolean>(resolve => {
    const close = show(() => <ConfirmDialog title={title} message={message} accept={accept} danger={danger} close={ok => { close(); resolve(ok); }} />);
  }), [show]);

  // Celebrations wait in a queue and are shown one after another. setMoment(null) dismisses the current one.
  const pushMoments = useCallback((list: Moment[]) => { if (list.length) setMoments(old => [...old, ...list]); }, []);
  const setMoment = useCallback((moment: Moment | null) => setMoments(old => moment ? [...old, moment] : old.slice(1)), []);
  const moment = moments[0] ?? null;

  const savePrefs = (v: View, t: string) => { try { localStorage.setItem('roadmap.ui', JSON.stringify({ view: v, tree: t })); } catch { /* ignore */ } };
  const setView = (v: View) => { if (v !== view) play('tab'); setViewState(v); savePrefs(v, tree); };
  const setTree = (t: string) => { if (t !== tree) play('tab'); setTreeState(t); savePrefs(view, t); };

  const rememberAchievements = (ids: string[]) => {
    const merged = [...new Set([...live.current.known, ...ids])];
    if (merged.length === live.current.known.length) return;
    live.current.known = merged; setKnown(merged);
    if (live.current.user) memory.write('roadmap.ach.' + live.current.user.id, merged);
  };

  // New ranking from the server. Silent: the caller reports the change itself (a save). Otherwise changes that
  // happened elsewhere (the friend worked, a penalty arrived, another tab) are announced with a sound.
  const refreshRanking = useCallback(async (silent = false) => {
    const latest = await api<Ranking>('/api/ranking');
    const old = live.current.ranking, uid = live.current.user?.id;
    if (JSON.stringify(latest) !== JSON.stringify(old)) {
      live.current.ranking = latest; setRanking(latest);
      if (!silent && old && uid != null) announceRankingChange(old, latest, uid);
      if (uid != null) memory.write('roadmap.score.' + uid, scoresOf(latest.players.find(p => p.id === uid)));
    }
    return latest;
  }, []);
  function scoresOf(player?: Player) { return Object.fromEntries(Object.entries(player?.ratings || {}).map(([id, r]) => [id, r.score])); }

  function announceRankingChange(old: Ranking, latest: Ranking, uid: number) {
    const before = old.players.find(p => p.id === uid), after = latest.players.find(p => p.id === uid);
    const rivalBefore = old.players.find(p => p.id !== uid), rivalAfter = latest.players.find(p => p.id !== uid);
    for (const [id, now] of Object.entries(after?.ratings || {})) {
      const was = before?.ratings?.[id], name = treeById(id).name;
      if (was && now.score !== was.score) {
        toast(signedElo(now.score - was.score) + ' · ' + name, now.score > was.score ? 'pos' : 'neg');
        play(now.score > was.score ? 'eloUp' : 'eloDown');
        if (now.level < was.level) pushMoments([{ kind: 'leveldown', tree: id, level: now.level, from: was.level }]);
      }
      const theirsBefore = rivalBefore?.ratings?.[id], theirsNow = rivalAfter?.active ? rivalAfter.ratings?.[id] : undefined;
      if (was && theirsBefore && theirsNow) {
        if (was.score >= theirsBefore.score && now.score < theirsNow.score) { toast(rivalAfter!.displayName + ' обошёл тебя · ' + name, 'neg'); play('eloDown', { delay: .25 }); }
        else if (was.score <= theirsBefore.score && now.score > theirsNow.score && theirsNow.score > 0) toast('Ты обошёл ' + rivalAfter!.displayName + ' · ' + name, 'pos');
      }
    }
    for (const [id, now] of Object.entries(rivalAfter?.ratings || {})) {
      const was = rivalBefore?.ratings?.[id];
      if (rivalAfter?.active && was && now.level > was.level && after?.ratings?.[id]) { toast(rivalAfter.displayName + ': уровень ' + now.level + ' · ' + treeById(id).name, 'info'); play('toast'); }
    }
  }
  const refreshShared = useCallback(async () => {
    const latest = (await api<{ events: CalEvent[] }>('/api/events')).events;
    setShared(old => JSON.stringify(old) === JSON.stringify(latest) ? old : latest);
  }, []);

  const init = useCallback(async () => {
    try {
      const auth = await api('/api/auth');
      if (!auth.authenticated) { setUser(null); setAuthInfo({ setupCode: !!auth.setupCodeRequired }); setPhase(auth.configured ? 'login' : 'setup'); return; }
      setUser(auth.user); setAuthEnabled(auth.authEnabled !== false);
      const [result, leaders, events] = await Promise.all([api('/api/state'), api<Ranking>('/api/ranking'), api('/api/events')]);
      live.current.revision = result.revision; live.current.state = result.state; live.current.user = auth.user; live.current.ranking = leaders;
      setState(result.state); setRanking(leaders); setShared(events.events); setSaved(true); setPhase('ready');
      const mine = leaders.players.find(p => p.id === auth.user.id);
      // Achievements already earned count as shown: only new ones get a pop-up.
      const stored = memory.read<string[]>('roadmap.ach.' + auth.user.id, []);
      const unlocked = achievementProgress(achievementMetrics(result.state, mine?.ratings, rivalRatings(leaders, auth.user.id))).filter(a => a.unlocked).map(a => a.id);
      live.current.known = [...new Set([...stored, ...unlocked])]; setKnown(live.current.known); memory.write('roadmap.ach.' + auth.user.id, live.current.known);
      const shown = idleCheck(leaders, auth.user.id);
      welcomeBack(mine, auth.user.id, shown);
    } catch (error: any) { setLoadError(error.message); setPhase('error'); }
  }, []);
  const rivalRatings = (leaders: Ranking, uid: number) => { const r = leaders.players.find(p => p.id !== uid); return r?.active ? r.ratings : null; };

  // Once per browser session: show how many days this tree has been idle (the penalty is already in the Elo).
  function idleCheck(leaders: Ranking, userId: number) {
    try { if (sessionStorage.getItem('roadmap.idle')) return false; sessionStorage.setItem('roadmap.idle', '1'); } catch { /* ignore */ }
    const mine = leaders.players.find(p => p.id === userId);
    const worst = Object.values(mine?.ratings || {}).filter(r => !r.done && (r.idleDays ?? 0) >= 2).sort((a, b) => (b.idleDays ?? 0) - (a.idleDays ?? 0))[0];
    if (worst) { setMoments(old => [...old, { kind: 'idle', tree: worst.treeId, days: worst.idleDays ?? 0 }]); return true; }
    return false;
  }
  // Elo lost while the user was away (penalties for idle days): tell once, when there is no idle screen already.
  function welcomeBack(mine: Player | undefined, userId: number, idleShown: boolean) {
    const last = memory.read<Record<string, number>>('roadmap.score.' + userId, {});
    memory.write('roadmap.score.' + userId, scoresOf(mine));
    if (idleShown) return;
    const lost = Object.entries(mine?.ratings || {}).map(([id, r]) => [id, r.score - (last[id] ?? r.score)] as const).filter(([, d]) => d < 0).sort((a, b) => a[1] - b[1])[0];
    if (lost) toast('Пока тебя не было: ' + signedElo(lost[1]) + ' · ' + treeById(lost[0]).name, 'neg');
  }

  // Apply a change to a copy of the state and save it. Shows the Elo change and the celebrations.
  // optimistic: the change is shown at once (for clicks on modules); a failed save restores the server state.
  const mutate = useCallback((action: (draft: State) => void | Promise<void>, message?: string, optimistic = false) => {
    setPending(n => n + 1);
    const prior = live.current.state!; // the state this change starts from (before it is shown optimistically)
    if (optimistic) {
      const draft = structuredClone(prior);
      try { if (!(action(draft) instanceof Promise)) { live.current.state = draft; setState(draft); } } catch { /* the queued run reports it */ }
    }
    const job = queue.current.then(async () => {
      const { tree: t, user: u } = live.current;
      const before = live.current.ranking?.players.find(p => p.id === u?.id);
      const draft = structuredClone(live.current.state!);
      await action(draft);
      const result = await api('/api/state', 'PUT', { revision: live.current.revision, userId: u!.id, state: draft });
      live.current.revision = result.revision; live.current.state = result.state;
      setState(result.state); setSaved(true);
      const latest = await refreshRanking(true).catch(() => null);
      const mine = latest?.players.find(p => p.id === u?.id), after = mine?.ratings?.[t];
      if (before && mine && after && before.ratings?.[t]) {
        const events = rewardEvents({
          stateBefore: prior, stateAfter: result.state, ratingBefore: before.ratings[t], ratingAfter: after, treeId: t,
          mineBefore: before.ratings, mineAfter: mine.ratings, rival: latest ? rivalRatings(latest, u!.id) : null, known: live.current.known
        }) as Moment[];
        const gained = after.score - before.ratings[t].score;
        if (gained) toast(signedElo(gained) + ' · ' + treeById(t).name, gained > 0 ? 'pos' : 'neg');
        // Elo sound only when no bigger celebration follows (those play their own sound).
        if (gained && !events.length) play(gained > 0 ? 'eloUp' : 'eloDown');
        pushMoments(events);
        const ids = events.flatMap(e => e.kind === 'skill' || e.kind === 'achievements' ? e.achievements.map(a => a.id) : []);
        if (ids.length) rememberAchievements(ids);
      }
      if (message) toast(message);
      return result;
    });
    queue.current = job.catch(async (error: ApiError) => {
      setSaved(false); toast(error.message, 'err');
      try {
        if (error.status === 401) await init();
        else if (error.status === 409 || optimistic) { const latest = await api('/api/state'); live.current.revision = latest.revision; live.current.state = latest.state; setState(latest.state); setSaved(true); }
      } catch { /* ignore */ }
    }).finally(() => setPending(n => n - 1));
    return job;
  }, [init, refreshRanking, toast, pushMoments]);

  // Completing a skill whose recommended prerequisites are open asks once.
  const allowStart = useCallback(async (topicId: string) => {
    const s = live.current.state!;
    if (!isRecommendedLocked(s, topicId) || allowed.current.has(topicId)) return true;
    const missing = prerequisites(s, topicId).filter((t: any) => topicStatus(s, t.id) !== 'Completed').map((t: any) => t.title);
    const ok = await confirm('Перескочить основы?', 'Рекомендуемые навыки ещё не закрыты: ' + missing.join(', ') + '. Можно продолжить раньше.');
    if (ok) allowed.current.add(topicId);
    return ok;
  }, [confirm]);
  const setTaskStatus = useCallback(async (id: string, status: string) => {
    const task = live.current.state?.tasks.find(t => t.id === id);
    if (!task || task.status === status) return;
    if (status === 'Completed' && !await allowStart(task.topicId)) return;
    play(status === 'Completed' ? 'check' : 'uncheck');
    await mutate(draft => { draft.tasks.find(t => t.id === id)!.status = status as any; }, undefined, true).catch(() => {});
  }, [allowStart, mutate]);

  const saveTrees = (trees: string[]) => mutate(s => {
    for (const id of trees) if (!s.settings.trees.includes(id)) s.settings.treeStart[id] = competitionDay();
    s.settings.trees = trees;
  }, 'Древа обновлены');
  const setAvatar = async (image: string | null) => {
    if (image) await api('/api/avatar', 'PUT', { image }); else await api('/api/avatar', 'DELETE');
    await refreshRanking(true); toast(image ? 'Фото обновлено.' : 'Фото убрано.');
  };
  const restoreBackup = async (backup: unknown) => {
    await queue.current;
    const result = await api('/api/import', 'POST', { revision: live.current.revision, userId: live.current.user!.id, backup });
    live.current.revision = result.revision; live.current.state = result.state; setState(result.state); await refreshRanking(true); toast('Backup восстановлен');
  };
  const logout = async () => { await queue.current; await api('/api/logout', 'POST', {}); live.current.state = null; setState(null); setRanking(null); setMoments([]); closeAllDialogs(); await init(); };
  const updateUser = async (u: User) => { setUser(u); await refreshRanking(true); };

  useEffect(() => { installSound(); init(); }, [init]);

  // Poll every 5 s for the friend's changes, unless something is being edited.
  useEffect(() => {
    if (phase !== 'ready') return;
    const timer = setInterval(async () => {
      const active = document.activeElement?.tagName || '';
      if (pending || editing || dialogs.length || document.hidden || ['INPUT', 'TEXTAREA', 'SELECT'].includes(active)) return;
      try {
        const result = await api('/api/state');
        if (result.userId !== live.current.user?.id) { await init(); return; }
        await refreshRanking(); await refreshShared();
        if (result.revision !== live.current.revision) { live.current.revision = result.revision; live.current.state = result.state; setState(result.state); }
      } catch (error: any) { if (error.status === 401) await init(); }
    }, 5000);
    return () => clearInterval(timer);
  }, [phase, pending, editing, dialogs.length, init, refreshRanking, refreshShared]);

  // Warn before closing the tab while a save is running or notes are unsaved.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (pending || editing) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pending, editing]);

  return {
    phase, loadError, authInfo, init, state: state!, user: user!, ranking: ranking!, shared, authEnabled,
    view, setView, tree: currentTree, setTree, myTrees, me, rival: rival as Player | undefined, known,
    pending, saved, toasts, toast, dialogs, show, confirm, closeAllDialogs, moment, setMoment, pushMoments, setEditing,
    mutate, allowStart, setTaskStatus, saveTrees, setAvatar, restoreBackup, logout, updateUser, refreshRanking, refreshShared, api
  };
}

export type App = ReturnType<typeof useAppState>;
const AppContext = createContext<App | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const app = useAppState();
  return <AppContext.Provider value={app}>{children}</AppContext.Provider>;
}
export const useApp = () => useContext(AppContext)!;
