/* =====================================================================
   CineVerse — script.js   (no-backend, localStorage edition)

   Phases:
     0  Config + utilities
     1  Local Store: ratings, watchlist, favorites (localStorage-backed)
     2  Popular movies grid
     3  Hero
     4  Trending + Top Rated
     5  Movie detail modal
     6  Trailer button
     7  Cast row
     8  Search
     9  Recommendations (computed client-side from your ratings)
    10  Views: Home / Watchlist / Favorites / Recommended

   Open the browser console (F12) to follow each step's log output.
   ===================================================================== */

/* =====================================================================
   PHASE 0 — Config
   ===================================================================== */

// Paste your TMDB v3 API key here (free at https://www.themoviedb.org/settings/api)
const TMDB_API_KEY = "8265bd1679663a7ea12ac168da84d2e8";

const TMDB_BASE   = "https://api.themoviedb.org/3";
const IMG_POSTER  = "https://image.tmdb.org/t/p/w500";
const IMG_BACKDROP= "https://image.tmdb.org/t/p/original";
const IMG_PROFILE = "https://image.tmdb.org/t/p/w185";

const FALLBACK_POSTER = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300">
    <rect width="200" height="300" fill="#1d1d27"/>
    <text x="50%" y="50%" font-family="sans-serif" font-size="14"
      fill="#666" text-anchor="middle" dominant-baseline="middle">No Poster</text>
  </svg>`);
const FALLBACK_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90">
    <circle cx="45" cy="45" r="45" fill="#1d1d27"/>
    <circle cx="45" cy="36" r="14" fill="#444"/>
    <path d="M20,82 Q45,60 70,82 Z" fill="#444"/>
  </svg>`);

const DEMO_MOVIES = [
  { id: 27205, title: "Inception", vote_average: 8.4, release_date: "2010-07-15",
    poster_path: "/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg",
    backdrop_path: "/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg",
    overview: "A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea." },
  { id: 155, title: "The Dark Knight", vote_average: 8.5, release_date: "2008-07-16",
    poster_path: "/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
    backdrop_path: "/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg",
    overview: "Batman raises the stakes in his war on crime as the Joker wreaks havoc on Gotham." },
  { id: 157336, title: "Interstellar", vote_average: 8.4, release_date: "2014-11-05",
    poster_path: "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
    backdrop_path: "/pbrkL804c8yAv3zBZR4QPEafpAR.jpg",
    overview: "A team travels through a wormhole to ensure humanity's survival." },
  { id: 24428, title: "The Avengers", vote_average: 7.7, release_date: "2012-04-25",
    poster_path: "/RYMX2wcKCBAr24UyPD7xwmjaTn.jpg",
    backdrop_path: "/9BBTo63ANSmhC4e6r62OJFuK2GL.jpg",
    overview: "Earth's mightiest heroes must come together to stop Loki." },
  { id: 603, title: "The Matrix", vote_average: 8.2, release_date: "1999-03-30",
    poster_path: "/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg",
    backdrop_path: "/fNG7i7RqMErkcqhohV2a6cV1Ehy.jpg",
    overview: "A computer hacker learns about the true nature of his reality." },
  { id: 13, title: "Forrest Gump", vote_average: 8.5, release_date: "1994-06-23",
    poster_path: "/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg",
    backdrop_path: "/yE5d3BUhE8hCnkMUJOo1QDoOGNz.jpg",
    overview: "The history of the United States from the 1950s to the 70s through the eyes of an Alabama man." },
];

const log  = (phase, ...a) => console.log(`%c[${phase}]`, "color:#e50914;font-weight:bold", ...a);
const warn = (phase, ...a) => console.warn(`[${phase}]`, ...a);
const errl = (phase, ...a) => console.error(`[${phase}]`, ...a);

function esc(s) {
  return String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}

function tmdbURL(path, params = {}) {
  const url = new URL(TMDB_BASE + path);
  url.searchParams.set("api_key", TMDB_API_KEY);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  }
  return url.toString();
}

