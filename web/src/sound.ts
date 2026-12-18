// Interface sounds. Every sound is synthesised here with the Web Audio API: no audio files, so there is nothing
// to license (original synthesis, released under the project licence; see docs/SOUNDS.md).
// Style: short, soft, bell-like UI sounds, quiet but audible, like messenger apps.
// Browsers only allow audio after a user gesture, so the audio context is created on the first click, tap or key press.
import { useSyncExternalStore } from 'react';

export type SoundName =
  | 'tab' | 'click' | 'open' | 'close' | 'check' | 'uncheck' | 'toast' | 'error'
  | 'skill' | 'achievement' | 'levelup' | 'leveldown' | 'eloUp' | 'eloDown' | 'treeDone' | 'shot' | 'intro'
  // Parts of the revolver start screen (see playIntro in public/logo.js): cylinder spins, locks, hammer is cocked, shot, title.
  | 'spin' | 'lock' | 'cock' | 'clack' | 'title';

export interface SoundSettings { enabled: boolean; volume: number }
const STORE = 'roadmap.sound';
const DEFAULTS: SoundSettings = { enabled: true, volume: 0.6 };

// ---------- the sounds ----------
// A voice writes into `out` starting at time `t` and returns the time it ends.
type Voice = (ctx: BaseAudioContext, out: AudioNode, t: number) => number;

function envelope(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}
// One sine / triangle tone with an optional glide.
function tone(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, dur: number, gain: number, opts: { to?: number; type?: OscillatorType; attack?: number } = {}) {
  const o = ctx.createOscillator();
  o.type = opts.type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  o.connect(envelope(ctx, out, t, gain, opts.attack ?? 0.006, dur));
  o.start(t); o.stop(t + dur + 0.05);
  return t + dur;
}
// A small bell: a sine with two inharmonic partials that ring out faster. Gives the "ringing" quality.
function bell(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, dur: number, gain: number) {
  tone(ctx, out, t, freq, dur, gain);
  tone(ctx, out, t, freq * 2.76, dur * 0.45, gain * 0.28);
  tone(ctx, out, t, freq * 5.4, dur * 0.2, gain * 0.1);
  return t + dur;
}
// Filtered noise burst.
function noise(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, gain: number, from: number, to: number, q = 1.2) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * (dur + 0.05)));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
  let seed = 12345; // fixed seed: the same sound every time
  for (let i = 0; i < length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; data[i] = seed / 2147483648 - 1; }
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  src.connect(f); f.connect(envelope(ctx, out, t, gain, 0.003, dur));
  src.start(t); src.stop(t + dur + 0.05);
  return t + dur;
}
const lowpass = (ctx: BaseAudioContext, out: AudioNode, freq: number) => {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.Q.value = 0.7; f.connect(out); return f;
};
// Notes (Hz) of a C major / pentatonic set, so every melody sounds consonant.
const N = { G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1568, C7: 2093 };

