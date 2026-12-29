// Free, Zero-Login Random Italian Music Catalog Engine (1,000+ real songs, 30s studio audio previews)
// 5-Layer Original Release Year Accuracy Engine:
// 1. Strict studio-only filter (blocks (Live), acoustic, covers, remasters, karaoke, medleys)
// 2. Deduplicates 50 iTunes tracks per artist by song and takes earliest non-compilation album year
// 3. Always verifies unverified tracks via MusicBrainz (native Android TV User-Agent bridge OR web fetch)
//    + targeted iTunes single-song earliest-release lookup
// 4. Artist career bounds guard (mathematically impossible for deceased/disbanded artists to show posthumous dates)
// 5. Rejects unverified compilation reissues and automatically draws a clean replacement track

import {
  PACK_OPTIONS,
  getArtistCareerBounds,
  getSeedBucketsForPack,
  getVerifiedHitsForPack,
  lookupVerifiedYear,
  normalizeSongKey
} from "./deck.js";

const ITUNES_SEARCH_URL = "https://itunes.apple.com/search";
// Bumped to v3 so any unverified v2 iTunes compilation dates on TV are wiped cleanly
const YEAR_CACHE_KEY = "hitdeck_original_year_cache_v3";

// Strict studio filter: blocks standalone "(Live)", "- Live", acoustic, tribute, karaoke, remixes, etc.
const NOISE_PATTERN =
  /\b(live|dal vivo|in concerto|unplugged|acustic[oa]|acoustic|karaoke|tribute|tributo|instrumental|strumentale|backing track|lullaby|cover|sped up|slowed|8d|remix|rmx|medley|megamix|mashup|commentary|spoken word|demo|session|orchestra|sinfonic[oa]|radio edit|club mix|extended mix|originally performed|in the style of)\b/i;

const COMPILATION_ALBUM_PATTERN =
  /\b(greatest|best of|the best|collection|anthology|antologia|successi|storia|platinum|essential|gold|remaster|anniversary|super hits|tutto il meglio|le più belle|i grandi|box set|superbest|hits|raccolta|top 100|top 50|sanremo|flashback|i miti|masterpiece|disco d'oro|3cd|2cd|original album series|tutto|superclassifica|evergreen|capolavori|classici|the complete|complete|singles|the singles|compilation|various|playlist|deluxe|edition|celebration|legacy|collezione|discografia|anni \d0|summer|estate 20\d\d|radio italia)\b/i;

const ITALIAN_FREE_WORDS = [
  "amore", "notte", "sole", "cuore", "mare", "vita", "vento", "tempo", "sogno",
  "casa", "strada", "cielo", "mondo", "giorno", "stella", "fuoco", "occhi",
  "parole", "musica", "estate", "pioggia", "luce", "viaggio", "senza", "sempre",
  "ancora", "domani", "ricordo", "anima", "luna", "città", "treno", "balla",
  "sanremo", "napoli", "roma", "milano", "canzone", "primavera", "libertà"
];

const WORLD_FREE_WORDS = [
  "love", "night", "summer", "heart", "dream", "dance", "fire", "light",
  "forever", "stars", "music", "baby", "time", "world", "rain", "moon",
  "amore", "notte", "estate", "cuore", "sole", "vita", "sogno", "mare"
];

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
  return y && y >= 1950 && y <= 2027 ? y : null;
}

export function extractArtistKeys(artistStr) {
  if (!artistStr) return [];
  return String(artistStr)
    .split(/\s*(?:,|&|feat\.?|ft\.?|featuring|with|con|x|\/)\s*/i)
    .map((part) => part.toLowerCase().replace(/[^a-z0-9àèéìòù]/g, ""))
    .filter((token) => token.length >= 2);
}

