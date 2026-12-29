// Pure, UI-agnostic Hitster-inspired game state machine.
// Easily portable to C# / Unity / UWP later because all game rules live here with zero DOM coupling.

export const PHASES = {
  SETUP: "SETUP",
  TURN_READY: "TURN_READY",
  PLAYING: "PLAYING",
  CHALLENGE: "CHALLENGE",
  REVEAL: "REVEAL",
  GAME_OVER: "GAME_OVER"
};

export const PLAYER_COLORS = [
  "#107c10", // Xbox emerald
  "#d97706", // Vinyl gold
  "#2563eb", // Cobalt
  "#dc2626", // Crimson
  "#0891b2", // Teal
  "#ca8a04"  // Ochre
];

export function checkPlacement(timeline, slotIndex, targetYear) {
  const leftYear = slotIndex > 0 ? timeline[slotIndex - 1].year : -Infinity;
  const rightYear = slotIndex < timeline.length ? timeline[slotIndex].year : Infinity;
  return leftYear <= targetYear && targetYear <= rightYear;
}

export function insertIntoTimeline(timeline, song) {
  const next = [...timeline, song];
  next.sort((a, b) => a.year - b.year);
  return next;
}

export function describeSlot(timeline, slotIndex) {
  if (timeline.length === 0) return "Prima carta della timeline";
  if (slotIndex === 0) return `Prima del ${timeline[0].year}`;
  if (slotIndex >= timeline.length) return `Dopo il ${timeline[timeline.length - 1].year}`;
  const left = timeline[slotIndex - 1].year;
  const right = timeline[slotIndex].year;
  if (left === right) return `Stesso anno (${left})`;
  return `Tra ${left} e ${right}`;
}

export class HitDeckGame {
  constructor() {
    this.phase = PHASES.SETUP;
    this.players = [
      { id: 0, name: "Giocatore 1", color: PLAYER_COLORS[0], timeline: [], tokens: 2 },
      { id: 1, name: "Giocatore 2", color: PLAYER_COLORS[1], timeline: [], tokens: 2 }
    ];
    this.config = {
      targetCards: 10,
      startingTokens: 2,
      maxTokens: 5,
      enableChallenges: true,
      enableBonusGuess: true,
      packId: "infinite-italia",
      sourceMode: "demo" // "demo" | "spotify-infinite" | "spotify-playlist" | "spotify-liked"
    };
    this.currentPlayerIndex = 0;
    this.currentSong = null;
    this.selectedSlot = 0;
    this.challenge = null; // { challengerIndex, slotIndex }
    this.lastOutcome = null;
    this.winnerIndex = null;
    this.playedCount = 0;
    this.bonusAwardedThisTurn = false;
    this.streakCount = 0;
  }

  get currentPlayer() {
    return this.players[this.currentPlayerIndex];
  }

  configure({ playerNames, playerMetas, targetCards, enableChallenges, enableBonusGuess, packId, sourceMode }) {
    const names = (playerNames || ["Giocatore 1", "Giocatore 2"])
      .map((n, idx) => (n && n.trim()) || `Giocatore ${idx + 1}`)
      .slice(0, 6);

    this.config.targetCards = Math.max(3, Math.min(15, Number(targetCards) || 10));
    this.config.enableChallenges = Boolean(enableChallenges);
    this.config.enableBonusGuess = Boolean(enableBonusGuess);
    if (packId) this.config.packId = packId;
    if (sourceMode) this.config.sourceMode = sourceMode;

    this.players = names.map((name, idx) => ({
      id: idx,
      name,
      phoneId: playerMetas?.[idx]?.phoneId || null,
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      timeline: [],
      tokens: this.config.startingTokens
    }));

    this.currentPlayerIndex = 0;
    this.currentSong = null;
    this.selectedSlot = 0;
    this.challenge = null;
    this.lastOutcome = null;
    this.winnerIndex = null;
    this.playedCount = 0;
    this.bonusAwardedThisTurn = false;
    this.streakCount = 0;
  }

  // Deal 1 starting anchor card face-up to every player
  dealInitialTimelines(startingSongs) {
    this.players.forEach((p, idx) => {
      const card = startingSongs[idx];
      p.timeline = card ? [card] : [];
      p.tokens = this.config.startingTokens;
    });
    this.streakCount = 0;
    this.phase = PHASES.TURN_READY;
  }

  beginTurnWithSong(song) {
    this.currentSong = song;
    this.selectedSlot = Math.floor(this.currentPlayer.timeline.length / 2);
    this.challenge = null;
    this.lastOutcome = null;
    this.bonusAwardedThisTurn = false;
    this.phase = PHASES.PLAYING;
  }

  moveSlot(delta) {
    if (this.phase === PHASES.PLAYING) {
      const maxSlot = this.currentPlayer.timeline.length;
      this.selectedSlot = Math.max(0, Math.min(maxSlot, this.selectedSlot + delta));
      return this.selectedSlot;
    }
    if (this.phase === PHASES.CHALLENGE && this.challenge) {
      const maxSlot = this.currentPlayer.timeline.length;
      let next = Math.max(0, Math.min(maxSlot, this.challenge.slotIndex + delta));
      // Skip the active player's locked slot if possible
      if (next === this.selectedSlot) {
        const alt = next + (delta >= 0 ? 1 : -1);
        if (alt >= 0 && alt <= maxSlot) next = alt;
      }
      this.challenge.slotIndex = next;
      return next;
    }
    return 0;
  }

