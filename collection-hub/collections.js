let items = [];

let pageMode = false;
let currentPage = 1;
const boxContainer = document.getElementById("box-container");

const pageBtn = document.getElementById("page-mode");
const listBtn = document.getElementById("list-mode");
const pagination = document.getElementById("pagination-controls");
const pageDisplay = document.getElementById("page-display");
const searchWrapper = document.getElementById("search-wrapper");
const untaggedBtn = document.getElementById("untagged-filter");

const modalTitle = document.getElementById("modal-title");
const itemModalTitle = document.getElementById("item-modal-title");
const modalOverlay = document.getElementById("modal-overlay");
const modalImage = document.getElementById("modal-image");
const navLeft = document.getElementById("modal-nav-left");
const navRight = document.getElementById("modal-nav-right");
const imagesInput = document.getElementById("item-images");
const imagePrevBtn = document.getElementById("image-prev");
const imageNextBtn = document.getElementById("image-next");
const toggleGlowBtn = document.getElementById("toggle-glow-image");
let useUnboxedImage = false;

// Label for the grid's front-image toggle (#toggle-front-image): pop figures
// flip boxed/unboxed, steelbooks flip front/front + back.
function frontToggleLabel(on) {
    if (COLLECTION.name === "steelbooks") return on ? "Front + Back" : "Front";
    return on ? "Unboxed" : "Boxed";
}

// Which of an item's images the toggle's "on" state shows. Pop figures keep
// that in slot 2 (index 1); steelbooks don't always have every angle, so the
// front + back shot is found by its "both" name instead of a fixed slot.
function altImageIndex(item) {
    const images = item.images || [];
    if (COLLECTION.name === "steelbooks") {
        const i = images.findIndex(n => /both$/i.test(n));
        return i === -1 ? 0 : i;
    }
    return images.length > 1 ? 1 : 0;
}
let useGlowImage = false;

const dlcInput = document.getElementById("dlc-name");
const dlcError = document.getElementById("dlc-error");
const deleteDlcModal = document.getElementById("delete-dlc-modal");
const deleteDlcList = document.getElementById("delete-dlc-list");

// Populated by openModal()'s "Name this DLC" button, read by the
// save-rename-dlc handler set up down in the completions-page block — has
// to live up here at top level (not inside that block) so both can reach it.
const renameDlcModal = document.getElementById("rename-dlc-modal");
const renameDlcImage = document.getElementById("rename-dlc-image");
const renameDlcInput = document.getElementById("rename-dlc-input");
let renameDlcContext = null; // { entry, item, index }

// DLC carousel (completions only) — one DLC shown at a time instead of a
// thumbnail grid, so the modal stays a fixed height regardless of how many
// DLCs an item has. currentDlcIndex only resets to 0 when openModal() is
// called for a *different* item (dlcCarouselItemIndex tracks which one it's
// currently showing) — Add/Delete/Rename/Reorder DLC all re-call
// openModal(index) with the same index afterward, and without that guard
// every one of those would otherwise bounce the view back to DLC #1.
const dlcCarousel = document.getElementById("modal-dlc-carousel");
const dlcPrevBtn = document.getElementById("dlc-prev-btn");
const dlcNextBtn = document.getElementById("dlc-next-btn");
const dlcNameEl = document.getElementById("modal-dlc-name");
const dlcImageEl = document.getElementById("modal-dlc-image");
const dlcNameBtn = document.getElementById("modal-dlc-name-btn");
const dlcEmptyEl = document.getElementById("modal-dlc-empty");
let currentDlcIndex = 0;
let dlcCarouselItemIndex = null;

// image-zoom-overlay is shared by the main item image, the add/edit preview,
// and (completions only) a zoomed DLC image — these nav arrows only make
// sense for the last of those, so they're shown/hidden per zoom rather than
// living on the carousel's own always-visible ◀/▶.
const zoomDlcPrevBtn = document.getElementById("zoom-dlc-prev-btn");
const zoomDlcNextBtn = document.getElementById("zoom-dlc-next-btn");
let zoomedFromDlc = false;

function hideDlcZoomNav() {
    zoomedFromDlc = false;
    if (zoomDlcPrevBtn) zoomDlcPrevBtn.classList.add("hidden");
    if (zoomDlcNextBtn) zoomDlcNextBtn.classList.add("hidden");
}

let selectedDlcIndex = null;
let currentDeleteItem = null;

let currentImages = [];

// collection-specific filter state
let selectedNationality = null; // for sleeves: 'english','japanese','chinese' (mutually exclusive)
// sleeves: Trainers / Items toggles and the set of picked generations (any of them matches)
let filterSleeveTrainers = false;
let filterSleeveItems = false;
const selectedSleeveGens = new Set();
// Loaded for the sleeves page by loadSleeveFilterData() below.
let sleeveTrainerNames = new Set();   // lowercased names from cards-trainers-backup.json
let sleeveGenByName = new Map();      // lowercased pokemon name -> generation (fullPokemonList.json)
// Sleeves left out of Trainers even though a tag would qualify (lowercased names).
const SLEEVE_TRAINER_EXCLUDE = new Set(["deck sleeves pro team rocket"]);
let filterHasDlc = null; // for completions: true = only show items with at least one DLC attached
let filterDlcAvailable = false; // for completions: true = only show items tagged "dlc available"
let filterUnnamedDlc = false; // for completions: true = only show items with an auto-linked, not-yet-named DLC
let selectedVariant = null; // for popfigures: variant name, lowercase (mutually exclusive)
let selectedFranchise = null; // for popfigures: franchise name (mutually exclusive)
let filterSigned = false; // for popfigures: true = only show items tagged "signed"
let filterMissingImage = false; // true = only show items whose image failed to load

// for steelbooks: "owned" | "wishlist" — which of the two views is showing.
// Both behave identically (same search/filters/paging/add/edit/delete);
// this just decides which slice of `items` renderItems() draws from.
let activeSteelbookTab = "owned";

// Steelbooks and plushes both have the Owned / Wishlist tabs.
const HAS_WISHLIST_TABS = COLLECTION.name === "steelbooks" || COLLECTION.name === "plushes";

// plushes: the one picked Plush Type filter (original casing), null = all.
let selectedPlushType = null;

// Returns the slice of `items` the current view should actually render.
// A no-op passthrough on every collection except steelbooks/plushes, where
// wishlist items (item.wishlist === true) and owned items (falsy/absent) are
// split into two full-featured tabs sharing one storage array/backup file
// rather than being tracked as separate collections.
function getVisibleTabItems() {
    if (!HAS_WISHLIST_TABS) return items;

    return items.filter(item =>
        !!item.wishlist === (activeSteelbookTab === "wishlist")
    );
}

// items (by reference) whose primary image failed to load under every
// extension in getItemImagePath()'s tryFormats list — populated by
// detectMissingImages() before the filter sidebar is built, so the
// "Missing Photos" button only ever appears when it would actually do
// something.
let missingImageItems = new Set();

// completions: items with at least one auto-linked DLC (see scanForNewDlcImages)
// that hasn't been given a proper display name yet — backs the "Unnamed DLC"
// filter button, which only appears while this set is non-empty.
let unnamedDlcItems = new Set();

// for popfigures: primary sort key, tie-broken by the remaining keys in
// POPFIGURE_SORT_PRIORITY order (franchise, then number, then alphabetical)
let popfigureSortKey = "franchise";
const POPFIGURE_SORT_PRIORITY = ["franchise", "number", "alphabetical"];

// for popfigures: the "signed" tag is the source of truth for the filter —
// the photo itself is optional (a tagged item just falls back to its normal
// box/unboxed image until the signed photo is actually added). When present,
// it's stored in the next images[] slot after the box/unboxed/glow shots —
// index 2 normally, or index 3 for the Glow variant since its glow shot
// already occupies index 2.
function isPopfigureGlow(item) {
    return (item[COLLECTION.fields.date] || "")
        .split(",")
        .map(v => v.trim().toLowerCase())
        .includes("glow");
}

function isSignedPop(item) {
    const tags = item[COLLECTION.fields.tags] || [];
    return Array.isArray(tags)
        ? tags.some(t => t.toLowerCase().trim() === "signed")
        : String(tags).toLowerCase().includes("signed");
}

function getSignedImageIndex(item) {
    return isPopfigureGlow(item) ? 3 : 2;
}

function hasSignedImage(item) {
    return !!(item.images && item.images[getSignedImageIndex(item)]);
}

// Untagged / Boxed / Signed / Missing Photos share one button row at the
// top of the sidebar. They're presented as a single group, so activating
// any one of them clears whichever of the others was active rather than
// stacking — only one is ever highlighted at a time. (toggleBtn and
// signedFilterBtn are declared further down the file, but this is only
// ever called from click handlers, by which point the whole script has
// already run and both consts are initialized.)
function deactivateOtherTopButtons(exceptBtn) {

    if (untaggedBtn && untaggedBtn !== exceptBtn && untaggedBtn.classList.contains("active")) {
        untaggedBtn.classList.remove("active");
        searchInput.value = "";
    }

    if (toggleBtn && toggleBtn !== exceptBtn && useUnboxedImage) {
        useUnboxedImage = false;
        toggleBtn.classList.remove("active");
        toggleBtn.textContent = frontToggleLabel(false);
    }

    if (signedFilterBtn && signedFilterBtn !== exceptBtn && filterSigned) {
        filterSigned = false;
        signedFilterBtn.classList.remove("active");
    }

    const missingPhotosBtn = document.getElementById("missing-photos-filter");
    if (missingPhotosBtn && missingPhotosBtn !== exceptBtn && filterMissingImage) {
        filterMissingImage = false;
        missingPhotosBtn.classList.remove("active");
    }

    const unnamedDlcBtn = document.getElementById("unnamed-dlc-filter");
    if (unnamedDlcBtn && unnamedDlcBtn !== exceptBtn && filterUnnamedDlc) {
        filterUnnamedDlc = false;
        unnamedDlcBtn.classList.remove("active");
    }
}

const imageZoomOverlay = document.getElementById("image-zoom-overlay");
const zoomImage = document.getElementById("zoom-image");


Promise.all([
    // jsonPath is the local fetch location (each page now lives one folder
    // below collection-hub/, while the *-backup.json files stay there) —
    // COLLECTION.jsonFile itself stays a bare filename, since that's also
    // used as the GitHub export commit name and download attribute further
    // down, both of which need the plain filename rather than a relative path.
    DataStore.load(COLLECTION.jsonFile, COLLECTION.jsonPath || COLLECTION.jsonFile)
])
.then(([itemList]) => {

    const local = localStorage.getItem(COLLECTION.storageKey);
    const titleKey = COLLECTION.fields.title;

    if (local) {
        try {
            const localItems = JSON.parse(local);

            // reconcileList() (unsaved-changes.js) does a proper three-way
            // merge against the last confirmed remote baseline: a field only
            // stays local if THIS device actually changed it since then,
            // new/removed items are reconciled the same way, and any field
            // present in the source but not locally (e.g. "franchise" added
            // after this browser's copy was cached) comes through
            // automatically since it starts from the source's copy. Falls
            // back to the old local-wins-wholesale + manual backfill for one
            // load if there's no baseline yet.
            const reconciled = typeof reconcileList === "function"
                ? reconcileList(localItems, itemList, COLLECTION.storageKey, titleKey)
                : null;

            if (reconciled) {
                items = reconciled;
            } else {
                items = localItems;

                const sourceByTitle = new Map(itemList.map(i => [i[titleKey], i]));
                const localTitles = new Set(items.map(i => i[titleKey]));

                items.forEach(item => {
                    const source = sourceByTitle.get(item[titleKey]);
                    if (!source) return;

                    Object.keys(source).forEach(key => {
                        if (item[key] === undefined || item[key] === "") {
                            item[key] = source[key];
                        }
                    });
                });

                // Items exported from another device/session exist in the
                // source JSON but were never added to this browser's local
                // copy — pull those in too, without touching any
                // locally-added item that hasn't been exported yet (those
                // simply won't be in itemList).
                itemList.forEach(source => {
                    if (!localTitles.has(source[titleKey])) items.push(source);
                });

                // With no baseline there's no way to tell a deliberate local
                // reorder from a stale one, so take the remote's order (local
                // -only items go last). Keeping the local order here made it
                // look like an unsynced reorder on every later load and
                // overrode newer orders exported from another device.
                const remotePos = new Map(itemList.map((s, i) => [s[titleKey], i]));
                items.sort((a, b) =>
                    (remotePos.has(a[titleKey]) ? remotePos.get(a[titleKey]) : Infinity) -
                    (remotePos.has(b[titleKey]) ? remotePos.get(b[titleKey]) : Infinity));
            }
        } catch {
            items = itemList;
        }
    } else {
        items = itemList;
    }

    if (typeof setRemoteBaseline === "function") setRemoteBaseline(COLLECTION.storageKey, itemList);

    // The baseline now says "remote has these items", so localStorage must
    // agree with the merged list too. Otherwise an item pulled in from the
    // backup (never edited here, so never written to localStorage) is in the
    // baseline but not in local on the next load, which reconcileList() reads
    // as "deleted on this device" and hides it. Doesn't mark anything dirty.
    try { localStorage.setItem(COLLECTION.storageKey, JSON.stringify(items)); } catch (e) {}

    if (typeof initUnsavedChangesSnapshot === "function") {
        initUnsavedChangesSnapshot(JSON.stringify(items), COLLECTION.storageKey);
    }
    updateExportGlow();

    renderItems();

    pageMode = false;
    currentPage = 1;

    updateModeUI();

    // The controls were already built before the data arrived (see
    // buildControlsEarly() at the end of this file); this only corrects
    // anything the real data changes.
    refreshControlsForData();

    // Runs in the background rather than being awaited above — the
    // untagged-filter/popfigure-controls relocation above needs to happen
    // immediately (otherwise they sit visible in their default in-flow
    // position, full page width, until this resolves). Once the scan is
    // done, add the Missing Photos button into the already-built sidebar.
    detectMissingImages().then(() => {
        if (missingImageItems.size > 0) addMissingPhotosButton();
        else removeMissingPhotosButton();
        try { localStorage.setItem(MISSING_PHOTOS_HINT_KEY, missingImageItems.size > 0 ? "1" : "0"); } catch (e) {}
    });

    document.querySelectorAll(".pokemon-card").forEach(card => {
        card.style.display = "block";
    });
});

modalImage.addEventListener("click", () => {
    hideDlcZoomNav();
    zoomImage.src = modalImage.src;
    imageZoomOverlay.classList.remove("hidden");
});

// Site-wide admin identity (see ../admin-auth-core.js) — dynamic import
// since this file is a plain <script>, not a module, so a top-level `import`
// statement isn't available here. Replaces the old "paste a secret into
// localStorage via devtools" (exportAuthKey) approach: admin status now
// just follows whether you're signed in as the owner's Google account
// (via the bottom-right widget from admin-auth.js), which works the same
// on any device without copying a key around.
const adminAuthReady = import('../admin-auth-core.js');

