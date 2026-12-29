// Application controller uniting HitDeckGame, FreeItalianCatalogDeck (1,000+ Italian songs, 30s real audio),
// Google TV Remote / Xbox Controller navigation, and strict 100vh single-screen zero-scroll TV layout.

import qrcode from "../vendor/qrcode.mjs";
import {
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
const headerScoreboardEl = document.getElementById("headerScoreboard");
const toastEl = document.getElementById("toast");
const promptsEl = document.getElementById("xboxPrompts");
const deckCounterEl = document.getElementById("deckCounter");
const soundToggleBtn = document.getElementById("soundToggleBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const fxCanvas = document.getElementById("fxCanvas");
const fxCtx = fxCanvas ? fxCanvas.getContext("2d") : null;

const PLAYER_BADGES = ["G1", "G2", "G3", "G4", "G5", "G6"];
const PACK_SWATCHES = {
  "infinite-world": ["#2563eb", "#16a34a", "#f59e0b"],
  "infinite-italia": ["#16a34a", "#f8fafc", "#dc2626"],
  "indie-italia": ["#0d9488", "#f59e0b", "#be123c"],
  "classic-rock": ["#dc2626", "#f59e0b", "#7c2d12"]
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
  playerMetas: [{ phoneId: null }, { phoneId: null }],
  targetCards: 10,
  packId: "infinite-world",
  enableChallenges: true,
  enableBonusGuess: true,
  isPlayingAudio: false,
  isBusy: false,
  freeDeck: null,
  setupFocusIndex: -1,
  remoteServerUrl: "",
  remoteQrSvg: ""
};

// --- Confetti & Equalizer Loops ---
let confettiParticles = [];
let eqPhase = 0;

function resizeFxCanvas() {
  if (!fxCanvas) return;
  fxCanvas.width = window.innerWidth;
  fxCanvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeFxCanvas);
resizeFxCanvas();

function spawnConfetti(count = 75, palette = ["#16a34a", "#f59e0b", "#ef4444", "#38bdf8", "#fde047"]) {
  if (!fxCanvas) return;
  const cx = fxCanvas.width / 2;
  const cy = fxCanvas.height * 0.36;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 9;
    confettiParticles.push({
      x: cx + (Math.random() - 0.5) * 140,
      y: cy + (Math.random() - 0.5) * 40,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      size: 6 + Math.random() * 5,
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

    const bars = 22;
    const gap = 3.5;
    const barW = (w - gap * (bars - 1)) / bars;
    eqPhase += uiState.isPlayingAudio ? 0.14 : 0.025;

    for (let i = 0; i < bars; i++) {
      const wave = uiState.isPlayingAudio
        ? 0.22 + 0.74 * Math.abs(Math.sin(eqPhase + i * 0.42) * Math.cos(eqPhase * 0.55 - i * 0.19))
        : 0.12;
      const bh = Math.max(4, wave * (h - 4));
      const x = i * (barW + gap);
      const y = h - bh;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, "#107c10");
      grad.addColorStop(0.6, "#f59e0b");
      grad.addColorStop(1, "#ef4444");
      ctx.fillStyle = grad;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, barW, bh, 3);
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
  toastTimeout = setTimeout(() => toastEl.classList.add("hidden"), 3400);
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
  showToast("Pesco i brani italiani...");
  await uiState.freeDeck.ensureBuffer(14);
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
    showToast("Premi ▲ (o Riproduci) per avviare l'audio.");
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
      playerMetas: uiState.playerMetas,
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
    showToast(err.message || "Verifica la connessione internet.", true);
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
    spawnConfetti(80);
  } else if (outcome?.stolenBy !== null && outcome?.stolenBy !== undefined) {
    sound.sfxSteal();
    controller.rumble(0.8, 0.6, 300);
    spawnConfetti(65, ["#f59e0b", "#ef4444", "#fde047"]);
  } else {
    sound.sfxWrong();
    controller.rumble(0.7, 0.2, 260);
  }
  render();
}

async function handleSkipSongWithToken() {
  if (game.phase !== PHASES.PLAYING || uiState.isBusy) return;
  if (game.currentPlayer.tokens < 1) {
    showToast("Servono almeno 1 gettone per cambiare brano.", true);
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
    showToast("Servono 3 gettoni per comprare un vinile.", true);
    return;
  }
  uiState.isBusy = true;
  try {
    const freeSong = await drawNextSong();
    if (game.spendTokensToBuyCard(freeSong)) {
      sound.sfxCorrect();
      controller.rumble(0.5, 0.5, 220);
      spawnConfetti(60);
      showToast(`Vinile bonus: ${freeSong.year} — ${freeSong.title} (-3 Gettoni)`);
      if (game.phase === PHASES.GAME_OVER) {
        await stopCurrentSong();
        sound.sfxWin();
        spawnConfetti(140);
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
    spawnConfetti(150);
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

// --- Auto-Center Active Timeline Slot on TV ---
function centerActiveSlot() {
  requestAnimationFrame(() => {
    const active = stageEl.querySelector(".slot-marker.selected, .slot-marker.challenger");
    if (active) {
      active.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  });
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
    el.classList.toggle("tv-focus", idx === uiState.setupFocusIndex);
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
  if (target) target.click();
  else startMatch();
}

// --- Unified Action Dispatcher ---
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

window.__hitdeckDispatchAction = (action) => handleControlAction(action);
window.__hitdeckPauseAll = () => {
  freeAudio.pause();
  sound.stopDemoLoop();
  uiState.isPlayingAudio = false;
};

const controller = new XboxControllerManager((action) => handleControlAction(action));

// --- Inline Header Scoreboard ---
function renderHeaderScoreboard() {
  if (game.phase === PHASES.SETUP || game.phase === PHASES.GAME_OVER) {
    headerScoreboardEl.innerHTML = `<span class="brand-sub">100% Gratis · Top 30 di ogni anno (${getTotalSeededArtistCount()}+ Artisti) · Audio 30s</span>`;
    return;
  }

  headerScoreboardEl.innerHTML = game.players
    .map((p, idx) => {
      const active = idx === game.currentPlayerIndex;
      const dots = "●".repeat(p.tokens);
      return `
        <div class="hud-player ${active ? "active" : ""}" style="${active ? `border-color:${p.color}` : ""}">
          <span class="hud-dot" style="background:${p.color}"></span>
          <span>${p.phoneId ? "📱 " : ""}${escapeHtml(p.name)}</span>
          <span class="hud-cards">${p.timeline.length}/${game.config.targetCards}</span>
          <span class="hud-tokens" title="Gettoni">${dots || "0"}</span>
        </div>
      `;
    })
    .join("");
}

function updateFooterCounter() {
  const pack = PACK_OPTIONS.find((p) => p.id === uiState.packId) || PACK_OPTIONS[0];
  const lanHint = uiState.remoteServerUrl ? ` · 📱 ${uiState.remoteServerUrl.replace(/^https?:\/\//, "")}` : "";
  if (uiState.freeDeck) {
    deckCounterEl.textContent = `${pack.label} · Top 30 (${uiState.freeDeck.discoveredTotal} brani)${lanHint}`;
  } else {
    deckCounterEl.textContent = `${pack.label} · Solo Top 30${lanHint}`;
  }
}

// --- Shared Horizontal Timeline Renderer ---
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
          <span style="font-size:1.3rem;">⚡</span>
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
          <span style="font-size:1.05rem; font-weight:900;">+</span>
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

// --- Screen Renderers (All engineered to fit 100% inside 960x540 TV!) ---

function renderSetup() {
  const hasQr = Boolean(uiState.remoteServerUrl && uiState.remoteQrSvg);
  stageEl.innerHTML = `
    <div class="setup-layout ${hasQr ? "has-qr" : ""}">
      ${
        hasQr
          ? `
            <section class="panel setup-col qr-setup-col">
              <h2 class="section-title" style="margin-bottom:0;">📱 Telecomandi QR</h2>
              <div class="qr-frame">${uiState.remoteQrSvg}</div>
              <div class="qr-url-pill">${escapeHtml(uiState.remoteServerUrl)}</div>
              <div class="qr-hint">
                Inquadra dal telefono sulla stessa <strong>Wi-Fi</strong> per giocare dal tuo smartphone!
              </div>
            </section>
          `
          : ""
      }

      <section class="panel setup-col">
        <div>
          <h2 class="section-title">1. Giocatori (${uiState.playerNames.length} / 6)</h2>
          <div class="stepper-bar">
            <button class="btn" data-tv-nav id="removePlayerBtn" type="button" ${uiState.playerNames.length <= 1 ? "disabled" : ""}>− Rimuovi</button>
            <strong style="font-size:0.95rem;">${uiState.playerNames.length} ${uiState.playerNames.length === 1 ? "Giocatore" : "Giocatori"}</strong>
            <button class="btn btn-primary" data-tv-nav id="addPlayerBtn" type="button" ${uiState.playerNames.length >= 6 ? "disabled" : ""}>+ Aggiungi</button>
          </div>
          <div class="player-chips">
            ${uiState.playerNames
              .map(
                (name, i) => `
                <div class="player-chip">
                  <span class="hud-dot" style="background:${PLAYER_COLORS[i % PLAYER_COLORS.length]}"></span>
                  ${uiState.playerMetas[i]?.phoneId ? `<span class="phone-tag" title="Telefono collegato">📱</span>` : ""}
                  <input class="player-name-input" data-player-idx="${i}" value="${escapeHtml(name)}" maxlength="14" />
                </div>
              `
              )
              .join("")}
          </div>
        </div>

        <div>
          <span class="field-label">2. Categoria (Solo Top 30 di ogni anno)</span>
          <div class="pack-cards">
            ${PACK_OPTIONS.map((p) => {
              const swatches = PACK_SWATCHES[p.id] || ["#d97706", "#16a34a", "#dc2626"];
              return `
                <button type="button" data-tv-nav class="pack-card ${p.id === uiState.packId ? "active" : ""}" data-pack="${p.id}">
                  <div class="pack-swatches">
                    ${swatches.map((c) => `<span style="background:${c}"></span>`).join("")}
                  </div>
                  <div style="font-weight:900; font-size:0.86rem;">${escapeHtml(p.label)}</div>
                  <div class="brand-sub" style="font-size:0.68rem; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(p.desc)}</div>
                </button>
              `;
            }).join("")}
          </div>
        </div>
      </section>

      <section class="panel setup-col">
        <div style="display:flex; flex-direction:column; gap:10px;">
          <h2 class="section-title" style="margin-bottom:2px;">3. Regole &amp; Avvio</h2>

          <div>
            <span class="field-label">Vinili per vincere</span>
            <div class="option-pills">
              ${[5, 8, 10]
                .map(
                  (n) =>
                    `<button type="button" data-tv-nav class="pill-btn ${uiState.targetCards === n ? "active" : ""}" data-target-cards="${n}">${n} Vinili</button>`
                )
                .join("")}
            </div>
          </div>

          <button type="button" data-tv-nav id="toggleChallengesBtn" class="toggle-row">
            <span>Sfida <strong>"RUBA!"</strong> (1 gettone)</span>
            <strong style="color:${uiState.enableChallenges ? "#4ade80" : "var(--text-muted)"}">${uiState.enableChallenges ? "ON" : "OFF"}</strong>
          </button>

          <button type="button" data-tv-nav id="toggleBonusBtn" class="toggle-row">
            <span>Bonus <strong>Artista &amp; Titolo</strong> (+1 gett.)</span>
            <strong style="color:${uiState.enableBonusGuess ? "#4ade80" : "var(--text-muted)"}">${uiState.enableBonusGuess ? "ON" : "OFF"}</strong>
          </button>
        </div>

        <button class="btn btn-primary btn-lg" data-tv-nav style="width:100%;" id="startMatchBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>${uiState.isBusy ? "Pesco le Top 30..." : "GIOCA SUBITO"}</span>
        </button>
      </section>
    </div>
  `;

  stageEl.querySelectorAll(".player-name-input").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      uiState.playerNames[Number(e.target.dataset.playerIdx)] = e.target.value;
      syncPhones();
    });
  });

  document.getElementById("addPlayerBtn")?.addEventListener("click", () => {
    if (uiState.playerNames.length < 6) {
      uiState.playerNames.push(`Giocatore ${uiState.playerNames.length + 1}`);
      uiState.playerMetas.push({ phoneId: null });
      sound.sfxMove();
      render();
    }
  });

  document.getElementById("removePlayerBtn")?.addEventListener("click", () => {
    if (uiState.playerNames.length > 1) {
      uiState.playerNames.pop();
      uiState.playerMetas.pop();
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
  const kicker =
    game.streakCount > 0
      ? `🔥 MANO TUA · SERIE DA ${game.streakCount}!`
      : p.phoneId
      ? "📱 Controlla dal telefono o premi OK"
      : "Tocca a te";

  stageEl.innerHTML = `
    <section class="panel hero-card" style="background:linear-gradient(145deg,#181715 0%, ${p.color} 150%);">
      <div class="player-avatar" style="margin:0 auto 10px; background:${p.color}; border:2px solid rgba(255,255,255,0.45);">${badge}</div>
      <div class="hero-kicker">${escapeHtml(kicker)}</div>
      <h2 class="hero-headline">${escapeHtml(p.name)}</h2>
      <p class="hero-desc" style="margin-bottom:20px;">
        <strong>${p.timeline.length}/${game.config.targetCards}</strong> vinili · <strong>${p.tokens}</strong> gettoni
      </p>
      <div class="option-pills" style="justify-content:center;">
        <button class="btn btn-primary btn-lg tv-focus" id="drawSongBtn" type="button" ${uiState.isBusy ? "disabled" : ""}>
          <span class="xb a" style="background:#0a4f0a;">OK</span>
          <span>${uiState.isBusy ? "Carico il brano..." : "METTI SU IL VINILE"}</span>
        </button>
        <button class="btn" id="backSetupBtn" type="button">Lobby (↩)</button>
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
    <div class="play-layout">
      <section class="turntable-stage">
        ${renderTurntable(uiState.isPlayingAudio)}

        <div class="play-mid">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span style="padding:2px 9px; border-radius:999px; font-size:0.72rem; font-weight:900; background:${p.color}; color:#fff;">${p.phoneId ? "📱 " : ""}${escapeHtml(p.name)}</span>
            <span style="font-size:0.74rem; font-weight:800; color:var(--gold-bright);">${uiState.isPlayingAudio ? "● IN RIPRODUZIONE" : "❚❚ IN PAUSA"}</span>
          </div>

          <h2 class="play-heading">In che anno è uscita questa hit?</h2>

          <div class="eq-row">
            <canvas id="eqCanvas" class="eq-canvas" width="180" height="28"></canvas>
            <span class="slot-readout">${escapeHtml(slotText)}</span>
          </div>

          <div class="audio-progress-track" aria-hidden="true">
            <div class="audio-progress-fill" id="audioProgressFill"></div>
          </div>
        </div>

        <div class="play-actions">
          <button class="btn btn-primary" id="lockPlacementBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
            <span>BLOCCA QUI</span>
          </button>
          <div class="play-sub-actions">
            <button class="btn btn-blue" style="padding:7px 8px; font-size:0.76rem;" id="toggleAudioBtn" type="button">
              <span>▲ ${uiState.isPlayingAudio ? "Pausa" : "Play"}</span>
            </button>
            <button class="btn btn-gold" style="padding:7px 8px; font-size:0.76rem;" id="skipSongBtn" type="button" ${p.tokens < 1 ? "disabled" : ""}>
              <span>▼ Cambia</span>
            </button>
          </div>
          ${
            p.tokens >= 3
              ? `<button class="btn" style="padding:5px 8px; font-size:0.74rem;" id="buyCardBtn" type="button">★ Compra vinile (3●)</button>`
              : ""
          }
        </div>
      </section>

      <section class="panel timeline-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:2px;">
          <span class="field-label" style="margin:0;">Collezione di ${escapeHtml(p.name)} — usa ◀ ▶ o il telefono</span>
          <span class="brand-sub" style="font-family:monospace;">← Più vecchia · Più recente →</span>
        </div>
        ${renderTimeline({ interactive: true })}
      </section>
    </div>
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

  centerActiveSlot();
}

function renderChallenge() {
  const active = game.currentPlayer;
  const eligible = game.players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p, idx }) => idx !== game.currentPlayerIndex && p.tokens >= 1);

  stageEl.innerHTML = `
    <div class="play-layout">
      <section class="challenge-banner">
        <div>
          <div class="hero-kicker">⚡ Sfida "RUBA!" (1 gettone · anche dal telefono!)</div>
          <div style="font-size:1.1rem; font-weight:900; margin-top:2px;">
            ${escapeHtml(active.name)} blocca: ${escapeHtml(describeSlot(active.timeline, game.selectedSlot))}
          </div>
        </div>
        <div class="option-pills" style="flex-wrap:wrap;">
          ${eligible
            .map(
              ({ p, idx }) => `
              <button
                type="button"
                class="pill-btn ${game.challenge?.challengerIndex === idx ? "active" : ""}"
                style="flex:0 0 auto;"
                data-challenger="${idx}"
              >
                ⚡ ${escapeHtml(p.name)} (${p.tokens}●)
              </button>
            `
            )
            .join("")}
          ${game.challenge ? `<button type="button" class="btn" id="cancelChallengeBtn">Annulla (↩)</button>` : ""}
          <button type="button" class="btn btn-primary" id="revealNowBtn">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
            <span>${game.challenge ? "SFIDA E RIVELA" : "RIVELA SUBITO"}</span>
          </button>
        </div>
      </section>

      <section class="panel timeline-panel">
        <span class="field-label" style="margin-bottom:2px;">
          ${
            game.challenge
              ? `Posizione di ${escapeHtml(game.players[game.challenge.challengerIndex].name)} — muovi con ◀ ▶`
              : "Premi ▼ (o RUBA! dal telefono) per sfidare, oppure OK per scoprire l'anno"
          }
        </span>
        ${renderTimeline({ challengeMode: true })}
      </section>
    </div>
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
        showToast("Scegli uno slot diverso!", true);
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
  centerActiveSlot();
}

function renderReveal() {
  const o = game.lastOutcome;
  const active = game.currentPlayer;
  const nextPlayer = game.players[(game.currentPlayerIndex + 1) % game.players.length];
  const thief = o.stolenBy !== null && o.stolenBy !== undefined ? game.players[o.stolenBy] : null;

  let pillBg = "#b91c1c";
  let headline = "FUORI TEMPO! Mano persa";
  let summary = `${active.name} aveva puntato su "${o.slotLabel}". La mano passa a ${nextPlayer.name}!`;
  let anim = "shake-wrong";

  if (o.activeCorrect) {
    pillBg = "#15803d";
    headline = "COLPO PERFETTO! 🔥 Mano tua";
    summary = `${active.name} sale a ${active.timeline.length}/${game.config.targetCards} vinili e mantiene la mano!`;
    anim = "flip-reveal";
  } else if (thief) {
    pillBg = "#b45309";
    headline = `RUBATA DA ${thief.name.toUpperCase()}!`;
    summary = `${active.name} ha sbagliato e ${thief.name} ha rubato il vinile! La mano passa a ${nextPlayer.name}.`;
    anim = "flip-reveal";
  }

  const nextBtnText =
    game.winnerIndex !== null
      ? "VAI AL PODIO!"
      : o.activeCorrect
      ? "CONTINUA (MANO TUA)"
      : `PASSA A ${nextPlayer.name.toUpperCase()}`;

  stageEl.innerHTML = `
    <section class="reveal-card">
      <div class="reveal-left">
        ${renderVinylSleeve(o.song, { large: true, animateClass: anim })}
      </div>

      <div class="reveal-right">
        <span class="reveal-status-pill" style="background:${pillBg};">${escapeHtml(headline)}</span>
        <div>
          <div style="font-size:1.35rem; font-weight:900; line-height:1.2;">${escapeHtml(o.song.title)}</div>
          <div style="font-size:0.95rem; color:var(--text-muted); margin-top:3px;">
            ${escapeHtml(o.song.artist)} · <strong>${o.song.year}</strong>
            <span style="margin-left:6px; font-size:0.7rem; padding:2px 7px; border-radius:999px; background:rgba(34,197,94,0.18); color:#86efac; font-weight:800;">
              ✓ ${o.song.yearSource === "wikipedia" ? "Wikipedia" : o.song.yearSource === "musicbrainz" ? "MusicBrainz" : "Top 30 Verificato"}
            </span>
          </div>
        </div>
        <p class="hero-desc" style="font-size:0.86rem;">${escapeHtml(summary)}</p>

        <div class="option-pills" style="margin-top:4px;">
          ${
            game.config.enableBonusGuess && !game.bonusAwardedThisTurn && active.tokens < game.config.maxTokens
              ? `
                <button class="btn btn-gold" id="bonusTokenBtn" type="button">
                  <span class="xb y" style="background:#78350f;">▼</span>
                  <span>+1 Gettone Bonus</span>
                </button>
              `
              : ""
          }
          <button class="btn btn-primary btn-lg tv-focus" id="nextTurnBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
            <span>${escapeHtml(nextBtnText)}</span>
          </button>
        </div>
      </div>
    </section>
  `;

  document.getElementById("bonusTokenBtn")?.addEventListener("click", () => {
    if (game.awardBonusToken()) {
      sound.sfxCorrect();
      spawnConfetti(35, ["#f59e0b", "#fde047"]);
      showToast(`+1 Gettone bonus a ${active.name}!`);
      render();
    }
  });
  document.getElementById("nextTurnBtn")?.addEventListener("click", handleNextTurn);
}

function renderGameOver() {
  const winner = game.players[game.winnerIndex ?? 0];
  stageEl.innerHTML = `
    <section class="gameover-card">
      <div class="gameover-banner" style="background:linear-gradient(135deg,#181614 0%,${winner.color} 70%,#d97706 100%);">
        <div class="hero-kicker">★ Campione della serata ★</div>
        <h2 style="font-size:1.8rem; margin:4px 0 2px;">${escapeHtml(winner.name)} ha vinto!</h2>
        <div class="hero-desc">Collezione completata con ${winner.timeline.length} vinili in ordine perfetto.</div>
      </div>
      <div class="gameover-body">
        <div class="timeline-wrapper" style="width:100%;">
          <div class="timeline-track" style="justify-content:center;">
            ${winner.timeline.map((c) => renderVinylSleeve(c)).join("")}
          </div>
        </div>
        <div class="option-pills" style="justify-content:center;">
          <button class="btn btn-primary btn-lg tv-focus" id="rematchBtn" type="button">
            <span class="xb a" style="background:#0a4f0a;">OK</span>
            <span>RIVINCITA</span>
          </button>
          <button class="btn" id="menuBtn" type="button">Lobby (↩)</button>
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
      { key: "dpad", text: "◀▶▲▼", label: "Scegli" },
      { key: "a", text: "OK", label: "Seleziona / Gioca" },
      { key: "b", text: "↩", label: "Esci" }
    ],
    [PHASES.TURN_READY]: [
      { key: "a", text: "OK", label: "Metti su il vinile" },
      { key: "b", text: "↩", label: "Lobby" }
    ],
    [PHASES.PLAYING]: [
      { key: "dpad", text: "◀ ▶", label: "Sposta carta" },
      { key: "a", text: "OK", label: "Blocca qui" },
      { key: "x", text: "▲", label: "Play / Pausa" },
      { key: "y", text: "▼", label: "Cambia (1●)" }
    ],
    [PHASES.CHALLENGE]: [
      { key: "y", text: "▼", label: "Sfidante RUBA!" },
      { key: "dpad", text: "◀ ▶", label: "Slot sfida" },
      { key: "a", text: "OK", label: "Rivela" },
      { key: "b", text: "↩", label: "Annulla" }
    ],
    [PHASES.REVEAL]: [
      { key: "a", text: "OK", label: game.lastOutcome?.activeCorrect ? "Continua (mano tua)" : "Prossimo giocatore" },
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

// =========================================================
// LOCAL WI-FI SMARTPHONE REMOTE BRIDGE (Android TV APK + Dev Server)
// =========================================================
const hasNativeLanBridge =
  typeof window.HitDeckAndroidTV !== "undefined" &&
  typeof window.HitDeckAndroidTV.getServerInfo === "function";

let hasDevServerBridge = false;

function buildPhoneSnapshot() {
  const active = game.currentPlayer;
  const tl = active ? active.timeline : [];
  const slots = [];
  for (let i = 0; i <= tl.length; i++) {
    slots.push(describeSlot(tl, i));
  }

  const playersList =
    game.phase === PHASES.SETUP
      ? uiState.playerNames.map((name, idx) => ({
          id: idx,
          name,
          phoneId: uiState.playerMetas[idx]?.phoneId || null,
          color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
          cards: 0,
          tokens: 2
        }))
      : game.players.map((p) => ({
          id: p.id,
          name: p.name,
          phoneId: p.phoneId || null,
          color: p.color,
          cards: p.timeline.length,
          tokens: p.tokens
        }));

  return {
    phase: game.phase,
    packId: uiState.packId,
    packs: PACK_OPTIONS.map((p) => ({ id: p.id, label: p.label })),
    targetCards: game.phase === PHASES.SETUP ? uiState.targetCards : game.config.targetCards,
    enableBonusGuess: game.config.enableBonusGuess,
    players: playersList,
    currentPlayerIndex: game.currentPlayerIndex,
    selectedSlot: game.selectedSlot,
    slots,
    streakCount: game.streakCount,
    isPlayingAudio: uiState.isPlayingAudio,
    isBusy: uiState.isBusy,
    challenge: game.challenge,
    bonusAwarded: game.bonusAwardedThisTurn,
    winnerIndex: game.winnerIndex,
    lastOutcome: game.lastOutcome
      ? {
          activeCorrect: game.lastOutcome.activeCorrect,
          stolenBy: game.lastOutcome.stolenBy,
          song: {
            id: game.lastOutcome.song.id,
            title: game.lastOutcome.song.title,
            artist: game.lastOutcome.song.artist,
            year: game.lastOutcome.song.year
          }
        }
      : null
  };
}

function syncPhones() {
  if (!hasNativeLanBridge && !hasDevServerBridge) return;
  const payload = JSON.stringify(buildPhoneSnapshot());
  if (hasNativeLanBridge) {
    try {
      window.HitDeckAndroidTV.publishState(payload);
    } catch {
      // ignore
    }
    return;
  }
  fetch("/api/tv/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload
  }).catch(() => {});
}

async function pollPhoneEvents() {
  if (hasNativeLanBridge) {
    try {
      const raw = window.HitDeckAndroidTV.pollEvents();
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
  if (hasDevServerBridge) {
    try {
      const res = await fetch("/api/tv/events");
      if (res.ok) return await res.json();
    } catch {
      // ignore
    }
  }
  return [];
}

function registerPhonePlayer(phoneId, rawName) {
  const cleanName = (rawName || "Giocatore").trim().slice(0, 14);
  // 1. Update if same phone reconnects
  const existingIdx = uiState.playerMetas.findIndex((m) => m && m.phoneId === phoneId);
  if (existingIdx >= 0) {
    uiState.playerNames[existingIdx] = cleanName;
    if (game.players[existingIdx]) game.players[existingIdx].name = cleanName;
    sound.sfxMove();
    render();
    return;
  }

  // 2. Replace default placeholder "Giocatore 1" / "Giocatore 2" cleanly if in SETUP
  if (game.phase === PHASES.SETUP) {
    const placeholderIdx = uiState.playerNames.findIndex(
      (n, idx) => !uiState.playerMetas[idx]?.phoneId && /^Giocatore\s+\d+$/i.test(n.trim())
    );
    if (placeholderIdx >= 0) {
      uiState.playerNames[placeholderIdx] = cleanName;
      uiState.playerMetas[placeholderIdx] = { phoneId };
    } else if (uiState.playerNames.length < 6) {
      uiState.playerNames.push(cleanName);
      uiState.playerMetas.push({ phoneId });
    }
    sound.sfxConfirm();
    showToast(`📱 ${cleanName} collegato dal telefono!`);
    render();
  }
}

async function processPhoneEvent(ev) {
  if (!ev || !ev.type) return;

  if (ev.type === "join") {
    if (ev.mode === "player") {
      registerPhonePlayer(ev.phoneId, ev.name);
    } else {
      showToast("📱 Telecomando smartphone collegato!");
      syncPhones();
    }
    return;
  }

  if (uiState.isBusy) return;

  if (ev.type === "pack" && game.phase === PHASES.SETUP && ev.packId) {
    uiState.packId = ev.packId;
    sound.sfxMove();
    render();
    return;
  }
  if (ev.type === "start" && (game.phase === PHASES.SETUP || game.phase === PHASES.GAME_OVER)) {
    await startMatch();
    return;
  }
  if (ev.type === "draw" && game.phase === PHASES.TURN_READY) {
    await startActiveTurn();
    return;
  }
  if (ev.type === "move" && (game.phase === PHASES.PLAYING || (game.phase === PHASES.CHALLENGE && game.challenge))) {
    game.moveSlot(Number(ev.delta) || 0);
    sound.sfxMove();
    render();
    return;
  }
  if (ev.type === "set_slot" && game.phase === PHASES.PLAYING) {
    const s = Math.max(0, Math.min(game.currentPlayer.timeline.length, Number(ev.slot) || 0));
    game.selectedSlot = s;
    sound.sfxMove();
    render();
    return;
  }
  if (ev.type === "play_pause" && game.phase === PHASES.PLAYING) {
    await togglePlayPause();
    return;
  }
  if (ev.type === "lock" && game.phase === PHASES.PLAYING) {
    await confirmPlacement();
    return;
  }
  if (ev.type === "skip" && game.phase === PHASES.PLAYING) {
    await handleSkipSongWithToken();
    return;
  }
  if (ev.type === "buy_card" && game.phase === PHASES.PLAYING) {
    await handleBuyFreeCardWithTokens();
    return;
  }
  if (ev.type === "claim_challenge" && game.phase === PHASES.CHALLENGE) {
    let idx = Number(ev.challengerIndex);
    if (!(idx >= 0 && idx !== game.currentPlayerIndex)) {
      const found = game.players.findIndex((p, i) => i !== game.currentPlayerIndex && p.tokens >= 1);
      idx = found;
    }
    if (idx >= 0 && game.selectChallenger(idx)) {
      sound.sfxSteal();
      render();
    }
    return;
  }
  if (ev.type === "set_challenge_slot" && game.phase === PHASES.CHALLENGE && game.challenge) {
    const slot = Number(ev.slot);
    if (slot !== game.selectedSlot && slot >= 0 && slot <= game.currentPlayer.timeline.length) {
      game.challenge.slotIndex = slot;
      sound.sfxMove();
      render();
    }
    return;
  }
  if (ev.type === "cancel_challenge" && game.phase === PHASES.CHALLENGE) {
    game.cancelChallenge();
    sound.sfxMove();
    render();
    return;
  }
  if (ev.type === "reveal" && game.phase === PHASES.CHALLENGE) {
    await confirmChallengeAndReveal();
    return;
  }
  if (ev.type === "bonus_token" && game.phase === PHASES.REVEAL) {
    if (game.awardBonusToken()) {
      sound.sfxCorrect();
      spawnConfetti(35, ["#f59e0b", "#fde047"]);
      showToast(`+1 Gettone bonus a ${game.currentPlayer.name}!`);
      render();
    }
    return;
  }
  if (ev.type === "next" && game.phase === PHASES.REVEAL) {
    handleNextTurn();
  }
}

async function initRemoteBridge() {
  let url = "";
  if (hasNativeLanBridge) {
    try {
      const info = JSON.parse(window.HitDeckAndroidTV.getServerInfo());
      url = info?.url || "";
    } catch {
      url = "";
    }
  } else {
    try {
      const res = await fetch("/api/server-info");
      if (res.ok) {
        const info = await res.json();
        if (info?.url) {
          hasDevServerBridge = true;
          url = info.url;
        }
      }
    } catch {
      // Running on static GitHub Pages / Xbox Edge without local LAN server -> hide QR cleanly
    }
  }

  if (url) {
    uiState.remoteServerUrl = url;
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    uiState.remoteQrSvg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    render();
    syncPhones();

    setInterval(async () => {
      const events = await pollPhoneEvents();
      if (Array.isArray(events) && events.length > 0) {
        for (const ev of events) {
          await processPhoneEvent(ev);
        }
      }
    }, 160);
  }
}

function render() {
  renderHeaderScoreboard();
  updateFooterCounter();
  renderFooterPrompts();

  if (game.phase === PHASES.SETUP) renderSetup();
  else if (game.phase === PHASES.TURN_READY) renderTurnReady();
  else if (game.phase === PHASES.PLAYING) renderPlaying();
  else if (game.phase === PHASES.CHALLENGE) renderChallenge();
  else if (game.phase === PHASES.REVEAL) renderReveal();
  else if (game.phase === PHASES.GAME_OVER) renderGameOver();

  syncPhones();
}

soundToggleBtn.addEventListener("click", () => {
  sound.muted = !sound.muted;
  freeAudio.setMuted(sound.muted);
  if (sound.muted) sound.stopDemoLoop();
  soundToggleBtn.textContent = sound.muted ? "♪ OFF" : "♪ ON";
});

fullscreenBtn?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      fullscreenBtn.textContent = "⛶ Esci";
    } else {
      await document.exitFullscreen();
      fullscreenBtn.textContent = "⛶ Full";
    }
  } catch {
    showToast("Puoi attivare lo schermo intero dal menu del browser TV.");
  }
});

document.addEventListener("fullscreenchange", () => {
  if (fullscreenBtn) {
    fullscreenBtn.textContent = document.fullscreenElement ? "⛶ Esci" : "⛶ Full";
  }
});

function init() {
  if (XboxBridge.isAndroidTvHost() && fullscreenBtn) {
    fullscreenBtn.classList.add("hidden");
  }
  controller.start();
  render();
  initRemoteBridge();
}

init();
