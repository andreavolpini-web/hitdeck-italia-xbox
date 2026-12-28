// Application controller uniting HitDeckGame, FreeItalianCatalogDeck (1,000+ Italian songs, 30s real audio),
// Xbox/Google TV Remote navigation, SoundEngine, Hi-Fi Vinyl visuals, live equalizer, and confetti FX.

import {
  ITALIAN_VERIFIED_HITS,
  PACK_OPTIONS,
  getTotalSeededArtistCount
} from "./deck.js";
import { SoundEngine } from "./audio.js";
import { XboxControllerManager } from "./gamepad.js";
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
  enableChallenges: true,
  enableBonusGuess: true,
  isPlayingAudio: false,
  isBusy: false,
  freeDeck: null,
  setupFocusIndex: -1 // starts focused on GIOCA SUBITO button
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

// --- Decade Vinyl Sleeve Visuals ---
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
  toastTimeout = setTimeout(() => toastEl.classList.add("hidden"), 4000);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// --- Catalog & Audio ---
async function prepareDeckForNewGame() {
  uiState.freeDeck = new FreeItalianCatalogDeck(uiState.packId);
  showToast("Pesco i primi brani italiani dal catalogo (audio 30s)...");
  await uiState.freeDeck.ensureBuffer(16);
}

async function drawNextSong() {
  if (!uiState.freeDeck) {
    await prepareDeckForNewGame();
  }
  return await uiState.freeDeck.drawNext();
}

async function playCurrentSong() {
  const song = game.currentSong;
  if (!song) return;
  try {
    await freeAudio.play(song.previewUrl);
    uiState.isPlayingAudio = true;
  } catch {
    uiState.isPlayingAudio = false;
    showToast("Premi ▲ / X (o Riproduci) per far partire l'audio.", false);
  }
  render();
}

async function stopCurrentSong() {
  freeAudio.stop();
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

// --- Game Flow ---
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
      sourceMode: "free-catalog"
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
    showToast(err.message || "Impossibile avviare la partita. Verifica la connessione internet.", true);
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
  uiState.setupFocusIndex = -1;
  render();
}

// --- TV Remote D-Pad Lobby Focus Helper ---
function getSetupFocusables() {
  return Array.from(stageEl.querySelectorAll("[data-tv-nav]:not([disabled])"));
}

function applySetupFocus() {
  const items = getSetupFocusables();
  if (items.length === 0) return;

  if (uiState.setupFocusIndex < 0 || uiState.setupFocusIndex >= items.length) {
    const startIdx = items.findIndex((el) => el.id === "startMatchBtn");
    uiState.setupFocusIndex = startIdx >= 0 ? startIdx : items.length - 1;
  }

  items.forEach((el, idx) => {
    if (idx === uiState.setupFocusIndex) {
      el.classList.add("tv-focus");
      el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    } else {
      el.classList.remove("tv-focus");
    }
  });
}

function moveSetupFocus(delta) {
  const items = getSetupFocusables();
  if (items.length === 0) return;
  uiState.setupFocusIndex = (uiState.setupFocusIndex + delta + items.length) % items.length;
  sound.sfxMove();
  applySetupFocus();
}

function activateSetupFocus() {
  const items = getSetupFocusables();
  const target = items[uiState.setupFocusIndex];
  if (target) {
    target.click();
  } else {
    startMatch();
  }
}