function stripAccents(text) {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function getItemImagePath(name) {

    // Sleeves: é -> e (Pokémon -> pokemon) before everything else is
    // stripped, matching sleeveImageName() below. Other collections keep
    // the old drop-the-character behaviour their existing files rely on.
    if (COLLECTION.name === "sleeves") name = stripAccents(name);

    const base = name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    let tryFormats = [".jpg", ".png", ".webp"];

    if (COLLECTION.name === "popfigures" || COLLECTION.name === "cards") {
        tryFormats = [".png"];
    }

    return { base, tryFormats };
}

// A completions item's `dlcs` entries are either a plain string (the
// original, manually-added format — the string doubles as both the display
// name and the image lookup key) or an object (added by
// scanForNewDlcImages(): {name, image, verified}), where `image` is the
// actual normalized filename so a later display-name rename can't break the
// image lookup, and `verified` is false until the user gives it a real name.
function dlcDisplayName(entry) {
    return typeof entry === "string" ? entry : entry.name;
}

function dlcImageKey(entry) {
    return typeof entry === "string" ? entry : (entry.image || entry.name);
}

function isDlcUnnamed(entry) {
    return typeof entry === "object" && entry !== null && entry.verified === false;
}

// Renders whichever single DLC currentDlcIndex points to into the modal's
// carousel — called from openModal() (see its completions-page branch) and
// from the prev/next button handlers below.
function renderDlcCarousel(item, index) {

    if (!dlcCarousel) return;

    const dlcs = item.dlcs || [];

    if (dlcs.length === 0) {
        dlcCarousel.classList.add("hidden");
        dlcEmptyEl.classList.remove("hidden");
        // dlcNameEl and dlcNameBtn are siblings of dlcCarousel, not children
        // of it, so hiding dlcCarousel above doesn't hide them — without
        // this they'd keep showing the previous item's DLC name/button.
        dlcNameEl.textContent = "";
        dlcNameBtn.classList.add("hidden");
        dlcNameBtn.onclick = null;
        return;
    }

    dlcCarousel.classList.remove("hidden");
    dlcEmptyEl.classList.add("hidden");

    if (currentDlcIndex >= dlcs.length) currentDlcIndex = dlcs.length - 1;
    if (currentDlcIndex < 0) currentDlcIndex = 0;

    const entry = dlcs[currentDlcIndex];

    dlcNameEl.textContent = `${dlcDisplayName(entry)} (${currentDlcIndex + 1}/${dlcs.length})`;
    setItemImage(dlcImageEl, dlcImageKey(entry));
    dlcImageEl.classList.toggle("dlc-unnamed-image", isDlcUnnamed(entry));

    dlcPrevBtn.disabled = dlcs.length <= 1;
    dlcNextBtn.disabled = dlcs.length <= 1;

    if (isDlcUnnamed(entry)) {

        dlcNameBtn.classList.remove("hidden");

        dlcNameBtn.onclick = (e) => {

            e.stopPropagation();

            renameDlcContext = { entry, item, index };

            renameDlcImage.src = dlcImageEl.src;
            renameDlcInput.value = dlcDisplayName(entry).replace(/^\d+\.\s*/, "");

            renameDlcModal.classList.remove("hidden");
            renameDlcInput.focus();
            renameDlcInput.select();
        };

    } else {
        dlcNameBtn.classList.add("hidden");
        dlcNameBtn.onclick = null;
    }
}

// Swaps a broken <img> for a text label reading "Image not downloaded" —
// used when every extension has failed AND the browser is offline, since in
// that case the file most likely just hasn't been cached for offline use
// yet (see sw.js's runtime image cache), rather than being genuinely
// missing. Sized to match the img it replaces via getComputedStyle rather
// than per-context CSS, since setItemImage() is shared by card thumbnails,
// DLC thumbs, and the full-size modal/zoom images alike.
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

// Undoes markImageNotDownloaded() so a reused <img> element (e.g. toggling
// Boxed/Unboxed, or re-rendering the grid) doesn't leave a stale label
// behind once the image loads successfully.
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
            imgElement.src = `${COLLECTION.imageFolder}/${base}${tryFormats[i]}`;
        } else if (!navigator.onLine) {
            markImageNotDownloaded(imgElement);
        } else {
            imgElement.src = "";
        }
    };

    imgElement.src = `${COLLECTION.imageFolder}/${base}${tryFormats[i]}`;
}