async function fetchJSON(url, { timeoutMs = 9000, ...rest } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, ...rest });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} — ${body.slice(0, 160)}`);
    }
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function hasValidKey() {
  return typeof TMDB_API_KEY === "string" &&
    TMDB_API_KEY.trim().length > 10 &&
    !TMDB_API_KEY.includes("YOUR_KEY");
}

// Toast
let _toastEl = null, _toastTimer = null;
function toast(msg, kind = "") {
  if (!_toastEl) {
    _toastEl = document.createElement("div");
    _toastEl.id = "toast";
    document.body.appendChild(_toastEl);
  }
  _toastEl.textContent = msg;
  _toastEl.className = "show " + kind;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { _toastEl.className = ""; }, 3000);
}

/* =====================================================================
   PHASE 1 — Local Store (localStorage)
   ---------------------------------------------------------------------
   ratings:   { [movieId]: numberInRange1to5 }
   watchlist: [ {id, title, poster_path, backdrop_path, vote_average,
                 release_date, overview, genre_ids?, addedAt}, ... ]
   favorites: [ {same shape}, ... ]
   ===================================================================== */
const Store = {
  KEY_RATINGS:   "cineverse_ratings",
  KEY_WATCHLIST: "cineverse_watchlist",
  KEY_FAVORITES: "cineverse_favorites",

  ratings: {},
  watchlist: [],
  favorites: [],

  load() {
    try { this.ratings   = JSON.parse(localStorage.getItem(this.KEY_RATINGS))   || {}; } catch { this.ratings = {}; }
    try { this.watchlist = JSON.parse(localStorage.getItem(this.KEY_WATCHLIST)) || []; } catch { this.watchlist = []; }
    try { this.favorites = JSON.parse(localStorage.getItem(this.KEY_FAVORITES)) || []; } catch { this.favorites = []; }
    log("STORE", `Loaded ${Object.keys(this.ratings).length} ratings, ${this.watchlist.length} on watchlist, ${this.favorites.length} favorites`);
  },
  _saveRatings()   { localStorage.setItem(this.KEY_RATINGS,   JSON.stringify(this.ratings)); },
  _saveWatchlist() { localStorage.setItem(this.KEY_WATCHLIST, JSON.stringify(this.watchlist)); },
  _saveFavorites() { localStorage.setItem(this.KEY_FAVORITES, JSON.stringify(this.favorites)); },

  // ---- Ratings ----
  rate(movieId, value) {
    const id = Number(movieId);
    if (!id) return;
    if (!value || value < 1 || value > 5) {
      delete this.ratings[id];
    } else {
      this.ratings[id] = Number(value);
    }
    this._saveRatings();
    log("RATING", `Movie ${id} → ${this.ratings[id] || "cleared"}`);
  },
  getRating(movieId) { return this.ratings[Number(movieId)] || 0; },

  // ---- Watchlist ----
  inWatchlist(movieId) { return this.watchlist.some(m => m.id === Number(movieId)); },
  addWatchlist(movie) {
    if (this.inWatchlist(movie.id)) return false;
    this.watchlist.unshift({...keepFields(movie), addedAt: Date.now()});
    this._saveWatchlist();
    log("WATCHLIST", `+ ${movie.title || movie.id}`);
    return true;
  },
  removeWatchlist(movieId) {
    const before = this.watchlist.length;
    this.watchlist = this.watchlist.filter(m => m.id !== Number(movieId));
    if (this.watchlist.length !== before) {
      this._saveWatchlist();
      log("WATCHLIST", `- ${movieId}`);
      return true;
    }
    return false;
  },
  toggleWatchlist(movie) {
    return this.inWatchlist(movie.id) ? !this.removeWatchlist(movie.id) : this.addWatchlist(movie);
  },
  clearWatchlist() { this.watchlist = []; this._saveWatchlist(); },

  // ---- Favorites ----
  inFavorites(movieId) { return this.favorites.some(m => m.id === Number(movieId)); },
  addFavorite(movie) {
    if (this.inFavorites(movie.id)) return false;
    this.favorites.unshift({...keepFields(movie), addedAt: Date.now()});
    this._saveFavorites();
    log("FAVORITES", `+ ${movie.title || movie.id}`);
    return true;
  },
  removeFavorite(movieId) {
    const before = this.favorites.length;
    this.favorites = this.favorites.filter(m => m.id !== Number(movieId));
    if (this.favorites.length !== before) {
      this._saveFavorites();
      log("FAVORITES", `- ${movieId}`);
      return true;
    }
    return false;
  },
  toggleFavorite(movie) {
    return this.inFavorites(movie.id) ? !this.removeFavorite(movie.id) : this.addFavorite(movie);
  },
  clearFavorites() { this.favorites = []; this._saveFavorites(); },
};

// Pick just the fields we want to persist (so we don't bloat localStorage)
function keepFields(m) {
  return {
    id: m.id,
    title: m.title || m.name || "",
    poster_path: m.poster_path || null,
    backdrop_path: m.backdrop_path || null,
    vote_average: m.vote_average || 0,
    release_date: m.release_date || "",
    overview: m.overview || "",
    genre_ids: m.genre_ids || (m.genres ? m.genres.map(g => g.id) : []),
    original_language: m.original_language || "",
  };
}

/* =====================================================================
   PHASE 2 — Popular movies grid
   ===================================================================== */
async function loadPopular() {
  const grid   = document.getElementById("popularGrid");
  const status = document.getElementById("popularStatus");
  showSkeletons(grid, 12);
  try {
    log("PHASE 2", "Fetching popular movies…");
    const data = await fetchJSON(tmdbURL("/movie/popular", { page: 1 }));
    const movies = data.results || [];
    log("PHASE 2", `Got ${movies.length} popular movies ✓`);
    renderGrid(grid, movies);
    status.textContent = `Showing ${movies.length} popular movies`;
    return movies;
  } catch (e) {
    errl("PHASE 2", "Popular fetch failed:", e.message);
    status.className = "row-status error";
    status.textContent = "Couldn't reach TMDB — showing demo movies. " + e.message;
    renderGrid(grid, DEMO_MOVIES);
    return DEMO_MOVIES;
  }
}

/* =====================================================================
   PHASE 3 — Hero
   ===================================================================== */
function renderHero(movie) {
  if (!movie) return;
  log("PHASE 3", "Rendering hero with:", movie.title);
  const url = movie.backdrop_path ? IMG_BACKDROP + movie.backdrop_path
            : (movie.poster_path  ? IMG_POSTER   + movie.poster_path  : "");
  document.getElementById("heroBackdrop").style.backgroundImage = url ? `url("${url}")` : "none";
  document.getElementById("heroTitle").textContent = movie.title || movie.name || "Untitled";
  document.getElementById("heroDescription").textContent = movie.overview || "No description available.";

  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : null;
  const year   = (movie.release_date || "").slice(0, 4);
  let metaHtml = "";
  if (rating) metaHtml += `<span class="rating">★ ${rating}</span>`;
  if (year)   metaHtml += `<span>${year}</span>`;
  if (movie.original_language)
    metaHtml += `<span class="pill">${esc(movie.original_language.toUpperCase())}</span>`;
  document.getElementById("heroMeta").innerHTML = metaHtml;

  document.getElementById("hero").dataset.movieId = movie.id;
}

/* =====================================================================
   PHASE 4 — Trending + Top Rated
   ===================================================================== */
async function loadRow(endpoint, gridId, statusId, label) {
  const grid   = document.getElementById(gridId);
  const status = document.getElementById(statusId);
  showSkeletons(grid, 12);
  try {
    log("PHASE 4", `Fetching ${label}…`);
    const data = await fetchJSON(tmdbURL(endpoint));
    const movies = data.results || [];
    log("PHASE 4", `${label}: ${movies.length} items ✓`);
    renderGrid(grid, movies);
    status.textContent = `Showing ${movies.length} ${label}`;
  } catch (e) {
    errl("PHASE 4", `${label} fetch failed:`, e.message);
    status.className = "row-status error";
    status.textContent = `Couldn't load ${label} — showing demo data.`;
    renderGrid(grid, DEMO_MOVIES);
  }
}