// --- Unified Action Dispatcher (Google TV Remote + Xbox Gamepad + Keyboard) ---
async function handleControlAction(action) {
  if (uiState.isBusy) return;

  if (game.phase === PHASES.SETUP) {
    if (action === "LEFT" || action === "UP") moveSetupFocus(-1);
    else if (action === "RIGHT" || action === "DOWN") moveSetupFocus(1);
    else if (action === "CONFIRM") activateSetupFocus();
    else if (action === "BACK" && window.HitDeckAndroidTV && window.HitDeckAndroidTV.exitApp) {
      window.HitDeckAndroidTV.exitApp();
    }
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
    } else if (action === "PLAY_PAUSE" || action === "UP") {
      await togglePlayPause();
    } else if (action === "TOKEN_ACTION" || action === "DOWN") {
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
    } else if (action === "TOKEN_ACTION" || action === "DOWN") {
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
    } else if ((action === "TOKEN_ACTION" || action === "DOWN") && game.config.enableBonusGuess) {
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
}

// Expose bridge hooks so native Google TV Android WebView can forward TV remote keys and pause audio on Home
window.__hitdeckDispatchAction = (action) => {
  handleControlAction(action);
};
window.__hitdeckPauseAll = () => {
  freeAudio.pause();
  sound.stopDemoLoop();
  uiState.isPlayingAudio = false;
};

const controller = new XboxControllerManager(
  (action) => handleControlAction(action),
  ({ connectedCount, primaryName }) => {
    if (connectedCount > 0) {
      gamepadStatusEl.classList.add("ok");
      gamepadStatusEl.innerHTML = `<span class="dot"></span><span>Controller (${connectedCount}) connesso</span>`;
      showToast(`Controller rilevato: ${primaryName.slice(0, 42)}`);
    } else {
      gamepadStatusEl.classList.remove("ok");
      gamepadStatusEl.innerHTML = `<span class="dot"></span><span>Telecomando / Pad / Tastiera</span>`;
    }
  }
);

function updateHeaderBadges() {
  if (uiState.freeDeck) {
    deckCounterEl.textContent = `Catalogo Italia · ${uiState.freeDeck.discoveredTotal} brani pescati (∞)`;
  } else {
    deckCounterEl.textContent = `Catalogo Italia Gratis · ${getTotalSeededArtistCount()}+ artisti · 1.000+ brani (∞)`;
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
  const showcase = [ITALIAN_VERIFIED_HITS[8], ITALIAN_VERIFIED_HITS[29], ITALIAN_VERIFIED_HITS[101]];

  stageEl.innerHTML = `
    <section class="hero-banner">
      <div class="hero-copy">
        <div class="hero-kicker">Living Room Music Show · 100% Gratis</div>
        <h2 class="hero-headline">Ascolta la hit italiana, indovina l'anno e completa la tua collezione di vinili.</h2>
        <p class="hero-desc">
          Pesca casualmente da oltre <strong>1.000 brani italiani reali (1958–2026)</strong> con anteprime audio da 30 secondi,
          correzione automatica dei remaster e sfide <strong>RUBA!</strong> dal divano.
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
              <button class="btn btn-primary" data-tv-nav style="padding:6px 12px; font-size:0.8rem;" id="addPlayerBtn" type="button" ${uiState.playerNames.length >= 6 ? "disabled" : ""}>+ Aggiungi</button>
              <button class="btn" data-tv-nav style="padding:6px 12px; font-size:0.8rem;" id="removePlayerBtn" type="button" ${uiState.playerNames.length <= 1 ? "disabled" : ""}>− Rimuovi</button>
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

        <div class="field-group" style="margin-bottom:0;">
          <span class="field-label">Fascia Musica Italiana</span>
          <div class="pack-cards">
            ${PACK_OPTIONS.map((p) => {
              const swatches = PACK_SWATCHES[p.id] || ["#d97706", "#16a34a", "#dc2626"];
              return `
                <button type="button" data-tv-nav class="pack-card ${p.id === uiState.packId ? "active" : ""}" data-pack="${p.id}">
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
      </section>

      <section class="panel" style="display:flex; flex-direction:column; justify-content:space-between; gap:16px;">
        <div>
          <h2 class="section-title">2. Regole della Serata</h2>

          <div class="field-group">
            <span class="field-label">Obiettivo vinili per vincere</span>
            <div class="option-pills">
              ${[5, 8, 10]
                .map(
                  (n) =>
                    `<button type="button" data-tv-nav class="pill-btn ${uiState.targetCards === n ? "active" : ""}" data-target-cards="${n}">${n} Vinili ${n === 5 ? "(Veloce)" : n === 10 ? "(Classica)" : ""}</button>`
                )
                .join("")}
            </div>
          </div>

          <button type="button" data-tv-nav id="toggleChallengesBtn" class="toggle-row" style="width:100%; cursor:pointer; text-align:left;">
            <span>Sfida <strong>"RUBA!"</strong> con gettoni tra giocatori</span>
            <strong style="color:${uiState.enableChallenges ? "#4ade80" : "var(--text-muted)"}">${uiState.enableChallenges ? "ATTIVA" : "OFF"}</strong>
          </button>

          <button type="button" data-tv-nav id="toggleBonusBtn" class="toggle-row" style="width:100%; cursor:pointer; text-align:left;">
            <span>Bonus <strong>+1 Gettone</strong> se indovini Artista &amp; Titolo</span>
            <strong style="color:${uiState.enableBonusGuess ? "#4ade80" : "var(--text-muted)"}">${uiState.enableBonusGuess ? "ATTIVO" : "OFF"}</strong>
          </button>

          <div class="info-note" style="margin-top:12px;">
            <strong>Comandi Telecomando TV / Controller:</strong><br/>
            <code>◀ ▶</code> sposta la carta · <code>OK / A</code> conferma · <code>▲ / X</code> Play/Pausa audio · <code>▼ / Y</code> cambia brano (1 gett.) o sfida <strong>RUBA!</strong> · <code>Indietro / B</code> menu.
          </div>
        </div>

        <button class="btn btn-primary btn-lg" data-tv-nav style="width:100%;" id="startMatchBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>${uiState.isBusy ? "Pesco i brani italiani..." : "GIOCA SUBITO"}</span>
        </button>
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
      sound.sfxMove();
      render();
    }
  });

  document.getElementById("removePlayerBtn")?.addEventListener("click", () => {
    if (uiState.playerNames.length > 1) {
      uiState.playerNames.pop();
      sound.sfxMove();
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

  document.getElementById("toggleChallengesBtn")?.addEventListener("click", () => {
    uiState.enableChallenges = !uiState.enableChallenges;
    sound.sfxMove();
    render();
  });

  document.getElementById("toggleBonusBtn")?.addEventListener("click", () => {
    uiState.enableBonusGuess = !uiState.enableBonusGuess;
    sound.sfxMove();
    render();
  });

  document.getElementById("startMatchBtn")?.addEventListener("click", startMatch);
  applySetupFocus();
}

function renderTurnReady() {
  const p = game.currentPlayer;
  const badge = PLAYER_BADGES[game.currentPlayerIndex % PLAYER_BADGES.length];
  stageEl.innerHTML = `
    ${renderScoreboard()}
    <section class="panel hero-card" style="background:linear-gradient(145deg,#181715 0%, ${p.color} 150%);">
      <div class="player-avatar" style="width:66px; height:66px; font-size:1.3rem; margin:0 auto 14px; background:${p.color}; border:2px solid rgba(255,255,255,0.45);">${badge}</div>
      <div class="hero-kicker">Passa il telecomando / controller</div>
      <h2 class="hero-headline" style="margin-bottom:8px;">${escapeHtml(p.name)}</h2>
      <p class="hero-desc" style="margin-bottom:24px;">
        Hai <strong>${p.timeline.length}/${game.config.targetCards}</strong> vinili nella collezione e
        <strong>${p.tokens}</strong> gettoni. Pronto a pescare un brano italiano a caso?
      </p>
      <div class="option-pills" style="justify-content:center;">
        <button class="btn btn-primary btn-lg tv-focus" id="drawSongBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>${uiState.isBusy ? "Pesco dal catalogo..." : "METTI SU IL VINILE"}</span>
        </button>
        <button class="btn" id="backSetupBtn" type="button">Lobby (Indietro)</button>
      </div>
    </section>
  `;

  document.getElementById("drawSongBtn")?.addEventListener("click", startActiveTurn);
  document.getElementById("backSetupBtn")?.addEventListener("click", backToSetup);
}

function renderPlaying() {
  const p = game.currentPlayer;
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
          Ascolta l'anteprima da 30 secondi in loop — titolo, artista e anno restano nascosti fino al reveal!
        </p>

        <div class="eq-row">
          <canvas id="eqCanvas" class="eq-canvas" width="220" height="36"></canvas>
          <span class="slot-readout">Posizione: ${escapeHtml(slotText)}</span>
        </div>

        <div class="audio-progress-track" aria-hidden="true">
          <div class="audio-progress-fill" id="audioProgressFill"></div>
        </div>
      </div>

      <div class="action-stack">
        <button class="btn btn-primary" id="lockPlacementBtn" type="button">
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>BLOCCA QUI</span>
        </button>
        <button class="btn btn-blue" id="toggleAudioBtn" type="button">
          <span class="xb x" style="background:#1e3a8a;">▲</span>
          <span>${uiState.isPlayingAudio ? "PAUSA" : "RIPRODUCI"}</span>
        </button>
        <button class="btn btn-gold" id="skipSongBtn" type="button" ${p.tokens < 1 ? "disabled" : ""}>
          <span class="xb y" style="background:#78350f;">▼</span>
          <span>CAMBIA (1 gett.)</span>
        </button>
        <button class="btn" id="buyCardBtn" type="button" ${p.tokens < 3 ? "disabled" : ""}>
          ★ Compra vinile (3 gett.)
        </button>
      </div>
    </section>

    <section class="panel">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span class="field-label" style="margin:0;">Collezione di ${escapeHtml(p.name)} — sposta con ◀ ▶</span>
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
        ${game.challenge ? `<button type="button" class="btn" id="cancelChallengeBtn">Annulla (Indietro)</button>` : ""}
        <button type="button" class="btn btn-primary" id="revealNowBtn">
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>${game.challenge ? "CONFERMA SFIDA E RIVELA" : "NESSUNA SFIDA · RIVELA"}</span>
        </button>
      </div>
    </section>

    <section class="panel">
      <div class="field-label">
        ${
          game.challenge
            ? `Scegli la posizione di ${escapeHtml(game.players[game.challenge.challengerIndex].name)} con ◀ ▶`
            : "Premi ▼ / Y per scegliere uno sfidante oppure OK / A per scoprire l'anno"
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
                  <span class="xb y" style="background:#78350f;">▼</span>
                  <span>Indovinato Artista &amp; Titolo (+1 Gettone)</span>
                </button>
              `
              : ""
          }
          <button class="btn btn-primary btn-lg tv-focus" id="nextTurnBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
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
          <button class="btn btn-primary btn-lg tv-focus" id="rematchBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
            <span>RIVINCITA IMMEDIATA</span>
          </button>
          <button class="btn" id="menuBtn" type="button">Torna alla Lobby (Indietro)</button>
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
      { key: "dpad", text: "◀▶▲▼", label: "Scegli opzioni" },
      { key: "a", text: "OK", label: "Seleziona / Gioca" }
    ],
    [PHASES.TURN_READY]: [
      { key: "a", text: "OK", label: "Metti su il vinile" },
      { key: "b", text: "↩", label: "Lobby" }
    ],
    [PHASES.PLAYING]: [
      { key: "dpad", text: "◀ ▶", label: "Sposta carta" },
      { key: "a", text: "OK", label: "Blocca qui" },
      { key: "x", text: "▲", label: "Play / Pausa" },
      { key: "y", text: "▼", label: "Cambia (1 gett.)" }
    ],
    [PHASES.CHALLENGE]: [
      { key: "y", text: "▼", label: "Sfidante RUBA!" },
      { key: "dpad", text: "◀ ▶", label: "Slot sfida" },
      { key: "a", text: "OK", label: "Rivela anno" },
      { key: "b", text: "↩", label: "Annulla sfida" }
    ],
    [PHASES.REVEAL]: [
      { key: "a", text: "OK", label: "Prossimo turno" },
      { key: "y", text: "▼", label: "+1 Gettone bonus" }
    ],
    [PHASES.GAME_OVER]: [
      { key: "a", text: "OK", label: "Rivincita" },
      { key: "b", text: "↩", label: "Lobby" }
    ]
  };

  const items = map[game.phase] || [];
  promptsEl.innerHTML = items
    .map(
      (item) => `
      <span class="prompt">
        <span class="xb ${item.key}">${item.text}</span>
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
    showToast("Puoi attivare lo schermo intero dal menu del browser TV.");
  }
});

document.addEventListener("fullscreenchange", () => {
  if (fullscreenBtn) {
    fullscreenBtn.textContent = document.fullscreenElement ? "⛶ Esci schermo intero" : "⛶ Schermo intero";
  }
});

function init() {
  platformLabelEl.textContent = `${XboxBridge.getPlatformLabel()} · 1.000+ Hit Italiane (Audio 30s)`;
  // Hide fullscreen toggle when already running inside native Google TV fullscreen APK
  if (XboxBridge.isAndroidTvHost() && fullscreenBtn) {
    fullscreenBtn.classList.add("hidden");
  }
  controller.start();
  render();
}

init();