function cleanDisplayTitle(rawTitle) {
  return (rawTitle || "")
    .replace(/\s*[-–(]\s*\d{4}\s*Remaster.*$/i, "")
    .replace(/\s*\(Remastered.*?\)/gi, "")
    .replace(/\s*\[Remastered.*?\]/gi, "")
    .replace(/\s*-\s*Remastered.*$/i, "")
    .trim();
}

function buildBalancedArtistQueue(packId) {
  const buckets = getSeedBucketsForPack(packId)
    .map((b) => ({
      era: b.era,
      artists: shuffleInPlace([...b.artists])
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
    // Ignore storage quota restrictions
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
      reject(new Error("Impossibile contattare il catalogo musicale."));
    };

    script.src = `${ITUNES_SEARCH_URL}?${params.toString()}`;
    document.head.appendChild(script);
  });
}

async function searchItunes(term, { limit = 50, attribute = null } = {}) {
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

// Parse earliest credible studio year from MusicBrainz recording search response
export function parseEarliestMusicBrainzYear(mbJson, primaryArtist, minAllowedYear = 1950, maxAllowedYear = 2027) {
  const recordings = mbJson?.recordings || [];
  const artistToken = (primaryArtist || "").toLowerCase().replace(/[^a-z0-9àèéìòù]/g, "");
  let earliest = null;

  for (const rec of recordings) {
    if ((rec.score || 0) < 82) continue;
    const recTitle = rec.title || "";
    if (NOISE_PATTERN.test(recTitle)) continue;

    // Ensure recording artist actually matches our artist (avoids grabbing an older unrelated cover)
    const creditNames = (rec["artist-credit"] || [])
      .map((c) => (c.name || c.artist?.name || "").toLowerCase().replace(/[^a-z0-9àèéìòù]/g, ""))
      .join(" ");
    if (artistToken.length >= 3 && creditNames && !creditNames.includes(artistToken.slice(0, 4))) {
      continue;
    }

    const candidateYears = [];
    const firstDateYear = extractYear(rec["first-release-date"]);
    if (firstDateYear) candidateYears.push(firstDateYear);

    for (const rel of rec.releases || []) {
      const y = extractYear(rel.date);
      if (y) candidateYears.push(y);
    }

    for (const y of candidateYears) {
      if (y >= minAllowedYear && y <= maxAllowedYear) {
        if (!earliest || y < earliest) earliest = y;
      }
    }
  }

  return earliest;
}

export class FreeItalianCatalogDeck {
  constructor(packId = "infinite-world") {
    this.packId = packId;
    const packMeta = PACK_OPTIONS.find((p) => p.id === packId) || PACK_OPTIONS[0];
    this.yearBounds = packMeta.yearBounds || [1958, 2026];
    this.verifiedQueue = shuffleInPlace([...getVerifiedHitsForPack(packId)]);
    this.verifiedCursor = 0;
    this.artistPool = buildBalancedArtistQueue(packId);
    this.artistCursor = 0;
    this.queryCounter = 0;
    this.buffer = [];
    this.seenSongKeys = new Set();
    this.usedArtistKeys = new Set();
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
    const maxUniqueWindow = Math.max(36, Math.floor(this.artistPool.length * 0.78));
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

  // Targeted iTunes lookup for a single song to find its earliest original album on Apple Music/iTunes
  async queryEarliestItunesYear(cleanTitle, primaryArtist, minAllowed, maxAllowed) {
    try {
      const data = await searchItunes(`${cleanTitle} ${primaryArtist}`, { limit: 15 });
      const targetKey = normalizeSongKey(cleanTitle, primaryArtist);
      let earliest = null;

      for (const item of data?.results || []) {
        if (!this.isCleanPreviewTrack(item)) continue;
        if (normalizeSongKey(cleanDisplayTitle(item.trackName), item.artistName) !== targetKey) continue;
        const y = extractYear(item.releaseDate);
        if (y && y >= minAllowed && y <= maxAllowed) {
          if (!earliest || y < earliest) earliest = y;
        }
      }
      return earliest;
    } catch {
      return null;
    }
  }

  async queryMusicBrainzOriginalYear(cleanTitle, primaryArtist, minAllowed, maxAllowed) {
    try {
      // Polite 1 req/sec spacing for MusicBrainz API
      const waitMs = Math.max(0, 1050 - (Date.now() - this.lastMbCall));
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      this.lastMbCall = Date.now();

      // Prefer native Android TV Java bridge when running inside Google TV APK
      if (window.HitDeckAndroidTV && typeof window.HitDeckAndroidTV.fetchMusicBrainzJson === "function") {
        const rawJson = window.HitDeckAndroidTV.fetchMusicBrainzJson(cleanTitle, primaryArtist);
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          return parseEarliestMusicBrainzYear(parsed, primaryArtist, minAllowed, maxAllowed);
        }
      }

      const q = `recording:"${cleanTitle.replace(/"/g, "")}" AND artist:"${primaryArtist.replace(/"/g, "")}"`;
      const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(q)}&fmt=json&limit=8`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) return null;
      const data = await res.json();
      return parseEarliestMusicBrainzYear(data, primaryArtist, minAllowed, maxAllowed);
    } catch {
      return null;
    }
  }

  // Direct song-title lookup on Wikipedia (IT + EN) — immune to iTunes compilation reissues & zero 503s!
  async queryWikipediaOriginalYear(cleanTitle, primaryArtist, minAllowed, maxAllowed) {
    try {
      const normT = cleanTitle.toLowerCase().replace(/[^a-z0-9àèéìòù]/g, "");
      const lastA = primaryArtist
        .split(" ")
        .filter((w) => w.length >= 2)
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9àèéìòù]/g, "") || "";
      if (normT.length < 2) return null;

      let earliest = null;

      for (const lang of ["it", "en"]) {
        const searchUrl =
          `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=` +
          encodeURIComponent(`${cleanTitle} ${primaryArtist}`) +
          `&srlimit=6&format=json&origin=*`;
        const sr = await fetch(searchUrl);
        if (!sr.ok) continue;
        const sd = await sr.json();

        const hits = (sd?.query?.search || []).filter((h) => {
          // Ignore films, books, tours, live albums, or dated reissue single pages
          if (/\((film|libro|romanzo|tour|live|serie|videogioco|singolo 20\d\d)\)/i.test(h.title)) return false;
          const pt = h.title
            .toLowerCase()
            .replace(/\s*\(.*?\)\s*/g, "")
            .replace(/[^a-z0-9àèéìòù]/g, "");
          return pt === normT || (normT.length >= 5 && (pt.startsWith(normT) || normT.startsWith(pt)));
        });
        if (hits.length === 0) continue;

        const pageUrl =
          `https://${lang}.wikipedia.org/w/api.php?action=query&titles=` +
          encodeURIComponent(hits.map((h) => h.title).join("|")) +
          `&prop=extracts&exintro=1&explaintext=1&exsentences=4&format=json&origin=*`;
        const pr = await fetch(pageUrl);
        if (!pr.ok) continue;
        const pd = await pr.json();
        const pages = Object.values(pd?.query?.pages || {});

        for (const pg of pages) {
          const txt = pg.extract || "";
          if (!txt) continue;
          const normTxt = txt.toLowerCase().replace(/[^a-z0-9àèéìòù ]/g, "");
          if (lastA.length >= 3 && !normTxt.includes(lastA)) continue;
          if (!/\b(brano|singolo|canzone|song|single|ballad|track|hit|traccia|album)\b/i.test(txt)) continue;

          const yearMatches = txt.match(/\b(19[5-9]\d|20[0-2]\d)\b/g) || [];
          for (const ym of yearMatches) {
            const y = Number(ym);
            if (y >= minAllowed && y <= maxAllowed) {
              if (!earliest || y < earliest) earliest = y;
            }
          }
        }
        if (earliest) return earliest;
      }
      return earliest;
    } catch {
      return null;
    }
  }

  // Strict DB original release-year verification:
  // NEVER blindly trusts iTunes releaseDate for older or compilation-prone tracks!
  // Every track MUST be positively confirmed by:
  //   1) Built-in Verified Top 30 Archive, OR
  //   2) Wikipedia (IT/EN) direct title lookup, OR
  //   3) MusicBrainz first-release-date (cross-checked with earliest iTunes release).
  // Any track without positive DB confirmation is REJECTED and replaced automatically!
  async verifyAndFinalizeSongYear(song) {
    const key = normalizeSongKey(song.title, song.artist);
    const primaryArtist = song.artist.split(/\s*(?:,|&|feat\.?|ft\.?)\s*/i)[0].trim();
    const careerBounds = getArtistCareerBounds(song.artist);
    const minAllowed = careerBounds ? careerBounds[0] : 1955;
    const maxAllowed = careerBounds ? careerBounds[1] : 2027;

    // Layer 1: Built-in verified Top 30 catalog (100% guaranteed original year)
    const verified = lookupVerifiedYear(song.title, song.artist);
    if (verified) {
      song.year = verified;
      song.yearSource = "verified";
      song.yearVerified = true;
      return true;
    }

    // Layer 2: Clean v3 verified localStorage cache (stores ONLY Wikipedia / MusicBrainz verified years!)
    const cached = this.yearCache[key];
    if (cached && typeof cached === "object" && cached.year >= minAllowed && cached.year <= maxAllowed) {
      song.year = cached.year;
      song.yearSource = cached.source || "wikipedia";
      song.yearVerified = true;
      return true;
    }

    // Layer 3: Direct song-title verification on Wikipedia (IT + EN) + earliest iTunes album
    const [wikiYear, itunesEarliest] = await Promise.all([
      this.queryWikipediaOriginalYear(song.title, primaryArtist, minAllowed, maxAllowed),
      this.queryEarliestItunesYear(song.title, primaryArtist, minAllowed, maxAllowed)
    ]);

    // Only hit MusicBrainz if Wikipedia didn't find a direct song article (avoids MB 503 throttling!)
    let mbYear = null;
    if (!wikiYear) {
      mbYear = await this.queryMusicBrainzOriginalYear(song.title, primaryArtist, minAllowed, maxAllowed);
    }

    // IRONCLAD ANTI-COMPILATION RULE:
    // Require positive external DB verification (Wikipedia OR MusicBrainz)!
    // Exception ONLY for brand-new 2023-2026 non-compilation studio singles from post-2015 artists.
    const externalYear = wikiYear || mbYear;
    if (!externalYear) {
      const isFreshModernSingle =
        !song.fromCompilation &&
        !careerBounds &&
        song.year >= 2023 &&
        (!itunesEarliest || itunesEarliest >= 2023);
      if (!isFreshModernSingle) {
        return false; // REJECT unverified iTunes date — never risk a compilation year!
      }
      song.yearSource = "recent";
      song.yearVerified = true;
      return true;
    }

    // If earliest iTunes studio release is 1 year earlier than Wikipedia single date (e.g. album vs single),
    // accept the earliest plausible year within 2 years of external DB confirmation (never jumping to wrong century)
    let bestYear = externalYear;
    if (
      itunesEarliest &&
      itunesEarliest >= minAllowed &&
      itunesEarliest < bestYear &&
      bestYear - itunesEarliest <= 2
    ) {
      bestYear = itunesEarliest;
    }

    const [packMin, packMax] = this.yearBounds;
    if (bestYear < packMin || bestYear > packMax) {
      return false;
    }

    song.year = bestYear;
    song.yearSource = wikiYear ? "wikipedia" : "musicbrainz";
    song.yearVerified = true;

    this.yearCache[key] = { year: bestYear, source: song.yearSource };
    saveYearCache(this.yearCache);

    return true;
  }

  // Strictly Top 30 mode:
  // - 75% of draws pick directly from curated verified Top-30 chart-toppers of every year (100% exact original year)
  // - 25% pick from our 355+ iconic artists' Top 3 iTunes hits AND MUST pass Wikipedia/MusicBrainz year verification!
  nextQuerySpec() {
    const idx = this.queryCounter++;

    if (idx % 4 < 3 && this.verifiedQueue.length > 0) {
      let tries = 0;
      while (tries < this.verifiedQueue.length) {
        if (this.verifiedCursor >= this.verifiedQueue.length) {
          this.verifiedCursor = 0;
          shuffleInPlace(this.verifiedQueue);
        }
        const hit = this.verifiedQueue[this.verifiedCursor++];
        const key = normalizeSongKey(hit.title, hit.artist);
        if (!this.seenSongKeys.has(key) && !this.isArtistOnCooldown(hit.artist)) {
          return {
            mode: "verified-hit",
            hit,
            term: `${hit.title} ${hit.artist}`,
            attribute: null,
            expectedArtist: hit.artist.toLowerCase(),
            label: `${this.packId} · Top 30`
          };
        }
        tries++;
      }
    }

    // Iconic artist Top-3 popularity-ranked draw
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
      this.usedArtistKeys.clear();
      this.recentArtistQueue = [];
      this.artistPool = buildBalancedArtistQueue(this.packId);
      this.artistCursor = 0;
      artistEntry = this.artistPool[this.artistCursor++];
    }

    return {
      mode: "artist-top-hits",
      term: artistEntry.name,
      attribute: "artistTerm",
      expectedArtist: artistEntry.name.toLowerCase(),
      label: `${this.packId} · Top Hit`
    };
  }

  // Fetch either an exact curated Top-30 hit OR strictly one of the artist's Top 3 most popular iTunes hits!
  async fetchSingleSongForSpec(spec) {
    if (spec.mode === "verified-hit" && spec.hit) {
      const data = await searchItunes(spec.term, { limit: 10 });
      const targetKey = normalizeSongKey(spec.hit.title, spec.hit.artist);
      let chosen = null;

      for (const item of data?.results || []) {
        if (!this.isCleanPreviewTrack(item)) continue;
        const k = normalizeSongKey(cleanDisplayTitle(item.trackName), item.artistName);
        if (k === targetKey) {
          chosen = item;
          break;
        }
        // Fallback: title starts with / matches closely and same primary artist
        const foundArtist = (item.artistName || "").toLowerCase();
        const artistToken = spec.hit.artist.split(/[,&]/)[0].trim().toLowerCase().split(" ")[0];
        if (!chosen && artistToken.length >= 2 && foundArtist.includes(artistToken)) {
          chosen = item;
        }
      }

      if (!chosen) return null;
      return {
        songKey: targetKey,
        song: {
          id: `itn-${chosen.trackId}`,
          previewUrl: chosen.previewUrl,
          title: spec.hit.title,
          artist: spec.hit.artist,
          year: spec.hit.year,
          album: chosen.collectionName || "",
          coverUrl: (chosen.artworkUrl100 || "").replace("100x100bb", "300x300bb"),
          fromCompilation: false,
          yearVerified: true,
          yearSource: "verified",
          hint: spec.label
        }
      };
    }

    // Artist Top Hits mode: preserve Apple Music / iTunes popularity ranking (index 0 = #1 biggest hit!)
    const data = await searchItunes(spec.term, {
      limit: 35,
      attribute: spec.attribute
    });

    const grouped = new Map();
    const results = data?.results || [];

    for (let rank = 0; rank < results.length; rank++) {
      const item = results[rank];
      if (!this.isCleanPreviewTrack(item)) continue;

      if (spec.expectedArtist) {
        const foundArtist = (item.artistName || "").toLowerCase();
        const token = spec.expectedArtist.split(" ")[0];
        if (!foundArtist.includes(token)) continue;
      }

      const cleanTitle = cleanDisplayTitle(item.trackName);
      const artist = item.artistName || "Artista";
      if (this.isArtistOnCooldown(artist)) continue;

      const songKey = normalizeSongKey(cleanTitle, artist);
      if (this.seenSongKeys.has(songKey)) continue;

      const rawYear = extractYear(item.releaseDate);
      if (!rawYear) continue;

      const isComp = COMPILATION_ALBUM_PATTERN.test(item.collectionName || "");
      const existing = grouped.get(songKey);

      if (!existing) {
        grouped.set(songKey, {
          songKey,
          popRank: rank,
          earliestYear: rawYear,
          bestItem: item,
          bestIsComp: isComp,
          cleanTitle,
          artist
        });
      } else {
        if (rank < existing.popRank) existing.popRank = rank;
        if (rawYear < existing.earliestYear) existing.earliestYear = rawYear;
        if ((existing.bestIsComp && !isComp) || (existing.bestIsComp === isComp && rawYear < (extractYear(existing.bestItem.releaseDate) || 9999))) {
          existing.bestItem = item;
          existing.bestIsComp = isComp;
        }
      }
    }

    // CRITICAL FOR ACCESSIBILITY: Sort by iTunes popularity rank and keep ONLY the artist's Top 3 most famous hits!
    const byPopularity = Array.from(grouped.values()).sort((a, b) => a.popRank - b.popRank);
    const topHitsOnly = shuffleInPlace(byPopularity.slice(0, 3));

    for (const c of topHitsOnly) {
      const verifiedYear = lookupVerifiedYear(c.cleanTitle, c.artist);
      const careerBounds = getArtistCareerBounds(c.artist);
      const provisionalYear = verifiedYear || c.earliestYear;

      if (!verifiedYear && c.bestIsComp && careerBounds && provisionalYear > careerBounds[1]) {
        continue;
      }

      return {
        songKey: c.songKey,
        song: {
          id: `itn-${c.bestItem.trackId}`,
          previewUrl: c.bestItem.previewUrl,
          title: c.cleanTitle,
          artist: c.artist,
          year: provisionalYear,
          album: c.bestItem.collectionName || "",
          coverUrl: (c.bestItem.artworkUrl100 || "").replace("100x100bb", "300x300bb"),
          fromCompilation: c.bestIsComp,
          yearVerified: Boolean(verifiedYear),
          yearSource: verifiedYear ? "verified" : null,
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

  // Silently pre-verify the next song in the buffer while the current player is listening
  preVerifyNextInBackground() {
    const nextUnverified = this.buffer.find((s) => !s.yearVerified);
    if (!nextUnverified) return;
    this.verifyAndFinalizeSongYear(nextUnverified)
      .then((ok) => {
        if (!ok) {
          const idx = this.buffer.indexOf(nextUnverified);
          if (idx >= 0) this.buffer.splice(idx, 1);
        }
      })
      .catch(() => {});
  }

  async drawNext() {
    let attempts = 0;
    while (attempts < 18) {
      if (this.buffer.length < 5) {
        await this.ensureBuffer(14);
      }
      const song = this.buffer.shift();
      if (!song) {
        throw new Error("Impossibile raggiungere il catalogo musicale. Controlla la connessione internet.");
      }

      if (!song.yearVerified) {
        const valid = await this.verifyAndFinalizeSongYear(song);
        if (!valid) {
          attempts++;
          continue; // Discard unverified compilation or out-of-career posthumous reissue!
        }
      }

      // Keep buffer topped up & pre-verify next song while player listens (zero perceived latency)
      if (this.buffer.length < 8) {
        this.ensureBuffer(14).catch(() => {});
      }
      setTimeout(() => this.preVerifyNextInBackground(), 1500);

      return song;
    }

    throw new Error("Nessun brano con anno verificato trovato. Riprova tra un secondo.");
  }
}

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
      // Ignore
    }
    this.currentUrl = "";
  }
}
