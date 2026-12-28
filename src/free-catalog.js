// Free, Zero-Login Random Italian Music Catalog Engine (1,000+ real songs, 30s original studio audio previews)
// Uses Apple iTunes Search API (country=IT) with automatic fetch + JSONP fallback (works reliably in Xbox Edge & all browsers).
// Includes anti-remaster original year verification (built-in verified index + MusicBrainz first-release-date).

import {
  getArtistPoolForPack,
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

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function extractYear(dateStr) {
  if (!dateStr) return null;
  const m = String(dateStr).match(/^(\d{4})/);
  const y = m ? Number(m[1]) : null;
  return y && y >= 1945 && y <= 2030 ? y : null;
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

// JSONP fallback so iTunes Search works even in strict CORS environments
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
    this.artistPool = shuffleInPlace(getArtistPoolForPack(packId));
    this.artistCursor = 0;
    this.wordCursor = 0;
    this.wordPool = shuffleInPlace([...ITALIAN_FREE_WORDS]);
    this.buffer = [];
    this.seenKeys = new Set();
    this.discoveredTotal = 0;
    this.isFetching = false;
    this.yearCache = loadYearCache();
    this.lastMbCall = 0;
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

  nextQuerySpec(step) {
    // 75% iconic Italian artists (ensures authentic Italian music across all eras)
    // 25% global Italian word discovery on IT store for unexpected surprises
    if (step % 4 !== 3 && this.artistPool.length > 0) {
      if (this.artistCursor >= this.artistPool.length) {
        this.artistCursor = 0;
        shuffleInPlace(this.artistPool);
      }
      const artistEntry = this.artistPool[this.artistCursor++];
      return {
        term: artistEntry.name,
        attribute: "artistTerm",
        expectedArtist: artistEntry.name.toLowerCase(),
        maxTake: 4,
        label: `Catalogo Italia Gratis · ${artistEntry.era}`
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
      maxTake: 3,
      label: "Scoperta Casuale Italia (Gratis)"
    };
  }

  async ensureBuffer(minSongs = 16) {
    if (this.isFetching) return;
    if (this.buffer.length >= minSongs) return;
    this.isFetching = true;

    const [minYear, maxYear] = this.yearBounds;

    try {
      let step = 0;
      while (this.buffer.length < minSongs && step < 8) {
        const spec = this.nextQuerySpec(step);

        try {
          const data = await searchItunes(spec.term, {
            limit: 25,
            attribute: spec.attribute
          });
          const results = data?.results || [];
          const candidates = [];

          for (const item of results) {
            if (!this.isCleanPreviewTrack(item)) continue;

            // Keep artist queries tightly matched to the Italian artist so foreign homonyms don't sneak in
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
            const key = normalizeSongKey(cleanTitle, artist);
            if (this.seenKeys.has(key)) continue;

            const verifiedYear = lookupVerifiedYear(cleanTitle, artist);
            const rawYear = extractYear(item.releaseDate);
            const year = verifiedYear || rawYear || 2000;
            const needsYearCheck =
              !verifiedYear &&
              (COMPILATION_ALBUM_PATTERN.test(item.collectionName || "") ||
                /remaster/i.test(item.trackName || ""));

            // Respect selected era filter (allow compilation tracks through so MusicBrainz can fix their year later)
            if (!needsYearCheck && (year < minYear || year > maxYear)) {
              continue;
            }

            this.seenKeys.add(key);
            candidates.push({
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
            });
          }

          shuffleInPlace(candidates);
          const picked = candidates.slice(0, spec.maxTake);
          this.buffer.push(...picked);
          this.discoveredTotal += picked.length;
        } catch {
          // Continue with next artist/word if one query hiccups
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
      await this.ensureBuffer(16);
    }
    const song = this.buffer.shift();
    if (!song) {
      throw new Error("Impossibile raggiungere il catalogo musicale gratuito. Controlla la connessione internet.");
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

    // Background refill so the next turn is always instantaneous
    if (this.buffer.length < 10) {
      this.ensureBuffer(16).catch(() => {});
    }

    return song;
  }
}

// Reusable HTML5 Audio player for real 30-second previews (works natively in PC & Xbox Edge!)
export class FreePreviewAudioPlayer {
  constructor(onStateChange) {
    this.audio = new Audio();
    this.audio.preload = "auto";
    this.audio.loop = true; // Loops 30s preview seamlessly until player locks their guess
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
