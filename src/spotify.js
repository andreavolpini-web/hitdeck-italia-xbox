// Spotify Web API (2026 Personal Tier compliant) + Spotify Connect + Pure Random Catalog Engine.
// Draws Italian songs randomly directly from Spotify's global repository (market=IT) — NO user playlists or liked tracks.
// Combines two randomized catalog strategies:
// 1. Era-balanced random year + Italian lexical seed search across Spotify's entire Italian catalog (thousands of tracks).
// 2. Random offset search across 150+ Italian artists spanning 1958–2026 for high-recognition variety.
// Includes automatic anti-remaster original-year correction (verified index + MusicBrainz first-release-date).

import {
  getArtistPoolForPack,
  lookupVerifiedYear,
  normalizeSongKey
} from "./deck.js";

const SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize";
const SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token";
const SPOTIFY_API_BASE = "https://api.spotify.com/v1";

// Minimal scopes: only playback control on Xbox / Spotify Connect speakers (no playlist/library access!)
const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state"
].join(" ");

const STORAGE_KEYS = {
  clientId: "hitdeck_spotify_client_id",
  accessToken: "hitdeck_spotify_access_token",
  refreshToken: "hitdeck_spotify_refresh_token",
  expiresAt: "hitdeck_spotify_expires_at",
  codeVerifier: "hitdeck_spotify_pkce_verifier",
  yearCache: "hitdeck_original_year_cache_v1"
};

const NOISE_PATTERN =
  /\b(karaoke|tribute|instrumental|backing track|lullaby|piano cover|acoustic cover|sped up|slowed|8d audio|remix|medley|commentary|spoken word|live at|live in|dal vivo|in concerto|versione karaoke|base musicale)\b/i;

const COMPILATION_ALBUM_PATTERN =
  /\b(greatest|best of|collection|anthology|antologia|successi|storia|platinum|essential|gold|remaster|anniversary|super hits|tutto il meglio|le più belle|i grandi|box set|superbest|hits)\b/i;

// Common Italian title/lyric words to discover truly random Italian songs across Spotify's global catalog
const ITALIAN_CATALOG_WORDS = [
  "amore", "notte", "sole", "cuore", "mare", "vita", "vento", "tempo", "sogno",
  "casa", "strada", "cielo", "mondo", "giorno", "stella", "fuoco", "occhi", "mani",
  "parole", "musica", "estate", "pioggia", "luce", "ombra", "viaggio", "senza",
  "sempre", "ancora", "tutto", "niente", "qui", "domani", "ricordo", "anima",
  "sangue", "luna", "città", "treno", "balla", "canta", "voglio", "dentro", "fuori",
  "ragazzo", "donna", "uomo", "tempo", "festa", "sabbia", "fiori"
];

const ERA_YEAR_RANGES = {
  "60s70s": [1958, 1979],
  "80s90s": [1980, 1999],
  "2000s": [2000, 2009],
  "2010s": [2010, 2019],
  "2020s": [2020, 2026]
};

const PACK_ERAS = {
  "infinite-italia": ["60s70s", "80s90s", "2000s", "2010s", "2020s"],
  "italia-classici": ["60s70s", "80s90s"],
  "italia-2000-oggi": ["2000s", "2010s", "2020s"],
  "italia-2020s": ["2010s", "2020s"]
};

function randomString(length = 64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const values = new Uint8Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}

