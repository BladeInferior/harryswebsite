// jsonFile stays a bare filename (used for the GitHub export commit and the
// download attribute — see the export handler below); jsonPath is the local
// fetch path, since cards-*.json still live in collection-hub/ while this
// page and its imageFolder both live one level down in collection-hub/cards/.
const DECKS = [
    { key: "pokemon", label: "Pokémon", jsonFile: "cards-pokemon-backup.json", jsonPath: "../cards-pokemon-backup.json", imageFolder: "pokemon", spriteFolder: "../sprites/pokemon_sprites", hasSpecial: true, hasDex: true, pageBlockRows: 4 },
    { key: "trainers", label: "Trainers", jsonFile: "cards-trainers-backup.json", jsonPath: "../cards-trainers-backup.json", imageFolder: "trainers", hasSpecial: true, hasDex: false },
    { key: "pokeballs", label: "Poké Balls", jsonFile: "cards-pokeballs-backup.json", jsonPath: "../cards-pokeballs-backup.json", imageFolder: "pokeballs", hasSpecial: true, hasDex: false },
    { key: "stadiums", label: "Stadiums", jsonFile: "cards-stadiums-backup.json", jsonPath: "../cards-stadiums-backup.json", imageFolder: "stadiums", hasSpecial: false, hasDex: false },
    { key: "rampardos", label: "Rampardos", jsonFile: "cards-rampardos-backup.json", jsonPath: "../cards-rampardos-backup.json", imageFolder: "rampardos", hasSpecial: false, hasDex: false }
];

let activeDeck = DECKS[0];
let items = [];

// Lights up Export whenever there's something not yet exported for the
// currently active deck — cleared the moment markSaved() runs (GitHub
// commit or manual download, see the export-items handler below). Mirrors
// pokedexes.js's updateExportGlow(); cards.js tracks a single ("default")
// tracker shared across deck switches rather than one per deck.
function updateExportGlow() {
    const btn = document.getElementById("export-items");
    if (!btn) return;
    const dirty = typeof isTrackerDirty === "function" ? isTrackerDirty() : false;
    btn.classList.toggle("has-unsaved-changes", dirty);
}

let pageMode = false;
let currentPage = 1;

let filterOwned = null;    // null | true | false
let filterSpecial = null;  // null | true | false
let filterGeneration = null;
let filterRecentSet = false;
let filterMissingImage = false; // true = only show items whose card scan failed to load

// Items (by reference, scoped to the currently active deck) whose real card
// scan is missing — repopulated on every deck switch by detectMissingImages().
let missingImageItems = new Set();

// "Special" is a flag ticked in the Edit modal (item.special) for every deck. Only
// owned + special cards ever request a scan file; everything else uses the
// Pokédex sprite, so no per-card probing happens (see resolveItemImage()).
function isSpecial(item) {
    return !!item.special;
}

let pokemonMasterList = null;
let pokemonMasterByName = null;

