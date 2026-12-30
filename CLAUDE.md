# CLAUDE.md

Guidance for Claude Code (claude.ai/code) in this repository. **This file is deliberately short.** The detail lives in `docs/` — read only the doc(s) for the area you are about to touch (see "Where to look" below), not all of them.

## What this is

A personal static website (`bladeinferior.github.io` / served from `/` on a custom domain — `index.html` picks the base path at runtime by checking `window.location.hostname`) with no build step, no bundler, and no framework. Every page is plain HTML with `<script>` tags (some `type="module"`, most not). There is no lint or test suite — `package.json` only lists `axios`/`node-fetch`, used by a handful of one-off Node scripts (see `docs/collection-hub-core.md` → "Asset-download scripts"), not by the site itself.

## Standing rules for every change

- **Keep the docs up to date.** Any change to the site (new feature, changed behaviour, new file, new convention) gets a matching update in the same turn — in the relevant `docs/*.md` file (or here, if it's a repo-wide rule or changes the "Where to look" table). Don't wait to be asked. If a change belongs to an area with no doc yet, add a section to the closest one rather than growing this file.
- **Open the local site after a change.** The owner previews on VS Code's Live Server (`http://127.0.0.1:5500/`). If nothing is serving on port 5500, start a server there and open `collection-hub/collectionhub.html`. If something already is, leave it alone.
- **Keep this file short.** Facts about one feature go in a doc, not here. Aim for CLAUDE.md to stay about one screen plus the table below.

Both rules are also enforced by the project hooks in `.claude/settings.json` → `.claude/hooks/turn-guard.js`. `UserPromptSubmit` snapshots a hash of every uncommitted file. `Stop` compares against it, and if the turn changed anything it does two things. First, it opens the Collection Hub in the browser — starting `.claude/hooks/static-server.js` on port 5500 first if nothing is listening there (that fallback has no live reload, unlike Live Server, and keeps running until its node process is killed) — but only on the first changing turn of a session, or whenever it had to start the server itself; a server already running doesn't by itself prove a tab is open, but repeat opens on every turn would be worse, so a `claude-turn-guard-<session>.opened` marker in the OS temp dir remembers it already did this once this session. Second, it blocks the stop once, asking for a docs update, if neither CLAUDE.md nor anything under `docs/` was among the changed files.

## Commands

- **Run the site locally**: just open the HTML files directly, or serve the repo root with any static file server (e.g. `npx serve .`) — there is nothing to build or compile first.
- **Run a one-off asset-download script** (from `collection-hub/`): `node download-missing-pokeballs.js`, `node download-missing-trainers.js`, `node download-type-icons.js`. These are idempotent (they skip files that already exist locally) and only ever add new files under `collection-hub/`.
- **`node_modules` is not in git** (untracked 2026-11-28; `.gitignore` covers it). The folders still exist on the owner's PC. On a fresh checkout run `npm install` in `collection-hub/` (asset scripts) or `adminhub/stream-counter-server/` (stream counter) before using them. The site itself never loads `node_modules`.
- No test runner, linter, or build command exists in this repo.

## Site structure

Top-level "hubs", each self-contained with its own `.html` pages, nav script, and (mostly) CSS:

- `collection-hub/` — Pokémon dex tracking, TCG cards, sleeves, pop figures, steelbooks, plushes, pins, game-completion tracking, milestones. By far the largest and most actively developed area.
- `quizhub/` — a live multi-player quiz builder/host/play system (`ideas/` is the owner-only drafts scratchpad; `builder/`, `host-quiz/`, `join/`, `play-test/`, `engine/` for answer matching, `manage-quizzes/`, `review/`, `stats/`, plus the slides-quiz pages `builder-slides/`, `host-slides/`, `slides/`). `quiz-app-feature-spec.md` at the repo root is a standing backlog of specced-but-not-yet-built features for this hub — check it before assuming a described quiz feature exists.
- `movie-hub/` — a Letterboxd-watchlist picker wheel.
- `adminhub/` — owner-only tools: a Firestore-backed notes app, a local stream counter, an imported achievement-walkthrough reader, and the Collection Data seed/backup page.
- `homepage/` — assets for the root `index.html` landing page.

Root-level shared files used across multiple hubs: `firebase-config.js`, `admin-auth-core.js`, `admin-auth.js`, `navbar.html`/`navbar.css`, `scroll-to-top.js`, `sw-nocache.js`.

## Where to look (read the matching doc before working on that area)

| Working on… | Read |
|---|---|
| Firebase init, admin sign-in, mobile sign-in, ngrok phone testing, Firestore long polling | `docs/firebase-and-auth.md` |
| Collection Hub data loading/saving (`DataStore`, viewer mode, Export, reconcile), page load order ("controls first"), service workers, asset-download scripts, `fullPokemonList.json` flags — **any Collection Hub page** | `docs/collection-hub-core.md` |
| Pokédex page: filters, modal, to-do lists, custom lists, search ✕, Shiny Hunts, Legends Z-A distortions/Search Zone, Correct Stage icons | `docs/pokedex.md` |
| Voice search / voice commands / dictation (Pokédex, Cards, walkthrough reader mic) | `docs/voice-search.md` |
| Sleeves page: artofpkm autofill, sleeve helper, crop, Page Mode, Reorder, filters, duplicate check, Add/Edit modal image | `docs/sleeves.md` |
| Cards page: Recent Set, position picker, Edit Order, Mass Mark Owned, Special flag | `docs/cards.md` |
| Plushes, steelbooks (multi-image add), pop figures, replacing images in the Edit modal | `docs/other-collections.md` |
| Phone layout: mobile pop-outs, compact bar, scroll-to-top, input zoom | `docs/mobile.md` |
| Quiz Hub (normal quizzes): Ideas scratchpad, removing players, join-page robustness, default points | `docs/quizhub.md` |
| Slides quizzes: setup page, main screen, host-player phone, scoreboards, final results, player photos | `docs/quizhub-slides.md` |
| Movie Hub: wheel "Films I can stream" filter, subscribed services, Recently added / Leaving soon | `docs/movie-hub.md` |
| Admin Hub: notes app, stream counter, achievement walkthroughs (Tampermonkey + Workers) | `docs/adminhub.md` |

If a task spans two areas (e.g. a voice-search change on the Pokédex), read both docs. If you're unsure which applies, `grep` the `docs/` folder for the file or feature name rather than reading everything.
