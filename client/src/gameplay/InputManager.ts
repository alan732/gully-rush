export interface DriveInput {
  throttle: number;
  steer: number;
  drift: boolean;
  boost: boolean;
  jump: boolean;
}

export interface ActionCallbacks {
  onPunch: () => void;
  onUsePowerUp: () => void;
  onHorn: () => void;
  onPause: () => void;
  onTogglePerf?: () => void;
}

export class InputManager {
  private keys = new Set<string>();
  private touchThrottle = 0;
  private touchSteer = 0;
  private touchDrift = false;
  private touchBoost = false;
  private touchJump = false;
  private enabled = false;
  private callbacks: ActionCallbacks | null = null;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.keys.clear();
  }

  setCallbacks(cb: ActionCallbacks) {
    this.callbacks = cb;
  }

  setTouchAxis(steer: number, throttle: number) {
    this.touchSteer = Math.max(-1, Math.min(1, steer));
    this.touchThrottle = Math.max(-1, Math.min(1, throttle));
  }

  setTouchDrift(active: boolean) {
    this.touchDrift = active;
  }

  setTouchBoost(active: boolean) {
    this.touchBoost = active;
  }

  setTouchJump(active: boolean) {
    this.touchJump = active;
  }

  getDriveInput(): DriveInput {
    if (!this.enabled) {
      return { throttle: 0, steer: 0, drift: false, boost: false, jump: false };
    }
    const fwd = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const back = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;

    const kThrottle = fwd - back;
    const kSteer = left - right;

    return {
      throttle: kThrottle !== 0 ? kThrottle : this.touchThrottle,
      steer: kSteer !== 0 ? kSteer : this.touchSteer,
      drift: this.keys.has('Space') || this.touchDrift,
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost,
      jump: this.keys.has('KeyC') || this.touchJump,
    };
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code) && e.code === 'F3' && this.callbacks?.onTogglePerf) {
      e.preventDefault();
      this.callbacks.onTogglePerf();
    }
    if (!this.keys.has(e.code) && this.enabled && this.callbacks) {
      if (e.code === 'KeyF' || e.code === 'KeyJ') this.callbacks.onPunch();
      if (e.code === 'KeyE' || e.code === 'KeyK') this.callbacks.onUsePowerUp();
      if (e.code === 'KeyQ' || e.code === 'KeyH') this.callbacks.onHorn();
      if (e.code === 'Escape' || e.code === 'KeyP') this.callbacks.onPause();
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
  };

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