function normalizeCardName(name) {
    return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const boxContainer = document.getElementById("box-container");
const deckTabs = document.getElementById("deck-tabs");

const pageBtn = document.getElementById("page-mode");
const listBtn = document.getElementById("list-mode");
const pagination = document.getElementById("pagination-controls");
const pageDisplay = document.getElementById("page-display");
const searchWrapper = document.getElementById("search-wrapper");

const modalTitle = document.getElementById("modal-title");
const itemModalTitle = document.getElementById("item-modal-title");
const modalOverlay = document.getElementById("modal-overlay");
const modalImage = document.getElementById("modal-image");
const navLeft = document.getElementById("modal-nav-left");
const navRight = document.getElementById("modal-nav-right");

const imageZoomOverlay = document.getElementById("image-zoom-overlay");
const zoomImage = document.getElementById("zoom-image");

modalImage.addEventListener("click", () => {
    zoomImage.src = modalImage.src;
    imageZoomOverlay.classList.remove("hidden");
});

imageZoomOverlay.addEventListener("click", (e) => {
    if (e.target === imageZoomOverlay || e.target === zoomImage) {
        imageZoomOverlay.classList.add("hidden");
    }
});

// Site-wide admin identity (see ../admin-auth-core.js) — dynamic import
// since this file is a plain <script>, not a module. Replaces the old
// "paste a secret into localStorage via devtools" (exportAuthKey) approach
// with just being signed in as the owner's Google account (bottom-right
// widget from admin-auth.js), which works the same on any device.
const adminAuthReady = import('../../admin-auth-core.js');

function getItemImagePath(name) {
    const base = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return { base, tryFormats: [".png"] };
}

// See collections.js's markImageNotDownloaded()/clearImageNotDownloaded() —
// same idea, duplicated here since cards.js keeps its own independent image
// pipeline (per-deck imageFolder, sprite fallback, etc).
function markImageNotDownloaded(imgElement) {

    imgElement.removeAttribute("src");
    imgElement.classList.add("hidden");

    let label = imgElement.nextElementSibling;
    if (!label || !label.classList.contains("image-not-downloaded")) {
        label = document.createElement("div");
        label.classList.add("image-not-downloaded");
        label.textContent = "Image not downloaded";
        imgElement.insertAdjacentElement("afterend", label);
    }

    const computed = getComputedStyle(imgElement);
    label.style.width = computed.width;
    label.style.height = computed.height;
    label.classList.remove("hidden");
}

function clearImageNotDownloaded(imgElement) {

    imgElement.classList.remove("hidden");

    const label = imgElement.nextElementSibling;
    if (label && label.classList.contains("image-not-downloaded")) {
        label.remove();
    }
}

function setItemImage(imgElement, name) {
    const { base, tryFormats } = getItemImagePath(name);
    let i = 0;

    clearImageNotDownloaded(imgElement);

    imgElement.onerror = () => {
        i++;
        if (i < tryFormats.length) {
            imgElement.src = `${activeDeck.imageFolder}/${base}${tryFormats[i]}`;
        } else if (!navigator.onLine) {
            markImageNotDownloaded(imgElement);
        } else {
            imgElement.src = "";
        }
    };

    imgElement.src = `${activeDeck.imageFolder}/${base}${tryFormats[i]}`;
}

// Only owned + special Pokémon use a real card scan — unowned ones, and
// owned-but-not-special ones, show the Pokédex sprite instead. The .not-owned
// CSS class (grayscale) is only added for actually-unowned cards, so an
// owned non-special sprite still renders in full color.
function resolveItemImage(imgElement, item) {
    if (activeDeck.spriteFolder && (!item.owned || !isSpecial(item))) {
        const base = normalizeCardName(item.name);
        clearImageNotDownloaded(imgElement);
        imgElement.onerror = null;
        imgElement.src = `${activeDeck.spriteFolder}/${base}.png`;
        return;
    }
    setItemImage(imgElement, item.name);
}

// Only cards that actually attempt a real scanned photo are worth checking —
// mirrors resolveItemImage()'s branching, so unowned/non-special Pokémon
// (which intentionally fall back to a bundled Pokédex sprite, not a photo
// you'd scan in) never get flagged as "missing".
function usesRealPhoto(deck, item) {
    // Only owned + special cards use a scan, so only those are ever checked.
    return !(deck.spriteFolder && (!item.owned || !item.special));
}

function imageExistsForDeck(deck, name) {
    return new Promise(resolve => {
        const { base, tryFormats } = getItemImagePath(name);
        let i = 0;
        const testImg = new Image();

        testImg.onload = () => resolve(true);
        testImg.onerror = () => {
            i++;
            if (i < tryFormats.length) {
                testImg.src = `${deck.imageFolder}/${base}${tryFormats[i]}`;
            } else {
                resolve(false);
            }
        };

        testImg.src = `${deck.imageFolder}/${base}${tryFormats[i]}`;
    });
}

async function detectMissingImages(deck, deckItems) {

    // Can't tell "genuinely missing" apart from "just not cached yet" while
    // offline — see the matching guard in collections.js.
    if (!navigator.onLine) return new Set();

    const flagged = await Promise.all(deckItems.map(async item => {
        if (item.empty || !usesRealPhoto(deck, item)) return null;
        const has = await imageExistsForDeck(deck, item.name);
        return has ? null : item;
    }));

    return new Set(flagged.filter(Boolean));
}

// Remembered per deck so the Missing Photos button is drawn with the other
// controls straight away instead of after the (slow) image scan; the scan then
// confirms or removes it.
function missingPhotosHintKey(deck) {
    return "missingPhotosHint:cards:" + deck.key;
}

function removeMissingPhotosButton() {
    const btn = document.getElementById("missing-photos-filter");
    if (!btn) return;
    if (btn.classList.contains("active")) {
        filterMissingImage = false;
        filterItems(searchInput.value);
    }
    const next = btn.nextElementSibling;
    if (next && next.classList.contains("sort-filter-divider")) next.remove();
    btn.remove();
}

// Added once detectMissingImages() resolves (after createCollectionFilters()
// has already rebuilt the sidebar for this deck) and only when this deck
// actually has something missing.
function addMissingPhotosButton() {
    const container = document.getElementById("game-filter-container");
    if (!container || document.getElementById("missing-photos-filter")) return;

    const missingPhotosBtn = document.createElement("button");
    missingPhotosBtn.id = "missing-photos-filter";
    missingPhotosBtn.textContent = "Missing Photos";

    missingPhotosBtn.addEventListener("click", () => {
        filterMissingImage = missingPhotosBtn.classList.toggle("active");
        filterItems(searchInput.value);
    });

    const divider = document.createElement("div");
    divider.classList.add("sort-filter-divider");

    const firstChild = container.firstChild;
    container.insertBefore(missingPhotosBtn, firstChild);
    container.insertBefore(divider, firstChild);
}

// =========================
// DECK SWITCHING
// =========================
async function loadDeck(key) {
    const deck = DECKS.find(d => d.key === key);
    if (!deck) return;

    activeDeck = deck;
    if (typeof exitMassMode === "function") exitMassMode();
    currentPage = 1;
    filterOwned = null;
    filterSpecial = null;
    filterGeneration = null;
    filterRecentSet = false;
    filterMissingImage = false;
    missingImageItems = new Set();
    if (searchInput) searchInput.value = "";

    // Every control is built BEFORE the data arrives (they only depend on
    // which deck this is), so nothing pops in one after another while the
    // cards themselves are still loading.
    pageMode = false;
    renderDeckTabs();
    updateModeUI();
    createCollectionFilters();
    try {
        if (localStorage.getItem(missingPhotosHintKey(deck)) === "1") addMissingPhotosButton();
    } catch (e) {}

    // Both fetches are independent files — run them in parallel rather than
    // waiting for the (bigger) master list only after the deck's own items
    // have already finished loading.
    const needsMasterList = deck.key === "pokemon" && !pokemonMasterList;

    const [deckItems, masterList] = await Promise.all([
        DataStore.load(deck.jsonFile, deck.jsonPath),
        needsMasterList ? fetch("../fullPokemonList.json").then(res => res.json()) : Promise.resolve(null)
    ]);

    items = deckItems;

    // Each deck switch freshly (re)loads its items straight from
    // deck.jsonFile, so that's the right moment to (re)establish the "nothing
    // to save yet" baseline for whichever deck is now active.
    if (typeof initUnsavedChangesSnapshot === "function") {
        initUnsavedChangesSnapshot(JSON.stringify(items));
    }
    updateExportGlow();

    if (needsMasterList) {
        pokemonMasterList = masterList;
        // Joined by normalized name, not dex — dex numbers collide between base
        // and regional forms (e.g. Slowpoke / Galarian Slowpoke both use 0079).
        pokemonMasterByName = new Map(pokemonMasterList.map(p => [normalizeCardName(p.name), p]));
    }

    // Tells voice-search.js to snap every spoken word to a real Pokémon name,
    // same as the Pokédex page — only meaningful for the Pokémon deck, so it
    // is cleared again for every other one.
    window.voiceSearchNames = deck.key === "pokemon" && pokemonMasterList
        ? pokemonMasterList.map(p => p.name)
        : undefined;

    if (activeDeck !== deck) return;   // switched decks again while loading
    updateModeUI();
    renderItems();

    // Runs in the background — createCollectionFilters() above already
    // finished building this deck's sidebar synchronously, so there's
    // nothing sitting in an unrelocated/wrong-sized state while this scan
    // is in flight. Bail if the user has already switched decks again by
    // the time it resolves, so a slow scan for a previous deck can't add
    // its button to whatever deck is now showing.
    detectMissingImages(deck, items).then(missing => {
        if (activeDeck !== deck) return;
        missingImageItems = missing;
        try { localStorage.setItem(missingPhotosHintKey(deck), missingImageItems.size > 0 ? "1" : "0"); } catch (e) {}
        if (missingImageItems.size > 0) addMissingPhotosButton();
        else removeMissingPhotosButton();
    });
}

function renderDeckTabs() {
    if (!deckTabs) return;
    deckTabs.innerHTML = "";

    DECKS.forEach(deck => {
        const btn = document.createElement("button");
        btn.textContent = deck.label;
        btn.classList.add("deck-tab-btn");
        if (deck.key === activeDeck.key) btn.classList.add("deck-tab-active");
        btn.addEventListener("click", () => {
            if (deck.key !== activeDeck.key) loadDeck(deck.key);
        });
        deckTabs.appendChild(btn);
    });
}

// =========================
// FILTERS
// =========================
function createCollectionFilters() {
    const existing = document.getElementById("game-filter-container");
    if (existing) existing.remove();

    const container = document.createElement("div");
    container.id = "game-filter-container";

    const ownedRow = document.createElement("div");
    ownedRow.classList.add("generation-filter-row", "generation-filter-row--half");

    const ownedBtn = document.createElement("button");
    ownedBtn.textContent = "Owned";
    ownedBtn.classList.add("generation-filter-btn", "include-btn");
    ownedBtn.addEventListener("click", () => {
        filterOwned = filterOwned === true ? null : true;
        refreshFilterButtons();
        filterItems(searchInput.value);
    });
    ownedRow.appendChild(ownedBtn);

    const notOwnedBtn = document.createElement("button");
    notOwnedBtn.textContent = "Not Owned";
    notOwnedBtn.classList.add("generation-filter-btn", "exclude-btn");
    notOwnedBtn.addEventListener("click", () => {
        filterOwned = filterOwned === false ? null : false;
        refreshFilterButtons();
        filterItems(searchInput.value);
    });
    ownedRow.appendChild(notOwnedBtn);

    container.appendChild(ownedRow);

    if (activeDeck.hasSpecial) {
        const specialRow = document.createElement("div");
        specialRow.classList.add("generation-filter-row", "generation-filter-row--half");

        const specialBtn = document.createElement("button");
        specialBtn.textContent = "Special";
        specialBtn.classList.add("generation-filter-btn", "include-btn");
        specialBtn.addEventListener("click", () => {
            filterSpecial = filterSpecial === true ? null : true;
            refreshFilterButtons();
            filterItems(searchInput.value);
        });
        specialRow.appendChild(specialBtn);

        const notSpecialBtn = document.createElement("button");
        notSpecialBtn.textContent = "Not Special";
        notSpecialBtn.classList.add("generation-filter-btn", "exclude-btn");
        notSpecialBtn.addEventListener("click", () => {
            filterSpecial = filterSpecial === false ? null : false;
            refreshFilterButtons();
            filterItems(searchInput.value);
        });
        specialRow.appendChild(notSpecialBtn);

        container.appendChild(specialRow);
    }

    if (activeDeck.key === "pokemon") {
        for (let g = 1; g <= 9; g += 2) {
            const genRow = document.createElement("div");
            genRow.classList.add("generation-filter-row", "generation-filter-row--half");

            [g, g + 1].forEach(genNum => {
                if (genNum > 9) return;

                const btn = document.createElement("button");
                btn.textContent = "Gen " + genNum;
                btn.classList.add("generation-filter-btn");
                btn.dataset.gen = String(genNum);
                btn.addEventListener("click", () => {
                    filterGeneration = filterGeneration === genNum ? null : genNum;
                    refreshFilterButtons();
                    filterItems(searchInput.value);
                });
                genRow.appendChild(btn);
            });

            container.appendChild(genRow);
        }
    }

    if (activeDeck.key === "pokemon" && typeof RECENT_SETS !== "undefined" && RECENT_SETS.length) {
        const recentSet = RECENT_SETS[0];

        const recentSetBtn = document.createElement("button");
        recentSetBtn.textContent = `Recent Set (${recentSet.name})`;
        recentSetBtn.classList.add("game-filter-btn", "recent-set-filter-btn");
        recentSetBtn.addEventListener("click", () => {
            filterRecentSet = !filterRecentSet;
            refreshFilterButtons();
            filterItems(searchInput.value);
        });
        container.appendChild(recentSetBtn);
    }

    const resetBtn = document.createElement("button");
    resetBtn.textContent = "Reset Filters";
    resetBtn.classList.add("game-filter-btn");
    resetBtn.addEventListener("click", () => {
        filterOwned = null;
        filterSpecial = null;
        filterGeneration = null;
        filterRecentSet = false;
        filterMissingImage = false;

        const missingPhotosBtn = document.getElementById("missing-photos-filter");
        if (missingPhotosBtn) missingPhotosBtn.classList.remove("active");

        refreshFilterButtons();
        filterItems(searchInput.value);
    });
    container.appendChild(resetBtn);

    const box = document.getElementById("box-container");
    if (box && box.parentNode) {
        box.parentNode.insertBefore(container, box.nextSibling);
    } else {
        document.body.appendChild(container);
    }

    refreshFilterButtons();
    updateFilterDisabledState();

    if (typeof syncMobileFilterPopout === "function") syncMobileFilterPopout();
}

function refreshFilterButtons() {
    const container = document.getElementById("game-filter-container");
    if (!container) return;

    container.querySelectorAll(".generation-filter-btn").forEach(btn => {
        btn.classList.remove("game-filter-active", "active");

        if (btn.textContent === "Owned" && filterOwned === true) btn.classList.add("game-filter-active");
        if (btn.textContent === "Not Owned" && filterOwned === false) btn.classList.add("game-filter-active");
        if (btn.textContent === "Special" && filterSpecial === true) btn.classList.add("game-filter-active");
        if (btn.textContent === "Not Special" && filterSpecial === false) btn.classList.add("game-filter-active");

        // Generation buttons use the plain "active" (gold) highlight, matching
        // pokedexes.js's updateGenerationButtonHighlight() convention — not
        // the green/red "game-filter-active" used by the include/exclude pairs.
        if (btn.dataset.gen && Number(btn.dataset.gen) === filterGeneration) btn.classList.add("active");
    });

    const recentSetBtn = container.querySelector(".recent-set-filter-btn");
    if (recentSetBtn) recentSetBtn.classList.toggle("game-filter-active", filterRecentSet);
}

// Page mode shows a fixed binder layout — filtering which cards appear would
// break the page numbering, so filters are reset and locked while it's active.
function updateFilterDisabledState() {
    const container = document.getElementById("game-filter-container");
    if (container) container.classList.toggle("filters-disabled", pageMode);
}

// =========================
// RENDER CARDS
// =========================
function renderItems() {
    boxContainer.innerHTML = "";

    const data = pageMode ? getPageModeOrder(items) : items;

    data.forEach(item => {
        if (item.empty) {
            const spacer = document.createElement("div");
            spacer.classList.add("pokemon-card", "empty-card");
            boxContainer.appendChild(spacer);
            return;
        }

        const card = document.createElement("div");
        card.classList.add("pokemon-card");
        if (!item.owned) card.classList.add("not-owned");
        card.dataset.itemIndex = items.indexOf(item);

        const img = document.createElement("img");
        img.loading = "lazy";
        resolveItemImage(img, item);
        card.appendChild(img);

        if (activeDeck.hasSpecial && isSpecial(item)) {
            const badge = document.createElement("div");
            badge.classList.add("special-badge");
            badge.textContent = "★";
            card.appendChild(badge);
        }

        const label = document.createElement("div");
        label.classList.add("pokemon-name");
        label.textContent = item.name;
        card.appendChild(label);

        if (massSelected.has(item)) card.classList.add("mass-selected");

        card.addEventListener("click", () => {
            if (massMode) {
                if (item.owned) return; // already owned, nothing to do
                if (massSelected.has(item)) massSelected.delete(item);
                else massSelected.add(item);
                card.classList.toggle("mass-selected", massSelected.has(item));
                updateMassUI();
                return;
            }
            openModal(items.indexOf(item));
        });

        boxContainer.appendChild(card);
    });

    applyPagination();
    filterItems(searchInput.value);
}

// =========================
// MASS MARK OWNED
// =========================
// Click a group of not-owned cards (each highlights), press Done, and they're
// all marked owned in one go. Cancel (or Esc) discards the selection.
let massMode = false;
const massSelected = new Set();
const massBtn = document.getElementById("mass-owned-btn");
const massCancelBtn = document.getElementById("mass-owned-cancel");

function updateMassUI() {
    document.body.classList.toggle("mass-mode", massMode);
    massCancelBtn.classList.toggle("hidden", !massMode);
    massBtn.textContent = massMode
        ? `✔ Done (${massSelected.size} selected)`
        : "✅ Mass Mark Owned";
}

function exitMassMode() {
    massMode = false;
    massSelected.clear();
    updateMassUI();
    document.querySelectorAll(".pokemon-card.mass-selected")
        .forEach(c => c.classList.remove("mass-selected"));
}

massBtn.addEventListener("click", () => {
    if (!massMode) {
        massMode = true;
        modalOverlay.classList.add("hidden");
        updateMassUI();
        return;
    }
    if (massSelected.size > 0) {
        massSelected.forEach(item => { item.owned = true; });
        if (typeof markDirty === "function") markDirty(JSON.stringify(items));
        updateExportGlow();
    }
    exitMassMode();
    renderItems();
});
massCancelBtn.addEventListener("click", exitMassMode);
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && massMode) exitMassMode();
});

