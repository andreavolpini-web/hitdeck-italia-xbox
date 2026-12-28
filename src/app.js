// Application controller uniting HitDeckGame, SpotifyClient (pure random Italian catalog),
// XboxControllerManager, SoundEngine, Hi-Fi Vinyl Console visuals, live equalizer, and confetti FX.

import {
  ITALIAN_VERIFIED_HITS,
  PACK_OPTIONS,
  getDemoSongsByPack,
  getTotalSeededArtistCount
} from "./deck.js";
import { SoundEngine } from "./audio.js";
import { XboxControllerManager } from "./gamepad.js";
import { SpotifyClient } from "./spotify.js";
import { FreeItalianCatalogDeck, FreePreviewAudioPlayer } from "./free-catalog.js";
import {
  HitDeckGame,
  PHASES,
  PLAYER_COLORS,
  describeSlot
} from "./game.js";
import { XboxBridge } from "./xbox-bridge.js";

const stageEl = document.getElementById("stage");
const toastEl = document.getElementById("toast");
const gamepadStatusEl = document.getElementById("gamepadStatus");
const spotifyStatusEl = document.getElementById("spotifyStatus");
const promptsEl = document.getElementById("xboxPrompts");
const deckCounterEl = document.getElementById("deckCounter");
const soundToggleBtn = document.getElementById("soundToggleBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const platformLabelEl = document.getElementById("platformLabel");
const fxCanvas = document.getElementById("fxCanvas");
const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;

const PLAYER_BADGES = ["LP", "45", "FM", "HI", "DJ", "TV"];
const PACK_SWATCHES = {
  "infinite-italia": ["#d97706", "#16a34a", "#dc2626"],
  "italia-classici": ["#b45309", "#dc2626", "#f59e0b"],
  "italia-2000-oggi": ["#0284c7", "#10b981", "#ea580c"],
  "italia-2020s": ["#be123c", "#f59e0b", "#16a34a"]
};

const game = new HitDeckGame();
const sound = new SoundEngine();
const spotify = new SpotifyClient();
const freeAudio = new FreePreviewAudioPlayer(({ progressPct }) => {
  if (typeof progressPct === "number") {
    const fill = document.getElementById("audioProgressFill");
    if (fill) fill.style.width = `${progressPct.toFixed(1)}%`;
  }
});

const uiState = {
  playerNames: ["Giocatore 1", "Giocatore 2"],
  targetCards: 10,
  packId: "infinite-italia",
  sourceMode: "free-catalog", // "free-catalog" | "spotify-catalog" | "demo"
  enableChallenges: true,
  enableBonusGuess: true,
  devices: [],
  isPlayingAudio: false,
  isBusy: false,
  demoQueue: [],
  freeDeck: null,
  spotifyDeck: null
};

// --- Confetti Particle FX & Live Equalizer Loops ---
let confettiParticles = [];
let eqPhase = 0;

function resizeFxCanvas() {
  if (!fxCanvas) return;
  fxCanvas.width = window.innerWidth;
  fxCanvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeFxCanvas);
resizeFxCanvas();

function spawnConfetti(count = 80, palette = ["#16a34a", "#f59e0b", "#ef4444", "#38bdf8", "#fde047"]) {
  if (!fxCanvas) return;
  const cx = fxCanvas.width / 2;
  const cy = fxCanvas.height * 0.36;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 10;
    confettiParticles.push({
      x: cx + (Math.random() - 0.5) * 140,
      y: cy + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      size: 6 + Math.random() * 6,
      color: palette[i % palette.length],
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 0.28,
      life: 1
    });
  }
}

function tickVisualLoops() {
  // 1. Confetti layer
  if (fxCtx && fxCanvas) {
    if (confettiParticles.length > 0) {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      confettiParticles = confettiParticles.filter((p) => p.life > 0.02);
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life -= 0.014;
        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, p.life);
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.rot);
        fxCtx.fillStyle = p.color;
        fxCtx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
        fxCtx.restore();
      }
    } else {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
  }

  // 2. Live spectrum visualizer on Playing screen
  const eqCanvas = document.getElementById("eqCanvas");
  if (eqCanvas) {
    const ctx = eqCanvas.getContext("2d");
    const w = eqCanvas.width;
    const h = eqCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const bars = 26;
    const gap = 4;
    const barW = (w - gap * (bars - 1)) / bars;
    eqPhase += uiState.isPlayingAudio ? 0.14 : 0.025;

    for (let i = 0; i < bars; i++) {
      const wave = uiState.isPlayingAudio
        ? 0.22 + 0.74 * Math.abs(Math.sin(eqPhase + i * 0.42) * Math.cos(eqPhase * 0.55 - i * 0.19))
        : 0.12;
      const bh = Math.max(5, wave * (h - 6));
      const x = i * (barW + gap);
      const y = h - bh;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, "#107c10");
      grad.addColorStop(0.6, "#f59e0b");
      grad.addColorStop(1, "#ef4444");
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, barW, bh, 4);
      else ctx.rect(x, y, barW, bh);
      ctx.fill();
    }
  }

  requestAnimationFrame(tickVisualLoops);
}
requestAnimationFrame(tickVisualLoops);

// --- Visual Sleeve Helpers ---
function getDecadeSleeve(year) {
  if (year < 1970) {
    return { tag: "60s BEAT", bg: "linear-gradient(145deg,#2b2118 0%,#4d3320 55%,#8c4a27 100%)", accent: "#f5d08a", stripe: "#e07a5f", labelBg: "#f4e4c1", labelText: "#2b2118" };
  }
  if (year < 1980) {
    return { tag: "70s GROOVE", bg: "linear-gradient(145deg,#7c2d12 0%,#c2410c 55%,#eab308 100%)", accent: "#fef08a", stripe: "#fb923c", labelBg: "#fff7ed", labelText: "#7c2d12" };
  }
  if (year < 1990) {
    return { tag: "80s SYNTH", bg: "linear-gradient(145deg,#0f3d4c 0%,#0e7490 55%,#f97316 100%)", accent: "#fde047", stripe: "#fb7185", labelBg: "#ecfeff", labelText: "#0f3d4c" };
  }
  if (year < 2000) {
    return { tag: "90s POP", bg: "linear-gradient(145deg,#1e3a8a 0%,#1d4ed8 58%,#10b981 100%)", accent: "#bef264", stripe: "#facc15", labelBg: "#eff6ff", labelText: "#1e3a8a" };
  }
  if (year < 2010) {
    return { tag: "2000s HITS", bg: "linear-gradient(145deg,#1f2937 0%,#0369a1 58%,#38bdf8 100%)", accent: "#fde68a", stripe: "#fbbf24", labelBg: "#f0f9ff", labelText: "#0c4a6e" };
  }
  if (year < 2020) {
    return { tag: "2010s INDIE", bg: "linear-gradient(145deg,#064e3b 0%,#047857 56%,#d97706 100%)", accent: "#fef08a", stripe: "#34d399", labelBg: "#ecfdf5", labelText: "#064e3b" };
  }
  return { tag: "2020s STAGE", bg: "linear-gradient(145deg,#7f1d1d 0%,#be123c 55%,#f59e0b 100%)", accent: "#fef08a", stripe: "#fbbf24", labelBg: "#fff1f2", labelText: "#881337" };
}

