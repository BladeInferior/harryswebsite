# Quiz Hub (non-slides): ideas, removing players, join page, points

Detail doc split out of CLAUDE.md. Update this file (not CLAUDE.md) when you change what it describes. References to other areas name the file, e.g. `docs/mobile.md`.

## Quiz Ideas (`quizhub/ideas/`)

Owner-only scratchpad inside the quiz hub. The nav link ("💡 Ideas") is injected by `quiz-nav.js` only while `onAdminStateChange` says the owner is signed in (dynamic `import()` of `admin-auth-core.js`, since `quiz-nav.js` is a classic script), and `ideas.html` shows its own small sign-in gate instead of `adminhub/auth.js`'s lockout (that one's styles and back-link assume the adminhub folder). Client-side only: the real protection is owner-only Firestore rules on **`quizIdeaNotes`** and **`quizIdeaDrafts`**, plus owner write access to `quizzes` for "Send to a quiz" — all set in the Firebase console, not this repo.

Two tabs. **Notes**: title + plain textarea, autosaved (600ms debounce), with a 🎤 Dictate button — a small dedicated `SpeechRecognition` (not `collection-hub/voice-search.js`, whose matcher snaps to Pokémon names) that types what it hears; "pause"/"unpause", a lone "stop", "new line"/"new paragraph" are understood. **Question drafts**: each doc stores the *form state* (`type` using the builder's select values like `mc-buttons`, `prompt`, `options`, `items`, `status` rough/ready, free-text `topic`, `sentTo`…), not a built question. `buildQuestion()` turns that into the builder's real `{type, prompt, media, points, config, explanation}` shape and returns a `problems` list; it always fills gaps with placeholders so half-written drafts still preview. The live preview renders through the real `AnswerTypeRegistry` (`../engine/*.js`, so it can't drift from the quiz) with a "Check answer" button that grades/reveals; ordering previews reversed (stable) and is only randomly shuffled when sent. "Send to a quiz…" needs `problems` empty, lists `quizzes`, lets you pick an existing category or type a new one (adds a `categoryMeta` entry), then appends the question (id `q<n+1>`) via `updateDoc` — this bypasses the builder's edit password, which is fine for the owner — and records `sentTo` on the draft with an "Open in builder" link. Styles for the answer widgets are copied into `ideas.css` (they live inline in each quiz page, not a shared sheet).

## Removing players from a live quiz (`quizhub/remove-player.js`)

`removePlayer(code, playerId)` deletes that player's `answers` and `buzzes` docs, then the player doc; `makeRemoveButton(code, player, onError)` is a small ✕ (with a confirm) used in `host-quiz.js`'s lobby and corner player lists, `host-slides.js`'s lobby list, and the host player's score list on their phone. `join.js` watches its own player doc: once it has seen the doc and then it disappears, it stores `sessionStorage.quizhub_removed` and reloads `join.html`, which shows "You were removed from the quiz by the host." (rejoining the same name just makes a new player).

## Join page robustness (`quizhub/join/join.js`)

Reported 2026-11-15: joining from a phone sometimes needed a refresh and re-entering. Likely causes handled: the code box is hidden when arriving through a QR link, so a stale/wrong code could not be fixed without reloading (it now reappears on any failure); Firestore reads on a patchy connection could hang (`readWithRetry()`: 10s timeout then one automatic retry, reads only so a join is never doubled). Joining under a name already in the quiz now simply **replaces** the current user of that name (no `confirm()` any more): it reuses the same player doc, so score, answers and the host player role carry over, and writes a new `deviceToken`; the previous device sees its token no longer matches (own player doc snapshot in `join.js`), stores `sessionStorage.quizhub_replaced` and returns to `join.html` with "You joined from another device, so this one was signed out." Not verified: whether the original joining trouble had some other cause.

## Quiz question points default

New questions are worth **1 point** by default everywhere: the normal builder's question modal (`#q-points-input`), the slides setup page (`blankItem()` / `#qpoints-input`), and the spreadsheet import (blank/invalid points → 1, and the downloadable template's example rows use 1). Existing quizzes keep whatever points they were saved with.