export const VOICES: Record<SoundName, Voice> = {
  // Page, tree and tab switches: a soft "bloop" going up a little.
  tab: (c, o, t) => { tone(c, o, t, 560, 0.09, 0.32, { to: 760 }); return tone(c, o, t + 0.02, 1120, 0.06, 0.08, { to: 1500 }); },
  click: (c, o, t) => tone(c, o, t, 980, 0.045, 0.26, { to: 760 }),
  open: (c, o, t) => { tone(c, o, t, 480, 0.11, 0.3, { to: 720 }); return bell(c, o, t + 0.05, N.A5, 0.16, 0.12); },
  close: (c, o, t) => { tone(c, o, t, 700, 0.1, 0.28, { to: 430 }); return t + 0.12; },
  toast: (c, o, t) => bell(c, o, t, N.E6, 0.22, 0.14),
  // Module done: a bright "ding" with a lift.
  check: (c, o, t) => { bell(c, o, t, N.E6, 0.34, 0.3); return bell(c, o, t + 0.065, N.B5 * 2, 0.36, 0.2); },
  // Module taken back: a short dull knock, going down.
  uncheck: (c, o, t) => { const f = lowpass(c, o, 1400); tone(c, f, t, 330, 0.13, 0.4, { to: 210, type: 'triangle' }); return t + 0.15; },
  error: (c, o, t) => { const f = lowpass(c, o, 1100); tone(c, f, t, 247, 0.1, 0.3, { type: 'triangle' }); return tone(c, f, t + 0.12, 196, 0.16, 0.3, { type: 'triangle' }); },
  // Skill finished: a rising arpeggio that rings out.
  skill: (c, o, t) => {
    [N.C5, N.E5, N.G5].forEach((f, i) => bell(c, o, t + i * 0.075, f, 0.3, 0.24));
    bell(c, o, t + 0.225, N.C6, 0.8, 0.28); bell(c, o, t + 0.225, N.E6, 0.9, 0.12);
    return t + 1.1;
  },
  // Achievement: a glittering run, higher than the skill sound so the two are easy to tell apart.
  achievement: (c, o, t) => {
    [N.G5, N.B5, N.D6, N.G6].forEach((f, i) => bell(c, o, t + i * 0.06, f, 0.32, 0.2));
    bell(c, o, t + 0.28, N.C7, 0.7, 0.14);
    [0.36, 0.44, 0.5].forEach((d, i) => tone(c, o, t + d, 2400 + i * 520, 0.1, 0.05));
    return t + 1;
  },
  // Level up: a short fanfare and a held chord.
  levelup: (c, o, t) => {
    const f = lowpass(c, o, 5200);
    [N.C5, N.E5, N.G5, N.C6].forEach((n, i) => { bell(c, o, t + i * 0.11, n, 0.4, 0.26); tone(c, f, t + i * 0.11, n, 0.22, 0.07, { type: 'triangle' }); });
    [N.C6, N.E6, N.G6].forEach(n => { bell(c, o, t + 0.48, n, 1.2, 0.2); tone(c, f, t + 0.48, n / 2, 0.9, 0.06, { type: 'triangle' }); });
    return t + 1.7;
  },
  leveldown: (c, o, t) => {
    const f = lowpass(c, o, 1500);
    [N.E5, N.C5, N.A4].forEach((n, i) => tone(c, f, t + i * 0.14, n, 0.32, 0.34, { type: 'triangle' }));
    return t + 0.9;
  },
  // Elo goes up: two pleasant notes, the second higher.
  eloUp: (c, o, t) => { bell(c, o, t, N.G5, 0.26, 0.22); return bell(c, o, t + 0.1, N.D6, 0.46, 0.24); },
  // Elo goes down: a dissonant (a semitone apart) sagging buzz. Short and clearly unpleasant.
  eloDown: (c, o, t) => {
    const f = lowpass(c, o, 1000);
    tone(c, f, t, 233, 0.5, 0.3, { to: 150, type: 'sawtooth' });
    tone(c, f, t, 220, 0.5, 0.3, { to: 140, type: 'sawtooth' });
    return noise(c, o, t, 0.12, 0.06, 500, 200) + 0.4;
  },
  // Tree closed: the long fanfare with sparkles.
  treeDone: (c, o, t) => {
    const f = lowpass(c, o, 5600);
    [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((n, i) => { bell(c, o, t + i * 0.1, n, 0.5, 0.24); tone(c, f, t + i * 0.1, n, 0.3, 0.06, { type: 'triangle' }); });
    [N.C6, N.E6, N.G6, N.C7].forEach(n => { bell(c, o, t + 0.75, n, 1.8, 0.2); });
    [0.9, 1, 1.12, 1.2, 1.32].forEach((d, i) => tone(c, o, t + d, 2200 + i * 430, 0.12, 0.05));
    return t + 2.7;
  },
  // "Shot": a sharp crack with a low thump. Used for the idle penalty warning.
  shot: (c, o, t) => {
    noise(c, o, t, 0.22, 0.55, 4200, 350, 0.9);
    tone(c, o, t, 170, 0.28, 0.55, { to: 38, attack: 0.002 });
    noise(c, o, t + 0.04, 0.5, 0.12, 900, 180, 0.6);
    return t + 0.6;
  },
  // A short rising sweep into a soft chord (sign-in).
  intro: (c, o, t) => {
    noise(c, o, t, 0.5, 0.1, 300, 5200, 0.7);
    [N.C5, N.G5, N.C6].forEach(n => bell(c, o, t + 0.45, n, 1, 0.2));
    return t + 1.5;
  },
  // Revolver start screen. The cylinder spins: ticks that slow down.
  spin: (c, o, t) => { let at = t, gap = 0.055; for (let i = 0; i < 9; i++) { tick(c, o, at, 0.2); at += gap; gap *= 1.2; } return at; },
  lock: (c, o, t) => { tone(c, o, t, 820, 0.07, 0.28, { to: 420, type: 'triangle' }); tick(c, o, t, 0.3); return t + 0.1; },
  cock: (c, o, t) => { tick(c, o, t, 0.3); return tone(c, o, t, 1500, 0.05, 0.12, { to: 1100 }); },
  clack: (c, o, t) => { tick(c, o, t, 0.4); return tone(c, o, t, 1100, 0.07, 0.16, { to: 700 }); },
  title: (c, o, t) => { bell(c, o, t, N.C6, 0.9, 0.12); return bell(c, o, t + 0.07, N.G6, 0.9, 0.09); }
};
// A tiny metallic click.
function tick(c: BaseAudioContext, o: AudioNode, t: number, gain: number) {
  noise(c, o, t, 0.03, gain, 6500, 2800, 3);
  return tone(c, o, t, 2900, 0.025, gain * 0.35);
}

// Sounds that are decoration. They are skipped when the system asks for reduced motion.
const DECORATIVE: SoundName[] = ['tab', 'click', 'open', 'close', 'toast', 'intro', 'spin', 'lock', 'cock', 'clack', 'title'];

// Output chain: master gain -> gentle low-pass (nothing harsh) -> compressor (no clipping).
export function masterChain(ctx: BaseAudioContext, volume: number) {
  const master = ctx.createGain(); master.gain.value = volume;
  const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 9000; soft.Q.value = 0.5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
  master.connect(soft); soft.connect(comp); comp.connect(ctx.destination);
  return master;
}

// Renders a sound offline (used by the self-check in Settings tests and by docs). Returns the samples.
export async function renderSound(name: SoundName, sampleRate = 44100, volume = 1) {
  const probe = Math.ceil(sampleRate * 3.2);
  const ctx = new OfflineAudioContext(1, probe, sampleRate);
  const end = VOICES[name](ctx, masterChain(ctx, volume), 0.02);
  const buffer = await ctx.startRendering();
  const data = buffer.getChannelData(0);
  let peak = 0; for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  return { data, peak, seconds: end };
}

// ---------- player ----------
function loadSettings(): SoundSettings {
  try { const raw = JSON.parse(localStorage.getItem(STORE) || '{}'); return { enabled: raw.enabled !== false, volume: typeof raw.volume === 'number' ? Math.min(1, Math.max(0, raw.volume)) : DEFAULTS.volume }; }
  catch { return { ...DEFAULTS }; }
}
let settings = typeof localStorage === 'undefined' ? { ...DEFAULTS } : loadSettings();
let ctx: AudioContext | null = null, master: GainNode | null = null;
const listeners = new Set<() => void>();
const lastPlayed = new Map<SoundName, number>();
let lastSpecific = 0; // when a specific sound last played: the generic click skips itself right after

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function ensureContext() {
  if (!ctx) {
    const Ctor: typeof AudioContext | undefined = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor({ latencyHint: 'interactive' });
    master = masterChain(ctx, settings.volume * 0.7) as GainNode;
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

export function play(name: SoundName, opts: { force?: boolean; delay?: number; early?: boolean } = {}) {
  if (!opts.force && (!settings.enabled || settings.volume <= 0)) return;
  if (!opts.force && reduced() && DECORATIVE.includes(name)) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (!unlocked && !opts.early) return; // no user gesture yet: browsers block audio (early: try anyway, e.g. start screen after a reload)
  const now = performance.now(), prev = lastPlayed.get(name) || 0;
  if (now - prev < 45) return;
  lastPlayed.set(name, now);
  if (name !== 'click') lastSpecific = now;
  const c = ensureContext();
  if (import.meta.env.DEV) ((window as any).__sfx ||= []).push(name + (c && c.state === 'running' ? '' : '?')); // dev only: which sounds were requested
  if (!c || !master || c.state !== 'running') return;
  try { VOICES[name](c, master, c.currentTime + 0.01 + (opts.delay || 0)); } catch { /* audio is optional */ }
}

export const getSettings = () => settings;
export function setSettings(next: Partial<SoundSettings>) {
  settings = { ...settings, ...next, volume: Math.min(1, Math.max(0, next.volume ?? settings.volume)) };
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* ignore */ }
  if (master) master.gain.value = settings.volume * 0.7;
  listeners.forEach(l => l());
}
export function useSoundSettings() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getSettings, getSettings);
}

// Audio starts after the first gesture. Plain clicks on buttons and links get a quiet tick unless a more specific sound played.
let unlocked = false, installed = false;
export function installSound() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const unlock = () => { unlocked = true; ensureContext(); };
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });
  document.addEventListener('click', e => {
    const el = (e.target as Element | null)?.closest?.('button, a[href], [role="button"], input[type="checkbox"], input[type="radio"], summary, label');
    if (!el || (el as HTMLButtonElement).disabled || el.closest('[data-silent]')) return;
    if (performance.now() - lastSpecific < 70) return;
    play('click');
  });
}