async function sha256Base64Url(plain) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class SpotifyClient {
  constructor() {
    this.clientId = this.safeGet(STORAGE_KEYS.clientId) || "";
    this.accessToken = this.safeGet(STORAGE_KEYS.accessToken) || "";
    this.refreshToken = this.safeGet(STORAGE_KEYS.refreshToken) || "";
    this.expiresAt = Number(this.safeGet(STORAGE_KEYS.expiresAt) || 0);
    this.selectedDeviceId = "";
    this.useMusicBrainz = true;
    this.yearCache = this.loadYearCache();
    this.lastMusicBrainzCall = 0;
  }

  safeGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  safeSet(key, val) {
    try {
      if (val === null || val === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, String(val));
    } catch {
      // Ignore restricted sandbox storage
    }
  }

  loadYearCache() {
    try {
      return JSON.parse(this.safeGet(STORAGE_KEYS.yearCache) || "{}");
    } catch {
      return {};
    }
  }

  saveYearCache() {
    const keys = Object.keys(this.yearCache);
    if (keys.length > 2500) {
      for (const k of keys.slice(0, keys.length - 2000)) {
        delete this.yearCache[k];
      }
    }
    this.safeSet(STORAGE_KEYS.yearCache, JSON.stringify(this.yearCache));
  }

  setClientId(id) {
    this.clientId = (id || "").trim();
    this.safeSet(STORAGE_KEYS.clientId, this.clientId);
  }

  getRedirectUri() {
    // Spotify 2026 requires HTTPS or explicit loopback IP (127.0.0.1), never "localhost"
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    if (url.hostname === "localhost") {
      url.hostname = "127.0.0.1";
    }
    if (url.pathname.endsWith("/index.html")) {
      url.pathname = url.pathname.slice(0, -10);
    }
    return url.toString();
  }

  captureClientIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const incomingId = params.get("client_id");
    if (incomingId && incomingId.trim().length >= 16) {
      this.setClientId(incomingId.trim());
      params.delete("client_id");
      const clean = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}${window.location.hash}`;
      window.history.replaceState({}, document.title, clean);
      return true;
    }
    return false;
  }

  getShareableConfigUrl() {
    const base = this.getRedirectUri();
    if (!this.clientId) return base;
    return `${base}?client_id=${encodeURIComponent(this.clientId)}`;
  }

  isConnected() {
    return Boolean(this.accessToken && Date.now() < this.expiresAt - 30_000);
  }

  disconnect() {
    this.accessToken = "";
    this.refreshToken = "";
    this.expiresAt = 0;
    this.selectedDeviceId = "";
    this.safeSet(STORAGE_KEYS.accessToken, null);
    this.safeSet(STORAGE_KEYS.refreshToken, null);
    this.safeSet(STORAGE_KEYS.expiresAt, null);
  }

  async startPkceLogin(clientId) {
    if (clientId) this.setClientId(clientId);
    if (!this.clientId) {
      throw new Error("Inserisci prima il tuo Spotify Client ID (da developer.spotify.com).");
    }

    const verifier = randomString(64);
    const challenge = await sha256Base64Url(verifier);
    this.safeSet(STORAGE_KEYS.codeVerifier, verifier);

    const params = new URLSearchParams({
      client_id: this.clientId,
      response_type: "code",
      redirect_uri: this.getRedirectUri(),
      scope: SCOPES,
      code_challenge_method: "S256",
      code_challenge: challenge
    });

    window.location.href = `${SPOTIFY_AUTH_URL}?${params.toString()}`;
  }

  async handleAuthCallbackIfPresent() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const err = params.get("error");

    if (err) {
      window.history.replaceState({}, document.title, window.location.pathname);
      throw new Error(`Login Spotify annullato: ${err}`);
    }
    if (!code) return false;

    const verifier = this.safeGet(STORAGE_KEYS.codeVerifier);
    if (!verifier || !this.clientId) {
      throw new Error("Sessione PKCE scaduta. Riprova il login Spotify.");
    }

    const body = new URLSearchParams({
      client_id: this.clientId,
      grant_type: "authorization_code",
      code,
      redirect_uri: this.getRedirectUri(),
      code_verifier: verifier
    });

    const res = await fetch(SPOTIFY_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error_description || data.error || "Errore scambio token Spotify.");
    }

    this.storeTokens(data);
    this.safeSet(STORAGE_KEYS.codeVerifier, null);
    window.history.replaceState({}, document.title, window.location.pathname);
    return true;
  }

  storeTokens(data) {
    this.accessToken = data.access_token;
    if (data.refresh_token) this.refreshToken = data.refresh_token;
    this.expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
    this.safeSet(STORAGE_KEYS.accessToken, this.accessToken);
    this.safeSet(STORAGE_KEYS.refreshToken, this.refreshToken);
    this.safeSet(STORAGE_KEYS.expiresAt, this.expiresAt);
  }

  async ensureValidToken() {
    if (this.isConnected()) return this.accessToken;
    if (!this.refreshToken || !this.clientId) {
      throw new Error("Sessione Spotify scaduta. Effettua di nuovo l'accesso.");
    }

    const body = new URLSearchParams({
      client_id: this.clientId,
      grant_type: "refresh_token",
      refresh_token: this.refreshToken
    });

    const res = await fetch(SPOTIFY_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    const data = await res.json();
    if (!res.ok) {
      this.disconnect();
      throw new Error("Impossibile aggiornare il token Spotify. Ricollegati.");
    }
    this.storeTokens(data);
    return this.accessToken;
  }

  async apiRequest(path, options = {}) {
    const token = await this.ensureValidToken();
    const url = path.startsWith("http") ? path : `${SPOTIFY_API_BASE}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });

    if (res.status === 204) return null;

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After") || 2);
      throw new Error(`Limite richieste Spotify raggiunto. Riprova tra ${retryAfter}s.`);
    }

    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const msg = json?.error?.message || `Errore Spotify HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  // --- Spotify Connect Devices & Playback ---

  async getDevices() {
    const data = await this.apiRequest("/me/player/devices");
    const devices = data?.devices || [];
    if (!this.selectedDeviceId && devices.length > 0) {
      const xbox = devices.find((d) => /xbox/i.test(d.name) || d.type === "GameConsole");
      const active = devices.find((d) => d.is_active);
      this.selectedDeviceId = (xbox || active || devices[0]).id;
    }
    return devices;
  }

  async playTrack(song, deviceId = this.selectedDeviceId) {
    let uri = song.uri;
    if (!uri) {
      uri = await this.resolveTrackUri(song.title, song.artist);
      if (uri) song.uri = uri;
    }
    if (!uri) {
      throw new Error(`Brano non trovato su Spotify: ${song.title}`);
    }

    const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : "";
    await this.apiRequest(`/me/player/play${query}`, {
      method: "PUT",
      body: JSON.stringify({
        uris: [uri],
        position_ms: song.startMs || 0
      })
    });
  }

  async pausePlayback(deviceId = this.selectedDeviceId) {
    const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : "";
    try {
      await this.apiRequest(`/me/player/pause${query}`, { method: "PUT" });
    } catch {
      // Ignore if already paused
    }
  }

  async resolveTrackUri(title, artist) {
    const q = `track:${title} artist:${artist}`;
    const data = await this.apiRequest(
      `/search?q=${encodeURIComponent(q)}&type=track&market=IT&limit=3`
    );
    const item = data?.tracks?.items?.[0];
    return item?.uri || null;
  }

  // --- Quality Filtering & Anti-Remaster Original Year Resolution ---

  extractYear(releaseDate) {
    if (!releaseDate) return null;
    const match = String(releaseDate).match(/^(\d{4})/);
    const y = match ? Number(match[1]) : null;
    return y && y >= 1940 && y <= 2030 ? y : null;
  }

  isCleanStudioTrack(track) {
    if (!track || !track.uri || track.is_local) return false;
    const title = track.name || "";
    const album = track.album?.name || "";
    if (NOISE_PATTERN.test(title) || NOISE_PATTERN.test(album)) return false;
    if ((track.duration_ms || 0) < 75_000) return false;
    return true;
  }

  async resolveOriginalYear(title, artist, spotifyAlbumName, spotifyReleaseDate) {
    const key = normalizeSongKey(title, artist);
    const verified = lookupVerifiedYear(title, artist);
    if (verified) return { year: verified, source: "verified" };

    if (this.yearCache[key]) {
      return { year: this.yearCache[key], source: "cache" };
    }

    const spotifyYear = this.extractYear(spotifyReleaseDate);
    const looksLikeCompilation =
      COMPILATION_ALBUM_PATTERN.test(spotifyAlbumName || "") ||
      /remaster/i.test(title || "");

    if (this.useMusicBrainz && looksLikeCompilation) {
      const mbYear = await this.queryMusicBrainzFirstRelease(title, artist);
      if (mbYear && (!spotifyYear || mbYear < spotifyYear)) {
        this.yearCache[key] = mbYear;
        this.saveYearCache();
        return { year: mbYear, source: "musicbrainz" };
      }
    }

    if (spotifyYear) {
      this.yearCache[key] = spotifyYear;
      this.saveYearCache();
    }
    return { year: spotifyYear || 2000, source: "spotify" };
  }

  async queryMusicBrainzFirstRelease(title, artist) {
    try {
      const waitMs = Math.max(0, 1050 - (Date.now() - this.lastMusicBrainzCall));
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      this.lastMusicBrainzCall = Date.now();

      const cleanTitle = title.replace(/\s*[-–(].*$/g, "").trim();
      const primaryArtist = artist.split(/[,&]|feat\./i)[0].trim();
      const q = `recording:"${cleanTitle}" AND artist:"${primaryArtist}"`;
      const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(q)}&fmt=json&limit=5`;

      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const data = await res.json();
      let earliest = null;
      for (const rec of data?.recordings || []) {
        const y = this.extractYear(rec["first-release-date"]);
        if (y && (!earliest || y < earliest)) earliest = y;
      }
      return earliest;
    } catch {
      return null;
    }
  }

  // Create a pure random Italian Spotify catalog deck (practically infinite: 1,000–5,000+ songs)
  createRandomCatalogDeck(packId = "infinite-italia") {
    return new SpotifyRandomCatalogDeck(this, packId);
  }
}