function openModal(index) {
    const item = items[index];

    resolveItemImage(modalImage, item);
    modalTitle.textContent = item.name;

    document.getElementById("modal-owned").textContent = item.owned ? "Yes" : "No";

    const specialRow = document.getElementById("modal-special-row");
    if (activeDeck.hasSpecial) {
        specialRow.hidden = false;
        document.getElementById("modal-special").textContent = isSpecial(item) ? "Yes" : "No";
    } else {
        specialRow.hidden = true;
    }

    const dexRow = document.getElementById("modal-dex-row");
    if (activeDeck.hasDex) {
        dexRow.hidden = false;
        document.getElementById("modal-dex").textContent = "#" + item.dex;
    } else {
        dexRow.hidden = true;
    }

    modalOverlay.classList.remove("hidden");
    modalOverlay.dataset.index = index;
}

modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) {
        modalOverlay.classList.add("hidden");
    }
});

// =========================
// MODE BUTTONS
// =========================
pageBtn.addEventListener("click", () => {
    pageMode = true;
    currentPage = 1;
    searchInput.value = "";
    filterOwned = null;
    filterSpecial = null;
    filterGeneration = null;
    filterRecentSet = false;
    filterMissingImage = false;

    const missingPhotosBtn = document.getElementById("missing-photos-filter");
    if (missingPhotosBtn) missingPhotosBtn.classList.remove("active");

    refreshFilterButtons();
    updateFilterDisabledState();
    filterItems("");
    renderItems();
    applyPagination();
    updateModeUI();
});

