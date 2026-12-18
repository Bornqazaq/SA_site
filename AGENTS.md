# Project instructions

- Communicate with the user in Russian unless they explicitly choose another language.
- This is the local Master Roadmap Tracker at C:\Users\nyerb\Downloads\Projects\mrSite. Keep all project materials here. Do not touch GMD / gamedev / Final_CGF.
- Do not clone, create a worktree or move this project without the user's agreement.
- Local-only until the user requests publication. Do not deploy, register a hosted Site or change DNS.
- Read docs/DECISIONS.md before changing product direction.
- Look (Dec 2026, user decision): FACEIT-like dark UI (graphite #111, orange accent #FF5500, FACEIT level tier colors and 10-segment level badge), Cyberpunk-like skill tree (diamond nodes, thin orthogonal links, glowing completed nodes). Font (Dec 9 2026, user decision): one family, local IBM Plex Sans everywhere, tabular figures for numbers. Player colours by account slot, the same for both viewers: owner purple, friend orange (#FF5500), third slot yellow; the not-yet-created friend is a grey SUSPECT. Default avatar is an incognito figure; a user may upload a photo only. Icons: Lucide; technology logos: Simple Icons (CC0) in public/logos.js. Respect reduced motion.
- Pages: Рейтинг (start page; the logo opens it), Древо, Календарь, Настройки. Every page compares the two players (VS strip in the header). The tree page keeps the tab bar header; Рейтинг, Календарь and Настройки each have their own page header.
- Clicking a skill expands its modules on the map; the second click opens the centered skill window (modules, notes, links). Never a permanent sidebar.
- Two closed accounts only (owner + friend), no registration. Core skills come from src/seed.mjs and cannot be deleted; modules (tasks) are per user. Personal skills stay private; shared custom skills are copied to the other player. Custom skills never give Elo.
- Elo is computed on the server per tree by public/rating.js from recorded completions (see docs/COMPETITION.md); never accept a client-supplied total or weight.
- All private API endpoints require server authentication. Never put a password or its hash in public files or export.
- Do not edit or delete data/roadmap.sqlite or its WAL files to test features. Use isolated test data directories inside tests.
- Run npm run check and npm test for functional changes. Test real user-facing flows in the browser when UI changes.
- No runtime dependencies are required. Use standard modules and DOM APIs unless a new dependency is justified.