/* =====================================================================
   Shared rendering helpers
   ===================================================================== */
function showSkeletons(grid, count = 12) {
  grid.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const sk = document.createElement("div"); sk.className = "skeleton";
    grid.appendChild(sk);
  }
}

function renderGrid(grid, movies, opts = {}) {
  grid.innerHTML = "";
  if (!movies || movies.length === 0) {
    grid.innerHTML = `<div class="empty">
      <div class="ic">${opts.emptyIcon || "🎞️"}</div>
      <div class="title">${esc(opts.emptyTitle || "No results")}</div>
      <div>${esc(opts.emptyText || "")}</div>
    </div>`;
    return;
  }
  for (const m of movies) grid.appendChild(buildCard(m, opts));
}

function buildCard(movie, opts = {}) {
  const title  = movie.title || movie.name || "Untitled";
  const year   = (movie.release_date || "").slice(0, 4) || "—";
  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "—";
  const poster = movie.poster_path ? IMG_POSTER + movie.poster_path : FALLBACK_POSTER;

  const yourRating = Store.getRating(movie.id);
  const inW = Store.inWatchlist(movie.id);
  const inF = Store.inFavorites(movie.id);

  let scoreBadge = "";
  if (movie.relevance_score !== undefined) {
    scoreBadge = `<span class="card-rating" title="Recommendation strength">⚡ ${movie.relevance_score.toFixed(2)}</span>`;
  }

  const card = document.createElement("div");
  card.className = "card";
  card.dataset.movieId = movie.id;
  card.innerHTML = `
    <img loading="lazy" alt="${esc(title)}" src="${poster}"
         onerror="this.onerror=null;this.src='${FALLBACK_POSTER}'" />
    <div class="card-actions">
      <button class="list-btn-card list-btn-watchlist-card ${inW ? "in-watchlist" : ""}"
              data-action="watchlist"
              title="${inW ? "Remove from Watchlist" : "Add to Watchlist"}">${inW ? "✓" : "+"}</button>
      <button class="list-btn-card list-btn-favorites-card ${inF ? "in-favorites" : ""}"
              data-action="favorites"
              title="${inF ? "Remove from Favorites" : "Add to Favorites"}">${inF ? "♥" : "♡"}</button>
    </div>
    <div class="card-play">▶</div>
    <div class="card-overlay">
      <div class="card-title">${esc(title)}</div>
      <div class="card-meta">
        <span class="card-rating">★ ${rating}</span>
        <span>•</span>
        <span>${year}</span>
        ${yourRating ? `<span class="card-yourrating" title="Your rating">${"★".repeat(yourRating)}</span>` : ""}
        ${scoreBadge}
      </div>
    </div>
  `;
  card.addEventListener("click", e => {
    if (e.target.closest(".list-btn-card")) return;
    openMovieModal(movie.id, movie);
  });
  card.querySelectorAll(".list-btn-card").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const action = btn.dataset.action;
      if (action === "watchlist") toggleWatchlistFor(movie);
      else if (action === "favorites") toggleFavoritesFor(movie);
    });
  });
  return card;
}