export class SpotifyRandomCatalogDeck {
  constructor(spotifyClient, packId = "infinite-italia") {
    this.spotify = spotifyClient;
    this.packId = packId;
    this.eras = PACK_ERAS[packId] || PACK_ERAS["infinite-italia"];
    this.artistPool = shuffleInPlace(getArtistPoolForPack(packId));
    this.artistCursor = 0;
    this.roundPass = 0;
    this.buffer = [];
    this.seenKeys = new Set();
    this.discoveredTotal = 0;
    this.isFetching = false;
  }

  pickRandomYearInSelectedEras() {
    const era = this.eras[randomInt(0, this.eras.length - 1)];
    const [minY, maxY] = ERA_YEAR_RANGES[era] || [1960, 2026];
    return { era, year: randomInt(minY, maxY) };
  }

  buildNextRandomQuery(stepIndex) {
    // Mix 65% iconic Italian artist random-offset discovery + 35% pure global Italian year+word catalog discovery
    if (stepIndex % 3 !== 2 && this.artistPool.length > 0) {
      if (this.artistCursor >= this.artistPool.length) {
        this.artistCursor = 0;
        this.roundPass++;
        shuffleInPlace(this.artistPool);
      }
      const artistEntry = this.artistPool[this.artistCursor++];
      const offset = randomInt(0, Math.min(3, this.roundPass + 2)) * 10;
      return {
        q: `artist:"${artistEntry.name}"`,
        offset,
        label: `Catalogo Spotify Italia · ${artistEntry.era}`,
        maxTake: 3
      };
    }

    const { era, year } = this.pickRandomYearInSelectedEras();
    const word = ITALIAN_CATALOG_WORDS[randomInt(0, ITALIAN_CATALOG_WORDS.length - 1)];
    const yearEnd = Math.min(year + 2, 2026);
    const offset = randomInt(0, 4) * 10;
    return {
      q: `${word} year:${year}-${yearEnd}`,
      offset,
      label: `Scoperta Casuale Spotify · ${era}`,
      maxTake: 3
    };
  }