// Every image name tied to an item, not just the default thumbnail — for
// popfigures/steelbooks that's box + unboxed (+ glow/signed variants where
// present), so an item still flags as "missing" even if only an alternate
// view's file is absent, not just the one shown by default.
function getItemImageNames(item) {
    if ((COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") && item.images?.length) {
        return item.images;
    }
    return [item[COLLECTION.fields.title]];
}

// Off-DOM existence check — tries the same extension fallback chain as
// setItemImage(), but independently of any rendered <img> so it isn't at
// the mercy of lazy-loading only checking cards currently on screen.
function imageExists(name) {
    return new Promise(resolve => {
        const { base, tryFormats } = getItemImagePath(name);
        let i = 0;
        const testImg = new Image();

        testImg.onload = () => resolve(true);
        testImg.onerror = () => {
            i++;
            if (i < tryFormats.length) {
                testImg.src = `${COLLECTION.imageFolder}/${base}${tryFormats[i]}`;
            } else {
                resolve(false);
            }
        };

        testImg.src = `${COLLECTION.imageFolder}/${base}${tryFormats[i]}`;
    });
}

async function detectMissingImages() {

    // Can't tell "genuinely missing" apart from "just not cached yet" while
    // offline (imageExists()'s probes would fail for both), so skip the
    // scan entirely rather than risk flagging half the collection as
    // missing just because it was never viewed on this device.
    if (!navigator.onLine) return;

    const flagged = await Promise.all(items.map(async item => {
        const results = await Promise.all(getItemImageNames(item).map(imageExists));
        return results.some(ok => !ok) ? item : null;
    }));

    missingImageItems = new Set(flagged.filter(Boolean));
}

// Remembered between visits so the Missing Photos button can be drawn with
// the other controls straight away instead of after the (slow) image scan;
// the scan then confirms or removes it.
const MISSING_PHOTOS_HINT_KEY = "missingPhotosHint:" + COLLECTION.storageKey;

function removeMissingPhotosButton() {
    const btn = document.getElementById("missing-photos-filter");
    if (!btn) return;
    if (btn.classList.contains("active")) {
        filterMissingImage = false;
        filterItems(searchInput.value);
    }
    btn.remove();
}

// Added once detectMissingImages() resolves (after createCollectionFilters()
// has already built the sidebar) and only when something is actually
// missing — joins the same top section as untagged-filter/popfigure-controls.
function addMissingPhotosButton() {

    if (document.getElementById("missing-photos-filter")) return;

    const missingPhotosBtn = document.createElement("button");
    missingPhotosBtn.id = "missing-photos-filter";
    missingPhotosBtn.textContent = "Missing Photos";

    missingPhotosBtn.addEventListener("click", () => {

        if (!missingPhotosBtn.classList.contains("active")) deactivateOtherTopButtons(missingPhotosBtn);

        filterMissingImage = missingPhotosBtn.classList.toggle("active");
        filterItems(searchInput.value);
    });

    const popfigureControls = document.getElementById("popfigure-controls");
    if (popfigureControls) {
        popfigureControls.appendChild(missingPhotosBtn);
        return;
    }

    const untaggedFilter = document.getElementById("untagged-filter");
    if (untaggedFilter) {
        untaggedFilter.insertAdjacentElement("afterend", missingPhotosBtn);
        return;
    }

    const container = document.getElementById("game-filter-container");
    if (container) container.insertBefore(missingPhotosBtn, container.firstChild);
}

function removeUnnamedDlcButton() {
    const btn = document.getElementById("unnamed-dlc-filter");
    if (!btn) return;
    if (btn.classList.contains("active")) {
        filterUnnamedDlc = false;
        filterItems(searchInput.value);
    }
    btn.remove();
}

// completions only — recomputes which items have an unnamed DLC. Synchronous
// (unlike detectMissingImages) since it only reads local item state.
function detectUnnamedDlcs() {
    if (COLLECTION.name !== "completions") return;

    unnamedDlcItems = new Set(
        items.filter(item => (item.dlcs || []).some(isDlcUnnamed))
    );
}

// Mirrors addMissingPhotosButton()'s join-the-top-row/only-show-if-nonempty
// pattern, but is also called after a scan or a rename (not just at page
// load) since unnamedDlcItems can change during the session.
function addUnnamedDlcButton() {

    if (document.getElementById("unnamed-dlc-filter")) return;
    if (unnamedDlcItems.size === 0) return;

    const unnamedDlcBtn = document.createElement("button");
    unnamedDlcBtn.id = "unnamed-dlc-filter";
    unnamedDlcBtn.textContent = "Unnamed DLC";

    unnamedDlcBtn.addEventListener("click", () => {

        if (!unnamedDlcBtn.classList.contains("active")) deactivateOtherTopButtons(unnamedDlcBtn);

        filterUnnamedDlc = unnamedDlcBtn.classList.toggle("active");
        filterItems(searchInput.value);
    });

    const missingPhotosBtn = document.getElementById("missing-photos-filter");
    if (missingPhotosBtn) {
        missingPhotosBtn.insertAdjacentElement("afterend", unnamedDlcBtn);
        return;
    }

    const untaggedFilter = document.getElementById("untagged-filter");
    if (untaggedFilter) {
        untaggedFilter.insertAdjacentElement("afterend", unnamedDlcBtn);
        return;
    }

    const container = document.getElementById("game-filter-container");
    if (container) container.insertBefore(unnamedDlcBtn, container.firstChild);
}

function removeUnnamedDlcButton() {
    const btn = document.getElementById("unnamed-dlc-filter");
    if (btn) btn.remove();
    filterUnnamedDlc = false;
}

// Re-syncs the Unnamed DLC filter button (adds/removes it as needed) after
// something changed which items have an unnamed DLC — a scan finding new
// ones, or the user naming one via the modal.
function refreshUnnamedDlcFilter() {

    detectUnnamedDlcs();

    if (unnamedDlcItems.size > 0) {
        addUnnamedDlcButton();
    } else {
        removeUnnamedDlcButton();
    }

    // Always re-filter, not just when the count drops to zero — otherwise a
    // scan or a rename that changes *which* items have an unnamed DLC
    // (without the total count hitting zero) leaves the "Unnamed DLC"
    // filtered grid showing a stale set until some unrelated action forces
    // a re-render.
    filterItems(searchInput.value);
}

// completions only — checks the public GitHub listing of the completions
// image folder for files not yet linked as a base game image or DLC on any
// item, and auto-links any it finds. Files are matched to a game purely by
// their leading number (the same "NN. Title" numbering already used
// site-wide), so a new DLC image just needs to be dropped in the repo folder
// with that game's number prefix — no manual "Add DLC" step required. Since
// a filename can't be reliably turned back into a proper display name
// (capitalization/spacing/apostrophes are lost), newly-linked entries start
// out flagged unnamed/unverified until the user renames them in the modal.
async function scanForNewDlcImages() {

    const res = await fetch("https://api.github.com/repos/BladeInferior/harryswebsite/contents/collection-hub/completions");

    if (!res.ok) throw new Error(`GitHub API error: ${res.status}`);

    const files = await res.json();

    const imageExtRe = /\.(jpe?g|png|webp)$/i;

    const itemsByNumber = new Map();
    items.forEach(item => {
        const match = String(item[COLLECTION.fields.title] || "").match(/^(\d+)\./);
        if (match) itemsByNumber.set(match[1], item);
    });

    let addedCount = 0;

    files.forEach(file => {

        if (file.type !== "file" || !imageExtRe.test(file.name)) return;

        // Stripped the same way getItemImagePath() strips any name it's
        // given — without this, a filename with a stray non-alphanumeric
        // character (e.g. "96newgame+.jpg") would get stored as `image`
        // verbatim, but setItemImage()/getItemImagePath() always re-strip
        // before requesting the actual URL, so the "+" would silently get
        // dropped there and the request would 404 against a name that never
        // matches what's actually on disk.
        const base = file.name
            .replace(imageExtRe, "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

        const numberMatch = base.match(/^(\d+)/);
        if (!numberMatch) return;

        const item = itemsByNumber.get(numberMatch[1]);
        if (!item) return;

        // Skip the item's own base-game image.
        const ownBase = getItemImagePath(item[COLLECTION.fields.title]).base;
        if (base === ownBase) return;

        item.dlcs = item.dlcs || [];

        const alreadyLinked = item.dlcs.some(entry =>
            getItemImagePath(dlcImageKey(entry)).base === base
        );
        if (alreadyLinked) return;

        const remainder = base.slice(numberMatch[1].length);

        item.dlcs.push({
            name: `${numberMatch[1]}. ${remainder}`,
            image: base,
            verified: false
        });

        addedCount++;
    });

    if (addedCount > 0) {
        saveItems();
        renderItems();
        refreshUnnamedDlcFilter();
    }

    return addedCount;
}

// Plushes: the Plush Type filter buttons are built from the types the plushes
// actually have (so a new type shows up as soon as a plush using it is saved,
// and disappears with its last plush). One at a time, like the sleeves'
// language filter. Also keeps the Add/Edit modal's type suggestions in step.
function plushTypes() {
    const seen = new Map();
    items.forEach(item => {
        const t = String(item[COLLECTION.fields.custom] || "").trim();
        if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
    });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

function refreshPlushTypeFilters() {
    if (COLLECTION.name !== "plushes") return;

    const types = plushTypes();

    const list = document.getElementById("plush-type-list");
    if (list) list.innerHTML = types.map(t => `<option value="${t.replace(/"/g, "&quot;")}">`).join("");

    const row = document.getElementById("plush-type-row");
    if (!row) return;

    // A picked type whose last plush was just deleted/renamed no longer exists.
    if (selectedPlushType !== null && !types.some(t => t.toLowerCase() === selectedPlushType.toLowerCase())) {
        selectedPlushType = null;
    }

    const key = types.join("\n") + "|" + (selectedPlushType || "");
    if (row.dataset.key === key) return;
    row.dataset.key = key;

    row.innerHTML = "";
    types.forEach(type => {
        const btn = document.createElement("button");
        btn.textContent = type;
        btn.classList.add("generation-filter-btn");
        btn.style.flex = "0 0 calc((100% - 3px) / 2)";
        const isSelected = selectedPlushType !== null && selectedPlushType.toLowerCase() === type.toLowerCase();
        btn.classList.toggle("game-filter-active", isSelected);

        btn.addEventListener("click", () => {
            const wasActive = btn.classList.contains("game-filter-active");
            row.querySelectorAll(".generation-filter-btn").forEach(b => b.classList.remove("game-filter-active"));
            if (wasActive) {
                selectedPlushType = null;
            } else {
                btn.classList.add("game-filter-active");
                selectedPlushType = type;
            }
            row.dataset.key = types.join("\n") + "|" + (selectedPlushType || "");
            filterItems(searchInput.value);
        });

        row.appendChild(btn);
    });
}

function createCollectionFilters() {

    // avoid creating twice
    if (document.getElementById("game-filter-container")) return;

    const container = document.createElement("div");
    container.id = "game-filter-container";

    // The tag-toggle controls (untagged-filter, or the popfigure-controls
    // group) live as their own section at the very top of the sidebar,
    // ahead of the collection-specific filter rows below. This has to
    // happen synchronously, right here — the missing-photos scan below
    // takes a moment, and delaying this relocation until it resolves would
    // leave these controls sitting in their default in-flow position
    // (full page width) until then.
    const tagControls = document.getElementById("popfigure-controls") || document.getElementById("untagged-filter");
    if (tagControls) {
        tagControls.classList.remove("filter-relocating");
        container.appendChild(tagControls);

        const tagControlsDivider = document.createElement("div");
        tagControlsDivider.classList.add("sort-filter-divider");
        container.appendChild(tagControlsDivider);
    }

    // Only show filters per-collection/page
    if (COLLECTION.name === "sleeves") {

        const generationRow = document.createElement("div");
        generationRow.classList.add("generation-filter-row");

        ["ENG", "JPN", "CHN"].forEach(lang => {
            const btn = document.createElement("button");
            btn.textContent = lang;
            btn.classList.add("generation-filter-btn");
            btn.dataset.lang = lang.toLowerCase();

            // toggle state + visual with mutual exclusivity
            btn.addEventListener("click", () => {
                const key = btn.dataset.lang;

                // Clear all buttons' active class
                generationRow.querySelectorAll(".generation-filter-btn").forEach(b => {
                    b.classList.remove("game-filter-active");
                });

                if (selectedNationality === key) {
                    // Deselect if clicking the same button
                    selectedNationality = null;
                } else {
                    // Select this button
                    btn.classList.add("game-filter-active");
                    selectedNationality = key;
                }

                filterItems(searchInput.value);
            });

            generationRow.appendChild(btn);
        });

        container.appendChild(generationRow);

        // Trainers / Items: independent toggles. Trainers = a tag that exactly
        // equals a name from the Trainers card deck (exact, since e.g. "N" is
        // a trainer and a substring match would hit most tags), or any tag
        // containing "team". Items = the "item" tag.
        [
            { label: "Trainers", set: on => { filterSleeveTrainers = on; } },
            { label: "Items", set: on => { filterSleeveItems = on; } }
        ].forEach(({ label, set }) => {
            const btn = document.createElement("button");
            btn.textContent = label;
            btn.classList.add("game-filter-btn");
            btn.addEventListener("click", () => {
                const on = btn.classList.toggle("game-filter-active");
                set(on);
                filterItems(searchInput.value);
            });
            container.appendChild(btn);
        });

        // One toggle per generation (any ticked generation matches); a sleeve
        // qualifies when one of its tags is a Pokémon of that generation.
        const genGrid = document.createElement("div");
        genGrid.classList.add("generation-filter-row");
        for (let gen = 1; gen <= 9; gen++) {
            const btn = document.createElement("button");
            btn.textContent = `Gen ${gen}`;
            btn.classList.add("generation-filter-btn");
            btn.style.flex = "0 0 calc((100% - 12px) / 3)";
            btn.addEventListener("click", () => {
                const on = btn.classList.toggle("game-filter-active");
                if (on) selectedSleeveGens.add(gen); else selectedSleeveGens.delete(gen);
                filterItems(searchInput.value);
            });
            genGrid.appendChild(btn);
        }
        container.appendChild(genGrid);
    }

    if (COLLECTION.name === "plushes") {
        const typeRow = document.createElement("div");
        typeRow.id = "plush-type-row";
        typeRow.classList.add("generation-filter-row");
        container.appendChild(typeRow);
        refreshPlushTypeFilters();
    }

    if (COLLECTION.name === "completions") {

        const generationRow = document.createElement("div");
        generationRow.classList.add("generation-filter-row");

        const hasDlcBtn = document.createElement("button");
        hasDlcBtn.textContent = "Has DLC";
        hasDlcBtn.classList.add("generation-filter-btn");
        hasDlcBtn.dataset.hasDlc = "1";

        hasDlcBtn.addEventListener("click", () => {
            const active = hasDlcBtn.classList.toggle("game-filter-active");
            filterHasDlc = active ? true : null;
            filterItems(searchInput.value);
        });

        generationRow.appendChild(hasDlcBtn);

        const dlcAvailableBtn = document.createElement("button");
        dlcAvailableBtn.textContent = "DLC Available";
        dlcAvailableBtn.classList.add("generation-filter-btn");
        dlcAvailableBtn.dataset.dlcAvailable = "1";

        dlcAvailableBtn.addEventListener("click", () => {
            filterDlcAvailable = dlcAvailableBtn.classList.toggle("game-filter-active");
            filterItems(searchInput.value);
        });

        generationRow.appendChild(dlcAvailableBtn);

        container.appendChild(generationRow);
    }

    if (COLLECTION.name === "popfigures") {

        const variantSet = new Set();
        const franchiseSet = new Set();

        items.forEach(item => {
            (item[COLLECTION.fields.date] || "")
                .split(",")
                .map(v => v.trim())
                .filter(Boolean)
                .forEach(v => variantSet.add(v));

            const franchise = item[COLLECTION.fields.custom];
            if (franchise) franchiseSet.add(franchise);
        });

        const variantRow = document.createElement("div");
        variantRow.classList.add("generation-filter-row");

        [...variantSet].sort().forEach(variant => {

            const btn = document.createElement("button");
            btn.textContent = variant;
            btn.classList.add("generation-filter-btn");
            btn.dataset.variant = variant.toLowerCase();

            btn.addEventListener("click", () => {
                const key = btn.dataset.variant;

                variantRow.querySelectorAll(".generation-filter-btn").forEach(b => {
                    b.classList.remove("game-filter-active");
                });

                if (selectedVariant === key) {
                    selectedVariant = null;
                } else {
                    btn.classList.add("game-filter-active");
                    selectedVariant = key;
                }

                if (toggleGlowBtn) {
                    const showGlowToggle = selectedVariant === "glow";
                    toggleGlowBtn.classList.toggle("hidden", !showGlowToggle);

                    if (!showGlowToggle && useGlowImage) {
                        useGlowImage = false;
                        toggleGlowBtn.classList.remove("active");
                        toggleGlowBtn.textContent = "Show Glowing";
                        renderItems();
                    }
                }

                filterItems(searchInput.value);
            });

            variantRow.appendChild(btn);
        });

        container.appendChild(variantRow);

        const franchiseSelect = document.createElement("select");
        franchiseSelect.id = "franchise-filter-select";
        franchiseSelect.classList.add("game-filter-select");

        const allOption = document.createElement("option");
        allOption.value = "";
        allOption.textContent = "All Franchises";
        franchiseSelect.appendChild(allOption);

        [...franchiseSet].sort().forEach(franchise => {
            const opt = document.createElement("option");
            opt.value = franchise;
            opt.textContent = franchise;
            franchiseSelect.appendChild(opt);
        });

        franchiseSelect.addEventListener("change", () => {
            selectedFranchise = franchiseSelect.value || null;
            filterItems(searchInput.value);
        });

        container.appendChild(franchiseSelect);

        // Sort options are a separate concern from the filters above
        // (they reorder everything rather than hide/show items), so they
        // get their own visually separated section.
        const sortDivider = document.createElement("div");
        sortDivider.classList.add("sort-filter-divider");
        container.appendChild(sortDivider);

        const sortLabel = document.createElement("div");
        sortLabel.classList.add("sort-filter-label");
        sortLabel.textContent = "Sort By";
        container.appendChild(sortLabel);

        const sortOptions = [
            { key: "franchise", label: "Franchise" },
            { key: "number", label: "Number" },
            { key: "alphabetical", label: "Alphabetical" }
        ];

        sortOptions.forEach(({ key, label }) => {

            const btn = document.createElement("button");
            btn.textContent = label;
            btn.classList.add("game-filter-btn", "sort-filter-btn");
            btn.dataset.sortKey = key;

            if (key === popfigureSortKey) btn.classList.add("game-filter-active");

            btn.addEventListener("click", () => {

                popfigureSortKey = key;

                container.querySelectorAll(".sort-filter-btn").forEach(b => {
                    b.classList.remove("game-filter-active");
                });
                btn.classList.add("game-filter-active");

                renderItems();
            });

            container.appendChild(btn);
        });
    }

    // RESET BUTTON
    const resetBtn = document.createElement("button");
    resetBtn.textContent = "Reset Filters";
    resetBtn.classList.add("game-filter-btn");
    resetBtn.addEventListener("click", () => {
        // clear state
        selectedNationality = null;
        filterSleeveTrainers = false;
        filterSleeveItems = false;
        selectedSleeveGens.clear();
        filterHasDlc = null;
        selectedVariant = null;
        selectedPlushType = null;
        selectedFranchise = null;
        filterSigned = false;
        filterMissingImage = false;
        filterUnnamedDlc = false;
        useUnboxedImage = false;

        untaggedBtn.classList.remove("active");
        searchInput.value = "";

        // clear visuals (sort buttons are a separate concern and keep their highlight)
        container.querySelectorAll(".game-filter-active").forEach(el => {
            if (!el.classList.contains("sort-filter-btn")) {
                el.classList.remove("game-filter-active");
            }
        });

        const franchiseSelect = document.getElementById("franchise-filter-select");
        if (franchiseSelect) franchiseSelect.value = "";

        const signedBtn = document.getElementById("signed-filter");
        if (signedBtn) {
            signedBtn.classList.remove("active");
            signedBtn.textContent = "Signed";
        }

        const missingPhotosBtn = document.getElementById("missing-photos-filter");
        if (missingPhotosBtn) missingPhotosBtn.classList.remove("active");

        const unnamedDlcBtn = document.getElementById("unnamed-dlc-filter");
        if (unnamedDlcBtn) unnamedDlcBtn.classList.remove("active");

        const toggleBtn = document.getElementById("toggle-front-image");
        if (toggleBtn) {
            toggleBtn.classList.remove("active");
            toggleBtn.textContent = frontToggleLabel(false);
        }

        renderItems();
    });

    // attach reset button to container
    container.appendChild(resetBtn);

    const box = document.getElementById("box-container");

    // Size the sidebar before it ever enters the DOM so the first paint
    // already shows the narrow width — setting it only after insertion
    // (via adjustFilterSidebarWidth() below) would let the element briefly
    // render at its default 280px and then visibly transition down.
    if (box && !window.matchMedia("(max-width: 768px)").matches && !pageMode) {
        container.style.width = `${computeFilterSidebarWidth(box)}px`;
    }

    if (box && box.parentNode) {
        box.parentNode.insertBefore(container, box.nextSibling);
    } else {
        document.body.appendChild(container);
    }

    if (typeof syncMobileFilterPopout === "function") syncMobileFilterPopout();
    adjustFilterSidebarWidth();
}

function computeFilterSidebarWidth(box) {
    const maxWidth = 280;
    const minWidth = 130;
    const sidebarRightOffset = 20;
    const gapFromGrid = 16;

    const boxRight = box.getBoundingClientRect().right;
    const available = window.innerWidth - sidebarRightOffset - gapFromGrid - boxRight;

    return Math.max(minWidth, Math.min(maxWidth, available));
}

// Keep the item grid centered on the page; shrink the filter sidebar
// instead of shifting the grid when the two would otherwise overlap.
function adjustFilterSidebarWidth() {

    if (window.matchMedia("(max-width: 768px)").matches) return;

    // Page mode uses a narrower grid than list mode, which would otherwise
    // make the sidebar grow/shrink between modes — always size it for list
    // mode instead, and leave it untouched while in page mode.
    if (pageMode) return;

    const container = document.getElementById("game-filter-container");
    const box = document.getElementById("box-container");

    if (!container || !box) return;

    container.style.width = `${computeFilterSidebarWidth(box)}px`;

    positionItemCountLabel();
}

window.addEventListener("resize", adjustFilterSidebarWidth);

// #item-count-label sits right above this sidebar and needs to stay
// centered on it — but the sidebar's own width shrinks dynamically on
// narrower viewports (see computeFilterSidebarWidth() above), and the
// label needs to stay a single line regardless of how narrow that gets.
// Centering it on the sidebar's actual midpoint via left + translateX(-50%)
// (rather than matching its width, which would just force the text to
// wrap) satisfies both at once. No-ops on mobile, where a `!important`
// media query repositions this into a bottom pill instead.
function positionItemCountLabel() {
    if (!itemCountLabel) return;
    if (window.matchMedia("(max-width: 768px)").matches) return;

    const container = document.getElementById("game-filter-container");
    if (!container) return;

    const rect = container.getBoundingClientRect();
    itemCountLabel.style.right = "auto";
    itemCountLabel.style.left = `${rect.left + rect.width / 2}px`;
    itemCountLabel.style.transform = "translateX(-50%)";
}

function getCurrentPageSize() {

    if (!pageMode) {
        return items.length;
    }

    return currentPage === 1 ? 12 : 24;
}

// =========================
// SAVE
// =========================
function saveItems() {
    if (window.isViewerMode && isViewerMode()) return;
    const serialized = JSON.stringify(items);
    localStorage.setItem(COLLECTION.storageKey, serialized);
    if (typeof markDirty === "function") markDirty(serialized, COLLECTION.storageKey);
    updateModeUI();
    updateExportGlow();
}

// Lights up Export whenever there's something not yet exported — cleared
// the moment markSaved() runs (GitHub commit or manual download, see the
// export-items handler below). Mirrors pokedexes.js's updateExportGlow().
function updateExportGlow() {
    const btn = document.getElementById("export-items");
    if (!btn) return;
    const dirty = typeof isTrackerDirty === "function" ? isTrackerDirty(COLLECTION.storageKey) : false;
    btn.classList.toggle("has-unsaved-changes", dirty);
}

function hasAnyUntaggedItems() {
    if (COLLECTION.name === "plushes") return false; // plushes have no tags
    return getVisibleTabItems().some(item => {
        const tags = item[COLLECTION.fields.tags];
        return !tags || (Array.isArray(tags) && tags.length === 0);
    });
}

// =========================
// RENDER CARDS
// =========================
function renderItems() {

    boxContainer.innerHTML = "";

    sortItemsByDate();

    const visibleItems = getVisibleTabItems();

    const data = pageMode
        ? getPageModeOrder(visibleItems)
        : visibleItems;

    data.forEach((item, index) => {

        // ---------------------------------
        // EMPTY PLACEHOLDER CARD
        // ---------------------------------
        if (item.empty) {

            const spacer = document.createElement("div");
            spacer.classList.add("pokemon-card", "empty-card");

            boxContainer.appendChild(spacer);

            return;
        }

        // ---------------------------------
        // NORMAL CARD
        // ---------------------------------
        const card = document.createElement("div");
        card.classList.add("pokemon-card");
        card.dataset.itemIndex = items.indexOf(item);

        const img = document.createElement("img");
        img.loading = "lazy";
        if (COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") {

            let imgName;
            if (COLLECTION.name === "popfigures" && filterSigned && isSignedPop(item) && hasSignedImage(item)) {
                imgName = item.images[getSignedImageIndex(item)];
            } else {
                imgName = (useGlowImage && item.images?.[2])
                    ? item.images[2]
                    : item.images?.[useUnboxedImage ? altImageIndex(item) : 0];
            }

            if (imgName) {
                setItemImage(img, imgName);
            } else {
                setItemImage(img, item[COLLECTION.fields.title]);
            }

        } else {
            setItemImage(img, item[COLLECTION.fields.title]);
        }

        card.appendChild(img);

        // Page Mode (sleeves): a landscape scan is turned 90° left so it
        // fills the portrait slot like the rest. Wrapped in a portrait box
        // the rotated image is absolutely positioned inside.
        if (COLLECTION.name === "sleeves" && pageMode) {
            img.addEventListener("load", () => {
                if (img.naturalWidth <= img.naturalHeight || img.parentElement !== card) return;
                const box = document.createElement("div");
                box.className = "sleeve-rotate-box";
                card.insertBefore(box, img);
                box.appendChild(img);
            });
        }

        const label = document.createElement("div");
        label.classList.add("pokemon-name");
        label.textContent = item[COLLECTION.fields.title];
        card.appendChild(label);

        // DLCs are only ever shown inside the item's modal (by design, not
        // shown here on the grid card) — see renderDlcCarousel().

        card.addEventListener("click", () => {
            openModal(items.indexOf(item));
        });

        boxContainer.appendChild(card);
    });

    applyPagination();
    refreshPlushTypeFilters();
    filterItems(searchInput.value);
    adjustFilterSidebarWidth();
}

/**function renderItems() {

    boxContainer.innerHTML = "";

    sortItemsByDate();

    const data = pageMode
        ? getPageModeOrder(items)
        : items;

    data.forEach((item, index) => {

        const card = document.createElement("div");
        card.classList.add("pokemon-card");

        const img = document.createElement("img");
        setItemImage(img, item.name);

        card.appendChild(img);

        const label = document.createElement("div");
        label.classList.add("pokemon-name");
        label.textContent = item.name;

        card.appendChild(label);

        card.addEventListener("click", () => {
            openModal(items.indexOf(item));
        });

        boxContainer.appendChild(card);
    });

    applyPagination();
} **/

function sortItemsByDate() {

    if (COLLECTION.name === "popfigures") {
        sortPopfigures();
        return;
    }

    items.sort((a, b) => {
        return parseDate(a[COLLECTION.fields.date]) -
       parseDate(b[COLLECTION.fields.date]);
    });
}

function getPopfigureNumber(item) {
    const title = item[COLLECTION.fields.title] || "";

    // Multi-figure box sets (e.g. "2 Pack Bullseye/Daredevil") lead with a
    // pack-count digit, not a real Pop number — treat them as 0 so they
    // always sort first numerically instead of interleaving with real numbers.
    if (/^\d+[\s-]*pack\b/i.test(title)) return 0;

    const match = title.match(/^(\d+)/);
    return match ? parseInt(match[1], 10) : Infinity;
}

function getPopfigureName(item) {
    return (item[COLLECTION.fields.title] || "").replace(/^\d+\.\s*/, "");
}

function comparePopfigures(key, a, b) {

    if (key === "franchise") {
        const fa = (a[COLLECTION.fields.custom] || "").toLowerCase();
        const fb = (b[COLLECTION.fields.custom] || "").toLowerCase();
        return fa.localeCompare(fb);
    }

    if (key === "number") {
        return getPopfigureNumber(a) - getPopfigureNumber(b);
    }

    if (key === "alphabetical") {
        return getPopfigureName(a).toLowerCase()
            .localeCompare(getPopfigureName(b).toLowerCase());
    }

    return 0;
}

function sortPopfigures() {

    const keyOrder = [
        popfigureSortKey,
        ...POPFIGURE_SORT_PRIORITY.filter(k => k !== popfigureSortKey)
    ];

    items.sort((a, b) => {
        for (const key of keyOrder) {
            const cmp = comparePopfigures(key, a, b);
            if (cmp !== 0) return cmp;
        }
        return 0;
    });
}

function parseDate(dateStr) {

    if (!dateStr) return 0;

    if (dateStr.includes("-")) {
        return new Date(dateStr).getTime();
    }

    if (dateStr.includes("/")) {
        const [d, m, y] = dateStr.split("/");
        return new Date(`${y}-${m}-${d}`).getTime();
    }

    return 0;
}

function formatDateDisplay(dateStr) {
    if (!dateStr) return "No date";

    // already DD/MM/YYYY
    if (dateStr.includes("/")) return dateStr;

    // YYYY-MM-DD → DD/MM/YYYY
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}/${year}`;
}

function openModal(index) {

    const item = items[index];

   currentImages = [];

    if (COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") {

        currentImages = item.images || [];

        // Open on whichever image matches the grid's current boxed/unboxed
        // toggle (image 1 = boxed, image 2 = unboxed), so it stays in sync
        // when paging to the next/previous item too. The signed filter takes
        // priority so the modal opens on the same signed photo the card
        // itself was showing.
        currentImageIndex =
            (COLLECTION.name === "popfigures" && filterSigned && isSignedPop(item) && hasSignedImage(item))
                ? getSignedImageIndex(item)
                : (useUnboxedImage && currentImages.length > 1)
                    ? altImageIndex(item)
                    : 0;

        if (currentImages.length > 0) {
            setItemImage(modalImage, currentImages[currentImageIndex]);

            modalTitle.textContent =
                `${item[COLLECTION.fields.title]} (${currentImageIndex + 1}/${currentImages.length})`;
        }
        else {
            setItemImage(modalImage, item[COLLECTION.fields.title]);
            modalTitle.textContent = item[COLLECTION.fields.title];
        }

        document.getElementById("image-prev").style.display =
            currentImages.length > 1 ? "block" : "none";

        document.getElementById("image-next").style.display =
            currentImages.length > 1 ? "block" : "none";
    }
    else {
        setItemImage(modalImage, item[COLLECTION.fields.title]);
        modalTitle.textContent = item[COLLECTION.fields.title];
    }

    if (COLLECTION.name === "popfigures") {
        document.getElementById("modal-date").textContent =
            item[COLLECTION.fields.date] || "";
    } else {
        document.getElementById("modal-date").textContent =
            formatDateDisplay(item[COLLECTION.fields.date]);
    }

    document.getElementById("modal-custom").textContent =
        item[COLLECTION.fields.custom] || "";

    document.getElementById("modal-tags").textContent =
        item[COLLECTION.fields.tags]?.join(", ") || "No tags";

    if (document.body.classList.contains("completions-page")) {

        if (dlcCarouselItemIndex !== index) {
            currentDlcIndex = 0;
        }
        dlcCarouselItemIndex = index;

        renderDlcCarousel(item, index);
    }

    modalOverlay.classList.remove("hidden");

    modalOverlay.dataset.index = index;
}

modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) {
        modalOverlay.classList.add("hidden");
    }
});

imageZoomOverlay.addEventListener("click", (e) => {
    if (e.target === imageZoomOverlay || e.target === zoomImage) {
        imageZoomOverlay.classList.add("hidden");
    }
});

// =========================
// MODE BUTTONS
// =========================
pageBtn.addEventListener("click", () => {

    if (pageMode) return;

    pageMode = true;
    currentPage = 1;

    searchInput.value = "";
    filterItems("");

    // Toggle the mode classes before rendering/measuring, so the grid is
    // already laid out with page-mode's CSS when adjustFilterSidebarWidth()
    // reads its width — otherwise it measures the stale (list-mode) layout.
    updateModeUI();
    renderItems();
    applyPagination();
});

listBtn.addEventListener("click", () => {

    if (!pageMode) return;

    pageMode = false;
    currentPage = 1;

    searchInput.value = "";
    filterItems("");

    updateModeUI();
    renderItems();
});

// =========================
// STEELBOOKS: OWNED / WISHLIST TABS
// Both tabs share the same items array/backup file (see
// getVisibleTabItems()) — switching tabs just changes which slice
// renderItems() draws from, so search/filters/paging/add/edit/delete all
// keep working exactly as they do for the regular collection.
// =========================
const ownedTabBtn = document.getElementById("owned-tab");
const wishlistTabBtn = document.getElementById("wishlist-tab");
const addItemBtn = document.getElementById("add-item");

function setActiveSteelbookTab(tab) {

    activeSteelbookTab = tab;

    if (ownedTabBtn) ownedTabBtn.classList.toggle("active-mode", tab === "owned");
    if (wishlistTabBtn) wishlistTabBtn.classList.toggle("active-mode", tab === "wishlist");

    if (addItemBtn && HAS_WISHLIST_TABS) {
        addItemBtn.textContent = tab === "wishlist"
            ? "Add to Wishlist"
            : (COLLECTION.name === "plushes" ? "Add Plush" : "Add Steelbook");
    }

    // Page numbers reset since the two tabs have different item counts —
    // whichever mode (list/page) was active stays active.
    currentPage = 1;

    searchInput.value = "";
    untaggedBtn.classList.remove("active");
    filterMissingImage = false;

    const missingPhotosBtn = document.getElementById("missing-photos-filter");
    if (missingPhotosBtn) missingPhotosBtn.classList.remove("active");

    updateModeUI();
    renderItems();
}

if (ownedTabBtn && wishlistTabBtn) {
    ownedTabBtn.addEventListener("click", () => setActiveSteelbookTab("owned"));
    wishlistTabBtn.addEventListener("click", () => setActiveSteelbookTab("wishlist"));
}

// =========================
// PAGINATION
// =========================
function getMaxPage() {
    const visibleCount = getVisibleTabItems().length;
    const remaining = Math.max(0, visibleCount - 12);
    return visibleCount <= 12 ? 1 : 1 + Math.ceil(remaining / 24);
}

// Click the page number to type a page and jump straight to it.
pageDisplay.title = "Click to jump to a page";
pageDisplay.addEventListener("click", () => {
    if (pageDisplay.querySelector("input")) return;
    const input = document.createElement("input");
    input.id = "page-jump-input";
    input.type = "number";
    input.min = 1;
    input.max = getMaxPage();
    input.value = currentPage;
    pageDisplay.textContent = "";
    pageDisplay.appendChild(input);
    input.focus();
    input.select();

    let done = false;
    const finish = go => {
        if (done) return;
        done = true;
        const n = parseInt(input.value, 10);
        if (go && !isNaN(n)) {
            currentPage = Math.min(Math.max(n, 1), getMaxPage());
            renderItems();
            updateModeUI();
        }
        pageDisplay.textContent = currentPage;
    };
    input.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("click", e => e.stopPropagation());
});

document.getElementById("next-page").addEventListener("click", () => {

    const maxPage = getMaxPage();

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

// =========================
// MODE UI
// =========================
function updateModeUI() {

    pageBtn.classList.toggle("active-mode", pageMode === true);
    listBtn.classList.toggle("active-mode", pageMode === false);

    pagination.classList.toggle("hidden", pageMode === false);

    searchWrapper.classList.toggle("hidden", pageMode);

    // If the Untagged button is about to disappear (the last untagged item
    // just got tagged) while it's still the active filter, clear the filter
    // too — otherwise the grid is left stuck showing zero results with no
    // way back, since the button that would undo it just vanished.
    if (!pageMode && !hasAnyUntaggedItems() && untaggedBtn.classList.contains("active")) {
        untaggedBtn.classList.remove("active");
        searchInput.value = "";
        filterItems("");
    }

    untaggedBtn.classList.toggle("hidden", pageMode || !hasAnyUntaggedItems());

    document.body.classList.toggle("page-mode", pageMode);
    document.body.classList.toggle("list-mode", !pageMode);
    document.body.classList.toggle(
        "first-page",
        pageMode && currentPage === 1
    );

    const filterContainer = document.getElementById("game-filter-container");
    if (filterContainer) filterContainer.classList.toggle("filters-disabled", pageMode);
}

// =========================
// ADD ITEM
// =========================
const addModal = document.getElementById("add-item-modal");
const moveToOwnedBtn = document.getElementById("move-to-owned-btn");

const titleInput = document.getElementById("item-title");
const dateInput = document.getElementById("item-date");
const customInput = document.getElementById("item-custom");
const tagsInput = document.getElementById("item-tags");

// TAG AUTOCOMPLETE DROPDOWN
// Shows every tag already used elsewhere in this collection (most-used
// first, so frequent ones like "Game Pass"/"Series X" are easy to spot
// without typing), narrowing as text is typed. Sleeves excludes anything
// matching a Pokémon name (cross-checked against fullPokemonList.json, the
// same source renderFeaturedPokemonDetail() uses further down) since the
// Pokémon itself is already implied by which sleeve it is — only
// non-Pokémon descriptor tags are useful to suggest there. Positioned via
// getBoundingClientRect() rather than CSS containing-block tricks, since
// tagsInput's parent is an unstyled inline <label> that isn't a reliable
// positioning context.
const tagSuggestionsBox = document.createElement("div");
tagSuggestionsBox.id = "tag-suggestions";
tagSuggestionsBox.classList.add("hidden");
document.body.appendChild(tagSuggestionsBox);

let sleevePokemonNameSet = null;
async function getSleevePokemonNameSet() {
    if (!sleevePokemonNameSet) {
        const list = await getFullPokemonNameList();
        sleevePokemonNameSet = new Set(list.map(p => normalizeStatsTag(p.name)));
    }
    return sleevePokemonNameSet;
}

// Most-used first (tie-broken alphabetically) so the tags actually worth
// clicking surface at the top of the always-visible list rather than
// needing to be typed out.
function getAllExistingTagsByUsage() {
    const counts = new Map();
    items.forEach(item => {
        (item[COLLECTION.fields.tags] || []).forEach(t => {
            const trimmed = (t || "").trim();
            if (!trimmed) return;
            counts.set(trimmed, (counts.get(trimmed) || 0) + 1);
        });
    });
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([tag]) => tag);
}

// Splits the textbox at the last comma OR run of whitespace — whichever is
// closer to the cursor — so a plain space works as an alternative to typing
// a comma when moving on to the next tag.
function tagSegmentBoundary(value) {
    let i = value.length - 1;
    while (i >= 0 && !/[,\s]/.test(value[i])) i--;
    return i + 1;
}

// True once the user has actually typed something since the tags box was
// focused — as opposed to the dropdown just having been opened by focusing
// a box that already has committed content in it (editing an item with
// existing tags). Only in the latter case does a click need to *replace*
// the trailing text (it's an in-progress search term); otherwise it's
// existing, already-committed content a click should be added after, not
// eaten by. Reset on every focus and after every click-insertion, so a run
// of several clicks in a row all append rather than only the first one.
let tagsUserTyped = false;

function positionTagSuggestions() {
    const rect = tagsInput.getBoundingClientRect();
    tagSuggestionsBox.style.left = `${rect.left}px`;
    tagSuggestionsBox.style.top = `${rect.bottom + 2}px`;
    tagSuggestionsBox.style.width = `${rect.width}px`;
}

// Inserting after a plain trailing space turns that space into a proper
// ", " — so a hand-typed tag left with just a trailing space (no comma)
// still gets separated correctly from whatever's clicked next. Nothing
// before the cursor at all (empty box, or box is only whitespace) means
// this is the very first tag, so no leading comma either.
function buildTagInsertion(committed, tag) {
    if (!committed) return `${tag} `;
    if (committed.endsWith(",")) return `${committed} ${tag} `;
    return `${committed}, ${tag} `;
}

async function renderTagSuggestions() {
    const value = tagsInput.value;

    let committed, current;

    if (!tagsUserTyped || /\s$/.test(value)) {
        committed = value.replace(/\s+$/, "");
        current = "";
    } else {
        const boundary = tagSegmentBoundary(value);
        committed = value.slice(0, boundary);
        current = value.slice(boundary).trim().toLowerCase();
    }

    const already = new Set(
        committed.split(",").map(t => t.trim().toLowerCase()).filter(Boolean)
    );

    // Empty current segment (box empty, focused with nothing typed yet, or
    // just typed/clicked past a separator) shows the full list rather than
    // nothing, so it also works as a browsable "which tags exist"
    // reference, not just a filter.
    let candidates = getAllExistingTagsByUsage().filter(tag => {
        const lower = tag.toLowerCase();
        return !already.has(lower) && (!current || lower.includes(current));
    });

    if (COLLECTION.name === "sleeves") {
        const pokemonNames = await getSleevePokemonNameSet();
        candidates = candidates.filter(tag => !pokemonNames.has(normalizeStatsTag(tag)));
    }

    // Stale async response (sleeves' Pokémon-name fetch resolved after a
    // newer keystroke already moved the search on) — drop it rather than
    // clobbering what's now on screen.
    if (tagsInput.value !== value) return;

    if (candidates.length === 0) {
        tagSuggestionsBox.classList.add("hidden");
        tagSuggestionsBox.innerHTML = "";
        return;
    }

    tagSuggestionsBox.innerHTML = "";
    candidates.forEach(tag => {
        const option = document.createElement("div");
        option.classList.add("tag-suggestion-option");
        option.textContent = tag;

        // mousedown (not click) fires before the input's blur hides this
        // box — and re-focusing + re-rendering afterward (rather than just
        // leaving the box open) is what lets several tags get clicked in a
        // row without typing anything in between.
        option.addEventListener("mousedown", (e) => {
            e.preventDefault();
            tagsInput.value = buildTagInsertion(committed, tag);
            tagsUserTyped = false;
            tagsInput.focus();
            renderTagSuggestions();
        });

        tagSuggestionsBox.appendChild(option);
    });

    positionTagSuggestions();
    tagSuggestionsBox.classList.remove("hidden");
}

tagsInput.addEventListener("input", () => {
    tagsUserTyped = true;
    renderTagSuggestions();
});
tagsInput.addEventListener("focus", () => {
    tagsUserTyped = false;
    renderTagSuggestions();
});
tagsInput.addEventListener("blur", () => tagSuggestionsBox.classList.add("hidden"));

// Quick-fill button next to the date field (not present on popfigures,
// whose #item-date is a repurposed free-text variant field, not a real
// date) — sets it to today's local calendar date, not UTC, so it doesn't
// go off by one near midnight.
document.getElementById("item-date-today")?.addEventListener("click", () => {
    const d = new Date();
    dateInput.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
});

// SLEEVES: artofpkm product-code autofill, paste-friendly date, image download.
// Fetching/saving goes through the local sleeve-helper server (see
// sleeve-helper/server.js) — browsers can't read artofpkm or write to the repo.
const SLEEVE_HELPER = "http://127.0.0.1:5501";
const codeInput = document.getElementById("item-code");
const codeStatus = document.getElementById("item-code-status");
const imageRow = document.getElementById("item-image-row");
const downloadImageBox = document.getElementById("item-download-image");
const imageChoice = document.getElementById("item-image-choice");
const dateTextInput = document.getElementById("item-date-text");
let fetchedImageUrls = [];
const sleeveBitmaps = new Map(); // image url -> decoded bitmap
let sleeveCropQuads = {};        // image index -> [TL, TR, BR, BL] in image pixels
const cropStateLabel = document.getElementById("item-image-crop-state");

function setCodeStatus(msg, isError) {
    codeStatus.textContent = msg;
    codeStatus.classList.toggle("error", !!isError);
    codeStatus.classList.toggle("hidden", !msg);
}

function resetSleeveImportUI() {
    if (!codeInput) return;
    codeInput.value = "";
    dateTextInput.value = "";
    dateTextInput.classList.remove("invalid");
    setCodeStatus("");
    fetchedImageUrls = [];
    sleeveCropQuads = {};
    updateCropStateLabel();
    imageRow.classList.add("hidden");
    downloadImageBox.checked = true;
    imageChoice.innerHTML = "";
}

// Accepts 2026-10-25, 25/10/2026 (day first), 25 Oct 2026, Oct 25, 2026.
function parsePastedDate(text) {
    text = text.trim();
    const pad = n => String(n).padStart(2, "0");
    const valid = (y, m, d) => {
        const dt = new Date(y, m - 1, d);
        return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
            ? `${y}-${pad(m)}-${pad(d)}` : null;
    };
    const months = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
    let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (m) return valid(+m[1], +m[2], +m[3]);
    m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (m) return valid(+m[3], +m[2], +m[1]);
    m = text.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\.?,?\s+(\d{4})$/i);
    if (m) { const mi = months.indexOf(m[2].slice(0, 3).toLowerCase()); return mi < 0 ? null : valid(+m[3], mi + 1, +m[1]); }
    m = text.match(/^([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i);
    if (m) { const mi = months.indexOf(m[1].slice(0, 3).toLowerCase()); return mi < 0 ? null : valid(+m[3], mi + 1, +m[2]); }
    return null;
}

if (dateTextInput) {
    dateTextInput.addEventListener("input", () => {
        const iso = parsePastedDate(dateTextInput.value);
        dateTextInput.classList.toggle("invalid", !!dateTextInput.value.trim() && !iso);
        if (iso) dateInput.value = iso;
    });
}

if (codeInput) {
    codeInput.addEventListener("keydown", async (e) => {
        if (e.key !== "Enter") return;
        // Stop the modal-wide Enter-to-save handler below from also firing.
        e.preventDefault();
        e.stopPropagation();
        const code = codeInput.value.trim();
        if (!/^\d+$/.test(code)) { setCodeStatus("Enter the numeric product code.", true); return; }
        setCodeStatus("Fetching…");
        try {
            const r = await fetch(`${SLEEVE_HELPER}/product/${code}`);
            const data = await r.json();
            if (!r.ok) throw new Error(data.error || "Lookup failed");
            titleInput.value = data.title;
            if (data.date) { dateInput.value = data.date; dateTextInput.value = ""; }
            if (!customInput.value.trim()) customInput.value = "JPN";
            fetchedImageUrls = data.images;
            sleeveCropQuads = {};
            updateCropStateLabel();
            imageChoice.innerHTML = data.images
                .map((_, i) => `<option value="${i}">${i + 1}</option>`).join("");
            if (data.images.length) {
                imageChoice.value = String(Math.min(1, data.images.length - 1)); // default: image 2
                imageRow.classList.remove("hidden");
            } else {
                imageRow.classList.add("hidden");
            }
            setCodeStatus(`Filled from artofpkm — check everything before saving.${data.date ? "" : " (No release date found.)"}`);
        } catch (err) {
            setCodeStatus(err instanceof TypeError
                ? "Can't reach the sleeve helper — run collection-hub/sleeve-helper/start-sleeve-helper.bat."
                : err.message, true);
        }
    });
}

// ▲/▼ beside the image picker: ▲ lowers the image number, ▼ raises it.
function stepImageChoice(delta) {
    const next = imageChoice.selectedIndex + delta;
    if (next >= 0 && next < imageChoice.options.length) imageChoice.selectedIndex = next;
    updateCropStateLabel();
}
document.getElementById("item-image-up")?.addEventListener("click", () => stepImageChoice(-1));
document.getElementById("item-image-down")?.addEventListener("click", () => stepImageChoice(1));

// Own image (file picker / paste / drop): becomes the one and only entry in the
// same list the artofpkm images use, so crop, preview and download-on-save all
// work on it unchanged. Its blob: URL is read directly (no helper proxy needed).
function useOwnSleeveImage(file) {
    if (!file || !file.type.startsWith("image/")) return;
    fetchedImageUrls = [URL.createObjectURL(file)];
    sleeveCropQuads = {};
    imageChoice.innerHTML = `<option value="0">1</option>`;
    imageChoice.value = "0";
    imageRow.classList.remove("hidden");
    downloadImageBox.checked = true;
    updateCropStateLabel();
    setCodeStatus("Using your own image — crop it, then fill in the name and Save.");
}

const ownImageFile = document.getElementById("item-own-image-file");
document.getElementById("item-own-image-btn")?.addEventListener("click", () => ownImageFile.click());
ownImageFile?.addEventListener("change", () => {
    useOwnSleeveImage(ownImageFile.files[0]);
    ownImageFile.value = "";
});
document.addEventListener("paste", e => {
    if (!codeInput || addModal.classList.contains("hidden")) return;
    const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith("image/"));
    if (!file) return; // plain text pastes into the fields as usual
    e.preventDefault();
    useOwnSleeveImage(file);
});
document.addEventListener("dragover", e => {
    if (codeInput && !addModal.classList.contains("hidden")) e.preventDefault();
});
document.addEventListener("drop", e => {
    if (!codeInput || addModal.classList.contains("hidden")) return;
    const file = [...(e.dataTransfer?.files || [])].find(f => f.type.startsWith("image/"));
    if (!file) return;
    e.preventDefault();
    useOwnSleeveImage(file);
});

async function loadSleeveBitmap(url) {
    if (!sleeveBitmaps.has(url)) {
        const r = url.startsWith("blob:")
            ? await fetch(url)
            : await fetch(`${SLEEVE_HELPER}/image?url=${encodeURIComponent(url)}`);
        if (!r.ok) throw new Error("Image download failed");
        sleeveBitmaps.set(url, await createImageBitmap(await r.blob()));
    }
    return sleeveBitmaps.get(url);
}

function updateCropStateLabel() {
    if (cropStateLabel) cropStateLabel.classList.toggle("hidden", !sleeveCropQuads[imageChoice.value]);
}
imageChoice?.addEventListener("change", updateCropStateLabel);

// ✂ Crop: drag four corners onto the sleeve; applied when the image is saved.
document.getElementById("item-image-crop")?.addEventListener("click", async () => {
    const idx = imageChoice.value;
    const url = fetchedImageUrls[+idx];
    if (!url) return;
    try {
        const bitmap = await loadSleeveBitmap(url);
        const quad = await SleeveCrop.edit(bitmap, sleeveCropQuads[idx] || SleeveCrop.guessQuad(bitmap));
        if (quad) {
            sleeveCropQuads[idx] = quad;
            downloadImageBox.checked = true; // a crop is pointless unless the image is saved
        }
        updateCropStateLabel();
    } catch (err) {
        showToast(`Can't crop: ${err.message}`, true);
    }
});