// Refresh all rendered card icons + nav badges to match Store state
function syncListIcons() {
  document.querySelectorAll(".card").forEach(card => {
    const id = Number(card.dataset.movieId);
    const w = card.querySelector(".list-btn-watchlist-card");
    const f = card.querySelector(".list-btn-favorites-card");
    if (w) {
      const inW = Store.inWatchlist(id);
      w.classList.toggle("in-watchlist", inW);
      w.textContent = inW ? "✓" : "+";
      w.title = inW ? "Remove from Watchlist" : "Add to Watchlist";
    }
    if (f) {
      const inF = Store.inFavorites(id);
      f.classList.toggle("in-favorites", inF);
      f.textContent = inF ? "♥" : "♡";
      f.title = inF ? "Remove from Favorites" : "Add to Favorites";
    }
  });
  syncBadges();
}

function syncBadges() {
  const wb = document.getElementById("watchlistBadge");
  const fb = document.getElementById("favoritesBadge");
  if (Store.watchlist.length) { wb.hidden = false; wb.textContent = Store.watchlist.length; }
  else wb.hidden = true;
  if (Store.favorites.length) { fb.hidden = false; fb.textContent = Store.favorites.length; }
  else fb.hidden = true;
}

/* =====================================================================
   Watchlist / Favorites toggle helpers (with toast + UI sync)
   ===================================================================== */
function toggleWatchlistFor(movie) {
  const wasIn = Store.inWatchlist(movie.id);
  Store.toggleWatchlist(movie);
  toast(wasIn
    ? `Removed "${movie.title || movie.name}" from Watchlist`
    : `Added "${movie.title || movie.name}" to Watchlist`,
    "success");
  syncListIcons();
  if (currentModalMovie && currentModalMovie.id === movie.id) syncModalListButtons();
  if (currentView === "watchlist") loadWatchlistView();
}
function toggleFavoritesFor(movie) {
  const wasIn = Store.inFavorites(movie.id);
  Store.toggleFavorite(movie);
  toast(wasIn
    ? `Removed "${movie.title || movie.name}" from Favorites`
    : `Added "${movie.title || movie.name}" to Favorites`,
    "success");
  syncListIcons();
  if (currentModalMovie && currentModalMovie.id === movie.id) syncModalListButtons();
  if (currentView === "favorites") loadFavoritesView();
  // Favoriting a movie doesn't change ratings, but the user has signaled
  // strong interest — refresh recommendations anyway.
  refreshRecommendations({silent: true});
}

/* =====================================================================
   PHASE 5 — Movie detail modal
   ===================================================================== */
let currentModalMovie = null;

async function openMovieModal(movieId, fallbackMovie = null) {
  const modal = document.getElementById("movieModal");
  modal.hidden = false;
  document.body.style.overflow = "hidden";

  if (fallbackMovie) renderModalContent(fallbackMovie);
  currentModalMovie = fallbackMovie || { id: movieId };

  document.getElementById("castRow").innerHTML = `<div class="row-status">Loading cast…</div>`;

  const playBtn = document.getElementById("modalPlayBtn");
  playBtn.dataset.youtubeKey = "";
  playBtn.dataset.title = fallbackMovie ? (fallbackMovie.title || "") : "";
  playBtn.textContent = "▶ Play Trailer";

  setUserStars(Store.getRating(movieId));
  refreshRatingPanel(currentModalMovie);
  syncModalListButtons();

  try {
    log("PHASE 5", `Fetching details for movie ${movieId}…`);
    const details = await fetchJSON(tmdbURL(`/movie/${movieId}`, {
      append_to_response: "videos,credits"
    }));
    log("PHASE 5", "Details ✓", details.title);
    currentModalMovie = details;
    renderModalContent(details);
    setupTrailerButton(details);
    renderCast(details.credits);
    refreshRatingPanel(details);
  } catch (e) {
    errl("PHASE 5", "Detail fetch failed:", e.message);
    if (!fallbackMovie) {
      closeMovieModal();
      toast("Couldn't load movie details: " + e.message, "error");
      return;
    }
    document.getElementById("castRow").innerHTML =
      `<div class="row-status error">Cast unavailable</div>`;
    setupTrailerButton(null);
  }
}