listBtn.addEventListener("click", () => {
    pageMode = false;
    currentPage = 1;
    searchInput.value = "";
    updateFilterDisabledState();
    filterItems("");
    renderItems();
    updateModeUI();
});

// =========================
// PAGINATION
// =========================
document.getElementById("next-page").addEventListener("click", () => {
    const rows = activeDeck.pageBlockRows || 3;
    const firstPageSize = rows * 4;
    const laterPageSize = firstPageSize * 2;

    const remaining = Math.max(0, items.length - firstPageSize);
    const maxPage = items.length <= firstPageSize ? 1 : 1 + Math.ceil(remaining / laterPageSize);

    if (currentPage < maxPage) {
        currentPage++;
        renderItems();
        updateModeUI();
    }
});

document.getElementById("prev-page").addEventListener("click", () => {
    if (currentPage > 1) {
        currentPage--;
        renderItems();
        updateModeUI();
    }
});

function applyPagination() {
    if (!pageMode) {
        document.querySelectorAll(".pokemon-card").forEach(card => {
            card.style.display = "block";
        });
        return;
    }
    pageDisplay.textContent = currentPage;
}

function updateModeUI() {
    pageBtn.classList.toggle("active-mode", pageMode === true);
    listBtn.classList.toggle("active-mode", pageMode === false);
    pagination.classList.toggle("hidden", pageMode === false);
    searchWrapper.classList.toggle("hidden", pageMode);
    const isPokemon = activeDeck.key === "pokemon";
    document.getElementById("add-item").classList.toggle("hidden", isPokemon);
    document.getElementById("reorder-btn").classList.toggle("hidden", isPokemon);
    document.body.classList.toggle("page-mode", pageMode);
    document.body.classList.toggle("list-mode", !pageMode);
    document.body.classList.toggle("first-page", pageMode && currentPage === 1);
}