// Preview the chosen image full-screen (loaded straight from the CDN; nothing is saved).
const previewOverlay = document.getElementById("sleeve-image-preview-overlay");
let previewObjectUrl = null;
document.getElementById("item-image-preview")?.addEventListener("click", async () => {
    const idx = imageChoice.value;
    const url = fetchedImageUrls[+idx];
    if (!url) return;
    const img = document.getElementById("sleeve-image-preview-img");
    // With a crop applied, show the straightened result that would be saved.
    if (sleeveCropQuads[idx]) {
        try {
            const blob = await SleeveCrop.warp(await loadSleeveBitmap(url), sleeveCropQuads[idx]);
            if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = URL.createObjectURL(blob);
            img.src = previewObjectUrl;
        } catch (err) {
            showToast(`Can't preview crop: ${err.message}`, true);
            return;
        }
    } else {
        img.src = url;
    }
    previewOverlay.classList.remove("hidden");
});
previewOverlay?.addEventListener("click", () => previewOverlay.classList.add("hidden"));

// Nationality dropdown: focusing/clicking the (read-only) box always lists every
// nationality already used (most common first); you pick exactly one. Reuses the tag dropdown's styling.
if (codeInput) {
    const natBox = document.createElement("div");
    natBox.id = "nationality-suggestions";
    natBox.className = "tag-suggestions-box hidden";
    document.body.appendChild(natBox);

    function renderNationalities() {
        const counts = {};
        items.forEach(i => {
            const v = (i[COLLECTION.fields.custom] || "").trim();
            if (v) counts[v] = (counts[v] || 0) + 1;
        });
        const list = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
        natBox.innerHTML = "";
        if (!list.length) { natBox.classList.add("hidden"); return; }
        list.forEach(v => {
            const opt = document.createElement("div");
            opt.className = "tag-suggestion-option";
            opt.textContent = v;
            // mousedown beats the input's blur, which would hide the box first
            opt.addEventListener("mousedown", (e) => {
                e.preventDefault();
                customInput.value = v;
                natBox.classList.add("hidden");
            });
            natBox.appendChild(opt);
        });
        const rect = customInput.getBoundingClientRect();
        natBox.style.left = `${rect.left}px`;
        natBox.style.top = `${rect.bottom + 2}px`;
        natBox.style.width = `${rect.width}px`;
        natBox.classList.remove("hidden");
    }
    customInput.readOnly = true; // pick exactly one existing nationality from the list
    customInput.style.cursor = "pointer";
    customInput.addEventListener("focus", renderNationalities);
    customInput.addEventListener("click", renderNationalities);
    customInput.addEventListener("blur", () => natBox.classList.add("hidden"));
}