function renderModalContent(m) {
  document.getElementById("modalTitle").textContent =
    m.title || m.name || "Untitled";
  document.getElementById("modalOverview").textContent =
    m.overview || "No overview available.";

  const banner = document.getElementById("modalBanner");
  if (m.backdrop_path) banner.style.backgroundImage = `url("${IMG_BACKDROP}${m.backdrop_path}")`;
  else if (m.poster_path) banner.style.backgroundImage = `url("${IMG_POSTER}${m.poster_path}")`;
  else banner.style.backgroundImage = "none";

  const year = (m.release_date || "").slice(0, 4);
  const rating = m.vote_average ? m.vote_average.toFixed(1) : null;
  const runtime = m.runtime ? `${Math.floor(m.runtime / 60)}h ${m.runtime % 60}m` : null;
  const genres = (m.genres || []).map(g => g.name || g);

  let meta = "";
  if (rating)  meta += `<span class="rating">★ ${rating} TMDB</span>`;
  if (year)    meta += `<span>${year}</span>`;
  if (runtime) meta += `<span>${runtime}</span>`;
  for (const g of genres) meta += `<span class="pill">${esc(g)}</span>`;
  document.getElementById("modalMeta").innerHTML = meta;
}

function syncModalListButtons() {
  if (!currentModalMovie) return;
  const id = currentModalMovie.id;
  const wBtn = document.getElementById("modalWatchlistBtn");
  const fBtn = document.getElementById("modalFavoritesBtn");

  const inW = Store.inWatchlist(id);
  wBtn.classList.toggle("active", inW);
  wBtn.querySelector(".list-btn-icon").textContent = inW ? "✓" : "+";
  wBtn.querySelector(".list-btn-label").textContent = inW ? "On Watchlist" : "Watchlist";
  wBtn.title = inW ? "Remove from Watchlist" : "Add to Watchlist";

  const inF = Store.inFavorites(id);
  fBtn.classList.toggle("active", inF);
  fBtn.querySelector(".list-btn-icon").textContent = inF ? "♥" : "♡";
  fBtn.querySelector(".list-btn-label").textContent = inF ? "Favorited" : "Favorite";
  fBtn.title = inF ? "Remove from Favorites" : "Add to Favorites";
}

function closeMovieModal() {
  document.getElementById("movieModal").hidden = true;
  document.body.style.overflow = "";
  currentModalMovie = null;
}

/* =====================================================================
   Rating panel + stars
   ===================================================================== */
function setUserStars(rating) {
  const stars = document.getElementById("userStars");
  stars.dataset.rating = String(rating || 0);
  applyStars(stars, rating || 0, "filled");
}
function applyStars(container, value, cls) {
  for (const star of container.querySelectorAll(".star")) {
    const v = parseInt(star.dataset.value, 10);
    star.classList.remove("filled", "preview");
    if (v <= value) star.classList.add(cls);
  }
}

function refreshRatingPanel(movie) {
  if (!movie) return;
  const overall = document.getElementById("overallRating");
  const sub = document.getElementById("overallSub");
  const tmdbAvg = movie.vote_average;
  const voteCount = movie.vote_count;

  if (tmdbAvg) {
    overall.innerHTML = `${tmdbAvg.toFixed(1)} <span class="of">/10</span>`;
    sub.textContent = voteCount
      ? `Based on ${voteCount.toLocaleString()} TMDB votes`
      : `From TMDB`;
  } else {
    overall.innerHTML = "—";
    sub.textContent = "No average available";
  }

  const userRating = Store.getRating(movie.id);
  setUserStars(userRating);
  const sub2 = document.getElementById("userStarsSub");
  if (userRating) {
    sub2.innerHTML = `You rated this ${userRating}/5 — click again to update <button class="rating-clear" id="ratingClearBtn">clear</button>`;
    document.getElementById("ratingClearBtn").addEventListener("click", e => {
      e.stopPropagation();
      Store.rate(movie.id, 0);
      refreshRatingPanel(movie);
      syncListIcons();
      refreshRecommendations({silent: true});
      toast("Rating cleared");
    });
  } else {
    sub2.textContent = "Click a star to rate";
  }
}

function rateCurrentMovie(value) {
  if (!currentModalMovie) return;
  Store.rate(currentModalMovie.id, value);
  toast(`Rated ${value}/5`, "success");
  refreshRatingPanel(currentModalMovie);
  syncListIcons();
  refreshRecommendations({silent: true});
}

/* =====================================================================
   PHASE 6 — Trailer
   ===================================================================== */
function pickBestTrailer(videos) {
  const list = (videos && videos.results) || [];
  const yt = list.filter(v => v.site === "YouTube");
  return (
    yt.find(v => v.type === "Trailer" && v.official) ||
    yt.find(v => v.type === "Trailer") ||
    yt.find(v => v.type === "Teaser") ||
    yt[0] || null
  );
}

