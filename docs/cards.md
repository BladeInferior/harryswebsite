# Cards page (cards.js)

Detail doc split out of CLAUDE.md. Update this file (not CLAUDE.md) when you change what it describes. References to other areas name the file, e.g. `docs/mobile.md`.

## Cards "Recent Set" filter (`collection-hub/cards/recent-set.js`)

`RECENT_SETS[0]` (`{ name, pokemon: [...] }`) drives the Cards page's "Recent Set (name)" filter button; cards match when their normalized name (lowercase, alphanumerics only) is in `pokemon`. Update it by hand when a new set is released. `RECENT_SETS` currently holds just "30th Celebration" (a brief Delta Reign swap on 2026-11-11 was removed again). The description below is of that entry: "30th Celebration": the main set's Pokémon plus the Pokémon in its 30-card Classic Collection reprints (trainers like Misty/N left out; regional forms use this site's names, e.g. "Alolan Meowth", "Nidoran-f"). Matching is by exact card name, so forms like Mega/ex/VMAX aren't listed separately.

## Cards: Add Card position picker (`cards/cards.js`)

The Add modal's old "Insert at position" number box is now a "Choose position…" button (`#item-position-btn`) opening `#position-picker`: a sideways-scrolling strip (mouse wheel scrolls it horizontally) of every item in the deck as image + name cards (`resolveItemImage()`, no numbers) with a thin green "➕" gap between each pair (and at the start/end); clicking a gap sets the hidden `#item-position` (1-based, `""` = end) and `#item-position-label` shows "Current position: Between <A> and <B>" (or "Start of list" / "End of list"). An "End of list" checkbox (`#item-end-of-list`, ticked by default) puts the new item last and greys the button; choosing a gap unticks it. The picker only highlights a gap once one has actually been chosen (nothing is highlighted when the box was just unticked; it opens scrolled to the end). Save logic is unchanged (`items.splice`). Hidden when editing; Esc closes the picker, and the modal-wide Enter-to-save is ignored while it's open. Styles at the end of `style.css`.

**Edit Order** (`#reorder-btn`, every deck except Pokémon): opens `#reorder-picker`, the same strip. Click a card to pick it up (green outline), then click a ⬇ gap to move it there; repeat, then Done/Esc. "↩ Undo" steps back one move at a time (`reorderHistory`); "Cancel (discard moves)" restores the order from when the overlay opened (`reorderStart`). Both are greyed until a move has been made. Each move edits the `items` array, marks it dirty and re-renders, so it exports like any other change.

## Cards: Mass Mark Owned (`cards/cards.js`, all decks)

"✅ Mass Mark Owned" (`#mass-owned-btn`, next to Stats) turns on `massMode` (`body.mass-mode`): clicking a not-owned card toggles it into `massSelected` (a Set of item objects; green outline + ✔ via `.mass-selected`) instead of opening its modal; owned cards ignore clicks. The button becomes "✔ Done (N selected)" — pressing it sets `owned = true` on every selected item, marks dirty (exports like any edit) and re-renders. "Cancel" (`#mass-owned-cancel`) or Esc discards; switching decks also exits. Both buttons are in the viewer-mode hide list.

## Cards: no To Do list

The Pokémon deck's To Do list (To Do / Add To Do / Add Matches / Find / Make All Owned / Clear All buttons, their modals, and the `todo` handling in `cards.js`) was removed on 2026-11-04 — Pokémon cards don't need one. Old `todo: true` flags in `cards-pokemon-backup.json` are now ignored (and dropped on the next edit of that card). `window.voiceSearchNames` is still set to the full Pokémon list on the Pokémon deck so dictation snaps to real names. The "Add Card" and "Edit Order" buttons are hidden on the Pokémon deck (`updateModeUI()`); they also ship with `class="hidden"` in `cards.html` (Pokémon is always the deck loaded first), otherwise they flashed visible until the data finished loading. The Pokédex page's own to-do list is untouched (it shares the `#todo-*` CSS).

## Cards "Special" flag (all decks)

`isSpecial(item)` is just `item.special`, ticked with a "Special (has its own scan)" checkbox in the Add/Edit card modal (`#item-special`, shown for decks with `hasSpecial`; Pokémon cards are edited by clicking one and pressing Edit, since Add Card is hidden on that deck). Only **owned + special** cards ever request a scan file — everything else shows the Pokédex sprite (`resolveItemImage()`) — and `cards.js` looks for `.png` only (`getItemImagePath()`), so nothing probes the folder. "Missing Photos" (`usesRealPhoto()`/`detectMissingImages()`) likewise only checks owned special cards. History: between 2026-11-04 and 2026-11-11 the Pokémon deck derived special from which scan files existed, probing one request per card (~1080, almost all 404s) on every Cards page load; that tripped GitHub Pages' "Rate limit exceeded" and was replaced by the flag (so `customImageNames`/`refreshCustomImageNames()`/the `cardsPokemonCustomImages` localStorage key no longer exist). The Make All Owned confirm button is green (`.item-action-btn.positive`), unlike the red removal ones.

2026-11-11: `cards-pokemon-backup.json` (the static fallback; live data is the `cards-pokemon` Firestore dataset) had `special: true` set on every card that has a scan in `cards/pokemon/` plus Kyogre and Seel (23 cards changed, 252 specials total). The live database has to be updated separately (Edit → tick Special → Export, or the console snippet that sets `special` on `items` then `markDirty`/`updateExportGlow`/`renderItems` and Export). Kyogre and Seel have no scan file yet.