// ✕ at the end of each Add Sleeve field to clear it. Wraps the input rather
// than touching the label markup; the date picker's ✕ clears its paste box too.
if (codeInput) {
    [codeInput, titleInput, dateInput, dateTextInput, customInput, tagsInput].forEach(input => {
        const wrap = document.createElement("span");
        wrap.className = "clearable-field";
        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);
        const x = document.createElement("button");
        x.type = "button";
        x.className = "field-clear-btn" + (input.type === "date" ? " field-clear-btn--date" : "");
        x.textContent = "✕";
        x.title = "Clear";
        x.addEventListener("click", () => {
            input.value = "";
            if (input === dateInput) dateTextInput.value = "";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
        });
        wrap.appendChild(x);
    });
}

// Accents folded (é -> e), lowercase, letters and digits only — matches the existing sleeves/ file names.
function sleeveImageName(title) {
    return stripAccents(title).toLowerCase().replace(/[^a-z0-9]/g, "") + ".jpg";
}

function showToast(msg, isError) {
    const t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = `position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:5000;padding:10px 16px;border-radius:8px;color:#fff;font-size:14px;background:${isError ? "#a33" : "#2a7a4b"}`;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), isError ? 8000 : 4000);
}

// Fetch via the helper (the CDN has no CORS), WebP -> JPEG on a canvas, save into sleeves/.
async function downloadSleeveImage(url, title, quad, overwrite) {
    const name = sleeveImageName(title);
    try {
        const bitmap = await loadSleeveBitmap(url);
        let jpeg;
        if (quad) {
            jpeg = await SleeveCrop.warp(bitmap, quad);
        } else {
            const canvas = document.createElement("canvas");
            canvas.width = bitmap.width;
            canvas.height = bitmap.height;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#fff"; // WebP may be transparent; JPEG can't be
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0);
            jpeg = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.92));
        }
        const saved = await fetch(`${SLEEVE_HELPER}/save-image?name=${name}${overwrite ? "&overwrite=1" : ""}`, { method: "POST", body: jpeg });
        const result = await saved.json();
        if (!saved.ok) throw new Error(result.error || "Save failed");
        showToast(`Saved sleeves/${name}`);
    } catch (err) {
        showToast(`Image not saved: ${err.message}`, true);
    }
}

// Editing: the item's current image, big, beside the form (replaces the old
// "View Image" button). Hidden when adding — there's no saved image yet.
const editSideImage = document.createElement("img");
editSideImage.id = "edit-side-image";
editSideImage.className = "hidden";
editSideImage.alt = "";
addModal.appendChild(editSideImage);

// Same height as the form box beside it; width follows from the image's own
// proportions (capped by max-width in style.css). Kept in step as the box
// grows/shrinks (autofill rows, crop state, etc.).
const editFormBox = addModal.querySelector(".add-item-box");
if (editFormBox && typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
        editSideImage.style.height = editFormBox.offsetHeight + "px";
    }).observe(editFormBox);
}

function showEditSideImage(item) {
    const useFirstImage =
        (COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") && item.images?.length;
    setItemImage(editSideImage, useFirstImage ? item.images[0] : item[COLLECTION.fields.title]);
    editSideImage.classList.remove("hidden");
}

// Put the cursor in the Add/Edit modal's first visible text box (the
// artofpkm product code on Sleeves, otherwise the name).
function focusFirstModalField() {
    const first = [...addModal.querySelectorAll('input[type="text"]')].find(el => el.offsetParent !== null);
    if (first) first.focus();
}

// OPEN MODAL
document.getElementById("add-item").addEventListener("click", () => {

    addModal.classList.remove("hidden");
    focusFirstModalField();
    itemModalTitle.textContent =
        HAS_WISHLIST_TABS && activeSteelbookTab === "wishlist"
            ? "Add Wishlist Item"
            : "Add Item";
    editSideImage.classList.add("hidden");

    if (moveToOwnedBtn) moveToOwnedBtn.classList.add("hidden");

    delete addModal.dataset.editIndex;

    if (COLLECTION.name === "popfigures") {
        imagesInput.value = "";
    }

    resetSleeveImportUI();
    titleInput.value = "";
    dateInput.value = "";
    customInput.value = "";
    tagsInput.value = "";
});

// SAVE
const errorBox = document.getElementById("item-error");

document.getElementById("save-item").addEventListener("click", () => {

    const title = titleInput.value.trim();
    const date = dateInput.value.trim();
    const custom = customInput.value.trim();
    const tagsRaw = tagsInput.value.trim();
    let images = [];

    const tags = tagsRaw
        ? tagsRaw.split(",").map(t => t.trim()).filter(Boolean)
        : [];


    // Steelbooks' release dates are filled in later, so only title + franchise are required there.
    // Plushes only have a name and a Plush Type (and one picture).
    if (!title || (!date && COLLECTION.name !== "steelbooks" && COLLECTION.name !== "plushes") || !custom) {
        errorBox.textContent = "Please fill out all required fields";
        errorBox.classList.remove("hidden");
        return;
    }

    const stagedError = window.SteelbookImages?.validate();
    if (stagedError) {
        errorBox.textContent = stagedError;
        errorBox.classList.remove("hidden");
        return;
    }

    errorBox.classList.add("hidden");

    const editIndex = addModal.dataset.editIndex;

    // Sleeves / pop figures / completions: same first three words plus the
    // same date-field (and franchise, except sleeves) = possible dupe, so ask
    // before saving. Only when adding a new item, never on edit.
    const isNewItem = editIndex === undefined || editIndex === "";
    if (isNewItem && DUPE_CHECK_COLLECTIONS.includes(COLLECTION.name)) {
        const dupes = findPossibleDupes(title, date, custom, editIndex);
        if (dupes.length) {
            askSleeveDupe(dupes).then(isDupe => {
                if (isDupe) {
                    addModal.classList.add("hidden");
                    delete addModal.dataset.editIndex;
                    resetSleeveImportUI();
                } else {
                    commitSave(title, date, custom, tags, editIndex);
                }
            });
            return;
        }
    }

    commitSave(title, date, custom, tags, editIndex);
});

// Possible-duplicate check (run from Save). Sleeves match on release date;
// pop figures (variant + franchise) and completions (date completed +
// franchise) also need the franchise to match. Title is always first three words.
const DUPE_CHECK_COLLECTIONS = ["sleeves", "popfigures", "completions"];

function dupeTitleKey(title) {
    return stripAccents(title).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 3).join(" ");
}

function findPossibleDupes(title, date, custom, editIndex) {
    const key = dupeTitleKey(title);
    if (!key) return [];
    const f = COLLECTION.fields;
    const norm = v => String(v || "").trim().toLowerCase();
    const needsCustom = COLLECTION.name !== "sleeves";
    return items.filter((it, i) =>
        String(i) !== String(editIndex) &&
        norm(it[f.date]) === norm(date) &&
        (!needsCustom || norm(it[f.custom]) === norm(custom)) &&
        dupeTitleKey(it[f.title] || "") === key
    );
}

// Resolves true when the owner says "yes, it's a dupe", false for "no, keep adding".
function askSleeveDupe(dupes) {
    return new Promise(resolve => {
        const overlay = document.createElement("div");
        overlay.id = "sleeve-dupe-overlay";
        overlay.innerHTML = `
            <div class="sleeve-dupe-box">
                <h2>Potential dupe</h2>
                <p>You already have ${dupes.length > 1 ? "these" : "this"} with a similar name and the same details:</p>
                <div class="sleeve-dupe-list"></div>
                <div class="modal-buttons">
                    <button type="button" class="sleeve-dupe-yes">Yes, it's a dupe — cancel adding</button>
                    <button type="button" class="sleeve-dupe-no">No — continue adding</button>
                </div>
            </div>`;

        const list = overlay.querySelector(".sleeve-dupe-list");
        dupes.forEach(it => {
            const card = document.createElement("div");
            card.className = "sleeve-dupe-card";
            const img = document.createElement("img");
            img.alt = "";
            setItemImage(img, it[COLLECTION.fields.title]);
            const label = document.createElement("div");
            label.textContent = it[COLLECTION.fields.title];
            card.append(img, label);
            list.appendChild(card);
        });

        const done = answer => {
            overlay.remove();
            resolve(answer);
        };
        overlay.querySelector(".sleeve-dupe-yes").addEventListener("click", () => done(true));
        overlay.querySelector(".sleeve-dupe-no").addEventListener("click", () => done(false));
        document.body.appendChild(overlay);
    });
}