function setupTrailerButton(details) {
  const btn = document.getElementById("modalPlayBtn");
  if (!details) { btn.dataset.youtubeKey = ""; return; }
  const trailer = pickBestTrailer(details.videos);
  btn.dataset.title = details.title || details.name || "";
  if (trailer && trailer.key) {
    log("PHASE 6", "Trailer key ✓", trailer.key);
    btn.dataset.youtubeKey = trailer.key;
    btn.textContent = "▶ Play Trailer";
  } else {
    log("PHASE 6", "No trailer found");
    btn.dataset.youtubeKey = "";
    btn.textContent = "▶ Search Trailer on YouTube";
  }
}

function playTrailer(youtubeKey, fallbackTitle) {
  if (youtubeKey) {
    window.open(`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeKey)}`, "_blank", "noopener");
  } else {
    const q = (fallbackTitle || "movie") + " official trailer";
    window.open("https://www.youtube.com/results?search_query=" + encodeURIComponent(q), "_blank", "noopener");
  }
}

/* =====================================================================
   PHASE 7 — Cast
   ===================================================================== */
function renderCast(credits) {
  const row = document.getElementById("castRow");
  const cast = (credits && credits.cast) || [];
  if (cast.length === 0) {
    row.innerHTML = `<div class="row-status">No cast information available.</div>`;
    return;
  }
  log("PHASE 7", `Rendering ${Math.min(cast.length, 12)} cast members`);
  row.innerHTML = "";
  for (const p of cast.slice(0, 12)) {
    const profileUrl = p.profile_path ? IMG_PROFILE + p.profile_path : FALLBACK_AVATAR;
    const card = document.createElement("div");
    card.className = "cast-card";
    card.innerHTML = `
      <img class="cast-avatar" loading="lazy" alt="${esc(p.name)}"
           src="${profileUrl}"
           onerror="this.onerror=null;this.src='${FALLBACK_AVATAR}'" />
      <div class="cast-name">${esc(p.name)}</div>
      <div class="cast-character">${esc(p.character || "")}</div>
    `;
    row.appendChild(card);
  }
}

/* =====================================================================
   PHASE 8 — Search
   ===================================================================== */
let searchTimer = null;
async function handleSearch(query) {
  const section = document.getElementById("searchSection");
  const status  = document.getElementById("searchStatus");
  const grid    = document.getElementById("searchGrid");
  const title   = document.getElementById("searchTitle");

  if (!query || !query.trim()) { section.hidden = true; return; }
  section.hidden = false;
  title.textContent = `Search: "${query}"`;
  status.className = "row-status"; status.textContent = "Searching…";
  showSkeletons(grid, 8);

  try {
    log("PHASE 8", `Searching for "${query}"…`);
    const data = await fetchJSON(tmdbURL("/search/movie", { query, include_adult: false }));
    const movies = data.results || [];
    log("PHASE 8", `Got ${movies.length} results`);
    renderGrid(grid, movies);
    status.textContent = `${movies.length} result${movies.length === 1 ? "" : "s"}`;
  } catch (e) {
    errl("PHASE 8", "Search failed:", e.message);
    status.className = "row-status error";
    status.textContent = "Search failed: " + e.message;
    grid.innerHTML = "";
  }
}

/* =====================================================================
   PHASE 9 — Recommendations
   ---------------------------------------------------------------------
   For each movie the user rated >= 4 (or favorited), call TMDB's
   /movie/{id}/recommendations and aggregate. Favorited movies count as
   weight 1.0; rated movies use their rating/5 as weight. Movies the
   user has already engaged with (rated, watchlisted, favorited) are
   excluded.
   ===================================================================== */
let _recsCache = { results: [], basis: [], computedAt: 0 };
const RECS_TTL = 1000 * 60 * 5; // re-use within 5 minutes if nothing changed

function rateableMovies() {
  const out = [];
  // High-rated (>= 4) movies
  for (const [id, rating] of Object.entries(Store.ratings)) {
    if (rating >= 4) out.push({ id: Number(id), weight: rating / 5, source: "rating" });
  }
  // Favorited movies (treat as if rated 5)
  for (const f of Store.favorites) {
    if (!out.find(x => x.id === f.id)) {
      out.push({ id: f.id, weight: 1.0, source: "favorite" });
    }
  }
  return out;
}