  async ensureBuffer(minSongs = 18) {
    if (this.isFetching) return;
    if (this.buffer.length >= minSongs) return;
    this.isFetching = true;

    try {
      let step = 0;
      while (this.buffer.length < minSongs && step < 7) {
        const querySpec = this.buildNextRandomQuery(step);

        try {
          const data = await this.spotify.apiRequest(
            `/search?q=${encodeURIComponent(querySpec.q)}&type=track&market=IT&limit=10&offset=${querySpec.offset}`
          );
          const tracks = data?.tracks?.items || [];
          const candidates = [];

          for (const track of tracks) {
            if (!this.spotify.isCleanStudioTrack(track)) continue;
            const artistStr = (track.artists || []).map((a) => a.name).join(", ");
            const key = normalizeSongKey(track.name, artistStr);
            if (this.seenKeys.has(key)) continue;
            this.seenKeys.add(key);

            const year =
              lookupVerifiedYear(track.name, artistStr) ||
              this.spotify.extractYear(track.album?.release_date) ||
              2000;

            candidates.push({
              id: track.id,
              uri: track.uri,
              title: track.name.replace(/\s*-\s*\d{4}\s*Remaster.*$/i, "").trim(),
              artist: artistStr,
              year,
              album: track.album?.name || "",
              coverUrl: track.album?.images?.[1]?.url || track.album?.images?.[0]?.url || "",
              needsYearCheck: COMPILATION_ALBUM_PATTERN.test(track.album?.name || ""),
              rawReleaseDate: track.album?.release_date || "",
              hint: querySpec.label
            });
          }

          shuffleInPlace(candidates);
          const picked = candidates.slice(0, querySpec.maxTake);
          this.buffer.push(...picked);
          this.discoveredTotal += picked.length;
        } catch {
          // Continue trying next randomized catalog query
        }
        step++;
      }

      shuffleInPlace(this.buffer);
    } finally {
      this.isFetching = false;
    }
  }

  async drawNext() {
    if (this.buffer.length < 6) {
      await this.ensureBuffer(18);
    }
    const song = this.buffer.shift();
    if (!song) {
      throw new Error("Impossibile pescare nuovi brani dal catalogo Spotify. Riprova tra un secondo.");
    }

    // Refine original year just-in-time if album looks like a remaster/compilation
    if (song.needsYearCheck) {
      const refined = await this.spotify.resolveOriginalYear(
        song.title,
        song.artist,
        song.album,
        song.rawReleaseDate
      );
      song.year = refined.year;
      song.yearSource = refined.source;
      song.needsYearCheck = false;
    }

    // Background refill so the deck stays practically infinite with zero wait between turns
    if (this.buffer.length < 10) {
      this.ensureBuffer(18).catch(() => {});
    }

    return song;
  }
}