function renderVinylSleeve(song, { large = false, animateClass = "" } = {}) {
  const st = getDecadeSleeve(song.year);
  return `
    <div class="sleeve-wrap ${large ? "large" : ""} ${animateClass}">
      <div class="peeking-disc" aria-hidden="true"></div>
      <div class="vinyl-sleeve" style="background:${st.bg};">
        <svg class="sleeve-arc" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="80" cy="20" r="46" fill="none" stroke="${st.accent}" stroke-width="10"/>
          <circle cx="80" cy="20" r="28" fill="none" stroke="${st.stripe}" stroke-width="8"/>
        </svg>

        <div class="sleeve-top">
          <span class="decade-badge" style="background:${st.labelBg}; color:${st.labelText};">${st.tag}</span>
          <span class="rpm-tag">45 RPM</span>
        </div>

        <div>
          <div class="sleeve-year" style="color:${st.accent};">${song.year}</div>
          <div class="sleeve-title">${escapeHtml(song.title)}</div>
        </div>

        <div class="sleeve-footer">
          ${song.coverUrl ? `<img class="sleeve-cover-thumb" src="${escapeHtml(song.coverUrl)}" alt="" />` : ""}
          <span class="sleeve-artist">${escapeHtml(song.artist)}</span>
        </div>
      </div>
    </div>
  `;
}

function renderTurntable(spinning) {
  return `
    <div class="platter-box" aria-hidden="true">
      <div class="vinyl-record ${spinning ? "" : "paused"}">
        <div class="vinyl-sheen"></div>
        <div class="tricolor-label">
          <span></span>
          <span><div class="spindle"></div></span>
          <span></span>
        </div>
      </div>
      <svg class="tonearm-svg ${spinning ? "engaged" : "parked"}" viewBox="0 0 160 160">
        <circle cx="132" cy="26" r="11" fill="#52525b" stroke="#d4d4d8" stroke-width="2"/>
        <circle cx="132" cy="26" r="4" fill="#f59e0b"/>
        <path d="M132 26 L126 96 L108 118" fill="none" stroke="#e4e4e7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="100" y="114" width="12" height="16" rx="2" transform="rotate(34 106 122)" fill="#f59e0b" stroke="#18181b" stroke-width="1.5"/>
      </svg>
    </div>
  `;
}

