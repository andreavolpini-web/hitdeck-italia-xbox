const viewJoin = document.getElementById("viewJoin");
const viewCtrl = document.getElementById("viewCtrl");
const nameInput = document.getElementById("nameInput");
const joinPlayerBtn = document.getElementById("joinPlayerBtn");
const joinRemoteBtn = document.getElementById("joinRemoteBtn");
const joinErr = document.getElementById("joinErr");
const meDot = document.getElementById("meDot");
const meName = document.getElementById("meName");
const meStats = document.getElementById("meStats");
const phaseBadge = document.getElementById("phaseBadge");
const ctrlBody = document.getElementById("ctrlBody");

let phoneId = sessionStorage.getItem("hitdeck_phone_id") || "";
let remoteMode = sessionStorage.getItem("hitdeck_remote_mode") || "player"; // "player" | "universal"
let lastKey = "";

function vibrate(ms = 30) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    // ignore
  }
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function sendAction(type, payload = {}) {
  vibrate(28);
  try {
    await fetch("/api/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phoneId, remoteMode, type, ...payload })
    });
  } catch {
    // ignore transient Wi-Fi blip
  }
}

async function doJoin(mode) {
  const name = nameInput.value.trim();
  if (mode === "player" && !name) {
    joinErr.textContent = "Scrivi il tuo nome prima di entrare!";
    joinErr.classList.remove("hidden");
    nameInput.focus();
    return;
  }

  joinErr.classList.add("hidden");
  joinPlayerBtn.disabled = true;
  joinRemoteBtn.disabled = true;
  remoteMode = mode;

  try {
    const res = await fetch("/api/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phoneId: phoneId || undefined,
        name: mode === "player" ? name : "Telecomando TV",
        mode
      })
    });
    const data = await res.json();
    if (!res.ok || !data.phoneId) throw new Error("fail");
    phoneId = data.phoneId;
    sessionStorage.setItem("hitdeck_phone_id", phoneId);
    sessionStorage.setItem("hitdeck_remote_mode", remoteMode);
    vibrate(50);

    viewJoin.classList.add("hidden");
    viewCtrl.classList.remove("hidden");
    startPolling();
  } catch {
    joinErr.textContent = "Impossibile collegarsi alla TV. Controlla la Wi-Fi!";
    joinErr.classList.remove("hidden");
    joinPlayerBtn.disabled = false;
    joinRemoteBtn.disabled = false;
  }
}

joinPlayerBtn.addEventListener("click", () => doJoin("player"));
joinRemoteBtn.addEventListener("click", () => doJoin("universal"));

let polling = false;
function startPolling() {
  if (polling) return;
  polling = true;
  const loop = async () => {
    try {
      const res = await fetch(`/api/state?_=${Date.now()}`);
      if (res.ok) {
        const snap = await res.json();
        if (snap && snap.phase) renderRemote(snap);
      }
    } catch {
      // ignore transient error
    }
    setTimeout(loop, 260);
  };
  loop();
}