async function computeRecommendations() {
  const seeds = rateableMovies();
  if (seeds.length === 0) return { results: [], basis: [] };

  // Excluded = anything the user has interacted with already
  const excluded = new Set(seeds.map(s => s.id));
  for (const m of Store.watchlist) excluded.add(m.id);
  for (const [id] of Object.entries(Store.ratings)) excluded.add(Number(id));
  for (const m of Store.favorites) excluded.add(m.id);

  // Aggregate scores across all seeds' TMDB recommendations
  const scoreMap = new Map(); // id -> { movie, score, reasons:Set<seedId> }

  // Fan out, but cap concurrency at 5 to be polite to TMDB
  const limit = 5;
  let i = 0;
  async function worker() {
    while (i < seeds.length) {
      const seed = seeds[i++];
      try {
        const data = await fetchJSON(tmdbURL(`/movie/${seed.id}/recommendations`));
        for (const r of (data.results || [])) {
          if (excluded.has(r.id)) continue;
          if (!r.poster_path) continue; // skip movies without art
          let entry = scoreMap.get(r.id);
          if (!entry) {
            entry = { movie: r, score: 0, reasons: new Set() };
            scoreMap.set(r.id, entry);
          }
          entry.score += seed.weight;
          entry.reasons.add(seed.id);
        }
      } catch (e) { warn("RECS", `seed ${seed.id} failed: ${e.message}`); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, seeds.length) }, worker));

  const sorted = Array.from(scoreMap.values()).sort((a, b) => b.score - a.score);
  const results = sorted.slice(0, 18).map(({ movie, score }) => ({
    ...movie,
    relevance_score: score,
  }));

  // Build "based on" using titles we know about (from Store + cached watch/fav lists)
  const basis = seeds.slice(0, 5).map(s => {
    const fromFav = Store.favorites.find(m => m.id === s.id);
    const fromWl  = Store.watchlist.find(m => m.id === s.id);
    return fromFav || fromWl || { id: s.id };
  });

  return { results, basis };
}

async function refreshRecommendations({ silent = false, force = false } = {}) {
  const seeds = rateableMovies();
  const recsRow = document.getElementById("recsRow");
  if (seeds.length === 0) {
    recsRow.hidden = true;
    if (currentView === "recommended") loadRecommendedView();
    return;
  }

  const now = Date.now();
  if (!force && _recsCache.results.length && now - _recsCache.computedAt < RECS_TTL) {
    paintRecs(_recsCache);
    return;
  }
  if (!silent) {
    document.getElementById("recsStatus").textContent = "Computing recommendations…";
    document.getElementById("recsFullStatus").textContent = "Computing…";
  }
  try {
    const r = await computeRecommendations();
    _recsCache = { ...r, computedAt: now };
    if (!silent) log("RECS", `Computed ${r.results.length} recommendations from ${r.basis.length} seeds`);
    paintRecs(_recsCache);
  } catch (e) {
    warn("RECS", e.message);
    recsRow.hidden = true;
  }
}

function paintRecs(payload) {
  const row = document.getElementById("recsRow");
  const grid = document.getElementById("recsGrid");
  const status = document.getElementById("recsStatus");
  if (!payload.results.length) {
    row.hidden = true;
    if (currentView === "recommended") loadRecommendedView();
    return;
  }
  row.hidden = false;

  const titles = payload.basis.map(b => b.title).filter(Boolean).slice(0, 3).join(", ");
  status.textContent = titles
    ? `Because you liked: ${titles}`
    : `${payload.results.length} matches for your taste`;
  renderGrid(grid, payload.results);

  if (currentView === "recommended") {
    document.getElementById("recsFullStatus").textContent = status.textContent;
    renderGrid(document.getElementById("recsFullGrid"), payload.results);
  }
}

/* =====================================================================
   PHASE 10 — Views (Home / Watchlist / Favorites / Recommended)
   ===================================================================== */
let currentView = "home";

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".nav-tab").forEach(t => t.classList.toggle("active", t.dataset.view === view));
  document.getElementById("homeView").hidden        = (view !== "home");
  document.getElementById("watchlistView").hidden   = (view !== "watchlist");
  document.getElementById("favoritesView").hidden   = (view !== "favorites");
  document.getElementById("recommendedView").hidden = (view !== "recommended");
  document.getElementById("hero").style.display     = (view === "home") ? "" : "none";
  if (view === "watchlist") loadWatchlistView();
  if (view === "favorites") loadFavoritesView();
  if (view === "recommended") loadRecommendedView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function loadWatchlistView() {
  const grid = document.getElementById("watchlistGrid");
  const status = document.getElementById("watchlistStatus");
  const clearBtn = document.getElementById("clearWatchlistBtn");
  const items = Store.watchlist;
  status.textContent = items.length
    ? `${items.length} saved movie${items.length === 1 ? "" : "s"}`
    : "";
  clearBtn.hidden = items.length === 0;
  if (!items.length) {
    renderGrid(grid, [], {
      emptyIcon: "📌",
      emptyTitle: "Your watchlist is empty",
      emptyText: "Click the + button on any poster to save it for later.",
    });
  } else {
    renderGrid(grid, items);
  }
}

function loadFavoritesView() {
  const grid = document.getElementById("favoritesGrid");
  const status = document.getElementById("favoritesStatus");
  const clearBtn = document.getElementById("clearFavoritesBtn");
  const items = Store.favorites;
  status.textContent = items.length
    ? `${items.length} favorite movie${items.length === 1 ? "" : "s"}`
    : "";
  clearBtn.hidden = items.length === 0;
  if (!items.length) {
    renderGrid(grid, [], {
      emptyIcon: "❤",
      emptyTitle: "No favorites yet",
      emptyText: "Click the heart on any poster to mark it as a favorite.",
    });
  } else {
    renderGrid(grid, items);
  }
}

