// "Recently added" and "Leaving soon" on the Movie Hub page. The data is built
// weekly by a GitHub Action (fetch-updates.mjs) — see docs/movie-hub.md.

const DATA_URL = 'https://raw.githubusercontent.com/BladeInferior/harryswebsite/movie-data/updates.json';
const PREVIEW_COUNT = 3;

const modal = document.getElementById('updates-modal');
const modalTitle = document.getElementById('updates-modal-title');
const modalList = document.getElementById('updates-modal-list');
const updatedLabel = document.getElementById('updates-updated');

function formatDate(seconds) {
    return new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function filmCard(film, services, verb) {
    const card = document.createElement(film.link ? 'a' : 'div');
    card.className = 'film-card';
    if (film.link) {
        card.href = film.link;
        card.target = '_blank';
        card.rel = 'noopener';
    }

    const poster = document.createElement('div');
    poster.className = 'film-poster';
    poster.textContent = '🎬';
    if (film.poster) {
        const img = document.createElement('img');
        img.src = film.poster;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => img.remove();
        poster.appendChild(img);
    }

    const title = document.createElement('div');
    title.className = 'film-title';
    title.textContent = film.year ? `${film.title} (${film.year})` : film.title;

    const meta = document.createElement('div');
    meta.className = 'film-meta';
    meta.textContent = `${services[film.service] || film.service} · ${verb} ${film.date ? formatDate(film.date) : 'soon'}`;

    card.append(poster, title, meta);
    return card;
}

function renderList(id, films, services, verb, heading, emptyText) {
    const section = document.getElementById(id);
    const grid = section.querySelector('.film-row');
    const button = section.querySelector('.full-list-btn');

    grid.innerHTML = '';
    if (films.length === 0) {
        grid.textContent = emptyText;
        return;
    }

    films.slice(0, PREVIEW_COUNT).forEach(f => grid.appendChild(filmCard(f, services, verb)));

    button.hidden = films.length <= PREVIEW_COUNT;
    button.textContent = `Full list (${films.length})`;
    button.onclick = () => {
        modalTitle.textContent = heading;
        modalList.replaceChildren(...films.map(f => filmCard(f, services, verb)));
        modal.hidden = false;
        modalList.scrollTop = 0;
    };
}

function closeModal() {
    modal.hidden = true;
}

document.getElementById('updates-modal-close').addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

async function loadUpdates() {
    try {
        const res = await fetch(DATA_URL, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        const data = await res.json();

        renderList('added-section', data.added, data.services, 'added',
            'Recently added', 'Nothing new in the last 30 days.');

        // A week-old file can still hold films that have since gone.
        const now = Date.now() / 1000;
        renderList('leaving-section', data.leaving.filter(f => !f.date || f.date > now), data.services, 'leaves',
            'Leaving soon', 'Nothing is about to leave all your services.');

        updatedLabel.textContent = `Updated ${formatDate(data.updated)}.`;
    } catch (err) {
        console.warn('Could not load streaming updates:', err);
        document.querySelectorAll('.film-row').forEach(el => {
            el.textContent = 'Streaming updates aren’t available yet.';
        });
    }
}

loadUpdates();
