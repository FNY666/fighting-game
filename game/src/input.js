// The keyboard. Two players share one keyboard, so every key is mapped to a player and an action
// here, and the state of each action is tracked per player.
//
// A key press is read once per frame: `pressed` is true on the frame the key went down, and
// `held` stays true until it comes up. The dash is a double-tap of a walk key, so the module
// watches for a second tap of the same direction inside a short window after the key came up.

/** The keys each action listens for. */
const KEY_MAP = {
  p1: {
    left: ['KeyA'],
    right: ['KeyD'],
    up: ['KeyW'],
    down: ['KeyS'],
    light: ['KeyF'],
    heavy: ['KeyG'],
    special: ['KeyH'],
    super: ['ShiftLeft'],
  },
  p2: {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    light: ['Comma'],
    heavy: ['Period'],
    special: ['Slash'],
    super: ['ShiftRight'],
  },
};

const ACTION_NAMES = Object.keys(KEY_MAP.p1);

/** How long a double-tap may take, in seconds. */
const DASH_WINDOW = 0.28;

/** The player state the rest of the game reads: what is held, what was just pressed, the dash. */
class PlayerInput {
  constructor() {
    this.held = {};
    this.pressed = {};
    for (const name of ACTION_NAMES) {
      this.held[name] = false;
      this.pressed[name] = false;
    }
    this.dash = 0; // -1 for a dash to the left, 1 for the right, 0 for none
    this.lastTap = { left: -10, right: -10 };
    this.lastRelease = { left: -10, right: -10 };
  }
}

export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.players = { p1: new PlayerInput(), p2: new PlayerInput() };
    this.mutePressed = false;
    this.startPressed = false;
    /** The clock the module reads for the dash timing; the loop sets it every frame. */
    this.now = 0;
    this._listeners = [];

    const onKeyDown = (event) => {
      // The browser's own shortcuts (F5, ctrl-tab, the developer's tools) are left alone.
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (this.down.has(event.code)) return; // a key repeat is not a new press
      this.down.add(event.code);
      this._dispatch(event.code, true);
      if (SWALLOWED.has(event.code)) event.preventDefault();
    };
    const onKeyUp = (event) => {
      this.down.delete(event.code);
      this._dispatch(event.code, false);
    };
    const onBlur = () => {
      // Losing the window releases every key, so a diver does not walk off on its own.
      for (const code of [...this.down]) {
        this.down.delete(code);
        this._dispatch(code, false);
      }
    };

    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);
    this._listeners = [
      () => target.removeEventListener('keydown', onKeyDown),
      () => target.removeEventListener('keyup', onKeyUp),
      () => target.removeEventListener('blur', onBlur),
    ];
  }

  /** Route one key event to the players and to the global keys. */
  _dispatch(code, isDown) {
    if (code === 'KeyM') {
      if (isDown) this.mutePressed = true;
      return;
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (isDown) this.startPressed = true;
      return;
    }
    for (const playerId of ['p1', 'p2']) {
      const player = this.players[playerId];
      for (const action of ACTION_NAMES) {
        if (!KEY_MAP[playerId][action].includes(code)) continue;
        player.held[action] = isDown;
        if (!isDown) {
          // The key came up: the next tap of it may be the second half of a dash.
          if (action === 'left' || action === 'right') player.lastRelease[action] = this.now;
          continue;
        }
        player.pressed[action] = true;
        if (action === 'left' || action === 'right') {
          // A second tap of the same direction, soon after the key came up, is a dash.
          const sinceRelease = this.now - player.lastRelease[action];
          const sinceTap = this.now - player.lastTap[action];
          if (player.lastRelease[action] > -1 && sinceRelease < DASH_WINDOW && sinceTap < DASH_WINDOW) {
            player.dash = action === 'left' ? -1 : 1;
            player.lastTap[action] = -10;
            player.lastRelease[action] = -10;
          } else {
            player.lastTap[action] = this.now;
          }
        }
      }
    }
  }

  /** Clear the one-frame flags. Called at the end of every frame. */
  endFrame() {
    this.mutePressed = false;
    this.startPressed = false;
    for (const player of Object.values(this.players)) {
      for (const name of ACTION_NAMES) player.pressed[name] = false;
      player.dash = 0;
    }
  }

  /** Is this action held? */
  static held(player, action) {
    return player.held[action];
  }

  /** Is this action pressed on this frame? */
  static pressed(player, action) {
    return player.pressed[action];
  }

  /** Let go of every listener. */
  destroy() {
    for (const off of this._listeners) off();
    this._listeners = [];
  }
}

/** The keys the browser would otherwise scroll the page with. */
const SWALLOWED = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Space', 'Comma', 'Period', 'Slash', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ShiftLeft', 'ShiftRight',
]);
