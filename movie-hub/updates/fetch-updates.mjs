// Builds updates.json ("recently added" + "leaving soon" films on my streaming
// services) from the Movie of the Night Streaming Availability API. Run weekly
// by .github/workflows/movie-updates.yml — see docs/movie-hub.md.
//
//   MOTN_API_KEY=... node fetch-updates.mjs updates.json
//
// If the output file already exists it's treated as the previous run, so only
// newly added films are requested (the free plan is 1,000 requests a month).

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const API = 'https://api.movieofthenight.com/v4/changes';
const COUNTRY = 'gb';
// Sky Cinema isn't a service in this API; its films are tracked through NOW.
// Listed in priority order: a film on several of these is shown under the first.
export const SERVICES = {
    netflix: 'Netflix',
    prime: 'Prime Video',
    disney: 'Disney+',
    hbo: 'HBO Max',
    itvx: 'ITVX',
    now: 'Sky / NOW'
};
const CATALOGS = 'netflix,prime.subscription,prime.free,disney,hbo,itvx,now';
const DAY = 86400;
const WINDOW_DAYS = 30;
const MAX_PAGES = 60;
// Bump when the listing rules change, so older saved entries are rebuilt.
const RULES = 3;

// Included with a subscription (or free) — not rent, buy, or an extra
// channel. NOW sells its film membership as an add-on, so that one counts.
function isIncluded(option) {
    const id = option?.service?.id;
    if (!(id in SERVICES)) return false;
    if (option.type === 'subscription' || option.type === 'free') return true;
    return id === 'now' && option.type === 'addon';
}

async function fetchChanges(changeType, key, extra = {}) {
    const changes = [];
    const shows = {};
    let cursor;

    for (let page = 0; page < MAX_PAGES; page++) {
        const params = new URLSearchParams({
            country: COUNTRY,
            change_type: changeType,
            item_type: 'show',
            show_type: 'movie',
            catalogs: CATALOGS,
            ...extra
        });
        if (cursor) params.set('cursor', cursor);

        const res = await fetch(`${API}?${params}`, { headers: { 'X-API-Key': key } });
        if (!res.ok) throw new Error(`${changeType} request failed (${res.status}): ${await res.text()}`);
        const data = await res.json();

        changes.push(...(data.changes || []));
        Object.assign(shows, data.shows || {});
        if (!data.hasMore) break;
        cursor = data.nextCursor;
    }

    return { changes, shows };
}

const PRIORITY = Object.keys(SERVICES);
const rank = service => PRIORITY.indexOf(service);

function filmInfo(show) {
    return {
        id: show.id,
        title: show.title,
        originalTitle: show.originalTitle || null,
        year: show.releaseYear || null,
        poster: show.imageSet?.verticalPoster?.w240 || null
    };
}

// Only films new to me: one that another of my services already had (before
// this batch of additions) isn't listed again.
export function buildAdded({ changes, shows }, previous, now) {
    const byId = new Map(previous.map(f => [f.id, f]));
    const additions = changes.filter(c =>
        shows[c.showId] && isIncluded({ service: c.service, type: c.streamingOptionType }));

    for (const change of additions) {
        const show = shows[change.showId];
        const listed = byId.get(show.id);
        const justAdded = new Set(additions.filter(c => c.showId === change.showId).map(c => c.service.id));
        if (listed) justAdded.add(listed.service);
        const alreadyHad = (show.streamingOptions?.[COUNTRY] || [])
            .some(o => isIncluded(o) && !justAdded.has(o.service.id));
        if (alreadyHad || (listed && rank(listed.service) <= rank(change.service.id))) continue;

        byId.set(show.id, {
            ...filmInfo(show),
            service: change.service.id,
            date: change.timestamp || now,
            link: change.link || null
        });
    }

    return [...byId.values()]
        .filter(f => f.date >= now - WINDOW_DAYS * DAY)
        .sort((a, b) => b.date - a.date);
}

// A film only counts as leaving if every one of my services that has it is
// losing it — anything staying on another of them isn't going to be missed.
export function buildLeaving({ changes, shows }, now) {
    const horizon = now + 31 * DAY;
    const expiring = new Map(); // "showId|service" -> change

    for (const change of changes) {
        if (isIncluded({ service: change.service, type: change.streamingOptionType })) {
            expiring.set(`${change.showId}|${change.service.id}`, change);
        }
    }

    const films = [];

    for (const showId of new Set(changes.map(c => c.showId))) {
        const show = shows[showId];
        if (!show) continue;

        const mine = (show.streamingOptions?.[COUNTRY] || []).filter(isIncluded);
        const leaving = new Map(); // service -> { date, link }
        let staying = false;

        for (const option of mine) {
            const service = option.service.id;
            const change = expiring.get(`${showId}|${service}`);
            const soon = change || (option.expiresSoon && !(option.expiresOn > horizon));
            if (!soon) { staying = true; break; }
            leaving.set(service, {
                date: change?.timestamp || option.expiresOn || null,
                link: change?.link || option.link || null
            });
        }
        if (staying) continue;

        // Expiring changes the show's own option list didn't include.
        for (const [key, change] of expiring) {
            const [id, service] = key.split('|');
            if (id === showId && !leaving.has(service)) {
                leaving.set(service, { date: change.timestamp || null, link: change.link || null });
            }
        }
        if (leaving.size === 0) continue;

        // Named after the highest-priority service, but dated by the last of
        // my services to drop it, since that's when it's really gone. An
        // unknown date could be the last, so it's treated as such.
        const dates = [...leaving.values()].map(l => l.date ?? Infinity);
        const last = Math.max(...dates);
        if (last < now) continue;

        const service = [...leaving.keys()].sort((a, b) => rank(a) - rank(b))[0];
        films.push({
            ...filmInfo(show),
            service,
            date: last === Infinity ? null : last,
            link: leaving.get(service).link
        });
    }

    return films.sort((a, b) => (a.date ?? Infinity) - (b.date ?? Infinity));
}

async function main() {
    const key = process.env.MOTN_API_KEY;
    const out = process.argv[2] || 'updates.json';
    if (!key) throw new Error('MOTN_API_KEY is not set');

    let previous = {};
    try {
        previous = JSON.parse(readFileSync(out, 'utf8'));
    } catch { /* first run */ }
    if (previous.rules !== RULES) previous = {};

    const now = Math.floor(Date.now() / 1000);
    // One day of overlap, and never further back than the API allows.
    const from = Math.max((previous.updated || 0) - DAY, now - WINDOW_DAYS * DAY);

    const added = await fetchChanges('new', key, { from: String(from), order_direction: 'desc' });
    const expiring = await fetchChanges('expiring', key, { include_unknown_dates: 'true' });

    const result = {
        updated: now,
        rules: RULES,
        services: SERVICES,
        added: buildAdded(added, previous.added || [], now),
        leaving: buildLeaving(expiring, now)
    };

    writeFileSync(out, JSON.stringify(result));
    console.log(`${result.added.length} recently added, ${result.leaving.length} leaving soon`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