// =========================
// ADD / EDIT ITEM
// =========================
const addModal = document.getElementById("add-item-modal");
const titleInput = document.getElementById("item-title");
const ownedInput = document.getElementById("item-owned");
const specialInput = document.getElementById("item-special");
const specialLabel = document.getElementById("item-special-label");
const positionInput = document.getElementById("item-position");
const positionFieldRow = document.getElementById("item-position-row");
const errorBox = document.getElementById("item-error");

document.getElementById("add-item").addEventListener("click", () => {
    addModal.classList.remove("hidden");
    itemModalTitle.textContent = "Add " + activeDeck.label.replace(/s$/, "");
    delete addModal.dataset.editIndex;

    titleInput.value = "";
    ownedInput.checked = false;
    specialInput.checked = false;
    specialLabel.hidden = !activeDeck.hasSpecial;
    positionInput.value = "";
    endOfListInput.checked = true;
    updatePositionLabel();

    positionFieldRow.hidden = false;
});

// Position picker: scrollable list of the deck's items with an "insert here"
// gap between each pair. positionInput holds the chosen 1-based position
// ("" = end of list).
const positionPicker = document.getElementById("position-picker");
const positionPickerList = document.getElementById("position-picker-list");
const positionLabel = document.getElementById("item-position-label");
const endOfListInput = document.getElementById("item-end-of-list");
const positionBtn = document.getElementById("item-position-btn");

endOfListInput.addEventListener("change", () => {
    if (endOfListInput.checked) positionInput.value = "";
    updatePositionLabel();
});

function updatePositionLabel() {
    const raw = positionInput.value;
    positionBtn.disabled = endOfListInput.checked;
    let text;
    if (endOfListInput.checked || !raw) {
        text = "End of list";
    } else {
        const pos = parseInt(raw, 10);
        const before = items[pos - 2], after = items[pos - 1];
        text = before && after ? "Between " + before.name + " and " + after.name
            : before ? "End of list" : "Start of list";
    }
    positionLabel.textContent = "Current position: " + text;
}

function choosePosition(pos) {
    positionInput.value = String(pos);
    endOfListInput.checked = pos > items.length;
    if (endOfListInput.checked) positionInput.value = "";
    updatePositionLabel();
    positionPicker.classList.add("hidden");
}

function openPositionPicker() {
    positionPickerList.innerHTML = "";
    const addGap = (pos) => {
        const gap = document.createElement("div");
        gap.className = "position-gap";
        gap.textContent = "➕";
        gap.title = "Insert here";
        gap.addEventListener("click", () => choosePosition(pos));
        positionPickerList.appendChild(gap);
        return gap;
    };
    const current = positionInput.value ? parseInt(positionInput.value, 10) : null; // null = nothing chosen yet, so no gap is highlighted
    let currentGap = null;
    const first = addGap(1);
    if (current === 1) { first.classList.add("selected"); currentGap = first; }
    items.forEach((it, i) => {
        const card = document.createElement("div");
        card.className = "position-item";
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        resolveItemImage(img, it);
        const label = document.createElement("div");
        label.textContent = it.name;
        card.append(img, label);
        positionPickerList.appendChild(card);
        const gap = addGap(i + 2);
        if (current === i + 2) { gap.classList.add("selected"); currentGap = gap; }
    });
    positionPicker.classList.remove("hidden");
    if (currentGap) currentGap.scrollIntoView({ inline: "center", block: "nearest" });
    else positionPickerList.scrollLeft = positionPickerList.scrollWidth;
}

positionPickerList.addEventListener("wheel", (e) => {
    if (e.deltaY) { e.preventDefault(); positionPickerList.scrollLeft += e.deltaY; }
}, { passive: false });

