// Free, Zero-Login Random Italian Music Catalog Engine (1,000+ real songs, 30s original studio audio previews)
// Uses Apple iTunes Search API (country=IT) with automatic fetch + JSONP fallback.
// Guarantees MAXIMUM VARIETY:
// - Strictly 1 song per artist per round-robin cycle (150+ distinct Italian artists + global IT word discovery)
// - Tracks primary & collaborating artists (so "Mahmood" and "Mahmood & Blanco" won't repeat back-to-back)
// - Era-balanced interleaving across decades ('60s/'70s, '80s/'90s, 2000s, 2010s, 2020s)
// - Parallel wave fetching for fast match startup
// - Automatic anti-remaster original year verification (verified index + MusicBrainz first-release-date)

import {
  ITALIAN_ARTIST_SEEDS,
  PACK_OPTIONS,
  lookupVerifiedYear,
  normalizeSongKey
} from "./deck.js";

const ITUNES_SEARCH_URL = "https://itunes.apple.com/search";
const YEAR_CACHE_KEY = "hitdeck_original_year_cache_v1";

const NOISE_PATTERN =
  /\b(karaoke|tribute|instrumental|backing track|lullaby|piano cover|acoustic cover|sped up|slowed|8d audio|remix|medley|commentary|spoken word|live at|live in|dal vivo|in concerto|versione karaoke|base musicale|originally performed|in the style of)\b/i;

const COMPILATION_ALBUM_PATTERN =
  /\b(greatest|best of|collection|anthology|antologia|successi|storia|platinum|essential|gold|remaster|anniversary|super hits|tutto il meglio|le più belle|i grandi|box set|superbest|hits|raccolta|the best|top 100|sanremo story)\b/i;

const ITALIAN_FREE_WORDS = [
  "amore", "notte", "sole", "cuore", "mare", "vita", "vento", "tempo", "sogno",
  "casa", "strada", "cielo", "mondo", "giorno", "stella", "fuoco", "occhi",
  "parole", "musica", "estate", "pioggia", "luce", "viaggio", "senza", "sempre",
  "ancora", "domani", "ricordo", "anima", "luna", "città", "treno", "balla",
  "sanremo", "napoli", "roma", "milano", "canzone", "primavera", "libertà"
];

const PACK_YEAR_BOUNDS = {
  "infinite-italia": [1955, 2026],
  "italia-classici": [1955, 1999],
  "italia-2000-oggi": [2000, 2026],
  "italia-2020s": [2010, 2026]
};

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function extractYear(dateStr) {
  if (!dateStr) return null;
  const m = String(dateStr).match(/^(\d{4})/);
  const y = m ? Number(m[1]) : null;
  return y && y >= 1945 && y <= 2030 ? y : null;
}

// Extract normalized artist tokens (handles "Mahmood & Blanco", "Club Dogo ft. Giuliano Palma", etc.)
export function extractArtistKeys(artistStr) {
  if (!artistStr) return [];
  return String(artistStr)
    .split(/\s*(?:,|&|feat\.?|ft\.?|featuring|with|con|x|\/)\s*/i)
    .map((part) => part.toLowerCase().replace(/[^a-z0-9àèéìòù]/g, ""))
    .filter((token) => token.length >= 2);
}

// Build an era-interleaved shuffled list of artists so every batch spans all selected decades evenly
function buildBalancedArtistQueue(packId) {
  const pack = PACK_OPTIONS.find((p) => p.id === packId) || PACK_OPTIONS[0];
  const buckets = pack.eras
    .map((era) => ({
      era,
      artists: shuffleInPlace([...(ITALIAN_ARTIST_SEEDS[era] || [])])
    }))
    .filter((b) => b.artists.length > 0);

  shuffleInPlace(buckets);
  const interleaved = [];
  let added = true;
  while (added) {
    added = false;
    for (const bucket of buckets) {
      if (bucket.artists.length > 0) {
        interleaved.push({ name: bucket.artists.pop(), era: bucket.era });
        added = true;
      }
    }
  }
  return interleaved;
}