function commitSave(title, date, custom, tags, editIndex) {

    const itemData = {};

    itemData[COLLECTION.fields.title] = title;
    itemData[COLLECTION.fields.custom] = custom;
    if (COLLECTION.name !== "plushes") {
        itemData[COLLECTION.fields.date] = date;
        itemData[COLLECTION.fields.tags] = tags;
    }

    if (COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") {

        const rawImages = imagesInput.value.trim();

        itemData.images = rawImages
            ? rawImages.split(",").map(x => x.trim()).filter(Boolean)
            : [];

        // steelbook-images.js: images added in the modal join the list in their fixed order.
        if (window.SteelbookImages) itemData.images = window.SteelbookImages.mergeNames(itemData.images, title);
    }

    // Only stamped on brand-new steelbooks — an edit's Object.assign merge
    // (below) otherwise leaves an existing item's wishlist flag untouched,
    // which is what lets "Move to Owned" flip it without this overwriting
    // it back on the next unrelated edit.
    if (HAS_WISHLIST_TABS && (editIndex === undefined || editIndex === "")) {
        itemData.wishlist = activeSteelbookTab === "wishlist";
    }

    if (editIndex !== undefined && editIndex !== "") {
        // Merge rather than replace, so fields not covered by the edit form
        // (e.g. completions' `dlcs`) survive an edit instead of being wiped.
        Object.assign(items[editIndex], itemData);
    } else {
        items.push(itemData);
    }

    delete addModal.dataset.editIndex;

    saveItems();
    sortItemsByDate();
    renderItems();

    addModal.classList.add("hidden");

    window.SteelbookImages?.saveAll(title);
    window.PlushImages?.saveAll(title);
    window.PopfigureImages?.saveAll();

    if (downloadImageBox?.checked && fetchedImageUrls.length) {
        downloadSleeveImage(fetchedImageUrls[+imageChoice.value], title, sleeveCropQuads[imageChoice.value], editIndex !== undefined && editIndex !== "");
    }
    resetSleeveImportUI();
}

document.addEventListener("keydown", (e) => {
    if (addModal.classList.contains("hidden")) return;
    if (document.getElementById("sleeve-dupe-overlay")) return;

    if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("save-item").click();
    }
});

// CANCEL
document.getElementById("cancel-item").addEventListener("click", () => {
    addModal.classList.add("hidden");
    errorBox.classList.add("hidden");
});

// MOVE TO OWNED (steelbooks wishlist items only — see edit-item's handler
// below for where this button gets shown/hidden)
if (moveToOwnedBtn) {
    moveToOwnedBtn.addEventListener("click", () => {

        const editIndex = addModal.dataset.editIndex;
        if (editIndex === undefined || editIndex === "") return;

        items[editIndex].wishlist = false;

        saveItems();
        sortItemsByDate();

        delete addModal.dataset.editIndex;
        addModal.classList.add("hidden");
        errorBox.classList.add("hidden");

        // Land on the Owned tab so the moved item is immediately visible
        // instead of just disappearing from the Wishlist view.
        setActiveSteelbookTab("owned");
    });
}

// DELETE
document.getElementById("delete-item").addEventListener("click", () => {

    const index = modalOverlay.dataset.index;
    if (index === undefined) return;

    items.splice(index, 1);

    saveItems();
    renderItems();

    if (COLLECTION.name === "completions") refreshUnnamedDlcFilter();

    modalOverlay.classList.add("hidden");
});

document.getElementById("edit-item").addEventListener("click", () => {

    const index = modalOverlay.dataset.index;
    const item = items[index];

    resetSleeveImportUI();
    if (COLLECTION.name === "popfigures" || COLLECTION.name === "steelbooks") {
        imagesInput.value = (item.images || []).join(", ");
    }

    titleInput.value = item[COLLECTION.fields.title];
    
    if (COLLECTION.name === "popfigures") {
        dateInput.value = item[COLLECTION.fields.date] || "";
    } else {
        dateInput.value = formatDateForInput(item[COLLECTION.fields.date]);
    }
    tagsInput.value = (item[COLLECTION.fields.tags] || []).join(", ");
    customInput.value = item[COLLECTION.fields.custom];
    const tagsContainer = document.getElementById("modal-tags");

    addModal.dataset.editIndex = index;
    itemModalTitle.textContent = "Edit Item";
    showEditSideImage(item);

    if (moveToOwnedBtn) {
        moveToOwnedBtn.classList.toggle(
            "hidden",
            !(HAS_WISHLIST_TABS && item.wishlist)
        );
    }

    tagsContainer.innerHTML = "";

    (item[COLLECTION.fields.tags] || []).forEach(tag => {
        const el = document.createElement("span");
        el.classList.add("tag-pill");
        el.textContent = tag;
        tagsContainer.appendChild(el);
    });

    addModal.classList.remove("hidden");
    focusFirstModalField();
    modalOverlay.classList.add("hidden");

    // store edit index
    addModal.dataset.editIndex = index;
});

// #import-export-controls sits fixed directly under #search-wrapper and is
// meant to span exactly as wide as it — but #search-wrapper has no fixed
// width of its own (it shrinks to fit the search input/clear icon), so
// there's no CSS value to just copy. Measuring and copying it here keeps
// the two in sync even if the search row's content ever changes. It starts
// hidden (.width-sync-pending, in style.css) precisely so this can run
// whenever it runs — even late, at the bottom of the page load — without
// ever being visible in its pre-sync (full viewport width) state. Mirrors
// pokedexes.js's own copy of this function (pokedexes has its own
// dedicated script instead of this shared one).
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

// IMPORT JSON BACKUP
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

            saveItems();
            renderItems();

            if (COLLECTION.name === "completions") refreshUnnamedDlcFilter();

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
    // Matches saveItems()'s compact (non-pretty-printed) format — markDirty()
    // diffs against whatever string initUnsavedChangesSnapshot()/markSaved()
    // last stored, so they all have to serialize the same way.
    const snapshotData = JSON.stringify(items);
    const { getAdminIdToken } = await adminAuthReady;
    const idToken = await getAdminIdToken();

    // exportJsonFile() lives in export-to-github.js, shared with every other
    // collection-hub export button — see that file for the GitHub-commit/
    // fallback-download logic itself.
    await exportJsonFile(COLLECTION.jsonFile, data, COLLECTION.storageKey, snapshotData, idToken);
});

/* earlier filterItems placeholder — implementation below */

function formatDateForInput(dateStr) {
    if (!dateStr) return "";

    // already ISO
    if (dateStr.includes("-")) return dateStr;

    // DD/MM/YYYY → YYYY-MM-DD
    const [day, month, year] = dateStr.split("/");
    return `${year}-${month}-${day}`;
}

/** function getPageModeOrder(items) {

    let start;
    let end;

    if (currentPage === 1) {
        start = 0;
        end = 12;
    } else {
        start = 12 + ((currentPage - 2) * 24);
        end = start + 24;
    }

    const pageItems = items.slice(start, end);

    const output = [];

    const rows = 3;

    for (let r = 0; r < rows; r++) {

        // first block (0–11)
        for (let c = 0; c < 4; c++) {
            const index = r * 4 + c;
            if (pageItems[index]) output.push(pageItems[index]);
        }

        // second block (12–23)
        for (let c = 0; c < 4; c++) {
            const index = 12 + (r * 4 + c);
            if (pageItems[index]) output.push(pageItems[index]);
        }
    }

    return output;
} **/

    function getPageModeOrder(items) {

    let start;
    let end;

    if (currentPage === 1) {
        start = 0;
        end = 12;
    } else {
        start = 12 + ((currentPage - 2) * 24);
        end = start + 24;
    }

    const pageItems = items.slice(start, end);

    // Page 1 is a single right-hand page (4 columns, 12 sleeves) — it must
    // not go through the two-page interleave below, which padded it to 24
    // cells and scattered its sleeves with empty gaps between them.
    if (currentPage === 1) {
        while (pageItems.length < 12) pageItems.push({ empty: true });
        return pageItems;
    }

    // ---------------------------------
    // PAD FINAL PAGE TO 24 ITEMS
    // ---------------------------------
    while (pageItems.length < 24) {
        pageItems.push({
            empty: true
        });
    }

    const output = [];

    const rows = 3;

    for (let r = 0; r < rows; r++) {

        // LEFT PAGE
        for (let c = 0; c < 4; c++) {

            const index = r * 4 + c;

            output.push(pageItems[index]);
        }

        // RIGHT PAGE
        for (let c = 0; c < 4; c++) {

            const index = 12 + (r * 4 + c);

            output.push(pageItems[index]);
        }
    }

    return output;
}

const searchInput = document.getElementById("search");
const clearBtn = document.getElementById("clear-search");

searchInput.addEventListener("input", (e) => {
    filterItems(e.target.value);
});

clearBtn.addEventListener("click", () => {
    searchInput.value = "";
    filterItems("");

    untaggedBtn.classList.remove("active");
});

// Dates are stored as ISO "YYYY-MM-DD", but that's not how anyone searches
// for one — reformats to "DD/MM/YYYY" so a query like "27/10" matches, in
// addition to the raw ISO string. Returns "" for anything that isn't a
// plain ISO date (e.g. popfigures' "date" field is actually the variant
// name), so it never introduces a false match there.
function isoDateToSlashFormat(dateStr) {
    const parts = String(dateStr).split("-");
    if (parts.length !== 3) return "";

    const [y, m, d] = parts;
    if (!/^\d{4}$/.test(y) || !/^\d{2}$/.test(m) || !/^\d{2}$/.test(d)) return "";

    return `${d}/${m}/${y}`;
}

// Reference data for the sleeves Trainers / Generations filters. Re-filters
// once loaded in case a button was clicked first.
function loadSleeveFilterData() {
    if (COLLECTION.name !== "sleeves") return;

    DataStore.load("cards-trainers-backup.json", "../cards-trainers-backup.json").then(list => {
        sleeveTrainerNames = new Set(list.map(t => String(t.name).toLowerCase().trim()));
        filterItems(searchInput.value);
    }).catch(() => {});

    fetch("../fullPokemonList.json").then(r => r.json()).then(list => {
        sleeveGenByName = new Map(list.map(p => [String(p.name).toLowerCase().trim(), Number(p.generation)]));
        filterItems(searchInput.value);
    }).catch(() => {});
}
loadSleeveFilterData();

function filterItems(query) {

    // A comma separates independent search terms (an item matching any one
    // of them shows), same as the Pokédex search — "pikachu, charizard"
    // shows both rather than looking for that literal text.
    const terms = query.toLowerCase().split(",").map(t => t.trim()).filter(Boolean);
    if (terms.length === 0) terms.push("");

    document.querySelectorAll(".pokemon-card").forEach((card, index) => {

        // -------------------------
        // COLLECTION-SPECIFIC FILTERS
        // -------------------------
        // map card -> item using data-item-index when available
        // map card -> item using data-item-index when available
        const dataIndex = (card.dataset && card.dataset.itemIndex) ? Number(card.dataset.itemIndex) : index;
        const realItem = items[dataIndex];
        if (!realItem) {
            card.style.display = "none";
            return;
        }

        // Search box also matches each collection's "date" field (variant
        // for popfigures, date acquired/completed/released elsewhere — as
        // both the raw ISO string and "DD/MM/YYYY") and "custom" field
        // (franchise, or nationality for sleeves) — not just title/tags.
        // Every collection maps both fields to something meaningful, so
        // this applies universally rather than per-name.
        const rawDateField = (realItem[COLLECTION.fields.date] || "").toString().toLowerCase();
        const slashDateField = isoDateToSlashFormat(rawDateField);
        const title = realItem[COLLECTION.fields.title].toLowerCase();
        const tags = (realItem[COLLECTION.fields.tags] || []).map(tag => tag.toLowerCase());
        const customField = (realItem[COLLECTION.fields.custom] || "").toString().toLowerCase();
        const isUntagged = !realItem[COLLECTION.fields.tags] || realItem[COLLECTION.fields.tags].length === 0;

        let match2 = terms.some(q =>
            title.includes(q) ||
            tags.some(tag => tag.includes(q)) ||
            ((q === "untagged" || q === "no tags") && isUntagged) ||
            rawDateField.includes(q) || slashDateField.includes(q) ||
            customField.includes(q)
        );

        // Sleeves: nationality filter (mutually exclusive)
        if (COLLECTION.name === "sleeves" && selectedNationality !== null) {
            const nat = (realItem[COLLECTION.fields.custom] || "").toLowerCase();
            if (!nat.includes(selectedNationality)) match2 = false;
        }

        // Sleeves: Trainers / Items / Generations (see createCollectionFilters)
        if (COLLECTION.name === "sleeves") {
            if (filterSleeveTrainers && (
                SLEEVE_TRAINER_EXCLUDE.has(title) ||
                !tags.some(t => sleeveTrainerNames.has(t) || (t.includes("team") && t !== "tag team"))
            )) match2 = false;
            if (filterSleeveItems && !tags.some(t => t === "item")) match2 = false;
            if (selectedSleeveGens.size > 0 &&
                !tags.some(t => selectedSleeveGens.has(sleeveGenByName.get(t)))) match2 = false;
        }

        // Plushes: Plush Type filter (mutually exclusive)
        if (COLLECTION.name === "plushes" && selectedPlushType !== null) {
            if ((realItem[COLLECTION.fields.custom] || "").trim().toLowerCase() !== selectedPlushType.toLowerCase()) match2 = false;
        }

        // Popfigures: variant filter (mutually exclusive)
        if (COLLECTION.name === "popfigures" && selectedVariant !== null) {
            const variantTokens = (realItem[COLLECTION.fields.date] || "")
                .split(",")
                .map(v => v.trim().toLowerCase());
            if (!variantTokens.includes(selectedVariant)) match2 = false;
        }

        // Popfigures: franchise filter (mutually exclusive)
        if (COLLECTION.name === "popfigures" && selectedFranchise !== null) {
            if ((realItem[COLLECTION.fields.custom] || "") !== selectedFranchise) match2 = false;
        }

        // Popfigures: signed filter (based on the "signed" tag)
        if (COLLECTION.name === "popfigures" && filterSigned) {
            if (!isSignedPop(realItem)) match2 = false;
        }

        // Completions: Has DLC filter — items with at least one DLC actually attached
        if (COLLECTION.name === "completions" && filterHasDlc === true) {
            if (!(realItem.dlcs && realItem.dlcs.length > 0)) match2 = false;
        }

        // Completions: DLC Available filter — items tagged "dlc available"
        if (COLLECTION.name === "completions" && filterDlcAvailable) {
            const tags = realItem[COLLECTION.fields.tags] || [];
            const hasTag = Array.isArray(tags)
                ? tags.some(t => t.toLowerCase().trim() === "dlc available")
                : String(tags).toLowerCase().trim() === "dlc available";
            if (!hasTag) match2 = false;
        }

        // Missing Photos: only show items whose image failed to load
        if (filterMissingImage && !missingImageItems.has(realItem)) match2 = false;

        // Unnamed DLC: only show items with an auto-linked DLC still needing a name
        if (filterUnnamedDlc && !unnamedDlcItems.has(realItem)) match2 = false;

        card.style.display = match2 ? "block" : "none";
    });

    updateItemCount();
}

// =========================
// ITEM COUNT LABEL
// Mirrors the Pokédex page's "displayed" indicator — shown only while a
// search/filter is actually narrowing the grid, on both desktop (fixed
// top-right) and mobile (CSS repositions it into a bottom pill). Covers
// every collection page since the filter state variables it checks simply
// stay at their default on pages that don't use a given one.
// =========================
const itemCountLabel = document.createElement("div");
itemCountLabel.id = "item-count-label";
itemCountLabel.style.display = "none";
document.body.appendChild(itemCountLabel);

function hasActiveFilters() {
    return (
        searchInput.value.trim() !== "" ||
        selectedNationality !== null ||
        filterSleeveTrainers || filterSleeveItems || selectedSleeveGens.size > 0 ||
        filterHasDlc !== null ||
        filterDlcAvailable ||
        selectedVariant !== null ||
        selectedPlushType !== null ||
        selectedFranchise !== null ||
        filterSigned ||
        filterMissingImage ||
        filterUnnamedDlc
    );
}

function updateItemCount() {

    if (!hasActiveFilters()) {
        itemCountLabel.style.display = "none";
        return;
    }

    let count = 0;
    document.querySelectorAll(".pokemon-card").forEach(card => {
        if (card.style.display !== "none") count++;
    });

    const label = COLLECTION.name.charAt(0).toUpperCase() + COLLECTION.name.slice(1);
    itemCountLabel.textContent = `${label} displayed: ${count}`;
    itemCountLabel.style.display = "block";
    positionItemCountLabel();
}