document.getElementById("item-position-btn").addEventListener("click", openPositionPicker);
document.getElementById("position-picker-cancel").addEventListener("click", () => positionPicker.classList.add("hidden"));
positionPicker.addEventListener("click", (e) => { if (e.target === positionPicker) positionPicker.classList.add("hidden"); });

// Edit Order: same sideways strip. Click a card to pick it up, then click a
// gap to drop it there; repeat for as many moves as needed, then Done.
const reorderOverlay = document.getElementById("reorder-picker");
const reorderList = document.getElementById("reorder-picker-list");
const reorderHint = document.getElementById("reorder-hint");
let reorderHeld = null;
let reorderStart = [];   // order when Edit Order was opened (Cancel restores it)
let reorderHistory = []; // order before each move (Undo pops it)

function restoreOrder(order) {
    items.splice(0, items.length, ...order);
    if (typeof markDirty === "function") markDirty(JSON.stringify(items));
    updateExportGlow();
    renderItems();
}

function renderReorder(keepScroll) {
    const scroll = reorderList.scrollLeft;
    reorderList.innerHTML = "";
    reorderHint.textContent = reorderHeld === null
        ? "Click a card to pick it up"
        : "Now click between two cards to move " + items[reorderHeld].name;
    const addGap = (pos) => {
        // Gaps touching the held card would be no-ops.
        if (reorderHeld !== null && (pos - 1 === reorderHeld || pos - 1 === reorderHeld + 1)) return;
        const gap = document.createElement("div");
        gap.className = "position-gap" + (reorderHeld !== null ? " drop-ready" : "");
        gap.textContent = "⬇";
        gap.title = "Move here";
        gap.addEventListener("click", () => {
            if (reorderHeld === null) return;
            reorderHistory.push(items.slice());
            const [moved] = items.splice(reorderHeld, 1);
            let target = pos - 1;
            if (target > reorderHeld) target--;
            items.splice(target, 0, moved);
            reorderHeld = null;
            if (typeof markDirty === "function") markDirty(JSON.stringify(items));
            updateExportGlow();
            renderItems();
            renderReorder(true);
        });
        reorderList.appendChild(gap);
    };
    addGap(1);
    let heldEl = null;
    items.forEach((it, i) => {
        const card = document.createElement("div");
        card.className = "position-item reorder-card" + (reorderHeld === i ? " held" : "");
        const img = document.createElement("img");
        img.alt = "";
        img.loading = "lazy";
        resolveItemImage(img, it);
        const label = document.createElement("div");
        label.textContent = it.name;
        card.append(img, label);
        card.addEventListener("click", () => {
            reorderHeld = reorderHeld === i ? null : i;
            renderReorder(true);
        });
        if (reorderHeld === i) heldEl = card;
        reorderList.appendChild(card);
        addGap(i + 2);
    });
    document.getElementById("reorder-undo").disabled = reorderHistory.length === 0;
    document.getElementById("reorder-cancel").disabled = reorderHistory.length === 0;
    if (keepScroll) reorderList.scrollLeft = scroll;
    else if (heldEl) heldEl.scrollIntoView({ inline: "center", block: "nearest" });
}

function closeReorder() {
    reorderOverlay.classList.add("hidden");
    reorderHeld = null;
}

document.getElementById("reorder-btn").addEventListener("click", () => {
    reorderHeld = null;
    reorderStart = items.slice();
    reorderHistory = [];
    renderReorder(false);
    reorderOverlay.classList.remove("hidden");
});
document.getElementById("reorder-done").addEventListener("click", closeReorder);
document.getElementById("reorder-undo").addEventListener("click", () => {
    if (!reorderHistory.length) return;
    reorderHeld = null;
    restoreOrder(reorderHistory.pop());
    renderReorder(true);
});
document.getElementById("reorder-cancel").addEventListener("click", () => {
    if (reorderHistory.length) restoreOrder(reorderStart);
    closeReorder();
});
reorderOverlay.addEventListener("click", (e) => { if (e.target === reorderOverlay) closeReorder(); });
reorderList.addEventListener("wheel", (e) => {
    if (e.deltaY) { e.preventDefault(); reorderList.scrollLeft += e.deltaY; }
}, { passive: false });
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !reorderOverlay.classList.contains("hidden")) closeReorder();
});

document.getElementById("save-item").addEventListener("click", () => {
    const title = titleInput.value.trim();

    if (!title) {
        errorBox.textContent = "Please enter a name.";
        errorBox.classList.remove("hidden");
        return;
    }

    errorBox.classList.add("hidden");

    const editIndex = addModal.dataset.editIndex;

    const itemData = {
        name: title,
        owned: ownedInput.checked
    };

    // Decks with a Special tickbox save it; other decks carry any flag through.
    if (activeDeck.hasSpecial) {
        itemData.special = specialInput.checked;
    } else if (editIndex !== undefined && editIndex !== "" && items[editIndex].special !== undefined) {
        itemData.special = items[editIndex].special;
    }

    if (activeDeck.hasDex) {
        itemData.dex = (editIndex !== undefined && editIndex !== "") ? items[editIndex].dex : "";
    }

    if (editIndex !== undefined && editIndex !== "") {
        items[editIndex] = itemData;
    } else {
        const posRaw = positionInput.value.trim();
        const pos = posRaw ? Math.max(0, Math.min(items.length, parseInt(posRaw, 10) - 1)) : items.length;
        items.splice(pos, 0, itemData);
    }

    delete addModal.dataset.editIndex;

    if (typeof markDirty === "function") markDirty(JSON.stringify(items));
    updateExportGlow();

    renderItems();
    addModal.classList.add("hidden");
});

document.addEventListener("keydown", (e) => {
    if (addModal.classList.contains("hidden")) return;
    if (!positionPicker.classList.contains("hidden")) {
        if (e.key === "Escape") positionPicker.classList.add("hidden");
        return;
    }
    if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("save-item").click();
    }
});

