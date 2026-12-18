# Frontend: React + TypeScript + Tailwind + Vite

New frontend of Master Roadmap. It is the main UI: `server.mjs` serves `web/dist` when it is built (`LEGACY_UI=1` returns to the old `public/` UI), and the Worker in `../worker` serves it in production.
The vite config also serves `/assets` (fonts, favicon) from `../public/assets` in dev and copies it into `dist/assets` on build.

## Run

1. In the project root: `npm start` (API on http://localhost:4317).
2. In `web/`: `npm install` once, then `npm run dev` and open http://localhost:5173.

Vite forwards `/api` and `/assets` to the Node server. Another API port: `API_URL=http://localhost:4399 npm run dev`.
For experiments use a separate data folder: `DATA_DIR=<temp folder> PORT=4399 node server.mjs` (never the real `data/`).

`npm run check` checks types, `npm run build` builds to `web/dist`.

## Where things are

- `src/store.tsx` — data from the API, the save queue (`mutate`), polling, dialogs, toasts, level-up moments.
- `src/dialogs.tsx` — every form window (skill, module, link, event, profile, friend, rules).
- `src/pages/` — Рейтинг, Древо (+ `SkillModal.tsx`), Календарь, Настройки, вход.
- `src/components/` — VS strip, level badge, avatar, icons (Lucide), logos, toasts.
- `src/shared.ts` — business rules imported from `../public/core.js` and `../public/rating.js` (one source with the server).
- `src/index.css` — Tailwind theme (FACEIT colours) and the skill tree CSS (diamonds, links).

Animations use Framer Motion and turn off with the OS "reduce motion" setting.

## Rewards and sound

- `../public/rewards.js` — pure logic of achievements and reward events (skill finished, level up/down, tree done); tested in `../tests/rewards.test.mjs`. Achievements are derived in the browser, never sent to the server.
- `src/sound.ts` — WebAudio synthesis (no audio files); starts after the first gesture; settings in Settings → Звук; decorative sounds are skipped with reduced motion.
- `src/components/Moments.tsx` — reward card, full-screen moments, toasts.
- `src/dialog.ts` — focus trap, scroll lock and focus restore for dialogs.