  canAnyOpponentChallenge() {
    if (!this.config.enableChallenges || this.players.length < 2) return false;
    return this.players.some(
      (p, idx) => idx !== this.currentPlayerIndex && p.tokens >= 1
    );
  }

  lockPlacement() {
    if (this.phase !== PHASES.PLAYING) return null;
    if (this.canAnyOpponentChallenge()) {
      this.phase = PHASES.CHALLENGE;
      this.challenge = null;
      return PHASES.CHALLENGE;
    }
    return this.resolveReveal();
  }

  selectChallenger(challengerIndex) {
    if (this.phase !== PHASES.CHALLENGE) return false;
    if (challengerIndex === this.currentPlayerIndex) return false;
    const challenger = this.players[challengerIndex];
    if (!challenger || challenger.tokens < 1) return false;

    const maxSlot = this.currentPlayer.timeline.length;
    const defaultSlot = this.selectedSlot === 0 ? Math.min(1, maxSlot) : 0;
    this.challenge = {
      challengerIndex,
      slotIndex: defaultSlot
    };
    return true;
  }

  cancelChallenge() {
    this.challenge = null;
  }

  resolveReveal() {
    if (!this.currentSong) return null;
    const active = this.currentPlayer;
    const song = this.currentSong;
    const activeCorrect = checkPlacement(active.timeline, this.selectedSlot, song.year);

    let stolenBy = null;
    let challengerSpent = null;

    if (this.challenge && this.challenge.slotIndex !== this.selectedSlot) {
      const challenger = this.players[this.challenge.challengerIndex];
      if (challenger && challenger.tokens >= 1) {
        challenger.tokens -= 1;
        challengerSpent = challenger.id;

        if (!activeCorrect) {
          const challengerCorrect = checkPlacement(
            active.timeline,
            this.challenge.slotIndex,
            song.year
          );
          if (challengerCorrect) {
            challenger.timeline = insertIntoTimeline(challenger.timeline, song);
            stolenBy = challenger.id;
          }
        }
      }
    }

    if (activeCorrect) {
      active.timeline = insertIntoTimeline(active.timeline, song);
    }

    this.playedCount += 1;
    this.lastOutcome = {
      activePlayerId: active.id,
      activeCorrect,
      selectedSlot: this.selectedSlot,
      slotLabel: describeSlot(
        activeCorrect ? active.timeline.filter((c) => c.id !== song.id) : active.timeline,
        this.selectedSlot
      ),
      stolenBy,
      challengerSpent,
      song
    };

    // Check victory condition
    const winner = this.players.find((p) => p.timeline.length >= this.config.targetCards);
    if (winner) {
      this.winnerIndex = winner.id;
    }

    this.phase = PHASES.REVEAL;
    return this.lastOutcome;
  }

  awardBonusToken() {
    if (this.phase !== PHASES.REVEAL || this.bonusAwardedThisTurn) return false;
    const active = this.currentPlayer;
    if (active.tokens >= this.config.maxTokens) return false;
    active.tokens += 1;
    this.bonusAwardedThisTurn = true;
    return true;
  }

  // Spend 1 token to swap the current mystery song for a fresh one
  spendTokenToSkip(newSong) {
    if (this.phase !== PHASES.PLAYING) return false;
    const active = this.currentPlayer;
    if (active.tokens < 1 || !newSong) return false;
    active.tokens -= 1;
    this.currentSong = newSong;
    return true;
  }

  // Spend 3 tokens to automatically earn a free card placed correctly on timeline (official Hitster rule)
  spendTokensToBuyCard(freeSong) {
    if (this.phase !== PHASES.PLAYING) return false;
    const active = this.currentPlayer;
    if (active.tokens < 3 || !freeSong) return false;
    active.tokens -= 3;
    active.timeline = insertIntoTimeline(active.timeline, freeSong);
    this.playedCount += 1;
    if (active.timeline.length >= this.config.targetCards) {
      this.winnerIndex = active.id;
      this.phase = PHASES.GAME_OVER;
    }
    return true;
  }

  advanceToNextTurn() {
    if (this.winnerIndex !== null) {
      this.phase = PHASES.GAME_OVER;
      return PHASES.GAME_OVER;
    }
    // Authentic rule: the active player keeps their hand on a correct guess; turn passes ONLY on a mistake!
    const keepHand = Boolean(this.lastOutcome?.activeCorrect);
    if (keepHand) {
      this.streakCount += 1;
    } else {
      this.streakCount = 0;
      this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
    }
    this.currentSong = null;
    this.challenge = null;
    this.lastOutcome = null;
    this.bonusAwardedThisTurn = false;
    this.phase = PHASES.TURN_READY;
    return PHASES.TURN_READY;
  }
}
