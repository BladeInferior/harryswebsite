# Movie Hub (picker wheel)

## "Films I can stream" filter (`movie-hub/wheel/wheel.js`)

Checked by default. A film passes if any TMDB GB-region `flatrate` or `free` provider name matches one of `MY_SUBSCRIPTION_PATTERNS`: Prime Video, Netflix, Disney+, ITVX, Sky Cinema, and HBO Max (added 2026-12-18; also matches TMDB's bare "Max" name). To add a service, add a regex there and update the label in `wheel.html`.

## Recently added / Leaving soon (`moviehub.html`, `movie-hub/updates/`)

Two rows of 3 posters, each with a "Full list" modal when there are more. They cover every film on my services, not just the watchlist. TMDB has no added/leaving dates, so the data comes from the Movie of the Night Streaming Availability API (`/v4/changes`, GB; free plan 1,000 requests a month; public display needs the credit line on the page).

- `.github/workflows/movie-updates.yml` runs `fetch-updates.mjs` every Friday (or by hand from the Actions tab) and force-pushes `updates.json` to the `movie-data` branch, which `updates.js` reads from `raw.githubusercontent.com`. `main` gets no bot commits.
- The API key is the repository secret `MOTN_API_KEY`. It never reaches the browser.
- Services: `SERVICES` / `CATALOGS` in `fetch-updates.mjs` (separate from the wheel's `MY_SUBSCRIPTION_PATTERNS`, so change both). The API has no Sky Cinema, so NOW stands in for it.
- "Recently added" keeps 30 days; each run only asks for what's new since the last one and merges it in.
- "Leaving soon" lists a film only when every one of my services that has it is losing it. Not every service announces leaving dates, so some films can go without appearing.
- GitHub pauses scheduled workflows after 60 days without repo activity; re-enable from the Actions tab.