function loadYearCache() {
  try {
    return JSON.parse(localStorage.getItem(YEAR_CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveYearCache(cache) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 2500) {
      for (const k of keys.slice(0, keys.length - 2000)) delete cache[k];
    }
    localStorage.setItem(YEAR_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota / privacy restrictions
  }
}

function fetchItunesJsonp(paramsObj) {
  return new Promise((resolve, reject) => {
    const cbName = `__hitdeck_it_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const params = new URLSearchParams({ ...paramsObj, callback: cbName });
    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      delete window[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Timeout ricerca catalogo iTunes."));
    }, 8000);

    window[cbName] = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("Impossibile contattare il catalogo musicale gratuito."));
    };

    script.src = `${ITUNES_SEARCH_URL}?${params.toString()}`;
    document.head.appendChild(script);
  });
}

async function searchItunes(term, { limit = 25, attribute = null } = {}) {
  const paramsObj = {
    term,
    country: "IT",
    lang: "it_it",
    media: "music",
    entity: "song",
    limit: String(limit)
  };
  if (attribute) paramsObj.attribute = attribute;

  const qs = new URLSearchParams(paramsObj).toString();
  try {
    const res = await fetch(`${ITUNES_SEARCH_URL}?${qs}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return await fetchItunesJsonp(paramsObj);
  }
}

export class FreeItalianCatalogDeck {
  constructor(packId = "infinite-italia") {
    this.packId = packId;
    this.yearBounds = PACK_YEAR_BOUNDS[packId] || [1955, 2026];
    this.artistPool = buildBalancedArtistQueue(packId);
    this.artistCursor = 0;
    this.wordPool = shuffleInPlace([...ITALIAN_FREE_WORDS]);
    this.wordCursor = 0;
    this.queryCounter = 0;
    this.buffer = [];
    this.seenSongKeys = new Set();
    // Tracks artists already selected in this cycle so no singer repeats during a match
    this.usedArtistKeys = new Set();
    // Sliding cooldown of last 40 artists even if a marathon session wraps around all 150+ artists
    this.recentArtistQueue = [];
    this.discoveredTotal = 0;
    this.isFetching = false;
    this.yearCache = loadYearCache();
    this.lastMbCall = 0;
  }

  isArtistOnCooldown(artistStr) {
    const keys = extractArtistKeys(artistStr);
    if (keys.length === 0) return false;
    return keys.some((k) => this.usedArtistKeys.has(k));
  }

  markArtistUsed(artistStr) {
    const keys = extractArtistKeys(artistStr);
    for (const k of keys) {
      this.usedArtistKeys.add(k);
      this.recentArtistQueue.push(k);
    }
    // Only recycle artist keys after we've played through almost the whole artist roster
    const maxUniqueWindow = Math.max(40, Math.floor(this.artistPool.length * 0.85));
    while (this.recentArtistQueue.length > maxUniqueWindow) {
      const oldest = this.recentArtistQueue.shift();
      if (!this.recentArtistQueue.includes(oldest)) {
        this.usedArtistKeys.delete(oldest);
      }
    }
  }

  isCleanPreviewTrack(item) {
    if (!item || item.wrapperType !== "track" || item.kind !== "song") return false;
    if (!item.previewUrl || !/^https?:\/\//i.test(item.previewUrl)) return false;
    if ((item.trackTimeMillis || 0) < 75_000) return false;
    const title = item.trackName || "";
    const album = item.collectionName || "";
    const artist = item.artistName || "";
    if (NOISE_PATTERN.test(title) || NOISE_PATTERN.test(album) || NOISE_PATTERN.test(artist)) {
      return false;
    }
    return true;
  }

  async resolveOriginalYear(title, artist, albumName, rawReleaseDate) {
    const key = normalizeSongKey(title, artist);
    const verified = lookupVerifiedYear(title, artist);
    if (verified) return { year: verified, source: "verified" };

    if (this.yearCache[key]) {
      return { year: this.yearCache[key], source: "cache" };
    }

    const itunesYear = extractYear(rawReleaseDate);
    const looksLikeCompilation =
      COMPILATION_ALBUM_PATTERN.test(albumName || "") ||
      /remaster/i.test(title || "");

    if (looksLikeCompilation) {
      const mbYear = await this.queryMusicBrainz(title, artist);
      if (mbYear && (!itunesYear || mbYear < itunesYear)) {
        this.yearCache[key] = mbYear;
        saveYearCache(this.yearCache);
        return { year: mbYear, source: "musicbrainz" };
      }
    }

    if (itunesYear) {
      this.yearCache[key] = itunesYear;
      saveYearCache(this.yearCache);
    }
    return { year: itunesYear || 2000, source: "itunes" };
  }

  async queryMusicBrainz(title, artist) {
    try {
      const waitMs = Math.max(0, 1050 - (Date.now() - this.lastMbCall));
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      this.lastMbCall = Date.now();

      const cleanTitle = title.replace(/\s*[-–(].*$/g, "").trim();
      const primaryArtist = artist.split(/[,&]|feat\.|ft\./i)[0].trim();
      const q = `recording:"${cleanTitle}" AND artist:"${primaryArtist}"`;
      const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(q)}&fmt=json&limit=5`;

      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const data = await res.json();
      let earliest = null;
      for (const rec of data?.recordings || []) {
        const y = extractYear(rec["first-release-date"]);
        if (y && (!earliest || y < earliest)) earliest = y;
      }
      return earliest;
    } catch {
      return null;
    }
  }

  nextQuerySpec() {
    const idx = this.queryCounter++;

    // 80% era-balanced unique Italian artists (strictly 1 song per artist!)
    // 20% random Italian keyword discovery on IT store for unexpected artists outside the seed pool
    if (idx % 5 !== 4 && this.artistPool.length > 0) {
      let attempts = 0;
      let artistEntry = null;
      while (attempts < this.artistPool.length) {
        if (this.artistCursor >= this.artistPool.length) {
          this.artistCursor = 0;
          this.artistPool = buildBalancedArtistQueue(this.packId);
        }
        const cand = this.artistPool[this.artistCursor++];
        if (!this.isArtistOnCooldown(cand.name)) {
          artistEntry = cand;
          break;
        }
        attempts++;
      }

      if (!artistEntry) {
        // After 150+ unique artists played in a giant marathon, clear old cooldown and keep going
        this.usedArtistKeys.clear();
        this.recentArtistQueue = [];
        this.artistPool = buildBalancedArtistQueue(this.packId);
        this.artistCursor = 0;
        artistEntry = this.artistPool[this.artistCursor++];
      }

      return {
        term: artistEntry.name,
        attribute: "artistTerm",
        expectedArtist: artistEntry.name.toLowerCase(),
        label: `Catalogo Italia · ${artistEntry.era}`
      };
    }

    if (this.wordCursor >= this.wordPool.length) {
      this.wordCursor = 0;
      shuffleInPlace(this.wordPool);
    }
    const word = this.wordPool[this.wordCursor++];
    return {
      term: `${word} italia`,
      attribute: null,
      expectedArtist: null,
      label: "Scoperta Casuale Italia"
    };
  }

  async fetchSingleSongForSpec(spec) {
    const [minYear, maxYear] = this.yearBounds;
    const data = await searchItunes(spec.term, {
      limit: 25,
      attribute: spec.attribute
    });
    const results = shuffleInPlace([...(data?.results || [])]);

    for (const item of results) {
      if (!this.isCleanPreviewTrack(item)) continue;

      if (spec.expectedArtist) {
        const foundArtist = (item.artistName || "").toLowerCase();
        const token = spec.expectedArtist.split(" ")[0];
        if (!foundArtist.includes(token)) continue;
      }

      const cleanTitle = (item.trackName || "")
        .replace(/\s*[-–(]\s*\d{4}\s*Remaster.*$/i, "")
        .replace(/\s*\(Remastered.*?\)/gi, "")
        .trim();
      const artist = item.artistName || "Artista Italiano";

      if (this.isArtistOnCooldown(artist)) continue;

      const songKey = normalizeSongKey(cleanTitle, artist);
      if (this.seenSongKeys.has(songKey)) continue;

      const verifiedYear = lookupVerifiedYear(cleanTitle, artist);
      const rawYear = extractYear(item.releaseDate);
      const year = verifiedYear || rawYear || 2000;
      const needsYearCheck =
        !verifiedYear &&
        (COMPILATION_ALBUM_PATTERN.test(item.collectionName || "") ||
          /remaster/i.test(item.trackName || ""));

      if (!needsYearCheck && (year < minYear || year > maxYear)) {
        continue;
      }

      return {
        songKey,
        song: {
          id: `itn-${item.trackId}`,
          previewUrl: item.previewUrl,
          title: cleanTitle,
          artist,
          year,
          album: item.collectionName || "",
          coverUrl: (item.artworkUrl100 || "").replace("100x100bb", "300x300bb"),
          needsYearCheck,
          rawReleaseDate: item.releaseDate || "",
          hint: spec.label
        }
      };
    }

    return null;
  }

  async ensureBuffer(minSongs = 14) {
    if (this.isFetching) return;
    if (this.buffer.length >= minSongs) return;
    this.isFetching = true;

    try {
      // Run up to 3 fast parallel waves of 6 distinct artists each -> 12-18 completely different singers!
      let wave = 0;
      while (this.buffer.length < minSongs && wave < 4) {
        const needed = Math.min(6, Math.max(4, minSongs - this.buffer.length + 2));
        const specs = Array.from({ length: needed }, () => this.nextQuerySpec());

        const settled = await Promise.allSettled(
          specs.map((spec) => this.fetchSingleSongForSpec(spec))
        );

        for (const res of settled) {
          if (res.status !== "fulfilled" || !res.value) continue;
          const { songKey, song } = res.value;
          if (this.seenSongKeys.has(songKey)) continue;
          if (this.isArtistOnCooldown(song.artist)) continue;

          this.seenSongKeys.add(songKey);
          this.markArtistUsed(song.artist);
          this.buffer.push(song);
          this.discoveredTotal += 1;
        }

        wave++;
      }

      shuffleInPlace(this.buffer);
    } finally {
      this.isFetching = false;
    }
  }

  async drawNext() {
    if (this.buffer.length < 5) {
      await this.ensureBuffer(14);
    }
    const song = this.buffer.shift();
    if (!song) {
      throw new Error("Impossibile raggiungere il catalogo musicale. Controlla la connessione internet.");
    }

    if (song.needsYearCheck) {
      const refined = await this.resolveOriginalYear(
        song.title,
        song.artist,
        song.album,
        song.rawReleaseDate
      );
      song.year = refined.year;
      song.yearSource = refined.source;
      song.needsYearCheck = false;
    }

    // Background refill with new unique artists so next turn is instantaneous
    if (this.buffer.length < 8) {
      this.ensureBuffer(14).catch(() => {});
    }

    return song;
  }
}

// Reusable HTML5 Audio player for real 30-second previews (works natively on Google TV, Xbox Edge & browsers!)
export class FreePreviewAudioPlayer {
  constructor(onStateChange) {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.loop = true;
    this.onStateChange = onStateChange;
    this.muted = false;
    this.currentUrl = "";

    this.audio.addEventListener("timeupdate", () => {
      if (this.onStateChange) {
        const dur = this.audio.duration || 30;
        const pct = Math.min(100, (this.audio.currentTime / dur) * 100);
        this.onStateChange({ playing: !this.audio.paused, progressPct: pct });
      }
    });

    this.audio.addEventListener("pause", () => {
      if (this.onStateChange) this.onStateChange({ playing: false });
    });

    this.audio.addEventListener("play", () => {
      if (this.onStateChange) this.onStateChange({ playing: true });
    });
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.audio.muted = this.muted;
  }

  async play(previewUrl) {
    if (!previewUrl) throw new Error("Anteprima audio non disponibile per questo brano.");
    if (this.currentUrl !== previewUrl) {
      this.audio.pause();
      this.audio.src = previewUrl;
      this.audio.currentTime = 0;
      this.currentUrl = previewUrl;
    }
    this.audio.muted = this.muted;
    await this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  stop() {
    this.audio.pause();
    try {
      this.audio.currentTime = 0;
    } catch {
      // Ignore if media not loaded
    }
    this.currentUrl = "";
  }
}
