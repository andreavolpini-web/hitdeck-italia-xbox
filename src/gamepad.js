// Xbox Controller Engine using standard HTML5 Gamepad API (compatible with PC, Xbox Edge & UWP WebView2)
// Includes stick/D-pad repeat debounce, edge-triggered buttons, dual-rumble vibration, and keyboard fallback.

export const XBOX_BUTTONS = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  L3: 10,
  R3: 11,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15
};

export class XboxControllerManager {
  constructor(onAction, onStatusChange) {
    this.onAction = onAction;
    this.onStatusChange = onStatusChange;
    this.prevButtons = new Map();
    this.axisRepeatTimers = new Map();
    this.connectedCount = 0;
    this.rafId = null;
    this.enabled = true;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleGamepadEvent = this.handleGamepadEvent.bind(this);
    this.poll = this.poll.bind(this);
  }

  start() {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("gamepadconnected", this.handleGamepadEvent);
    window.addEventListener("gamepaddisconnected", this.handleGamepadEvent);
    this.rafId = requestAnimationFrame(this.poll);
    this.syncConnectionStatus();
  }

  stop() {
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("gamepadconnected", this.handleGamepadEvent);
    window.removeEventListener("gamepaddisconnected", this.handleGamepadEvent);
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  handleGamepadEvent() {
    this.syncConnectionStatus();
  }

  syncConnectionStatus() {
    const pads = this.getActiveGamepads();
    if (pads.length !== this.connectedCount) {
      this.connectedCount = pads.length;
      if (this.onStatusChange) {
        this.onStatusChange({
          connectedCount: pads.length,
          primaryName: pads[0]?.id || ""
        });
      }
    }
  }

  getActiveGamepads() {
    if (!navigator.getGamepads) return [];
    return Array.from(navigator.getGamepads()).filter(Boolean);
  }

  rumble(strong = 0.5, weak = 0.3, duration = 180) {
    const pads = this.getActiveGamepads();
    for (const pad of pads) {
      const actuator = pad.vibrationActuator;
      if (actuator && typeof actuator.playEffect === "function") {
        actuator
          .playEffect("dual-rumble", {
            startDelay: 0,
            duration,
            weakMagnitude: weak,
            strongMagnitude: strong
          })
          .catch(() => {});
      }
    }
  }

  poll(timestamp) {
    if (this.enabled) {
      const pads = this.getActiveGamepads();
      if (pads.length !== this.connectedCount) {
        this.syncConnectionStatus();
      }

      for (const pad of pads) {
        const prev = this.prevButtons.get(pad.index) || [];
        const curr = pad.buttons.map((b) => Boolean(b && b.pressed));

        const justPressed = (idx) => curr[idx] && !prev[idx];

        if (justPressed(XBOX_BUTTONS.A)) this.emit("CONFIRM", pad.index);
        if (justPressed(XBOX_BUTTONS.B)) this.emit("BACK", pad.index);
        if (justPressed(XBOX_BUTTONS.X)) this.emit("PLAY_PAUSE", pad.index);
        if (justPressed(XBOX_BUTTONS.Y)) this.emit("TOKEN_ACTION", pad.index);
        if (justPressed(XBOX_BUTTONS.LB)) this.emit("PREV_TAB", pad.index);
        if (justPressed(XBOX_BUTTONS.RB)) this.emit("NEXT_TAB", pad.index);
        if (justPressed(XBOX_BUTTONS.MENU)) this.emit("MENU", pad.index);

        // D-pad + Left Stick directional input with repeat smoothing
        const lx = pad.axes?.[0] || 0;
        const ly = pad.axes?.[1] || 0;
        const deadzone = 0.55;

        const dir =
          curr[XBOX_BUTTONS.DPAD_LEFT] || lx < -deadzone
            ? "LEFT"
            : curr[XBOX_BUTTONS.DPAD_RIGHT] || lx > deadzone
              ? "RIGHT"
              : curr[XBOX_BUTTONS.DPAD_UP] || ly < -deadzone
                ? "UP"
                : curr[XBOX_BUTTONS.DPAD_DOWN] || ly > deadzone
                  ? "DOWN"
                  : null;

        const state = this.axisRepeatTimers.get(pad.index) || { dir: null, nextAt: 0 };
        if (!dir) {
          this.axisRepeatTimers.set(pad.index, { dir: null, nextAt: 0 });
        } else if (dir !== state.dir) {
          this.emit(dir, pad.index);
          this.axisRepeatTimers.set(pad.index, { dir, nextAt: timestamp + 280 });
        } else if (timestamp >= state.nextAt) {
          this.emit(dir, pad.index);
          this.axisRepeatTimers.set(pad.index, { dir, nextAt: timestamp + 130 });
        }

        this.prevButtons.set(pad.index, curr);
      }
    }

    this.rafId = requestAnimationFrame(this.poll);
  }

  handleKeyDown(e) {
    if (!this.enabled) return;
    // Do not hijack typing inside inputs or textareas
    const tag = (e.target?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const map = {
      ArrowLeft: "LEFT",
      a: "LEFT",
      A: "LEFT",
      ArrowRight: "RIGHT",
      d: "RIGHT",
      D: "RIGHT",
      ArrowUp: "UP",
      w: "UP",
      W: "UP",
      ArrowDown: "DOWN",
      s: "DOWN",
      S: "DOWN",
      Enter: "CONFIRM",
      " ": "PLAY_PAUSE",
      MediaPlayPause: "PLAY_PAUSE",
      x: "PLAY_PAUSE",
      X: "PLAY_PAUSE",
      y: "TOKEN_ACTION",
      Y: "TOKEN_ACTION",
      Escape: "BACK",
      Backspace: "BACK",
      GoBack: "BACK",
      q: "PREV_TAB",
      e: "NEXT_TAB"
    };

    const action = map[e.key];
    if (action) {
      e.preventDefault();
      this.emit(action, -1);
    }
  }

  emit(action, padIndex) {
    if (this.onAction) {
      this.onAction(action, padIndex);
    }
  }
}