let toastTimeout = null;
function showToast(msg, isError = false) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden", "error");
  if (isError) toastEl.classList.add("error");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.add("hidden"), 4200);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shuffleCopy(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- Deck Drawing ---
async function prepareDeckForNewGame() {
  if (uiState.sourceMode === "free-catalog") {
    uiState.spotifyDeck = null;
    uiState.freeDeck = new FreeItalianCatalogDeck(uiState.packId);
    showToast("Pesco i primi brani italiani gratuiti (audio reale 30s)...");
    await uiState.freeDeck.ensureBuffer(16);
    return;
  }

  if (uiState.sourceMode === "spotify-catalog") {
    if (!spotify.isConnected()) {
      throw new Error("Collega prima Spotify Premium oppure scegli la modalità Gratis (30s).");
    }
    uiState.freeDeck = null;
    uiState.spotifyDeck = spotify.createRandomCatalogDeck(uiState.packId);
    showToast("Pesco i primi brani casuali dal catalogo Spotify Italia...");
    await uiState.spotifyDeck.ensureBuffer(20);
    return;
  }

  uiState.freeDeck = null;
  uiState.spotifyDeck = null;
  uiState.demoQueue = shuffleCopy(getDemoSongsByPack(uiState.packId));
}

async function drawNextSong() {
  if (uiState.sourceMode === "free-catalog" && uiState.freeDeck) {
    return await uiState.freeDeck.drawNext();
  }
  if (uiState.sourceMode === "spotify-catalog" && uiState.spotifyDeck) {
    return await uiState.spotifyDeck.drawNext();
  }
  if (uiState.demoQueue.length === 0) {
    uiState.demoQueue = shuffleCopy(getDemoSongsByPack(uiState.packId));
  }
  return uiState.demoQueue.shift();
}

// --- Audio Control ---
async function playCurrentSong() {
  const song = game.currentSong;
  if (!song) return;

  if (uiState.sourceMode === "free-catalog") {
    try {
      await freeAudio.play(song.previewUrl);
      uiState.isPlayingAudio = true;
    } catch (err) {
      uiState.isPlayingAudio = false;
      showToast("Premi X (o Riproduci) per far partire l'anteprima audio nel browser.", false);
    }
  } else if (uiState.sourceMode === "spotify-catalog") {
    try {
      await spotify.playTrack(song);
      uiState.isPlayingAudio = true;
    } catch (err) {
      uiState.isPlayingAudio = false;
      showToast(
        `Spotify Connect: ${err.message}. Apri Spotify su Xbox o su uno speaker e premi X.`,
        true
      );
    }
  } else {
    sound.startDemoLoop(song);
    uiState.isPlayingAudio = true;
  }
  render();
}

async function stopCurrentSong() {
  if (uiState.sourceMode === "free-catalog") {
    freeAudio.stop();
  } else if (uiState.sourceMode === "spotify-catalog") {
    await spotify.pausePlayback();
  } else {
    sound.stopDemoLoop();
  }
  uiState.isPlayingAudio = false;
}

async function togglePlayPause() {
  if (game.phase !== PHASES.PLAYING) return;
  if (uiState.isPlayingAudio) {
    await stopCurrentSong();
    render();
  } else {
    await playCurrentSong();
  }
}

// --- Game Flow Actions ---
async function startMatch() {
  if (uiState.isBusy) return;
  uiState.isBusy = true;
  render();

  try {
    await prepareDeckForNewGame();

    game.configure({
      playerNames: uiState.playerNames,
      targetCards: uiState.targetCards,
      enableChallenges: uiState.enableChallenges,
      enableBonusGuess: uiState.enableBonusGuess,
      packId: uiState.packId,
      sourceMode: uiState.sourceMode
    });

    const starters = [];
    for (let i = 0; i < game.players.length; i++) {
      starters.push(await drawNextSong());
    }
    game.dealInitialTimelines(starters);
    sound.sfxConfirm();
    controller.rumble(0.35, 0.25, 130);
    XboxBridge.notifyHost("match_started", { players: game.players.length });
  } catch (err) {
    showToast(err.message || "Impossibile avviare la partita.", true);
  } finally {
    uiState.isBusy = false;
    render();
  }
}

async function startActiveTurn() {
  if (uiState.isBusy) return;
  uiState.isBusy = true;
  render();

  try {
    const song = await drawNextSong();
    game.beginTurnWithSong(song);
    sound.sfxConfirm();
    await playCurrentSong();
  } catch (err) {
    showToast(err.message || "Errore nel pescare il brano.", true);
  } finally {
    uiState.isBusy = false;
    render();
  }
}

async function confirmPlacement() {
  if (game.phase !== PHASES.PLAYING) return;
  const nextPhase = game.lockPlacement();
  sound.sfxConfirm();

  if (nextPhase === PHASES.CHALLENGE) {
    render();
    return;
  }

  await finalizeRevealEffects();
}

async function confirmChallengeAndReveal() {
  if (game.phase !== PHASES.CHALLENGE) return;
  game.resolveReveal();
  await finalizeRevealEffects();
}

async function finalizeRevealEffects() {
  await stopCurrentSong();
  const outcome = game.lastOutcome;
  if (outcome?.activeCorrect) {
    sound.sfxCorrect();
    controller.rumble(0.6, 0.4, 220);
    spawnConfetti(85);
  } else if (outcome?.stolenBy !== null && outcome?.stolenBy !== undefined) {
    sound.sfxSteal();
    controller.rumble(0.8, 0.6, 300);
    spawnConfetti(70, ["#f59e0b", "#ef4444", "#fde047"]);
  } else {
    sound.sfxWrong();
    controller.rumble(0.7, 0.2, 260);
  }
  render();
}

async function handleSkipSongWithToken() {
  if (game.phase !== PHASES.PLAYING || uiState.isBusy) return;
  if (game.currentPlayer.tokens < 1) {
    showToast("Non hai abbastanza gettoni per cambiare brano.", true);
    return;
  }
  uiState.isBusy = true;
  try {
    await stopCurrentSong();
    const freshSong = await drawNextSong();
    if (game.spendTokenToSkip(freshSong)) {
      sound.sfxMove();
      showToast("Nuovo vinile pescato! (-1 Gettone)");
      await playCurrentSong();
    }
  } catch (err) {
    showToast(err.message, true);
  } finally {
    uiState.isBusy = false;
    render();
  }
}

async function handleBuyFreeCardWithTokens() {
  if (game.phase !== PHASES.PLAYING || uiState.isBusy) return;
  if (game.currentPlayer.tokens < 3) {
    showToast("Servono 3 gettoni per comprare una carta gratis.", true);
    return;
  }
  uiState.isBusy = true;
  try {
    const freeSong = await drawNextSong();
    if (game.spendTokensToBuyCard(freeSong)) {
      sound.sfxCorrect();
      controller.rumble(0.5, 0.5, 220);
      spawnConfetti(60);
      showToast(`Vinile bonus aggiunto: ${freeSong.year} — ${freeSong.title} (-3 Gettoni)`);
      if (game.phase === PHASES.GAME_OVER) {
        await stopCurrentSong();
        sound.sfxWin();
        spawnConfetti(150);
      }
    }
  } catch (err) {
    showToast(err.message, true);
  } finally {
    uiState.isBusy = false;
    render();
  }
}

function handleNextTurn() {
  if (game.phase !== PHASES.REVEAL) return;
  const phase = game.advanceToNextTurn();
  if (phase === PHASES.GAME_OVER) {
    sound.sfxWin();
    controller.rumble(0.8, 0.8, 420);
    spawnConfetti(160);
  } else {
    sound.sfxMove();
  }
  render();
}

function backToSetup() {
  stopCurrentSong();
  game.phase = PHASES.SETUP;
  render();
}

// --- Xbox Controller & Keyboard Dispatcher ---
const controller = new XboxControllerManager(
  async (action) => {
    if (uiState.isBusy) return;

    if (game.phase === PHASES.SETUP) {
      if (action === "CONFIRM") await startMatch();
      return;
    }

    if (game.phase === PHASES.TURN_READY) {
      if (action === "CONFIRM") await startActiveTurn();
      if (action === "BACK") backToSetup();
      return;
    }

    if (game.phase === PHASES.PLAYING) {
      if (action === "LEFT") {
        game.moveSlot(-1);
        sound.sfxMove();
        render();
      } else if (action === "RIGHT") {
        game.moveSlot(1);
        sound.sfxMove();
        render();
      } else if (action === "CONFIRM") {
        await confirmPlacement();
      } else if (action === "PLAY_PAUSE") {
        await togglePlayPause();
      } else if (action === "TOKEN_ACTION") {
        await handleSkipSongWithToken();
      } else if (action === "BACK") {
        backToSetup();
      }
      return;
    }

    if (game.phase === PHASES.CHALLENGE) {
      if (action === "CONFIRM") {
        await confirmChallengeAndReveal();
      } else if (action === "LEFT" && game.challenge) {
        game.moveSlot(-1);
        sound.sfxMove();
        render();
      } else if (action === "RIGHT" && game.challenge) {
        game.moveSlot(1);
        sound.sfxMove();
        render();
      } else if (action === "TOKEN_ACTION") {
        const eligible = game.players
          .map((p, i) => ({ p, i }))
          .filter(({ p, i }) => i !== game.currentPlayerIndex && p.tokens >= 1);
        if (eligible.length > 0) {
          const currIdx = game.challenge
            ? eligible.findIndex((e) => e.i === game.challenge.challengerIndex)
            : -1;
          const next = eligible[(currIdx + 1) % eligible.length];
          game.selectChallenger(next.i);
          sound.sfxSteal();
          render();
        }
      } else if (action === "BACK") {
        game.cancelChallenge();
        sound.sfxMove();
        render();
      }
      return;
    }

    if (game.phase === PHASES.REVEAL) {
      if (action === "CONFIRM") {
        handleNextTurn();
      } else if (action === "TOKEN_ACTION" && game.config.enableBonusGuess) {
        if (game.awardBonusToken()) {
          sound.sfxCorrect();
          spawnConfetti(35, ["#f59e0b", "#fde047"]);
          showToast(`+1 Gettone bonus a ${game.currentPlayer.name}!`);
          render();
        }
      }
      return;
    }

    if (game.phase === PHASES.GAME_OVER) {
      if (action === "CONFIRM") await startMatch();
      if (action === "BACK") backToSetup();
    }
  },
  ({ connectedCount, primaryName }) => {
    if (connectedCount > 0) {
      gamepadStatusEl.classList.add("ok");
      gamepadStatusEl.innerHTML = `<span class="dot"></span><span>Pad Xbox (${connectedCount}) connesso</span>`;
      showToast(`Controller rilevato: ${primaryName.slice(0, 42)}`);
    } else {
      gamepadStatusEl.classList.remove("ok");
      gamepadStatusEl.innerHTML = `<span class="dot"></span><span>Pad Xbox / Tastiera</span>`;
    }
  }
);

async function refreshSpotifyDevices() {
  if (!spotify.isConnected()) return;
  try {
    uiState.devices = await spotify.getDevices();
    updateHeaderBadges();
    render();
  } catch (err) {
    showToast(`Dispositivi Spotify: ${err.message}`, true);
  }
}

function updateHeaderBadges() {
  if (uiState.sourceMode === "free-catalog") {
    spotifyStatusEl.classList.add("ok");
    spotifyStatusEl.innerHTML = `<span class="dot"></span><span>Audio: Gratis 30s (∞ Italia)</span>`;
  } else if (uiState.sourceMode === "spotify-catalog" && spotify.isConnected()) {
    spotifyStatusEl.classList.add("ok");
    const dev = uiState.devices.find((d) => d.id === spotify.selectedDeviceId);
    const label = dev ? `Spotify: ${dev.name}` : "Spotify: Connesso";
    spotifyStatusEl.innerHTML = `<span class="dot"></span><span>${escapeHtml(label)}</span>`;
  } else if (uiState.sourceMode === "spotify-catalog") {
    spotifyStatusEl.classList.remove("ok");
    spotifyStatusEl.innerHTML = `<span class="dot"></span><span>Spotify: Non collegato</span>`;
  } else {
    spotifyStatusEl.classList.remove("ok");
    spotifyStatusEl.innerHTML = `<span class="dot"></span><span>Modalità Demo Offline</span>`;
  }

  if (uiState.sourceMode === "free-catalog" && uiState.freeDeck) {
    deckCounterEl.textContent = `Catalogo Italia Gratis · ${uiState.freeDeck.discoveredTotal} brani pescati (∞)`;
  } else if (uiState.sourceMode === "spotify-catalog" && uiState.spotifyDeck) {
    deckCounterEl.textContent = `Catalogo Spotify Italia · ${uiState.spotifyDeck.discoveredTotal} pescati (∞)`;
  } else {
    deckCounterEl.textContent = `Catalogo Italia Gratis (30s · ${getTotalSeededArtistCount()}+ artisti · ∞)`;
  }
}

// --- Renderers ---
function renderScoreboard() {
  return `
    <div class="scoreboard">
      ${game.players
        .map((p, idx) => {
          const active = idx === game.currentPlayerIndex;
          const badge = PLAYER_BADGES[idx % PLAYER_BADGES.length];
          const coins = Array.from({ length: p.tokens }, () => `<span class="vinyl-coin">●</span>`).join("");
          const pips = Array.from({ length: game.config.targetCards }, (_, k) =>
            `<span class="pip" style="${k < p.timeline.length ? `background:${p.color}` : ""}"></span>`
          ).join("");

          return `
            <div class="player-pill ${active ? "active" : ""}" style="${active ? `border-color:${p.color}` : ""}">
              <div class="player-pill-top">
                <div class="player-id-wrap">
                  <span class="player-avatar" style="background:${p.color}">${badge}</span>
                  <span class="player-name">${escapeHtml(p.name)}</span>
                </div>
                <div class="coin-row" title="Gettoni">${coins || `<span class="brand-sub">0</span>`}</div>
              </div>
              <div class="pip-bar">
                <div class="pips">${pips}</div>
                <span class="pip-count">${p.timeline.length}/${game.config.targetCards}</span>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderTimeline({ interactive = false, challengeMode = false } = {}) {
  const active = game.currentPlayer;
  const tl = active.timeline;
  const parts = [];

  for (let i = 0; i <= tl.length; i++) {
    const isActiveSlot = i === game.selectedSlot;
    const isChallengeSlot = challengeMode && game.challenge && i === game.challenge.slotIndex;
    const label = describeSlot(tl, i);

    if (!challengeMode && isActiveSlot) {
      parts.push(`
        <button type="button" class="slot-marker selected" data-slot="${i}" ${interactive ? "" : "disabled"}>
          <span class="slot-pill-tag">▼ METTI QUI ▼</span>
          <div class="slot-mini-disc">?</div>
          <span>${escapeHtml(label)}</span>
        </button>
      `);
    } else if (challengeMode && isChallengeSlot) {
      parts.push(`
        <button type="button" class="slot-marker challenger" data-slot="${i}">
          <span class="slot-pill-tag">★ RUBA QUI ★</span>
          <span style="font-size:1.5rem;">⚡</span>
          <span>${escapeHtml(label)}</span>
        </button>
      `);
    } else if (challengeMode && isActiveSlot) {
      parts.push(`
        <button type="button" class="slot-marker locked" data-slot="${i}">
          <span style="color:#4ade80; font-weight:900;">${escapeHtml(active.name)}</span>
          <span>${escapeHtml(label)}</span>
        </button>
      `);
    } else {
      parts.push(`
        <button type="button" class="slot-marker" data-slot="${i}" ${interactive || challengeMode ? "" : "disabled"}>
          <span style="font-size:1.15rem; font-weight:900;">+</span>
          <span>${escapeHtml(label)}</span>
        </button>
      `);
    }

    if (i < tl.length) {
      parts.push(renderVinylSleeve(tl[i]));
    }
  }

  return `
    <div class="timeline-wrapper">
      <div class="timeline-track">${parts.join("")}</div>
    </div>
  `;
}

function renderSetup() {
  const isSpotifyConnected = spotify.isConnected();
  const redirectUri = spotify.getRedirectUri();
  const showcase = [ITALIAN_VERIFIED_HITS[8], ITALIAN_VERIFIED_HITS[29], ITALIAN_VERIFIED_HITS[101]];

  stageEl.innerHTML = `
    <section class="hero-banner">
      <div class="hero-copy">
        <div class="hero-kicker">Xbox Living Room Music Show</div>
        <h2 class="hero-headline">Ascolta la hit italiana, indovina l'anno e completa la tua collezione di vinili.</h2>
        <p class="hero-desc">
          <strong>100% gratis e senza login:</strong> pesca casualmente da oltre <strong>1.000 brani italiani (1958–2026)</strong>
          con anteprime audio originali da 30 secondi direttamente su <strong>Xbox Edge</strong>, sfide <strong>RUBA!</strong> e controllo nativo da gamepad.
        </p>
      </div>
      <div class="fanned-sleeves" aria-hidden="true">
        ${showcase
          .filter(Boolean)
          .map((s) => {
            const st = getDecadeSleeve(s.year);
            return `
              <div class="mini-fan-card" style="background:${st.bg};">
                <span style="font-size:0.7rem; font-weight:900; opacity:0.85;">${st.tag}</span>
                <div>
                  <div style="font-size:1.55rem; font-weight:900; font-family:monospace; color:${st.accent}; line-height:1;">${s.year}</div>
                  <div style="font-size:0.75rem; font-weight:700; margin-top:4px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(s.artist)}</div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </section>

    <div class="setup-grid">
      <section class="panel">
        <h2 class="section-title">1. Giocatori &amp; Collezione</h2>

        <div class="field-group">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:8px;">
            <span class="field-label" style="margin:0;">Giocatori sul divano (${uiState.playerNames.length} / 6)</span>
            <div class="option-pills">
              <button class="btn btn-primary" style="padding:6px 12px; font-size:0.8rem;" id="addPlayerBtn" type="button" ${uiState.playerNames.length >= 6 ? "disabled" : ""}>+ Aggiungi</button>
              <button class="btn" style="padding:6px 12px; font-size:0.8rem;" id="removePlayerBtn" type="button" ${uiState.playerNames.length <= 1 ? "disabled" : ""}>− Rimuovi</button>
            </div>
          </div>

          <div class="players-list">
            ${uiState.playerNames
              .map(
                (name, i) => `
                <div class="player-input-row">
                  <span class="player-avatar" style="background:${PLAYER_COLORS[i % PLAYER_COLORS.length]}">${PLAYER_BADGES[i % PLAYER_BADGES.length]}</span>
                  <input
                    class="text-input player-name-input"
                    data-player-idx="${i}"
                    value="${escapeHtml(name)}"
                    maxlength="18"
                    placeholder="Giocatore ${i + 1}"
                  />
                </div>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="field-group">
          <span class="field-label">Fascia Musica Italiana</span>
          <div class="pack-cards">
            ${PACK_OPTIONS.map((p) => {
              const swatches = PACK_SWATCHES[p.id] || ["#d97706", "#16a34a", "#dc2626"];
              return `
                <button type="button" class="pack-card ${p.id === uiState.packId ? "active" : ""}" data-pack="${p.id}">
                  <div class="pack-swatches">
                    ${swatches.map((c) => `<span style="background:${c}"></span>`).join("")}
                  </div>
                  <div style="font-weight:800; font-size:0.88rem;">${escapeHtml(p.label)}</div>
                  <div class="brand-sub" style="margin-top:3px;">${escapeHtml(p.desc)}</div>
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <div class="field-group">
          <span class="field-label">Obiettivo vinili per vincere</span>
          <div class="option-pills">
            ${[5, 8, 10]
              .map(
                (n) =>
                  `<button type="button" class="pill-btn ${uiState.targetCards === n ? "active" : ""}" data-target-cards="${n}">${n} Vinili ${n === 5 ? "(Veloce)" : n === 10 ? "(Classica)" : ""}</button>`
              )
              .join("")}
          </div>
        </div>

        <label class="toggle-row">
          <span>Sfida <strong>"RUBA!"</strong> con gettoni tra giocatori</span>
          <input type="checkbox" id="toggleChallenges" ${uiState.enableChallenges ? "checked" : ""} />
        </label>
        <label class="toggle-row">
          <span>Bonus <strong>+1 Gettone</strong> se indovini Artista &amp; Titolo</span>
          <input type="checkbox" id="toggleBonus" ${uiState.enableBonusGuess ? "checked" : ""} />
        </label>

        <div style="margin-top:18px;">
          <button class="btn btn-primary btn-lg" style="width:100%;" id="startMatchBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
            <span class="xb a" style="background:#0a4f0a;">A</span>
            <span>${uiState.isBusy ? "Pesco brani casuali..." : "GIOCA SUBITO"}</span>
          </button>
        </div>
      </section>

      <section class="panel">
        <h2 class="section-title">2. Sorgente Audio &amp; Guida Xbox</h2>

        <div class="field-group">
          <span class="field-label">Modalità musica</span>
          <div class="option-pills">
            <button type="button" class="pill-btn ${uiState.sourceMode === "free-catalog" ? "active" : ""}" data-source-mode="free-catalog">
              Gratis · Audio 30s (∞ Italia)
            </button>
            <button type="button" class="pill-btn ${uiState.sourceMode === "spotify-catalog" ? "active" : ""}" data-source-mode="spotify-catalog">
              Spotify Premium (Brani interi)
            </button>
            <button type="button" class="pill-btn ${uiState.sourceMode === "demo" ? "active" : ""}" data-source-mode="demo">
              Demo Offline
            </button>
          </div>
        </div>

        ${
          uiState.sourceMode === "free-catalog"
            ? `
            <div class="info-note" style="margin-bottom:14px; border-color:rgba(22,163,74,0.45); background:rgba(16,124,16,0.12);">
              <strong style="color:#86efac;">✓ Tutto pronto! Zero account e zero abbonamenti</strong><br/>
              Il gioco pesca casualmente da <strong>oltre 1.000 brani italiani reali</strong> (1958–2026,
              ${getTotalSeededArtistCount()}+ artisti e parole italiane sul catalogo IT) riproducendo
              <strong>30 secondi veri del brano originale</strong> in loop, con correzione automatica degli anni dei remaster.
            </div>

            <div class="info-note" style="margin-bottom:14px;">
              <strong>Come giocare subito su Xbox (Microsoft Edge):</strong><br/>
              1. Apri questo sito su <strong>Microsoft Edge</strong> dalla tua Xbox (non serve aprire Spotify!).<br/>
              2. Premi <strong>⛶ Schermo intero</strong> in alto a destra.<br/>
              3. Premi il tasto <strong>Menu (≡)</strong> sul controller → <strong>Usa controlli di gioco</strong>.<br/>
              4. Premi <strong>GIOCA SUBITO</strong> e divertiti dal divano con <code>D-Pad</code>, <code>A</code>, <code>B</code>, <code>X</code>, <code>Y</code>!
            </div>

            <div class="info-note">
              <strong>Comandi controller Xbox:</strong><br/>
              <code>◀ ▶</code> sposta carta · <code>A</code> conferma · <code>X</code> Play/Pausa audio · <code>Y</code> cambia brano (1 gettone) o sfida <strong>RUBA!</strong>
            </div>
          `
            : uiState.sourceMode === "spotify-catalog"
              ? `
            <div class="info-note" style="margin-bottom:14px;">
              <strong>Opzione Spotify Premium:</strong> pesca casualmente dal catalogo globale Spotify (<code>market=IT</code>, nessuna playlist personale) comandando l'app Spotify in background sulla Xbox via Spotify Connect.
            </div>

            <div class="field-group">
              <label class="field-label" for="clientIdInput">Spotify Client ID (richiede Spotify Premium)</label>
              <input
                class="text-input"
                id="clientIdInput"
                value="${escapeHtml(spotify.clientId)}"
                placeholder="Incolla il Client ID da developer.spotify.com"
              />
            </div>

            <div class="option-pills" style="margin-bottom:14px;">
              ${
                !isSpotifyConnected
                  ? `<button class="btn btn-primary" id="spotifyLoginBtn" type="button">Connetti Spotify (PKCE)</button>`
                  : `
                    <button class="btn" id="refreshDevicesBtn" type="button">Aggiorna Xbox / Speaker</button>
                    <button class="btn btn-danger" id="spotifyLogoutBtn" type="button">Disconnetti</button>
                  `
              }
              <button class="btn" id="copyRedirectBtn" type="button">Copia Redirect URI</button>
              ${spotify.clientId ? `<button class="btn" id="copyXboxLinkBtn" type="button">Copia link con Client ID</button>` : ""}
            </div>

            ${
              isSpotifyConnected
                ? `
                <div class="field-group">
                  <label class="field-label" for="deviceSelect">Dispositivo Spotify Connect</label>
                  <select class="select-input" id="deviceSelect">
                    ${
                      uiState.devices.length === 0
                        ? `<option value="">Nessun dispositivo attivo — apri Spotify sulla Xbox!</option>`
                        : uiState.devices
                            .map(
                              (d) =>
                                `<option value="${escapeHtml(d.id)}" ${d.id === spotify.selectedDeviceId ? "selected" : ""}>${escapeHtml(d.name)} (${escapeHtml(d.type)})${d.is_active ? " · Attivo" : ""}</option>`
                            )
                            .join("")
                    }
                  </select>
                </div>
              `
                : `
                <div class="info-note">
                  <strong>Redirect URI da inserire su developer.spotify.com:</strong><br/>
                  <code>${escapeHtml(redirectUri)}</code>
                </div>
              `
            }
          `
              : `
            <div class="info-note">
              <strong>Modalità Demo Offline (118 classici italiani):</strong> usa il mazzo interno con indizi testuali e synth locale quando sei senza connessione internet.
            </div>
          `
        }
      </section>
    </div>
  `;

  stageEl.querySelectorAll(".player-name-input").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      uiState.playerNames[Number(e.target.dataset.playerIdx)] = e.target.value;
    });
  });

  document.getElementById("addPlayerBtn")?.addEventListener("click", () => {
    if (uiState.playerNames.length < 6) {
      uiState.playerNames.push(`Giocatore ${uiState.playerNames.length + 1}`);
      render();
    }
  });

  document.getElementById("removePlayerBtn")?.addEventListener("click", () => {
    if (uiState.playerNames.length > 1) {
      uiState.playerNames.pop();
      render();
    }
  });

  stageEl.querySelectorAll("[data-pack]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.packId = btn.dataset.pack;
      sound.sfxMove();
      render();
    });
  });

  stageEl.querySelectorAll("[data-target-cards]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.targetCards = Number(btn.dataset.targetCards);
      sound.sfxMove();
      render();
    });
  });

  stageEl.querySelectorAll("[data-source-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      uiState.sourceMode = btn.dataset.sourceMode;
      sound.sfxMove();
      render();
    });
  });

  document.getElementById("toggleChallenges")?.addEventListener("change", (e) => {
    uiState.enableChallenges = e.target.checked;
  });

  document.getElementById("toggleBonus")?.addEventListener("change", (e) => {
    uiState.enableBonusGuess = e.target.checked;
  });

  document.getElementById("clientIdInput")?.addEventListener("change", (e) => {
    spotify.setClientId(e.target.value);
    render();
  });

  document.getElementById("copyRedirectBtn")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      showToast("Redirect URI copiato! Incollalo su developer.spotify.com.");
    } catch {
      showToast(`Copia manuale: ${redirectUri}`);
    }
  });

  document.getElementById("copyXboxLinkBtn")?.addEventListener("click", async () => {
    const shareUrl = spotify.getShareableConfigUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Link rapido copiato! Aprilo su Xbox Edge per salvare il Client ID senza digitarlo.");
    } catch {
      showToast(`Link: ${shareUrl}`);
    }
  });

  document.getElementById("spotifyLoginBtn")?.addEventListener("click", async () => {
    const val = document.getElementById("clientIdInput")?.value || "";
    try {
      await spotify.startPkceLogin(val);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("spotifyLogoutBtn")?.addEventListener("click", () => {
    spotify.disconnect();
    uiState.devices = [];
    uiState.sourceMode = "demo";
    updateHeaderBadges();
    render();
  });

  document.getElementById("refreshDevicesBtn")?.addEventListener("click", refreshSpotifyDevices);

  document.getElementById("deviceSelect")?.addEventListener("change", (e) => {
    spotify.selectedDeviceId = e.target.value;
    updateHeaderBadges();
  });

  document.getElementById("startMatchBtn")?.addEventListener("click", startMatch);
}

function renderTurnReady() {
  const p = game.currentPlayer;
  const badge = PLAYER_BADGES[game.currentPlayerIndex % PLAYER_BADGES.length];
  stageEl.innerHTML = `
    ${renderScoreboard()}
    <section class="panel hero-card" style="background:linear-gradient(145deg,#181715 0%, ${p.color} 150%);">
      <div class="player-avatar" style="width:66px; height:66px; font-size:1.3rem; margin:0 auto 14px; background:${p.color}; border:2px solid rgba(255,255,255,0.45);">${badge}</div>
      <div class="hero-kicker">Passa il controller Xbox</div>
      <h2 class="hero-headline" style="margin-bottom:8px;">${escapeHtml(p.name)}</h2>
      <p class="hero-desc" style="margin-bottom:24px;">
        Hai <strong>${p.timeline.length}/${game.config.targetCards}</strong> vinili nella collezione e
        <strong>${p.tokens}</strong> gettoni. Pronto a pescare un brano italiano a caso?
      </p>
      <div class="option-pills" style="justify-content:center;">
        <button class="btn btn-primary btn-lg" id="drawSongBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
          <span class="xb a" style="background:#0a4f0a;">A</span>
          <span>${uiState.isBusy ? "Pesco dal catalogo..." : "METTI SU IL VINILE"}</span>
        </button>
        <button class="btn" id="backSetupBtn" type="button">Lobby (B)</button>
      </div>
    </section>
  `;

  document.getElementById("drawSongBtn")?.addEventListener("click", startActiveTurn);
  document.getElementById("backSetupBtn")?.addEventListener("click", backToSetup);
}

function renderPlaying() {
  const p = game.currentPlayer;
  const song = game.currentSong;
  const slotText = describeSlot(p.timeline, game.selectedSlot);

  stageEl.innerHTML = `
    ${renderScoreboard()}
    <section class="turntable-stage">
      ${renderTurntable(uiState.isPlayingAudio)}

      <div>
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:6px;">
          <span style="padding:3px 10px; border-radius:999px; font-size:0.75rem; font-weight:900; background:${p.color}; color:#fff;">Turno di ${escapeHtml(p.name)}</span>
          <span style="font-size:0.78rem; font-weight:800; color:var(--gold-bright);">${uiState.isPlayingAudio ? "● IN RIPRODUZIONE" : "❚❚ IN PAUSA"}</span>
        </div>

        <h2 class="hero-headline" style="font-size:1.65rem; margin:0 0 8px;">In che anno è uscita questa hit?</h2>
        <p class="hero-desc" style="font-size:0.88rem;">
          ${
            uiState.sourceMode === "free-catalog"
              ? "Ascolta l'anteprima reale da 30 secondi (in loop) — titolo, artista e anno sono nascosti!"
              : uiState.sourceMode === "spotify-catalog"
                ? "Audio in riproduzione via Spotify Connect su Xbox (titolo, artista e anno nascosti!)."
                : `Indizio modalità demo offline: <strong>${escapeHtml(song.artist)}</strong> — <em>${escapeHtml(song.hint || "Musica Italiana")}</em>`
          }
        </p>

        <div class="eq-row">
          <canvas id="eqCanvas" class="eq-canvas" width="220" height="36"></canvas>
          <span class="slot-readout">Posizione: ${escapeHtml(slotText)}</span>
        </div>

        ${
          uiState.sourceMode === "free-catalog"
            ? `<div class="audio-progress-track" aria-hidden="true"><div class="audio-progress-fill" id="audioProgressFill"></div></div>`
            : ""
        }
      </div>

      <div class="action-stack">
        <button class="btn btn-primary" id="lockPlacementBtn" type="button">
          <span class="xb a" style="background:#0a4f0a;">A</span>
          <span>BLOCCA QUI</span>
        </button>
        <button class="btn btn-blue" id="toggleAudioBtn" type="button">
          <span class="xb x" style="background:#1e3a8a;">X</span>
          <span>${uiState.isPlayingAudio ? "PAUSA" : "RIPRODUCI"}</span>
        </button>
        <button class="btn btn-gold" id="skipSongBtn" type="button" ${p.tokens < 1 ? "disabled" : ""}>
          <span class="xb y" style="background:#78350f;">Y</span>
          <span>CAMBIA (1 gett.)</span>
        </button>
        <button class="btn" id="buyCardBtn" type="button" ${p.tokens < 3 ? "disabled" : ""}>
          ★ Compra vinile (3 gett.)
        </button>
      </div>
    </section>

    <section class="panel">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span class="field-label" style="margin:0;">Collezione di ${escapeHtml(p.name)} — sposta con D-Pad ◀ ▶</span>
        <span class="brand-sub" style="font-family:monospace;">← Più vecchia · Più recente →</span>
      </div>
      ${renderTimeline({ interactive: true })}
    </section>
  `;

  document.getElementById("lockPlacementBtn")?.addEventListener("click", confirmPlacement);
  document.getElementById("toggleAudioBtn")?.addEventListener("click", togglePlayPause);
  document.getElementById("skipSongBtn")?.addEventListener("click", handleSkipSongWithToken);
  document.getElementById("buyCardBtn")?.addEventListener("click", handleBuyFreeCardWithTokens);

  stageEl.querySelectorAll("[data-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      game.selectedSlot = Number(btn.dataset.slot);
      sound.sfxMove();
      render();
    });
  });
}

function renderChallenge() {
  const active = game.currentPlayer;
  const eligible = game.players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p, idx }) => idx !== game.currentPlayerIndex && p.tokens >= 1);

  stageEl.innerHTML = `
    ${renderScoreboard()}
    <section class="challenge-banner">
      <div class="hero-kicker">⚡ Finestra Sfida · Hitster "RUBA!"</div>
      <h2 class="hero-headline" style="font-size:1.55rem; margin:6px 0 8px;">
        ${escapeHtml(active.name)} punta su: ${escapeHtml(describeSlot(active.timeline, game.selectedSlot))}
      </h2>
      <p class="hero-desc" style="margin-bottom:16px;">
        Pensi che abbia sbagliato? Spendi <strong>1 gettone</strong> e scegli un altro intervallo:
        se ${escapeHtml(active.name)} sbaglia e tu indovini, il vinile va nella TUA collezione!
      </p>

      <div class="option-pills">
        ${eligible
          .map(
            ({ p, idx }) => `
            <button
              type="button"
              class="pill-btn ${game.challenge?.challengerIndex === idx ? "active" : ""}"
              data-challenger="${idx}"
            >
              ⚡ Ruba con ${escapeHtml(p.name)} (${p.tokens} gett.)
            </button>
          `
          )
          .join("")}
        ${game.challenge ? `<button type="button" class="btn" id="cancelChallengeBtn">Annulla (B)</button>` : ""}
        <button type="button" class="btn btn-primary" id="revealNowBtn">
          <span class="xb a" style="background:#0a4f0a;">A</span>
          <span>${game.challenge ? "CONFERMA SFIDA E RIVELA" : "NESSUNA SFIDA · RIVELA"}</span>
        </button>
      </div>
    </section>

    <section class="panel">
      <div class="field-label">
        ${
          game.challenge
            ? `Scegli la posizione di ${escapeHtml(game.players[game.challenge.challengerIndex].name)} con ◀ ▶`
            : "Seleziona uno sfidante qui sopra oppure premi A per scoprire l'anno"
        }
      </div>
      ${renderTimeline({ challengeMode: true })}
    </section>
  `;

  stageEl.querySelectorAll("[data-challenger]").forEach((btn) => {
    btn.addEventListener("click", () => {
      game.selectChallenger(Number(btn.dataset.challenger));
      sound.sfxSteal();
      render();
    });
  });

  stageEl.querySelectorAll("[data-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!game.challenge) return;
      const slot = Number(btn.dataset.slot);
      if (slot === game.selectedSlot) {
        showToast("Lo sfidante deve scegliere un intervallo diverso!", true);
        return;
      }
      game.challenge.slotIndex = slot;
      sound.sfxMove();
      render();
    });
  });

  document.getElementById("cancelChallengeBtn")?.addEventListener("click", () => {
    game.cancelChallenge();
    render();
  });

  document.getElementById("revealNowBtn")?.addEventListener("click", confirmChallengeAndReveal);
}

function renderReveal() {
  const o = game.lastOutcome;
  const active = game.currentPlayer;
  const thief = o.stolenBy !== null && o.stolenBy !== undefined ? game.players[o.stolenBy] : null;

  let bannerBg = "linear-gradient(135deg,#7f1d1d 0%,#991b1b 100%)";
  let headline = "FUORI TEMPO! Carta scartata";
  let summary = `${active.name} aveva scelto "${o.slotLabel}".`;
  let anim = "shake-wrong";

  if (o.activeCorrect) {
    bannerBg = "linear-gradient(135deg,#0f5132 0%,#16a34a 100%)";
    headline = "COLPO PERFETTO! Vinile conquistato";
    summary = `${active.name} sale a ${active.timeline.length}/${game.config.targetCards} vinili nella collezione.`;
    anim = "flip-reveal";
  } else if (thief) {
    bannerBg = "linear-gradient(135deg,#92400e 0%,#d97706 100%)";
    headline = `FURTO RIUSCITO! Rubata da ${thief.name}`;
    summary = `${active.name} ha sbagliato e ${thief.name} ha indovinato lo slot rubando il vinile!`;
    anim = "flip-reveal";
  }

  stageEl.innerHTML = `
    ${renderScoreboard()}
    <section class="reveal-shell">
      <div class="reveal-banner" style="background:${bannerBg};">
        <h2>${escapeHtml(headline)}</h2>
        <p>${escapeHtml(summary)}</p>
      </div>
      <div class="reveal-body">
        ${renderVinylSleeve(o.song, { large: true, animateClass: anim })}
        <div class="option-pills" style="justify-content:center;">
          ${
            game.config.enableBonusGuess && !game.bonusAwardedThisTurn && active.tokens < game.config.maxTokens
              ? `
                <button class="btn btn-gold" id="bonusTokenBtn" type="button">
                  <span class="xb y" style="background:#78350f;">Y</span>
                  <span>Indovinato Artista &amp; Titolo (+1 Gettone)</span>
                </button>
              `
              : ""
          }
          <button class="btn btn-primary btn-lg" id="nextTurnBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">A</span>
            <span>${game.winnerIndex !== null ? "VAI AL PODIO!" : "PROSSIMO TURNO"}</span>
          </button>
        </div>
      </div>
    </section>
  `;

  document.getElementById("bonusTokenBtn")?.addEventListener("click", () => {
    if (game.awardBonusToken()) {
      sound.sfxCorrect();
      spawnConfetti(35, ["#f59e0b", "#fde047"]);
      showToast(`+1 Gettone bonus assegnato a ${active.name}!`);
      render();
    }
  });
  document.getElementById("nextTurnBtn")?.addEventListener("click", handleNextTurn);
}

function renderGameOver() {
  const winner = game.players[game.winnerIndex ?? 0];
  stageEl.innerHTML = `
    <section class="reveal-shell" style="max-width:1040px;">
      <div class="reveal-banner" style="padding:32px; background:linear-gradient(135deg,#181614 0%,${winner.color} 70%,#d97706 100%);">
        <div class="hero-kicker">★ Campione della serata ★</div>
        <h2 style="font-size:2.2rem; margin-top:8px;">${escapeHtml(winner.name)} ha vinto!</h2>
        <p>Collezione completata con ${winner.timeline.length} vinili italiani in ordine cronologico perfetto.</p>
      </div>
      <div class="reveal-body">
        <div class="timeline-wrapper" style="width:100%;">
          <div class="timeline-track" style="justify-content:center;">
            ${winner.timeline.map((c) => renderVinylSleeve(c)).join("")}
          </div>
        </div>
        <div class="option-pills" style="justify-content:center;">
          <button class="btn btn-primary btn-lg" id="rematchBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">A</span>
            <span>RIVINCITA IMMEDIATA</span>
          </button>
          <button class="btn" id="menuBtn" type="button">Torna alla Lobby (B)</button>
        </div>
      </div>
    </section>
  `;

  document.getElementById("rematchBtn")?.addEventListener("click", startMatch);
  document.getElementById("menuBtn")?.addEventListener("click", backToSetup);
}

function renderFooterPrompts() {
  const map = {
    [PHASES.SETUP]: [
      { key: "dpad", label: "Scegli opzioni" },
      { key: "a", label: "Gioca subito" }
    ],
    [PHASES.TURN_READY]: [
      { key: "a", label: "Metti su il vinile" },
      { key: "b", label: "Lobby" }
    ],
    [PHASES.PLAYING]: [
      { key: "dpad", label: "◀ ▶ Sposta carta" },
      { key: "a", label: "Blocca qui" },
      { key: "x", label: "Play / Pausa" },
      { key: "y", label: "Cambia (1 gett.)" }
    ],
    [PHASES.CHALLENGE]: [
      { key: "y", label: "Sfidante RUBA!" },
      { key: "dpad", label: "◀ ▶ Slot sfida" },
      { key: "a", label: "Rivela anno" },
      { key: "b", label: "Annulla sfida" }
    ],
    [PHASES.REVEAL]: [
      { key: "a", label: "Prossimo turno" },
      { key: "y", label: "+1 Gettone bonus" }
    ],
    [PHASES.GAME_OVER]: [
      { key: "a", label: "Rivincita" },
      { key: "b", label: "Lobby" }
    ]
  };

  const items = map[game.phase] || [];
  promptsEl.innerHTML = items
    .map(
      (item) => `
      <span class="prompt">
        <span class="xb ${item.key}">${item.key === "dpad" ? "D-PAD" : item.key.toUpperCase()}</span>
        <span>${escapeHtml(item.label)}</span>
      </span>
    `
    )
    .join("");
}

function render() {
  updateHeaderBadges();
  renderFooterPrompts();

  if (game.phase === PHASES.SETUP) renderSetup();
  else if (game.phase === PHASES.TURN_READY) renderTurnReady();
  else if (game.phase === PHASES.PLAYING) renderPlaying();
  else if (game.phase === PHASES.CHALLENGE) renderChallenge();
  else if (game.phase === PHASES.REVEAL) renderReveal();
  else if (game.phase === PHASES.GAME_OVER) renderGameOver();
}

soundToggleBtn.addEventListener("click", () => {
  sound.muted = !sound.muted;
  freeAudio.setMuted(sound.muted);
  if (sound.muted) sound.stopDemoLoop();
  soundToggleBtn.textContent = sound.muted ? "♪ Audio OFF" : "♪ Audio ON";
});

fullscreenBtn?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      fullscreenBtn.textContent = "⛶ Esci schermo intero";
    } else {
      await document.exitFullscreen();
      fullscreenBtn.textContent = "⛶ Schermo intero";
    }
  } catch {
    showToast("Su Xbox Edge puoi anche premere Menu (≡) → Schermo intero.");
  }
});

document.addEventListener("fullscreenchange", () => {
  if (fullscreenBtn) {
    fullscreenBtn.textContent = document.fullscreenElement ? "⛶ Esci schermo intero" : "⛶ Schermo intero";
  }
});

async function init() {
  platformLabelEl.textContent = `${XboxBridge.getPlatformLabel()} · Catalogo Italia Gratis (30s · ∞)`;
  controller.start();

  if (spotify.captureClientIdFromUrl()) {
    uiState.sourceMode = "spotify-catalog";
    showToast("Client ID Spotify salvato! Ora premi Connetti Spotify.");
  }

  try {
    const loggedInNow = await spotify.handleAuthCallbackIfPresent();
    if (loggedInNow) {
      uiState.sourceMode = "spotify-catalog";
      showToast("Spotify collegato! Seleziona la tua Xbox o lo speaker.");
      await refreshSpotifyDevices();
    } else if (spotify.isConnected()) {
      await refreshSpotifyDevices();
    }
  } catch (err) {
    showToast(err.message, true);
  }

  render();
}

init();