untaggedBtn.addEventListener("click", () => {

    if (!untaggedBtn.classList.contains("active")) deactivateOtherTopButtons(untaggedBtn);

    const isActive = untaggedBtn.classList.toggle("active");

    if (isActive) {
        searchInput.value = "untagged";
        filterItems("untagged");
    } else {
        searchInput.value = "";
        filterItems("");
    }
});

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

    // Page Mode's DOM interleaves the left and right page row by row, so DOM
    // order isn't reading order. `items` is already in binder order, so its
    // indexes are — step through those instead.
    if (pageMode) visible.sort((a, b) => a - b);

    let pos = visible.indexOf(current);
    if (pos === -1) pos = 0;

    let nextPos = pos + offset;

    if (nextPos < 0)
        nextPos = visible.length - 1;

    if (nextPos >= visible.length)
        nextPos = 0;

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

// =========================
// SLEEVES: reorder same-date sleeves
// =========================
// `items` is date-sorted with a stable sort, so sleeves sharing a release date
// sit together in whatever order the array holds them — that array order is
// the binder order. Reordering = swapping neighbours inside that group, which
// can never move a sleeve past a different date.
function sleeveDateKey(item) {
    return parseDate(item[COLLECTION.fields.date]);
}

function sleeveHasDateMate(item) {
    const key = sleeveDateKey(item);
    return !!key && items.some(o => o !== item && sleeveDateKey(o) === key);
}

// Two stacked layers: the list (#reorder-overlay) stays open underneath while
// the single-date row (#reorder-row-overlay) sits on top. Closing the row
// returns to the list exactly as it was (scroll included).
function closeReorder() {
    closeReorderRow();
    const o = document.getElementById("reorder-overlay");
    if (o) o.remove();
}

function closeReorderRow() {
    const o = document.getElementById("reorder-row-overlay");
    if (o) o.remove();
}

function makeReorderOverlay(id, onClose) {
    const overlay = document.createElement("div");
    overlay.id = id;
    overlay.className = "reorder-overlay";
    const box = document.createElement("div");
    box.className = "reorder-box";
    overlay.appendChild(box);
    overlay.addEventListener("click", e => { if (e.target === overlay) onClose(); });
    const x = document.createElement("div");
    x.className = "modal-close-btn";
    x.textContent = "✕";
    x.addEventListener("click", onClose);
    box.appendChild(x);
    document.body.appendChild(overlay);
    return box;
}

// Every sleeve whose release date is shared with at least one other sleeve.
function fillReorderList(list) {
    list.innerHTML = "";
    items.filter(sleeveHasDateMate).forEach(item => {
        const card = document.createElement("div");
        card.className = "reorder-card";
        const img = document.createElement("img");
        setItemImage(img, item[COLLECTION.fields.title]);
        const name = document.createElement("div");
        name.textContent = item[COLLECTION.fields.title];
        const date = document.createElement("div");
        date.className = "reorder-date";
        date.textContent = formatDateDisplay(item[COLLECTION.fields.date]);
        card.append(img, name, date);
        card.addEventListener("click", () => showReorderRow(item));
        list.appendChild(card);
    });
}

function showReorderList() {
    closeReorder();
    const box = makeReorderOverlay("reorder-overlay", closeReorder);
    const h = document.createElement("h2");
    h.textContent = "Sleeves sharing a release date";
    const hint = document.createElement("p");
    hint.className = "reorder-hint";
    hint.textContent = "Click one to reorder everything released that day.";
    const list = document.createElement("div");
    list.className = "reorder-list";
    box.append(h, hint, list);
    fillReorderList(list);
}

// One line of every sleeve released on `anchor`'s date, with ◀ ▶ above each.
function showReorderRow(anchor) {
    closeReorderRow();
    const key = sleeveDateKey(anchor);
    const box = makeReorderOverlay("reorder-row-overlay", closeReorderRow);
    const h = document.createElement("h2");
    h.textContent = `Released ${formatDateDisplay(anchor[COLLECTION.fields.date])}`;
    box.appendChild(h);

    const group = items.filter(o => sleeveDateKey(o) === key);

    const row = document.createElement("div");
    row.className = "reorder-row";
    group.forEach((item, i) => {
        const cell = document.createElement("div");
        cell.className = "reorder-cell";

        const arrows = document.createElement("div");
        arrows.className = "reorder-arrows";
        const left = document.createElement("button");
        left.textContent = "◀";
        left.disabled = i === 0;
        left.addEventListener("click", () => moveSleeve(item, group[i - 1], anchor));
        const right = document.createElement("button");
        right.textContent = "▶";
        right.disabled = i === group.length - 1;
        right.addEventListener("click", () => moveSleeve(item, group[i + 1], anchor));
        arrows.append(left, right);

        const img = document.createElement("img");
        setItemImage(img, item[COLLECTION.fields.title]);
        const name = document.createElement("div");
        name.className = "reorder-name";
        name.textContent = item[COLLECTION.fields.title];

        cell.append(arrows, img, name);
        row.appendChild(cell);
    });
    box.appendChild(row);
}

function moveSleeve(a, b, anchor) {
    const i = items.indexOf(a), j = items.indexOf(b);
    if (i < 0 || j < 0) return;
    items[i] = b;
    items[j] = a;
    saveItems();
    renderItems();
    showReorderRow(anchor);

    // Refresh the list underneath in place so it matches, keeping its scroll.
    const list = document.querySelector("#reorder-overlay .reorder-list");
    if (list) {
        const scroller = list.closest(".reorder-box");
        const top = scroller.scrollTop;
        fillReorderList(list);
        scroller.scrollTop = top;
    }
}

// Sleeves: show/hide the name under each image (remembered per browser).
const titlesBtn = document.getElementById("titles-btn");
if (titlesBtn) {
    const setTitles = on => {
        document.body.classList.toggle("show-sleeve-titles", on);
        titlesBtn.classList.toggle("active-mode", on);
        try { localStorage.setItem("sleeveTitles", on ? "1" : "0"); } catch (e) {}
    };
    let saved = false;
    try { saved = localStorage.getItem("sleeveTitles") === "1"; } catch (e) {}
    setTitles(saved);
    titlesBtn.addEventListener("click", () =>
        setTitles(!document.body.classList.contains("show-sleeve-titles")));
}

const reorderMenuBtn = document.getElementById("reorder-btn");
if (reorderMenuBtn) reorderMenuBtn.addEventListener("click", showReorderList);

if (document.body.classList.contains("completions-page")) {

    // Admin-only — same gate as the GitHub auto-export on the Export button,
    // since only the site owner should be triggering GitHub API calls /
    // rewriting item data. Reacts live (not just once at load) since the
    // bottom-right widget can sign in/out without a page reload. Toggles
    // visibility rather than display (see #scan-dlc-btn in style.css) —
    // this can't resolve synchronously (it waits on a Firebase round-trip),
    // and #page-controls is a centered flex row, so popping the button in
    // via display would shift every other button over to re-center around
    // it; reserving its space from the start avoids that reflow.
    const scanDlcBtn = document.getElementById("scan-dlc-btn");
    if (scanDlcBtn) {
        // Start from what this browser last saw (written by admin-auth.js /
        // data-store.js) so the button is there with the other controls
        // instead of appearing after the Firebase round-trip.
        try {
            if (localStorage.getItem("adminSignedInHint") === "1") scanDlcBtn.style.visibility = "visible";
        } catch (e) {}
        adminAuthReady.then(({ onAdminStateChange }) => {
            onAdminStateChange(isAdmin => {
                scanDlcBtn.style.visibility = isAdmin ? "visible" : "hidden";
            });
        });
    }

    scanDlcBtn?.addEventListener("click", async () => {

        scanDlcBtn.disabled = true;
        scanDlcBtn.textContent = "Scanning...";

        try {
            const added = await scanForNewDlcImages();

            alert(added > 0
                ? `Linked ${added} new DLC image(s). Hit Export to push the update to GitHub.`
                : "No new DLC images found.");

        } catch (err) {
            console.error("DLC scan failed:", err);
            alert("Scan failed — GitHub may be unreachable or rate-limited. Check console for details.");
        } finally {
            scanDlcBtn.disabled = false;
            scanDlcBtn.textContent = "Scan for DLCs";
        }
    });

    // Renaming an unnamed (scanned) DLC — a custom modal rather than
    // prompt(), since a native prompt() blocks before the browser is
    // guaranteed to have painted the zoomed image behind it (Chrome/Firefox
    // don't promise a repaint just because the mutation happened first in
    // the same tick), so the "enlarge, then let me type the name" sequence
    // wasn't actually reliable. Everything here is normal DOM, so the image
    // is already visible by the time the input is usable.
    // (renameDlcModal/Image/Input/Context are declared at top-of-file scope
    // — openModal()'s "Name this DLC" button, defined earlier in this file,
    // needs to reach them too.)
    function closeRenameDlcModal() {
        renameDlcModal.classList.add("hidden");
        renameDlcContext = null;
    }

    document.getElementById("save-rename-dlc").addEventListener("click", () => {

        if (!renameDlcContext) return;

        const newName = renameDlcInput.value.trim();
        if (!newName) return;

        const { entry, item, index } = renameDlcContext;

        const numberPrefix = (item[COLLECTION.fields.title].match(/^(\d+)\./) || [])[1];
        entry.name = numberPrefix ? `${numberPrefix}. ${newName}` : newName;
        entry.verified = true;

        saveItems();
        refreshUnnamedDlcFilter();

        closeRenameDlcModal();
        openModal(index);
    });

    document.getElementById("cancel-rename-dlc").addEventListener("click", closeRenameDlcModal);

    renameDlcModal.addEventListener("click", (e) => {
        if (e.target === renameDlcModal) closeRenameDlcModal();
    });

    renameDlcInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            document.getElementById("save-rename-dlc").click();
        }
    });

    const addDlcBtn = document.getElementById("add-dlc-btn");
    const dlcModal = document.getElementById("add-dlc-modal");

    const dlcNameInput = document.getElementById("dlc-name");

    let currentDlcItem = null;

    addDlcBtn.addEventListener("click", () => {

        currentDlcItem = modalOverlay.dataset.index;

        dlcNameInput.value = "";

        dlcModal.classList.remove("hidden");
    });

    dlcNameInput.addEventListener("input", () => {

        dlcError.classList.add("hidden");
        dlcError.textContent = "";

    });

    document.getElementById("save-dlc").addEventListener("click", () => {

        const name = dlcNameInput.value.trim();

        if (!name) {
            dlcError.textContent = "Please enter a DLC name.";
            dlcError.classList.remove("hidden");
            return;
        }

        const { base, tryFormats } = getItemImagePath(name);

        let i = 0;

        const tryNext = () => {

            if (i >= tryFormats.length) {
                dlcError.textContent = "No matching image found for that DLC name.";
                dlcError.classList.remove("hidden");
                return;
            }

            const img = new Image();

            img.onload = () => {

                const item = items[currentDlcItem];

                item.dlcs = item.dlcs || [];
                item.dlcs.push(name);

                // "dlc available" flags a completion as having a DLC still
                // to add — now that one has actually been added, ask
                // whether it's still accurate rather than silently leaving
                // a stale tag behind.
                const tags = item[COLLECTION.fields.tags] || [];
                const hasDlcAvailableTag = tags.some(t => t.toLowerCase().trim() === "dlc available");

                if (hasDlcAvailableTag && confirm('Remove the "DLC available" tag from this completion?')) {
                    item[COLLECTION.fields.tags] = tags.filter(t => t.toLowerCase().trim() !== "dlc available");
                }

                saveItems();

                dlcError.classList.add("hidden");
                dlcModal.classList.add("hidden");

                openModal(currentDlcItem);
            };

            img.onerror = () => {
                i++;
                tryNext();
            };

            img.src = `${COLLECTION.imageFolder}/${base}${tryFormats[i]}`;
        };

        tryNext();
    });

    // Quick way to flag "I know this has DLC, I just haven't added it yet"
    // without opening Edit Completion and retyping the whole tags list.
    document.getElementById("mark-dlc-available-btn")?.addEventListener("click", () => {

        const index = modalOverlay.dataset.index;
        if (index === undefined) return;

        const item = items[index];
        const tags = item[COLLECTION.fields.tags] || [];

        if (tags.some(t => t.toLowerCase().trim() === "dlc available")) {
            alert('Already tagged "DLC available".');
            return;
        }

        item[COLLECTION.fields.tags] = [...tags, "DLC available"];
        saveItems();
        openModal(index);
    });

    document.getElementById("cancel-dlc").addEventListener("click", () => {
        dlcModal.classList.add("hidden");
    });


    document.getElementById("delete-dlcs-btn").addEventListener("click", () => {

        console.log("🟢 [DELETE DLC CLICKED]");

        console.log("modalOverlay.dataset.index =", modalOverlay.dataset.index);
        console.log("items length =", items.length);

        const index = modalOverlay.dataset.index;
        if (index === undefined) return;

        currentDeleteItem = items[index];

        deleteDlcList.innerHTML = "";
        selectedDlcIndex = null;

        (currentDeleteItem.dlcs || []).forEach((entry, i) => {

            const name = dlcDisplayName(entry);

            const btn = document.createElement("div");
            btn.textContent = name;
            btn.classList.add("tag-pill");

            btn.style.cursor = "pointer";

            btn.addEventListener("click", () => {

                console.log("🟡 DLC selected:", name, i);

                document.querySelectorAll("#delete-dlc-list .tag-pill")
                    .forEach(el => el.style.outline = "none");

                btn.style.outline = "2px solid red";
                selectedDlcIndex = i;

                console.log("selectedDlcIndex =", selectedDlcIndex);
            });

            deleteDlcList.appendChild(btn);
        });

        console.log("opening modal...");
        deleteDlcModal.classList.remove("hidden");
    });

    document.getElementById("cancel-delete-dlc").addEventListener("click", () => {
        deleteDlcModal.classList.add("hidden");
    });


    document.getElementById("confirm-delete-dlc").addEventListener("click", () => {

        if (selectedDlcIndex === null) return;

        const item = currentDeleteItem;

        item.dlcs.splice(selectedDlcIndex, 1);

        saveItems();
        refreshUnnamedDlcFilter();

        deleteDlcModal.classList.add("hidden");

        openModal(items.indexOf(item));
    });

    // Reordering — dlcs display in array order, so this just needs to move
    // an entry earlier/later in that same array. Applies immediately on
    // each arrow click (rather than a staged preview/confirm like Delete)
    // since it's trivially reversible by just clicking the other arrow.
    const reorderDlcModal = document.getElementById("reorder-dlc-modal");
    const reorderDlcList = document.getElementById("reorder-dlc-list");

    let reorderDlcItemIndex = null;

    function renderReorderDlcList() {

        reorderDlcList.innerHTML = "";

        const item = items[reorderDlcItemIndex];
        const dlcs = item.dlcs || [];

        if (dlcs.length === 0) {
            const empty = document.createElement("div");
            empty.id = "reorder-dlc-empty";
            empty.textContent = "No DLCs yet.";
            reorderDlcList.appendChild(empty);
            return;
        }

        dlcs.forEach((entry, i) => {

            const row = document.createElement("div");
            row.classList.add("reorder-dlc-row");

            const img = document.createElement("img");
            img.loading = "lazy";
            setItemImage(img, dlcImageKey(entry));
            img.classList.add("reorder-dlc-thumb");

            const name = document.createElement("span");
            name.classList.add("reorder-dlc-name");
            name.textContent = dlcDisplayName(entry);

            const upBtn = document.createElement("button");
            upBtn.classList.add("reorder-dlc-move-btn");
            upBtn.textContent = "▲";
            upBtn.disabled = i === 0;
            upBtn.addEventListener("click", () => moveDlc(i, i - 1));

            const downBtn = document.createElement("button");
            downBtn.classList.add("reorder-dlc-move-btn");
            downBtn.textContent = "▼";
            downBtn.disabled = i === dlcs.length - 1;
            downBtn.addEventListener("click", () => moveDlc(i, i + 1));

            row.appendChild(img);
            row.appendChild(name);
            row.appendChild(upBtn);
            row.appendChild(downBtn);
            reorderDlcList.appendChild(row);
        });
    }

    function moveDlc(from, to) {

        const item = items[reorderDlcItemIndex];
        const [entry] = item.dlcs.splice(from, 1);
        item.dlcs.splice(to, 0, entry);

        saveItems();
        renderReorderDlcList();
        openModal(reorderDlcItemIndex);
    }

    document.getElementById("reorder-dlcs-btn").addEventListener("click", () => {

        const index = modalOverlay.dataset.index;
        if (index === undefined) return;

        reorderDlcItemIndex = index;
        renderReorderDlcList();

        reorderDlcModal.classList.remove("hidden");
    });

    document.getElementById("close-reorder-dlc").addEventListener("click", () => {
        reorderDlcModal.classList.add("hidden");
    });

    reorderDlcModal.addEventListener("click", (e) => {
        if (e.target === reorderDlcModal) reorderDlcModal.classList.add("hidden");
    });
}