function renderRemote(snap) {
  const players = snap.players || [];
  const meIndex = players.findIndex((p) => p.phoneId === phoneId);
  const me = meIndex >= 0 ? players[meIndex] : null;
  const active = players[snap.currentPlayerIndex] || null;

  const canControlActive =
    remoteMode === "universal" ||
    !active ||
    !active.phoneId ||
    active.phoneId === phoneId;

  // Update header bar
  if (me) {
    meDot.style.background = me.color || "#22c55e";
    meName.textContent = me.name;
    meStats.textContent = `${me.cards}/${snap.targetCards} vinili · ${"●".repeat(me.tokens) || "0"} gettoni`;
  } else {
    meDot.style.background = "#f59e0b";
    meName.textContent = remoteMode === "universal" ? "Telecomando TV" : nameInput.value.trim() || "Connesso";
    meStats.textContent = "Controllo wireless Google TV";
  }

  const phaseLabels = {
    SETUP: "LOBBY",
    TURN_READY: "TURNO",
    PLAYING: "IN ASCOLTO",
    CHALLENGE: "SFIDA RUBA!",
    REVEAL: "RISULTATO",
    GAME_OVER: "PODIO"
  };
  phaseBadge.textContent = phaseLabels[snap.phase] || snap.phase;

  const key = JSON.stringify({
    ph: snap.phase,
    cp: snap.currentPlayerIndex,
    sl: snap.selectedSlot,
    pl: snap.isPlayingAudio,
    bz: snap.isBusy,
    st: snap.streakCount,
    pk: snap.packId,
    ch: snap.challenge,
    oc: snap.lastOutcome?.song?.id,
    ba: snap.bonusAwarded,
    pc: players.length,
    mc: me?.cards,
    mt: me?.tokens,
    sc: (snap.slots || []).length
  });
  if (key === lastKey) return;
  lastKey = key;

  // 1. SETUP LOBBY
  if (snap.phase === "SETUP") {
    const packBtns = (snap.packs || [])
      .map(
        (pk) =>
          `<button class="slot-chip ${pk.id === snap.packId ? "active" : ""}" data-pack="${pk.id}" type="button">${escapeHtml(pk.label)}</button>`
      )
      .join("");
    ctrlBody.innerHTML = `
      <div class="status-panel">
        <div class="big-icon">🎧</div>
        <h2>Connesso a HitDeck TV!</h2>
        <p>${me ? `Sei in lobby come <strong>${escapeHtml(me.name)}</strong>.` : "Telecomando pronto."} Puoi scegliere la categoria o avviare subito la partita:</p>
        <div class="slot-chips">${packBtns}</div>
        <button id="rStartBtn" class="p-btn p-btn-green" type="button" ${snap.isBusy ? "disabled" : ""}>
          ${snap.isBusy ? "⏳ Carico le Top 30..." : "▶ GIOCA SUBITO"}
        </button>
      </div>`;
    ctrlBody.querySelectorAll("[data-pack]").forEach((b) =>
      b.addEventListener("click", () => sendAction("pack", { packId: b.dataset.pack }))
    );
    document.getElementById("rStartBtn")?.addEventListener("click", () => sendAction("start"));
    return;
  }

  // 2. TURN READY
  if (snap.phase === "TURN_READY") {
    if (canControlActive) {
      const streakTxt = snap.streakCount > 0 ? `🔥 Mano tua · Serie da ${snap.streakCount}!` : `È il tuo turno, ${active?.name || ""}!`;
      ctrlBody.innerHTML = `
        <div class="status-panel">
          <div class="big-icon">💿</div>
          <h2>${escapeHtml(streakTxt)}</h2>
          <p>Premi il pulsante qui sotto per far partire la prossima hit sulla TV!</p>
          <button id="rDrawBtn" class="p-btn p-btn-green" type="button" ${snap.isBusy ? "disabled" : ""}>
            ${snap.isBusy ? "⏳ Carico il vinile..." : "🎵 METTI SU IL VINILE"}
          </button>
        </div>`;
      document.getElementById("rDrawBtn")?.addEventListener("click", () => sendAction("draw"));
    } else {
      ctrlBody.innerHTML = `
        <div class="status-panel">
          <div class="big-icon">👀</div>
          <h2>Tocca a ${escapeHtml(active?.name || "Giocatore")}</h2>
          <p>${snap.streakCount > 0 ? `È in serie positiva (${snap.streakCount} di fila)!` : "Sta per mettere su un nuovo vinile…"}</p>
        </div>`;
    }
    return;
  }

  // 3. PLAYING
  if (snap.phase === "PLAYING") {
    const slots = snap.slots || [];
    const curLabel = slots[snap.selectedSlot] || "Seleziona posizione";

    if (canControlActive) {
      const chips = slots
        .map(
          (lbl, idx) =>
            `<button class="slot-chip ${idx === snap.selectedSlot ? "active" : ""}" data-slot="${idx}" type="button">${escapeHtml(lbl)}</button>`
        )
        .join("");

      ctrlBody.innerHTML = `
        <div class="status-panel">
          <h2>In che anno è uscita?</h2>
          <div class="slot-banner">📍 ${escapeHtml(curLabel)}</div>

          <div class="arrow-row">
            <button id="rLeft" class="arrow-btn" type="button">◀ PIÙ VECCHIA</button>
            <button id="rRight" class="arrow-btn" type="button">PIÙ RECENTE ▶</button>
          </div>

          <div class="slot-chips">${chips}</div>

          <button id="rLock" class="p-btn p-btn-green" type="button">✓ BLOCCA QUI</button>

          <div class="sub-row">
            <button id="rPlay" class="p-btn p-btn-blue" type="button">${snap.isPlayingAudio ? "❚❚ PAUSA TV" : "▶ PLAY TV"}</button>
            <button id="rSkip" class="p-btn p-btn-gold" type="button" ${(active?.tokens || 0) < 1 ? "disabled" : ""}>🔄 Cambia (1●)</button>
          </div>
          ${
            (active?.tokens || 0) >= 3
              ? `<button id="rBuy" class="p-btn p-btn-ghost" type="button">★ Compra Vinile (3●)</button>`
              : ""
          }
        </div>`;

      document.getElementById("rLeft")?.addEventListener("click", () => sendAction("move", { delta: -1 }));
      document.getElementById("rRight")?.addEventListener("click", () => sendAction("move", { delta: 1 }));
      document.getElementById("rLock")?.addEventListener("click", () => sendAction("lock"));
      document.getElementById("rPlay")?.addEventListener("click", () => sendAction("play_pause"));
      document.getElementById("rSkip")?.addEventListener("click", () => sendAction("skip"));
      document.getElementById("rBuy")?.addEventListener("click", () => sendAction("buy_card"));
      ctrlBody.querySelectorAll("[data-slot]").forEach((b) =>
        b.addEventListener("click", () => sendAction("set_slot", { slot: Number(b.dataset.slot) }))
      );
    } else {
      ctrlBody.innerHTML = `
        <div class="status-panel">
          <div class="big-icon">🎶</div>
          <h2>Ascolta con ${escapeHtml(active?.name || "")}</h2>
          <p>Posizione scelta sulla TV:</p>
          <div class="slot-banner">${escapeHtml(curLabel)}</div>
          <p>Se pensi che stia sbagliando, preparati a premere <strong>⚡ RUBA!</strong> appena blocca!</p>
        </div>`;
    }
    return;
  }

  // 4. CHALLENGE ("⚡ RUBA!")
  if (snap.phase === "CHALLENGE") {
    const slots = snap.slots || [];
    const ch = snap.challenge;
    const iAmOpponent = me && meIndex !== snap.currentPlayerIndex;
    const iCanSteal = (iAmOpponent && me.tokens >= 1) || remoteMode === "universal";
    const iAmChallenger = ch && (ch.challengerIndex === meIndex || remoteMode === "universal");

    if (iAmChallenger) {
      const chips = slots
        .map((lbl, idx) => {
          const cls =
            idx === snap.selectedSlot
              ? "locked"
              : idx === ch.slotIndex
              ? "challenger"
              : "";
          return `<button class="slot-chip ${cls}" data-cslot="${idx}" type="button">${escapeHtml(lbl)}</button>`;
        })
        .join("");

      ctrlBody.innerHTML = `
        <div class="status-panel">
          <h2>⚡ SCEGLI DOVE RUBARE!</h2>
          <div class="slot-banner steal">⚡ ${escapeHtml(slots[ch.slotIndex] || "")}</div>
          <div class="arrow-row">
            <button id="cLeft" class="arrow-btn" type="button">◀ SINISTRA</button>
            <button id="cRight" class="arrow-btn" type="button">DESTRA ▶</button>
          </div>
          <div class="slot-chips">${chips}</div>
          <button id="cReveal" class="p-btn p-btn-gold" type="button">⚡ CONFERMA SFIDA E RIVELA</button>
          <button id="cCancel" class="p-btn p-btn-ghost" type="button">Annulla sfida</button>
        </div>`;

      document.getElementById("cLeft")?.addEventListener("click", () => sendAction("move", { delta: -1 }));
      document.getElementById("cRight")?.addEventListener("click", () => sendAction("move", { delta: 1 }));
      document.getElementById("cReveal")?.addEventListener("click", () => sendAction("reveal"));
      document.getElementById("cCancel")?.addEventListener("click", () => sendAction("cancel_challenge"));
      ctrlBody.querySelectorAll("[data-cslot]").forEach((b) =>
        b.addEventListener("click", () => sendAction("set_challenge_slot", { slot: Number(b.dataset.cslot) }))
      );
    } else {
      ctrlBody.innerHTML = `
        <div class="status-panel">
          <div class="big-icon">⚡</div>
          <h2>Sfida "RUBA!"</h2>
          <p>${escapeHtml(active?.name || "")} ha bloccato su <strong>${escapeHtml(slots[snap.selectedSlot] || "")}</strong>.</p>
          ${
            iCanSteal && !ch
              ? `<button id="cSteal" class="p-btn p-btn-gold" type="button">⚡ RUBA IL VINILE! (1●)</button>`
              : ch
              ? `<p><strong>${escapeHtml(players[ch.challengerIndex]?.name || "Sfidante")}</strong> sta scegliendo lo slot!</p>`
              : ""
          }
          ${
            canControlActive || !ch
              ? `<button id="cRevealNow" class="p-btn p-btn-green" type="button">👀 RIVELA SUBITO</button>`
              : ""
          }
        </div>`;
      document.getElementById("cSteal")?.addEventListener("click", () =>
        sendAction("claim_challenge", { challengerIndex: meIndex })
      );
      document.getElementById("cRevealNow")?.addEventListener("click", () => sendAction("reveal"));
    }
    return;
  }

  // 5. REVEAL
  if (snap.phase === "REVEAL" && snap.lastOutcome) {
    const o = snap.lastOutcome;
    const nextIdx = o.activeCorrect ? snap.currentPlayerIndex : (snap.currentPlayerIndex + 1) % players.length;
    const nextName = players[nextIdx]?.name || "";

    ctrlBody.innerHTML = `
      <div class="status-panel">
        <div class="big-icon">${o.activeCorrect ? "🎉" : "😅"}</div>
        <h2>${o.activeCorrect ? "ESATTO! MANO TUA!" : "SBAGLIATO!"}</h2>
        <div class="reveal-song">
          <div class="reveal-year">${o.song.year}</div>
          <div class="reveal-title">${escapeHtml(o.song.title)}</div>
          <div class="reveal-artist">${escapeHtml(o.song.artist)}</div>
        </div>
        <p>${o.activeCorrect ? `🔥 ${escapeHtml(active?.name || "")} mantiene la mano e gioca ancora!` : `↪ La mano passa a <strong>${escapeHtml(nextName)}</strong>.`}</p>
        ${
          canControlActive && snap.enableBonusGuess && !snap.bonusAwarded && (active?.tokens || 0) < 5
            ? `<button id="rBonus" class="p-btn p-btn-gold" type="button">★ +1 Gettone (Artista &amp; Titolo)</button>`
            : ""
        }
        ${
          canControlActive
            ? `<button id="rNext" class="p-btn p-btn-green" type="button">${
                snap.winnerIndex !== null
                  ? "🏆 VAI AL PODIO"
                  : o.activeCorrect
                  ? "🔥 CONTINUA (MANO TUA)"
                  : `↪ PASSA A ${escapeHtml(nextName.toUpperCase())}`
              }</button>`
            : ""
        }
      </div>`;

    document.getElementById("rBonus")?.addEventListener("click", () => sendAction("bonus_token"));
    document.getElementById("rNext")?.addEventListener("click", () => sendAction("next"));
    return;
  }

  // 6. GAME OVER
  if (snap.phase === "GAME_OVER") {
    const winner = players[snap.winnerIndex ?? 0];
    ctrlBody.innerHTML = `
      <div class="status-panel">
        <div class="big-icon">🏆</div>
        <h2>${escapeHtml(winner?.name || "Campione")} ha vinto!</h2>
        <p>Collezione di vinili completata in ordine perfetto!</p>
        <button id="rRematch" class="p-btn p-btn-green" type="button">🔄 RIVINCITA</button>
      </div>`;
    document.getElementById("rRematch")?.addEventListener("click", () => sendAction("start"));
  }
}