async function loadRecommendedView() {
  const grid = document.getElementById("recsFullGrid");
  const status = document.getElementById("recsFullStatus");
  const seeds = rateableMovies();
  if (seeds.length === 0) {
    status.textContent = "";
    renderGrid(grid, [], {
      emptyIcon: "✨",
      emptyTitle: "No recommendations yet",
      emptyText: "Rate a few movies ★★★★ or higher (or favorite some) and we'll suggest more like them.",
    });
    return;
  }
  // If we already have a fresh cache, use it. Otherwise compute.
  if (_recsCache.results.length && Date.now() - _recsCache.computedAt < RECS_TTL) {
    paintRecs(_recsCache);
  } else {
    status.textContent = "Computing recommendations…";
    showSkeletons(grid, 12);
    await refreshRecommendations({ silent: false, force: true });
  }
}

/* =====================================================================
   Wire up DOM events + boot
   ===================================================================== */
function bindEvents() {
  // Modal close
  document.getElementById("modalClose").addEventListener("click", closeMovieModal);
  document.getElementById("modalBackdropClick").addEventListener("click", closeMovieModal);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !document.getElementById("movieModal").hidden) closeMovieModal();
  });

  // Trailer
  document.getElementById("modalPlayBtn").addEventListener("click", () => {
    const btn = document.getElementById("modalPlayBtn");
    playTrailer(btn.dataset.youtubeKey, btn.dataset.title);
  });

  // List buttons in modal
  document.getElementById("modalWatchlistBtn").addEventListener("click", () => {
    if (!currentModalMovie) return;
    toggleWatchlistFor(currentModalMovie);
  });
  document.getElementById("modalFavoritesBtn").addEventListener("click", () => {
    if (!currentModalMovie) return;
    toggleFavoritesFor(currentModalMovie);
  });

  // Stars
  const stars = document.getElementById("userStars");
  stars.querySelectorAll(".star").forEach(star => {
    star.addEventListener("mouseenter", () =>
      applyStars(stars, parseInt(star.dataset.value, 10), "preview"));
    star.addEventListener("mouseleave", () =>
      applyStars(stars, parseInt(stars.dataset.rating || "0", 10), "filled"));
    star.addEventListener("click", () =>
      rateCurrentMovie(parseInt(star.dataset.value, 10)));
  });

  // Hero buttons
  document.getElementById("heroPlayBtn").addEventListener("click", async () => {
    const id = document.getElementById("hero").dataset.movieId;
    if (!id) return;
    try {
      const videos = await fetchJSON(tmdbURL(`/movie/${id}/videos`));
      const trailer = pickBestTrailer(videos);
      const title = document.getElementById("heroTitle").textContent;
      playTrailer(trailer ? trailer.key : "", title);
    } catch {
      const title = document.getElementById("heroTitle").textContent;
      playTrailer("", title);
    }
  });
  document.getElementById("heroInfoBtn").addEventListener("click", () => {
    const id = document.getElementById("hero").dataset.movieId;
    if (id) openMovieModal(id);
  });

  // Logo
  document.getElementById("logoLink").addEventListener("click", e => {
    e.preventDefault();
    switchView("home");
  });

  // Search
  document.getElementById("searchInput").addEventListener("input", e => {
    const q = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => handleSearch(q), 350);
  });

  // Nav tabs
  document.querySelectorAll(".nav-tab").forEach(tab => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  // Clear-all buttons
  document.getElementById("clearWatchlistBtn").addEventListener("click", () => {
    if (!confirm("Remove all movies from your watchlist?")) return;
    Store.clearWatchlist();
    loadWatchlistView();
    syncListIcons();
    toast("Watchlist cleared");
  });
  document.getElementById("clearFavoritesBtn").addEventListener("click", () => {
    if (!confirm("Remove all movies from your favorites?")) return;
    Store.clearFavorites();
    loadFavoritesView();
    syncListIcons();
    refreshRecommendations({ silent: true, force: true });
    toast("Favorites cleared");
  });
}

/* =====================================================================
   BOOT
   ===================================================================== */
async function boot() {
  log("BOOT", "CineVerse starting…");

  if (!hasValidKey()) {
    document.getElementById("apiKeyBanner").hidden = false;
    warn("BOOT", "No valid TMDB key — running in demo mode");
  }

  Store.load();
  bindEvents();
  syncBadges();

  // Phase 2 → 4
  const popular = await loadPopular();
  const heroPick = popular.find(m => m.backdrop_path) || popular[0];
  if (heroPick) renderHero(heroPick);

  loadRow("/trending/movie/week", "trendingGrid", "trendingStatus", "trending");
  loadRow("/movie/top_rated",     "topRatedGrid", "topRatedStatus", "top rated");

  // Recs (only if user has any ratings/favorites already)
  refreshRecommendations({ silent: true });

  log("BOOT", "All phases dispatched ✓");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