if (imagePrevBtn) {
    imagePrevBtn.addEventListener("click", e => {

        e.stopPropagation();

        if (currentImages.length <= 1) return;

        currentImageIndex--;

        if (currentImageIndex < 0)
            currentImageIndex = currentImages.length - 1;

        setItemImage(modalImage, currentImages[currentImageIndex]);

        modalTitle.textContent =
            `${items[modalOverlay.dataset.index][COLLECTION.fields.title]} (${currentImageIndex + 1}/${currentImages.length})`;
    });
}

if (imageNextBtn) {
    imageNextBtn.addEventListener("click", e => {

        e.stopPropagation();

        if (currentImages.length <= 1) return;

        currentImageIndex++;

        if (currentImageIndex >= currentImages.length)
            currentImageIndex = 0;

        setItemImage(modalImage, currentImages[currentImageIndex]);

        modalTitle.textContent =
            `${items[modalOverlay.dataset.index][COLLECTION.fields.title]} (${currentImageIndex + 1}/${currentImages.length})`;
    });
}

if (dlcImageEl) {
    dlcImageEl.addEventListener("click", () => {

        const index = modalOverlay.dataset.index;
        const item = items[index];
        const dlcs = item.dlcs || [];
        if (dlcs.length === 0) return;

        zoomedFromDlc = true;
        if (zoomDlcPrevBtn) {
            zoomDlcPrevBtn.classList.remove("hidden");
            zoomDlcPrevBtn.disabled = dlcs.length <= 1;
        }
        if (zoomDlcNextBtn) {
            zoomDlcNextBtn.classList.remove("hidden");
            zoomDlcNextBtn.disabled = dlcs.length <= 1;
        }

        setItemImage(zoomImage, dlcImageKey(dlcs[currentDlcIndex]));
        imageZoomOverlay.classList.remove("hidden");
    });
}

if (zoomDlcPrevBtn) {
    zoomDlcPrevBtn.addEventListener("click", e => {

        e.stopPropagation();

        if (!zoomedFromDlc) return;

        const index = modalOverlay.dataset.index;
        const item = items[index];
        const dlcs = item.dlcs || [];
        if (dlcs.length <= 1) return;

        currentDlcIndex--;
        if (currentDlcIndex < 0) currentDlcIndex = dlcs.length - 1;

        renderDlcCarousel(item, index);
        // Resolved independently via setItemImage() (same fallback-through-
        // extensions chain as the small carousel image) rather than copying
        // dlcImageEl.src straight after renderDlcCarousel() sets it — that
        // copy would grab whichever extension gets tried first, even if
        // it's about to fail and get swapped for the right one a moment
        // later by dlcImageEl's own onerror handler.
        setItemImage(zoomImage, dlcImageKey(dlcs[currentDlcIndex]));
    });
}

if (zoomDlcNextBtn) {
    zoomDlcNextBtn.addEventListener("click", e => {

        e.stopPropagation();

        if (!zoomedFromDlc) return;

        const index = modalOverlay.dataset.index;
        const item = items[index];
        const dlcs = item.dlcs || [];
        if (dlcs.length <= 1) return;

        currentDlcIndex++;
        if (currentDlcIndex >= dlcs.length) currentDlcIndex = 0;

        renderDlcCarousel(item, index);
        setItemImage(zoomImage, dlcImageKey(dlcs[currentDlcIndex]));
    });
}

if (dlcPrevBtn) {
    dlcPrevBtn.addEventListener("click", e => {

        e.stopPropagation();

        const index = modalOverlay.dataset.index;
        const item = items[index];
        const dlcs = item.dlcs || [];
        if (dlcs.length <= 1) return;

        currentDlcIndex--;
        if (currentDlcIndex < 0) currentDlcIndex = dlcs.length - 1;

        renderDlcCarousel(item, index);
    });
}

if (dlcNextBtn) {
    dlcNextBtn.addEventListener("click", e => {

        e.stopPropagation();

        const index = modalOverlay.dataset.index;
        const item = items[index];
        const dlcs = item.dlcs || [];
        if (dlcs.length <= 1) return;

        currentDlcIndex++;
        if (currentDlcIndex >= dlcs.length) currentDlcIndex = 0;

        renderDlcCarousel(item, index);
    });
}

const toggleBtn = document.getElementById("toggle-front-image");

if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {

        if (!useUnboxedImage) deactivateOtherTopButtons(toggleBtn);

        useUnboxedImage = !useUnboxedImage;

        toggleBtn.classList.toggle("active", useUnboxedImage);
        toggleBtn.textContent = frontToggleLabel(useUnboxedImage);

        renderItems();
    });
}

if (toggleGlowBtn) {
    toggleGlowBtn.addEventListener("click", () => {
        useGlowImage = !useGlowImage;

        toggleGlowBtn.classList.toggle("active", useGlowImage);
        toggleGlowBtn.textContent = useGlowImage ? "Show Normal" : "Show Glowing";

        renderItems();
    });
}

const signedFilterBtn = document.getElementById("signed-filter");

if (signedFilterBtn) {
    signedFilterBtn.addEventListener("click", () => {

        if (!filterSigned) deactivateOtherTopButtons(signedFilterBtn);

        filterSigned = !filterSigned;

        signedFilterBtn.classList.toggle("active", filterSigned);

        renderItems();
    });
}

const modalCloseBtn = document.getElementById("modal-close");
if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", () => {
        modalOverlay.classList.add("hidden");
    });
}

// =========================
// STATS MODAL
// Page-specific stats gated on COLLECTION.name — the trigger/modal elements
// only exist in the HTML of the pages that need them (sleeves, completions,
// popfigures), so everything here is guarded with `if` checks.
// =========================
const statsBtn = document.getElementById("stats-btn");
const statsModal = document.getElementById("stats-modal");
const statsModalBody = document.getElementById("stats-modal-body");
const statsModalClose = document.getElementById("stats-modal-close");

const statsDetailModal = document.getElementById("stats-detail-modal");
const statsDetailModalBody = document.getElementById("stats-detail-modal-body");
const statsDetailModalTitle = document.getElementById("stats-detail-modal-title");
const statsDetailModalClose = document.getElementById("stats-detail-modal-close");

let fullPokemonNameList = null;

async function getFullPokemonNameList() {
    if (!fullPokemonNameList) {
        fullPokemonNameList = await fetch("../fullPokemonList.json").then(res => res.json());
    }
    return fullPokemonNameList;
}

function normalizeStatsTag(name) {
    return (name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function escapeStatsHtml(text) {
    const div = document.createElement("div");
    div.textContent = text ?? "";
    return div.innerHTML;
}

function renderStatsRows(rows) {
    return rows.map(([label, value]) =>
        `<div class="stats-row"><span>${label}</span><span class="stats-value">${value}</span></div>`
    ).join("");
}

function renderStats() {

    if (COLLECTION.name === "sleeves") {

        const total = items.length;
        const counts = { eng: 0, jpn: 0, chn: 0 };
        // Sleeves whose Nationality matches none of the three codes (blank,
        // or a typo'd value) — without this row they silently drop out and
        // the three rows no longer add up to the total.
        const unrecognised = [];

        items.forEach(item => {
            const nat = (item[COLLECTION.fields.custom] || "").toLowerCase();
            const matched = ["eng", "jpn", "chn"].filter(key => nat.includes(key));
            matched.forEach(key => counts[key]++);
            if (matched.length === 0) unrecognised.push(item);
        });

        const rows = [
            ["English", `${counts.eng} / ${total}`],
            ["Japanese", `${counts.jpn} / ${total}`],
            ["Chinese", `${counts.chn} / ${total}`]
        ];
        if (unrecognised.length) {
            rows.push(["Unknown", `${unrecognised.length} / ${total}`]);
        }

        const unrecognisedList = unrecognised.length
            ? `<p class="stats-note">Sleeves with an unrecognised Nationality:</p>
               <ul class="stats-note">${unrecognised.map(item =>
                   `<li>${escapeStatsHtml(item[COLLECTION.fields.title])} — “${escapeStatsHtml(item[COLLECTION.fields.custom] || "blank")}”</li>`
               ).join("")}</ul>`
            : "";

        statsModalBody.innerHTML = `
            <div class="stats-section">
                <h3>By Nationality</h3>
                ${renderStatsRows(rows)}
                ${unrecognisedList}
            </div>
            <button id="stats-featured-pokemon-btn" class="item-action-btn stats-detail-btn">View Featured Pokémon</button>
        `;

        const featuredBtn = document.getElementById("stats-featured-pokemon-btn");
        if (featuredBtn) featuredBtn.addEventListener("click", renderFeaturedPokemonDetail);

    } else if (COLLECTION.name === "completions") {

        const total = items.length;

        const dlcDone = items.filter(item =>
            (item[COLLECTION.fields.tags] || []).some(t => t.toLowerCase().trim() === "dlc")
        ).length;

        const dlcToDo = items.filter(item =>
            (item[COLLECTION.fields.tags] || []).some(t => t.toLowerCase().trim() === "dlc available")
        ).length;

        const totalDlcs = items.reduce((sum, item) => sum + (item.dlcs || []).length, 0);

        statsModalBody.innerHTML = `
            <div class="stats-section">
                <h3>Overview</h3>
                ${renderStatsRows([["Total Completions", total]])}
            </div>
            <div class="stats-section">
                <h3>DLC</h3>
                ${renderStatsRows([
                    ["DLC Games Done", `${dlcDone} / ${total}`],
                    ["DLC Still To Do", `${dlcToDo} / ${total}`],
                    ["Total DLCs Completed", `${totalDlcs} / ${total}`]
                ])}
            </div>
            <button id="stats-franchise-btn" class="item-action-btn stats-detail-btn">View Franchise Breakdown</button>
        `;

        const franchiseBtn = document.getElementById("stats-franchise-btn");
        if (franchiseBtn) franchiseBtn.addEventListener("click", renderFranchiseDetail);

    } else if (COLLECTION.name === "popfigures") {

        const total = items.length;
        const variantCounts = {};

        items.forEach(item => {
            (item[COLLECTION.fields.date] || "")
                .split(",")
                .map(v => v.trim())
                .filter(Boolean)
                .forEach(v => {
                    variantCounts[v] = (variantCounts[v] || 0) + 1;
                });
        });

        const signedCount = items.filter(isSignedPop).length;

        const rows = Object.keys(variantCounts)
            .sort((a, b) => variantCounts[b] - variantCounts[a])
            .map(v => [v, `${variantCounts[v]} / ${total}`]);

        rows.push(["Signed", `${signedCount} / ${total}`]);

        statsModalBody.innerHTML = `
            <div class="stats-section">
                <h3>By Type</h3>
                ${renderStatsRows(rows)}
            </div>
        `;
    }
}

// Sleeves: cross-references each sleeve's tags against the master Pokémon
// name list (normalized the same way card/sprite filenames are) so only
// tags that are actually Pokémon names get counted, not descriptor tags
// like "etb" or "ultra pro".
async function renderFeaturedPokemonDetail() {

    statsDetailModalTitle.textContent = "Featured Pokémon";
    statsDetailModalBody.innerHTML = "<p>Loading…</p>";
    statsDetailModal.classList.remove("hidden");

    const pokemonList = await getFullPokemonNameList();
    const pokemonByNormalizedName = new Map(pokemonList.map(p => [normalizeStatsTag(p.name), p.name]));

    const counts = new Map();

    items.forEach(item => {
        (item[COLLECTION.fields.tags] || []).forEach(tag => {
            const canonicalName = pokemonByNormalizedName.get(normalizeStatsTag(tag));
            if (!canonicalName) return;
            counts.set(canonicalName, (counts.get(canonicalName) || 0) + 1);
        });
    });

    const total = items.length;

    const rows = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([name, count]) => [name, `${count} / ${total}`]);

    statsDetailModalBody.innerHTML = rows.length
        ? renderStatsRows(rows)
        : "<p>No Pokémon found in sleeve tags.</p>";
}

function renderFranchiseDetail() {

    statsDetailModalTitle.textContent = "Franchise Breakdown";

    const counts = new Map();

    items.forEach(item => {
        const franchise = item[COLLECTION.fields.custom];
        if (!franchise) return;
        counts.set(franchise, (counts.get(franchise) || 0) + 1);
    });

    const total = items.length;

    const rows = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([name, count]) => [name, `${count} / ${total}`]);

    statsDetailModalBody.innerHTML = rows.length
        ? renderStatsRows(rows)
        : "<p>No franchises found.</p>";

    statsDetailModal.classList.remove("hidden");
}

if (statsBtn) {
    statsBtn.addEventListener("click", () => {
        renderStats();
        statsModal.classList.remove("hidden");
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

if (statsDetailModalClose) {
    statsDetailModalClose.addEventListener("click", () => {
        statsDetailModal.classList.add("hidden");
    });
}

if (statsDetailModal) {
    statsDetailModal.addEventListener("click", (e) => {
        if (e.target === statsDetailModal) statsDetailModal.classList.add("hidden");
    });
}

// =========================
// MOBILE FILTER POP-OUT
// On mobile, the real filter controls (Untagged, the sleeves/
// completions filter sidebar) are relocated into a pop-out panel
// instead of being hidden entirely, then moved back to their normal
// desktop spot if the window grows back past the mobile breakpoint.
// =========================

const syncMobileFilterPopout = createMobilePopout({
    toggleId: "mobile-filter-toggle",
    icon: "⚙",
    top: 116,
    heading: "Filters",
    elementIds: ["untagged-filter", "game-filter-container"]
});

// =========================
// CONTROLS FIRST, ITEMS LATER
// Every button and filter is built right away, before the data arrives, so
// nothing pops in one after another while items are still loading. They are
// laid out from this device's last saved copy of the items (localStorage) and
// corrected by refreshControlsForData() once the real data is in. Has to be
// last in the file: it touches consts (e.g. syncMobileFilterPopout) declared
// above.
// =========================
let builtPopfigureSignature = "";

function popfigureFilterSignature() {
    if (COLLECTION.name !== "popfigures") return "";
    const variants = new Set();
    const franchises = new Set();
    items.forEach(item => {
        (item[COLLECTION.fields.date] || "").split(",").map(v => v.trim()).filter(Boolean).forEach(v => variants.add(v));
        if (item[COLLECTION.fields.custom]) franchises.add(item[COLLECTION.fields.custom]);
    });
    return [...variants].sort().join("|") + "##" + [...franchises].sort().join("|");
}

function refreshControlsForData() {
    if (COLLECTION.name === "popfigures" && popfigureFilterSignature() !== builtPopfigureSignature) {
        // The variant/franchise rows are made from the data and it differs from
        // the copy they were built from — rebuild them (the tag controls live
        // inside the sidebar, so put them back on the page first).
        const tagControls = document.getElementById("popfigure-controls");
        if (tagControls) document.body.appendChild(tagControls);
        const old = document.getElementById("game-filter-container");
        if (old) old.remove();
    }
    createCollectionFilters();
    builtPopfigureSignature = popfigureFilterSignature();

    detectUnnamedDlcs();
    if (unnamedDlcItems.size > 0) addUnnamedDlcButton();
    else removeUnnamedDlcButton();

    adjustFilterSidebarWidth();
}

(function buildControlsEarly() {
    try {
        const raw = localStorage.getItem(COLLECTION.storageKey);
        const saved = raw ? JSON.parse(raw) : null;
        if (Array.isArray(saved)) items = saved;
    } catch (e) { /* no usable copy: controls that depend on data fill in later */ }

    updateModeUI();
    createCollectionFilters();
    builtPopfigureSignature = popfigureFilterSignature();

    detectUnnamedDlcs();
    if (unnamedDlcItems.size > 0) addUnnamedDlcButton();

    let hint = false;
    try { hint = localStorage.getItem(MISSING_PHOTOS_HINT_KEY) === "1"; } catch (e) {}
    if (hint) addMissingPhotosButton();
})();
