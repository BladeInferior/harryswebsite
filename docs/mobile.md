# Mobile layout: pop-outs, compact bar, input zoom

Detail doc split out of CLAUDE.md. Update this file (not CLAUDE.md) when you change what it describes. References to other areas name the file, e.g. `docs/mobile.md`.

## Mobile pop-out pattern (`collection-hub/mobile-popout.js`)

`createMobilePopout()` doesn't build a separate mobile UI — it *relocates* the real, already-wired desktop controls (e.g. the whole `#game-filter-container`) into a floating panel below a toggle button on narrow screens, moving them back to their original DOM position above the mobile breakpoint. Returns a `sync()` function that must be re-called if the tracked container gets rebuilt (e.g. `createFilterButtons()` re-running). Only one panel can be open at a time across the page. The Pokédex has four: ⚙ Filters (`right: 16`), 📊 Dex Progress (`right: 72`), 🗂 Custom Lists (`right: 128`), 🔎 Search Options (`right: 184`, `#search-evolutions-row` — Include evos/regionals, Exact match). Any element handed to `createMobilePopout()` this way needs its *own* desktop-positioning code (if it has any, e.g. `syncSearchControlsLayout()`) to skip it on mobile too — see "Pokédex fixed side stack" in `docs/pokedex.md` for why.

## Mobile compact bar, collapse arrow, back to top

On phones the search bar is compact (`#search` 105px wide, small wrapper padding; its font stays 16px, see below) and the pop-out toggles are 34px circles at `top: 116`, 40px apart (Pokédex `right`: 12/52/92/132). `mobile-popout.js` adds `#mobile-bar-arrow` (▶ sits just left of the search bar, its `right` measured from the bar's edge; once hidden it becomes a small ◀ tab peeping out of the right screen edge) on first `createMobilePopout()`; it toggles `html.mobile-bar-hidden`, which hides `#search-wrapper`, the toggles and panels, and is remembered in localStorage `mobileBarHidden`. Pop-out panels never scroll sideways (`overflow-x: hidden`, `touch-action: pan-y`, border-box children: `#dex-key` used to overrun the panel by its padding). Generation filter rows in the pop-out must keep a 3px gap: their buttons are sized `(100% - 9px) / 4` for that gap, and the old 5px override made them wrap 3-up out of position.

`scroll-to-top.js`'s button sits at `top: 70px; left: 12px` on phones, but on desktop (≥769px) it sits directly to the right of the sticky "← Back" button (`.back-button`, `top: 90px`), vertically centred on it, so the two never overlap (CSS fallback `top: 86px; left: 100px`; `placeBesideBack()` re-measures the Back button on every scroll/resize). `scroll-to-top.js` (loaded on every page) shows its button on phones everywhere, and on desktop only under `/collection-hub/` when the body isn't `.page-mode`. A body class `MutationObserver` re-evaluates it when the mode changes.

## Mobile input zoom

iOS Safari zooms the page when a focused field's font is under 16px (e.g. tapping a search bar). `navbar.css` — loaded by every page — forces `font-size: 16px !important` on all text inputs, textareas and selects on touch devices (`@media (hover: none) and (pointer: coarse)`), which stops the zoom without disabling pinch-zoom. Fields that look cramped on phones are probably this rule; resize their container, don't lower the font.