document.getElementById("cancel-item").addEventListener("click", () => {
    addModal.classList.add("hidden");
    errorBox.classList.add("hidden");
});

document.getElementById("delete-item").addEventListener("click", () => {
    const index = modalOverlay.dataset.index;
    if (index === undefined) return;

    items.splice(index, 1);
    if (typeof markDirty === "function") markDirty(JSON.stringify(items));
    updateExportGlow();
    renderItems();
    modalOverlay.classList.add("hidden");
});

document.getElementById("edit-item").addEventListener("click", () => {
    const index = modalOverlay.dataset.index;
    const item = items[index];

    titleInput.value = item.name;
    ownedInput.checked = !!item.owned;
    specialInput.checked = !!item.special;
    specialLabel.hidden = !activeDeck.hasSpecial;

    positionFieldRow.hidden = true;

    addModal.dataset.editIndex = index;
    itemModalTitle.textContent = "Edit " + activeDeck.label.replace(/s$/, "");

    addModal.classList.remove("hidden");
    modalOverlay.classList.add("hidden");
});

// #import-export-controls sits fixed directly under #search-wrapper and is
// meant to span exactly as wide as it — but #search-wrapper has no fixed
// width of its own (it shrinks to fit the search input/clear icon), so
// there's no CSS value to just copy. Measuring and copying it here keeps
// the two in sync even if the search row's content ever changes. It starts
// hidden (.width-sync-pending, in style.css) precisely so this can run
// whenever it runs — even late, at the bottom of the page load — without
// ever being visible in its pre-sync (full viewport width) state. Mirrors
// pokedexes.js/collections.js's own copies of this function (cards has its
// own dedicated script instead of the shared collections.js).
function syncImportExportWidth() {
    const searchWrapper = document.getElementById("search-wrapper");
    const importExport = document.getElementById("import-export-controls");
    if (!searchWrapper || !importExport) return;

    importExport.style.width = `${searchWrapper.offsetWidth}px`;
    importExport.classList.remove("width-sync-pending");
}

syncImportExportWidth();

let syncImportExportWidthResizeTimer = null;
window.addEventListener("resize", () => {
    clearTimeout(syncImportExportWidthResizeTimer);
    syncImportExportWidthResizeTimer = setTimeout(syncImportExportWidth, 150);
});

document.getElementById("import-button").addEventListener("click", () => {
    document.getElementById("import-items").click();
});

document.getElementById("import-items").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (event) => {
        try {
            const importedItems = JSON.parse(event.target.result);

            if (!Array.isArray(importedItems)) {
                alert("Invalid backup format");
                return;
            }

            items = importedItems;
            if (typeof markDirty === "function") markDirty(JSON.stringify(items));
            updateExportGlow();
            renderItems();

            alert(`Imported ${items.length} items`);
        } catch (err) {
            console.error(err);
            alert("Failed to import backup");
        }
    };

    reader.readAsText(file);
});

document.getElementById("export-items").addEventListener("click", async () => {
    const data = JSON.stringify(items, null, 2);
    const snapshotData = JSON.stringify(items);
    const { getAdminIdToken } = await adminAuthReady;
    const idToken = await getAdminIdToken();

    // exportJsonFile() lives in ../export-to-github.js, shared with every
    // other collection-hub export button.
    await exportJsonFile(activeDeck.jsonFile, data, undefined, snapshotData, idToken);
});

// =========================
// PAGE MODE LAYOUT
// =========================
function getPageModeOrder(items) {
    // Most decks use a 4x3 block (12 per page / 24 for a two-page spread),
    // matching the sleeves binder layout. Pokémon uses a 4x4 block instead
    // (16 / 32) — set per-deck via pageBlockRows.
    const rows = activeDeck.pageBlockRows || 3;
    const blockSize = rows * 4;
    const firstPageSize = blockSize;
    const laterPageSize = blockSize * 2;

    let start, end;

    if (currentPage === 1) {
        start = 0;
        end = firstPageSize;
    } else {
        start = firstPageSize + ((currentPage - 2) * laterPageSize);
        end = start + laterPageSize;
    }

    const pageItems = items.slice(start, end);

    while (pageItems.length < laterPageSize) {
        pageItems.push({ empty: true });
    }

    const output = [];

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 4; c++) {
            output.push(pageItems[r * 4 + c]);
        }
        for (let c = 0; c < 4; c++) {
            output.push(pageItems[blockSize + (r * 4 + c)]);
        }
    }

    return output;
}

// =========================
// SEARCH / FILTER
// =========================
const searchInput = document.getElementById("search");
const clearBtn = document.getElementById("clear-search");

searchInput.addEventListener("input", (e) => {
    filterItems(e.target.value);
});

clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    filterItems("");
});

