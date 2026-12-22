import { clamp } from '../core/math';
import type { PlayerInput } from '../core/types';

export interface TouchControlElements {
  stickZone: HTMLElement;
  stickBase: HTMLElement;
  stickKnob: HTMLElement;
  btnMissile: HTMLElement;
  btnRoll: HTMLElement;
  btnBoost: HTMLElement;
  btnBrake: HTMLElement;
}

export class InputManager {
  private readonly keys = new Set<string>();
  private mouseFire = false;
  private mouseMissile = false;
  private mouseAimX = 0;
  private mouseAimY = 0;
  private mouseActive = false;

  // Touch virtual joystick state
  private stickTouchId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private stickVecX = 0;
  private stickVecY = 0;
  private readonly stickMaxRadius = 56;
  private lastStickTapTime = 0;

  // Touch action buttons
  private touchMissile = false;
  private touchBoost = false;
  private touchBrake = false;
  private queuedRollDir: -1 | 0 | 1 = 0;
  private queuedRoll = false;

  private autoFire = true;
  private onPauseToggle: (() => void) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    touchEls: TouchControlElements,
    onPauseToggle?: () => void,
  ) {
    this.onPauseToggle = onPauseToggle ?? null;
    this.bindKeyboard();
    this.bindMouse(canvas);
    this.bindTouch(touchEls);
  }

  public isAutoFire(): boolean {
    return this.autoFire;
  }

  public toggleAutoFire(): boolean {
    this.autoFire = !this.autoFire;
    return this.autoFire;
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        this.onPauseToggle?.();
        return;
      }
      if ((e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyC') && !e.repeat) {
        this.queuedRoll = true;
        this.queuedRollDir = e.code === 'KeyQ' ? -1 : e.code === 'KeyE' ? 1 : 0;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseMissile = false;
      this.resetTouch();
    });
  }

  private bindMouse(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.mouseAimX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      this.mouseAimY = clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -1, 1);
      this.mouseActive = true;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.mouseMissile = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 2) this.mouseMissile = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private bindTouch(els: TouchControlElements): void {
    const { stickZone, stickBase, stickKnob, btnMissile, btnRoll, btnBoost, btnBrake } = els;

    stickZone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (this.stickTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;

        // Double-tap left flight zone for quick barrel roll on mobile
        const now = performance.now();
        if (now - this.lastStickTapTime < 260) {
          this.queuedRoll = true;
          this.queuedRollDir = 0;
        }
        this.lastStickTapTime = now;

        this.stickTouchId = t.identifier;
        this.stickOriginX = t.clientX;
        this.stickOriginY = t.clientY;
        this.stickVecX = 0;
        this.stickVecY = 0;
        this.mouseActive = false;

        const zoneRect = stickZone.getBoundingClientRect();
        stickBase.style.left = `${t.clientX - zoneRect.left}px`;
        stickBase.style.top = `${t.clientY - zoneRect.top}px`;
        stickBase.classList.remove('hidden');
        stickKnob.style.transform = 'translate(-50%, -50%)';
      },
      { passive: false },
    );

    stickZone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (this.stickTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i]!;
          if (t.identifier !== this.stickTouchId) continue;

          const dx = t.clientX - this.stickOriginX;
          const dy = t.clientY - this.stickOriginY;
          const dist = Math.hypot(dx, dy);
          const clampedDist = Math.min(dist, this.stickMaxRadius);
          const angle = Math.atan2(dy, dx);
          const nx = dist > 2 ? Math.cos(angle) * (clampedDist / this.stickMaxRadius) : 0;
          const ny = dist > 2 ? Math.sin(angle) * (clampedDist / this.stickMaxRadius) : 0;

          this.stickVecX = clamp(nx, -1, 1);
          this.stickVecY = clamp(-ny, -1, 1); // Drag up => pitch/move up

          const knobX = nx * this.stickMaxRadius;
          const knobY = ny * this.stickMaxRadius;
          stickKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
        }
      },
      { passive: false },
    );

    const endStick = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i]!.identifier === this.stickTouchId) {
          this.stickTouchId = null;
          this.stickVecX = 0;
          this.stickVecY = 0;
          stickBase.classList.add('hidden');
          break;
        }
      }
    };
    stickZone.addEventListener('touchend', endStick, { passive: false });
    stickZone.addEventListener('touchcancel', endStick, { passive: false });

    // Holdable tactile buttons (support both touch and pointer/mouse testing)
    const bindHoldButton = (
      el: HTMLElement,
      onChange: (pressed: boolean) => void,
    ): void => {
      const down = (e: Event) => {
        e.preventDefault();
        el.classList.add('pressed');
        onChange(true);
      };
      const up = (e: Event) => {
        e.preventDefault();
        el.classList.remove('pressed');
        onChange(false);
      };
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
    };

    bindHoldButton(btnMissile, (p) => {
      this.touchMissile = p;
    });
    bindHoldButton(btnBoost, (p) => {
      this.touchBoost = p;
    });
    bindHoldButton(btnBrake, (p) => {
      this.touchBrake = p;
    });

    const triggerRoll = (e: Event) => {
      e.preventDefault();
      btnRoll.classList.add('pressed');
      this.queuedRoll = true;
      this.queuedRollDir = 0;
      window.setTimeout(() => btnRoll.classList.remove('pressed'), 160);
    };
    btnRoll.addEventListener('touchstart', triggerRoll, { passive: false });
    btnRoll.addEventListener('mousedown', triggerRoll);
  }

  private resetTouch(): void {
    this.stickTouchId = null;
    this.stickVecX = 0;
    this.stickVecY = 0;
    this.touchMissile = false;
    this.touchBoost = false;
    this.touchBrake = false;
  }

  public sample(): PlayerInput {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;

    // Combine touch joystick
    if (Math.abs(this.stickVecX) > 0.05 || Math.abs(this.stickVecY) > 0.05) {
      moveX = this.stickVecX;
      moveY = this.stickVecY;
    }

    // Optional Gamepad API support
    let padFire = false;
    let padMissile = false;
    let padBoost = false;
    let padBrake = false;
    let padRoll = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[0];
    if (pad) {
      const axX = Math.abs(pad.axes[0] ?? 0) > 0.14 ? (pad.axes[0] ?? 0) : 0;
      const axY = Math.abs(pad.axes[1] ?? 0) > 0.14 ? -(pad.axes[1] ?? 0) : 0;
      if (axX !== 0 || axY !== 0) {
        moveX = clamp(axX, -1, 1);
        moveY = clamp(axY, -1, 1);
      }
      padFire = Boolean(pad.buttons[0]?.pressed || pad.buttons[7]?.pressed);
      padMissile = Boolean(pad.buttons[1]?.pressed || pad.buttons[6]?.pressed);
      padRoll = Boolean(pad.buttons[4]?.pressed || pad.buttons[5]?.pressed);
      padBoost = Boolean(pad.buttons[2]?.pressed);
      padBrake = Boolean(pad.buttons[3]?.pressed);
    }

    // Smooth steering fallback via mouse when no keyboard/touch steering is pressed
    const aimX = this.mouseActive ? this.mouseAimX : moveX * 0.55;
    const aimY = this.mouseActive ? this.mouseAimY : moveY * 0.55;

    const fire =
      this.autoFire ||
      this.mouseFire ||
      this.keys.has('Space') ||
      this.keys.has('KeyJ') ||
      padFire;

    const missileHold =
      this.mouseMissile ||
      this.touchMissile ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyK') ||
      padMissile;

    const boost =
      this.touchBoost ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      padBoost;

    const brake =
      this.touchBrake ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyX') ||
      padBrake;

    const barrelRoll = this.queuedRoll || padRoll;
    const rollDirection = this.queuedRollDir;
    this.queuedRoll = false;
    this.queuedRollDir = 0;

    return {
      moveX: clamp(moveX, -1, 1),
      moveY: clamp(moveY, -1, 1),
      aimX: clamp(aimX, -1, 1),
      aimY: clamp(aimY, -1, 1),
      fire,
      missileHold,
      barrelRoll,
      rollDirection,
      boost,
      brake,
    };
  }
}
