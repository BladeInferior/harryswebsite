# Movie Hub (picker wheel)

## "Films I can stream" filter (`movie-hub/wheel/wheel.js`)

Checked by default. A film passes if any TMDB GB-region `flatrate` or `free` provider name matches one of `MY_SUBSCRIPTION_PATTERNS`: Prime Video, Netflix, Disney+, ITVX, Sky Cinema, and HBO Max (added 2026-12-18; also matches TMDB's bare "Max" name). To add a service, add a regex there and update the label in `wheel.html`.