function filterItems(query) {
    // A comma separates independent search terms (a card matching any one
    // of them shows), same as the Pokédex search.
    const terms = (query || "").toLowerCase().split(",").map(t => t.trim()).filter(Boolean);
    if (terms.length === 0) terms.push("");

    const recentSetNames = (filterRecentSet && typeof RECENT_SETS !== "undefined" && RECENT_SETS.length)
        ? new Set(RECENT_SETS[0].pokemon.map(normalizeCardName))
        : null;

    document.querySelectorAll(".pokemon-card").forEach((card, index) => {
        const dataIndex = (card.dataset && card.dataset.itemIndex) ? Number(card.dataset.itemIndex) : index;
        const item = items[dataIndex];

        if (!item) {
            card.style.display = "none";
            return;
        }

        const name = item.name.toLowerCase();

        // Dex number search — plain digits, no "#" required (a leading one
        // is stripped if typed anyway), matched against the zero-padded
        // dex string so "25" finds "0025".
        let match = terms.some(q => {
            if (name.includes(q)) return true;
            if (activeDeck.hasDex && item.dex && q !== "") {
                const dexQuery = q.replace(/^#/, "");
                if (dexQuery !== "" && String(item.dex).includes(dexQuery)) return true;
            }
            return false;
        });

        if (filterOwned === true && !item.owned) match = false;
        if (filterOwned === false && item.owned) match = false;
        if (filterSpecial === true && !isSpecial(item)) match = false;
        if (filterSpecial === false && isSpecial(item)) match = false;

        if (activeDeck.key === "pokemon" && filterGeneration !== null) {
            const master = pokemonMasterByName ? pokemonMasterByName.get(normalizeCardName(item.name)) : null;
            if (!master || Number(master.generation) !== filterGeneration) match = false;
        }

        if (recentSetNames && !recentSetNames.has(normalizeCardName(item.name))) match = false;

        if (filterMissingImage && !missingImageItems.has(item)) match = false;

        card.style.display = match ? "block" : "none";
    });

    updateItemCount();
}

// =========================
// ITEM COUNT LABEL
// Mirrors the Pokédex page's "displayed" indicator — shown only while a
// search/filter is actually narrowing the grid, on both desktop (fixed
// top-right) and mobile (CSS repositions it into a bottom pill).
// =========================
const itemCountLabel = document.createElement("div");
itemCountLabel.id = "item-count-label";
itemCountLabel.style.display = "none";
document.body.appendChild(itemCountLabel);

function updateItemCount() {

    const hasActiveFilters = (
        filterOwned !== null ||
        filterSpecial !== null ||
        filterGeneration !== null ||
        filterRecentSet ||
        filterMissingImage ||
        searchInput.value.trim() !== ""
    );

    if (!hasActiveFilters) {
        itemCountLabel.style.display = "none";
        return;
    }

    let count = 0;
    document.querySelectorAll(".pokemon-card").forEach(card => {
        if (!card.classList.contains("empty-card") && card.style.display !== "none") count++;
    });

    itemCountLabel.textContent = `${activeDeck.label} displayed: ${count}`;
    itemCountLabel.style.display = "block";
}

// =========================
// MODAL NAVIGATION
// =========================
// Cycle through whichever cards are actually visible right now (filters,
// search, and page mode all just toggle a card's display), not the full
// unfiltered item list — so next/prev matches what's on screen.
function getVisibleItemIndexes() {
    return Array.from(document.querySelectorAll(".pokemon-card"))
        .filter(card => !card.classList.contains("empty-card") && card.style.display !== "none")
        .map(card => Number(card.dataset.itemIndex));
}

function openAdjacent(offset) {
    const current = Number(modalOverlay.dataset.index);
    if (isNaN(current)) return;

    const visible = getVisibleItemIndexes();
    if (visible.length === 0) return;

    let pos = visible.indexOf(current);
    if (pos === -1) pos = 0;

    let nextPos = pos + offset;
    if (nextPos < 0) nextPos = visible.length - 1;
    if (nextPos >= visible.length) nextPos = 0;

    openModal(visible[nextPos]);
}

navLeft.addEventListener("click", (e) => {
    e.stopPropagation();
    openAdjacent(-1);
});

navRight.addEventListener("click", (e) => {
    e.stopPropagation();
    openAdjacent(1);
});

document.addEventListener("keydown", (e) => {
    if (modalOverlay.classList.contains("hidden")) return;
    if (e.key === "ArrowLeft") openAdjacent(-1);
    if (e.key === "ArrowRight") openAdjacent(1);
    if (e.key === "Escape") modalOverlay.classList.add("hidden");
});

const modalCloseBtn = document.getElementById("modal-close");
if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", () => {
        modalOverlay.classList.add("hidden");
    });
}

// =========================
// MOBILE FILTER POP-OUT
// The filter sidebar (#game-filter-container) is fully rebuilt on every
// deck switch (see createCollectionFilters above), so syncMobileFilterPopout()
// is re-run there too, relocating whichever fresh container now exists.
// =========================
const syncMobileFilterPopout = createMobilePopout({
    toggleId: "mobile-filter-toggle",
    icon: "⚙",
    top: 116,
    heading: "Filters",
    elementIds: ["game-filter-container"]
});

// =========================
// STATS MODAL
// Fetches every deck's JSON fresh (not just the currently active deck) so
// the modal always covers all 5 decks regardless of which one is open.
// =========================
const statsBtn = document.getElementById("stats-btn");
const statsModal = document.getElementById("stats-modal");
const statsModalBody = document.getElementById("stats-modal-body");
const statsModalClose = document.getElementById("stats-modal-close");

async function renderStats() {

    const deckStats = await Promise.all(DECKS.map(async deck => {

        const deckItems = (await DataStore.load(deck.jsonFile, deck.jsonPath))
            .filter(item => !item.empty);

        const total = deckItems.length;
        const owned = deckItems.filter(item => item.owned).length;
        const specialOwned = deckItems.filter(item => item.owned && item.special).length;

        return { ...deck, total, owned, specialOwned };
    }));

    statsModalBody.innerHTML = deckStats.map(deck => `
        <div class="stats-section">
            <h3>${deck.label}</h3>
            <div class="stats-row"><span>Owned</span><span class="stats-value">${deck.owned} / ${deck.total}</span></div>
            ${deck.hasSpecial ? `<div class="stats-row"><span>Special Owned</span><span class="stats-value">${deck.specialOwned} / ${deck.total}</span></div>` : ""}
        </div>
    `).join("");
}

if (statsBtn) {
    statsBtn.addEventListener("click", () => {
        statsModalBody.innerHTML = "<p>Loading…</p>";
        statsModal.classList.remove("hidden");
        renderStats();
    });
}

if (statsModalClose) {
    statsModalClose.addEventListener("click", () => {
        statsModal.classList.add("hidden");
    });
}

if (statsModal) {
    statsModal.addEventListener("click", (e) => {
        if (e.target === statsModal) statsModal.classList.add("hidden");
    });
}

// =========================
// INIT
// =========================
loadDeck(DECKS[0].key);
