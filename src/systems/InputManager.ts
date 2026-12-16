import type { EclipseAction } from './EclipseGauge';
import Phaser from 'phaser';

export type NumpadDir = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

interface DirBufferEntry {
  dir: NumpadDir;
  startTime: number;
  endTime: number;
}

export interface InputSnapshot {
  nowMs: number;
  moveX: number;
  moveY: number;
  currentDir: NumpadDir;
  upJustPressed: boolean;
  attackPressed: boolean;
  throwPressed: boolean;
  attackHeld: boolean;
  attackHoldMs: number;
  jumpPressed: boolean;
  guardHeld: boolean;
  guardPressed: boolean;
  specialPressed: boolean;
  eclipseAction: EclipseAction | null;
  specialCommandDir: -1 | 0 | 1;
  stunStrikeDir: -1 | 0 | 1;
  risingLauncherPressed: boolean;
  megaCrashPressed: boolean;
  ringTogglePressed: boolean;
  ringPrevPressed: boolean;
  ringNextPressed: boolean;
  dashTriggerDir: -1 | 0 | 1;
  slideTriggerDir: -1 | 0 | 1;
  slideShortcutPressed: boolean;
  crtTogglePressed: boolean;
  muteTogglePressed: boolean;
  helpTogglePressed: boolean;
  confirmPressed: boolean;
  cancelPressed: boolean;
  quickSlotPressed: 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

type CombatPresses = Pick<InputSnapshot,
  'attackPressed' | 'throwPressed' | 'jumpPressed' | 'guardPressed' | 'eclipseAction' | 'specialPressed' | 'specialCommandDir' |
  'stunStrikeDir' | 'risingLauncherPressed' | 'megaCrashPressed' | 'dashTriggerDir' |
  'slideTriggerDir' | 'slideShortcutPressed'>;

// Combine one-shot actions across hitstop or a network tick. Never replay held movement or UI actions.
export function mergeCombatPresses(target: CombatPresses, next: CombatPresses): void {
  target.attackPressed ||= next.attackPressed;
  target.throwPressed ||= next.throwPressed;
  target.jumpPressed ||= next.jumpPressed;
  target.guardPressed ||= next.guardPressed;
  target.specialPressed ||= next.specialPressed;
  // Capture the guard modifier at press time, even if released during hitstop.
  target.eclipseAction = next.eclipseAction ?? target.eclipseAction;
  target.specialCommandDir = next.specialCommandDir || target.specialCommandDir;
  target.stunStrikeDir = next.stunStrikeDir || target.stunStrikeDir;
  target.risingLauncherPressed ||= next.risingLauncherPressed;
  target.megaCrashPressed ||= next.megaCrashPressed;
  target.dashTriggerDir = next.dashTriggerDir || target.dashTriggerDir;
  target.slideTriggerDir = next.slideTriggerDir || target.slideTriggerDir;
  target.slideShortcutPressed ||= next.slideShortcutPressed;
}

export function createEmptyInputSnapshot(nowMs = 0): InputSnapshot {
  return {
    nowMs,
    moveX: 0,
    moveY: 0,
    currentDir: 5,
    upJustPressed: false,
    attackPressed: false,
    throwPressed: false,
    attackHeld: false,
    attackHoldMs: 0,
    jumpPressed: false,
    guardHeld: false,
    guardPressed: false,
    specialPressed: false,
    eclipseAction: null,
    specialCommandDir: 0,
    stunStrikeDir: 0,
    risingLauncherPressed: false,
    megaCrashPressed: false,
    ringTogglePressed: false,
    ringPrevPressed: false,
    ringNextPressed: false,
    dashTriggerDir: 0,
    slideTriggerDir: 0,
    slideShortcutPressed: false,
    crtTogglePressed: false,
    muteTogglePressed: false,
    helpTogglePressed: false,
    confirmPressed: false,
    cancelPressed: false,
    quickSlotPressed: 0,
  };
}

export class InputManager {
  private static readonly COMMAND_BUFFER_MS = 420;
  private static readonly FINAL_DIR_GRACE_MS = 170;
  private static readonly MEGA_CRASH_WINDOW_MS = 70;
  private static readonly STUN_HOLD_THRESHOLD_MS = 160;
  private static readonly DOUBLE_TAP_ATTACK_WINDOW_MS = 340;

  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private lastTapDir: -1 | 0 | 1 = 0;
  private lastTapTime = 0;
  private recentDoubleTapDir: -1 | 0 | 1 = 0;
  private recentDoubleTapTime = -9999;
  private prevPadButtons: boolean[] = [];
  private prevLeftHeld = false;
  private prevRightHeld = false;
  private prevUpHeld = false;
  private prevAttackHeld = false;
  private attackHoldStartTime = -9999;
  private holdStrikeConsumed = false;
  private dirBuffer: DirBufferEntry[] = [];
  private lastAttackJustTime = -9999;
  private lastJumpJustTime = -9999;
  private presses = new Set<string>();
  private pendingThrow = false;
  private pendingEclipse: EclipseAction | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard;
    if (kb) {
      const mapping: Record<string, number> = {
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
        UP: Phaser.Input.Keyboard.KeyCodes.UP,
        DOWN: Phaser.Input.Keyboard.KeyCodes.DOWN,
        LEFT: Phaser.Input.Keyboard.KeyCodes.LEFT,
        RIGHT: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        J: Phaser.Input.Keyboard.KeyCodes.J,
        Z: Phaser.Input.Keyboard.KeyCodes.Z,
        K: Phaser.Input.Keyboard.KeyCodes.K,
        X: Phaser.Input.Keyboard.KeyCodes.X,
        SPACE: Phaser.Input.Keyboard.KeyCodes.SPACE,
        L: Phaser.Input.Keyboard.KeyCodes.L,
        C: Phaser.Input.Keyboard.KeyCodes.C,
        R: Phaser.Input.Keyboard.KeyCodes.R,
        U: Phaser.Input.Keyboard.KeyCodes.U,
        V: Phaser.Input.Keyboard.KeyCodes.V,
        I: Phaser.Input.Keyboard.KeyCodes.I,
        F: Phaser.Input.Keyboard.KeyCodes.F,
        TAB: Phaser.Input.Keyboard.KeyCodes.TAB,
        Q: Phaser.Input.Keyboard.KeyCodes.Q,
        E: Phaser.Input.Keyboard.KeyCodes.E,
        ENTER: Phaser.Input.Keyboard.KeyCodes.ENTER,
        ESC: Phaser.Input.Keyboard.KeyCodes.ESC,
        BACKSPACE: Phaser.Input.Keyboard.KeyCodes.BACKSPACE,
        F2: Phaser.Input.Keyboard.KeyCodes.F2,
        M: Phaser.Input.Keyboard.KeyCodes.M,
        H: Phaser.Input.Keyboard.KeyCodes.H,
        SHIFT: Phaser.Input.Keyboard.KeyCodes.SHIFT,
        ONE: Phaser.Input.Keyboard.KeyCodes.ONE,
        TWO: Phaser.Input.Keyboard.KeyCodes.TWO,
        THREE: Phaser.Input.Keyboard.KeyCodes.THREE,
        FOUR: Phaser.Input.Keyboard.KeyCodes.FOUR,
        FIVE: Phaser.Input.Keyboard.KeyCodes.FIVE,
        SIX: Phaser.Input.Keyboard.KeyCodes.SIX,
        NUM1: Phaser.Input.Keyboard.KeyCodes.NUMPAD_ONE,
        NUM2: Phaser.Input.Keyboard.KeyCodes.NUMPAD_TWO,
        NUM3: Phaser.Input.Keyboard.KeyCodes.NUMPAD_THREE,
        NUM4: Phaser.Input.Keyboard.KeyCodes.NUMPAD_FOUR,
        NUM5: Phaser.Input.Keyboard.KeyCodes.NUMPAD_FIVE,
        NUM6: Phaser.Input.Keyboard.KeyCodes.NUMPAD_SIX,
      };
      for (const [name, code] of Object.entries(mapping)) {
        this.keys[name] = kb.addKey(code, true, false);
      }
      // Phaser clears JustDown on key-up, which can precede the next frame.
      // Latch the chord on its first down event, before either key is released.
      for (const name of ['J', 'Z', 'L', 'C', 'K', 'X', 'SPACE', 'U', 'V', 'I', 'F', 'SHIFT']) {
        this.keys[name].on('down', () => {
          this.presses.add(name);
          if ((name === 'J' || name === 'Z') && (this.isDown('L') || this.isDown('C'))) {
            this.pendingThrow = true;
          }
        });
      }
      this.keys.R.on('down', (key: Phaser.Input.Keyboard.Key) => {
        if (key.ctrlKey || key.metaKey || key.altKey) return;
        const guarding = this.isDown('L') || this.isDown('C') || this.prevPadButtons[1];
        this.queueEclipse(guarding ? 'release' : 'step');
      });

      // Prevent browser Tab/Backspace/Esc navigation interference
      kb.addCapture([
        Phaser.Input.Keyboard.KeyCodes.TAB,
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.ESC,
        Phaser.Input.Keyboard.KeyCodes.BACKSPACE,
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.DOWN,
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
      ]);
    }
  }

  private isDown(name: string): boolean {
    return this.keys[name]?.isDown ?? false;
  }

  private justDown(name: string): boolean {
    const k = this.keys[name];
    const quick = this.presses.delete(name);
    return !!k && (Phaser.Input.Keyboard.JustDown(k) || quick);
  }

  private pollGamepad(): {
    axisX: number;
    axisY: number;
    btnDown: boolean[];
    btnJustDown: boolean[];
  } {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads.find((p) => p && p.connected) ?? null;
    if (!pad) {
      this.prevPadButtons = [];
      return { axisX: 0, axisY: 0, btnDown: [], btnJustDown: [] };
    }
    const dead = 0.25;
    let axisX = Math.abs(pad.axes[0] ?? 0) > dead ? pad.axes[0] : 0;
    let axisY = Math.abs(pad.axes[1] ?? 0) > dead ? pad.axes[1] : 0;
    const btnDown = pad.buttons.map((b) => b.pressed);
    const btnJustDown = btnDown.map((v, i) => v && !(this.prevPadButtons[i] ?? false));
    this.prevPadButtons = btnDown;

    // Standard gamepad D-pad indices: 12=Up, 13=Down, 14=Left, 15=Right
    if (btnDown[14]) axisX = -1;
    if (btnDown[15]) axisX = 1;
    if (btnDown[12]) axisY = -1;
    if (btnDown[13]) axisY = 1;

    return { axisX, axisY, btnDown, btnJustDown };
  }

  private toNumpadDir(moveX: number, moveY: number): NumpadDir {
    if (moveY > 0) {
      return moveX < 0 ? 1 : moveX > 0 ? 3 : 2;
    }
    if (moveY < 0) {
      return moveX < 0 ? 7 : moveX > 0 ? 9 : 8;
    }
    return moveX < 0 ? 4 : moveX > 0 ? 6 : 5;
  }

  private recordDirection(dir: NumpadDir, nowMs: number): void {
    const last = this.dirBuffer[this.dirBuffer.length - 1];
    if (last && last.dir === dir) {
      last.endTime = nowMs;
    } else {
      this.dirBuffer.push({ dir, startTime: nowMs, endTime: nowMs });
    }
    const cutoff = nowMs - InputManager.COMMAND_BUFFER_MS;
    while (this.dirBuffer.length > 0 && this.dirBuffer[0].endTime < cutoff) {
      this.dirBuffer.shift();
    }
    if (this.dirBuffer.length > 32) {
      this.dirBuffer.splice(0, this.dirBuffer.length - 32);
    }
  }

  /**
   * Matches either a full quarter-circle motion (2 -> 3 -> 6 / 2 -> 1 -> 4)
   * OR a keyboard-friendly 2-step motion without diagonal (2 -> 6 / 2 -> 4)
   * within COMMAND_BUFFER_MS (420ms). Tolerates brief neutral (5), held down,
   * optional diagonal touches, and slight analog overshoot (9 or 7), while
   * rejecting opposite/upward interruptions.
   */
  private matchCommandMotion(
    down: NumpadDir,
    diag: NumpadDir,
    fwd: NumpadDir,
    upFwd: NumpadDir,
    nowMs: number
  ): number {
    const buf = this.dirBuffer;
    const allowed = new Set<NumpadDir>([down, diag, fwd, upFwd, 5]);

    for (let k = buf.length - 1; k >= 1; k--) {
      const endEntry = buf[k];
      if (!allowed.has(endEntry.dir)) break;
      if (endEntry.dir !== fwd && endEntry.dir !== upFwd) continue;
      if (nowMs - endEntry.endTime > InputManager.FINAL_DIR_GRACE_MS) break;

      for (let i = k - 1; i >= 0; i--) {
        const d = buf[i].dir;
        if (d === down) {
          if (nowMs - buf[i].endTime <= InputManager.COMMAND_BUFFER_MS) {
            return endEntry.endTime;
          }
          break;
        }
        if (!allowed.has(d)) break;
      }
    }
    return -1;
  }

  private detectQuarterCircleCommand(nowMs: number): -1 | 0 | 1 {
    const rightTime = this.matchCommandMotion(2, 3, 6, 9, nowMs);
    const leftTime = this.matchCommandMotion(2, 1, 4, 7, nowMs);
    if (rightTime < 0 && leftTime < 0) return 0;
    // Consume buffer so the same motion doesn't double-trigger
    this.dirBuffer = [];
    return rightTime >= leftTime ? 1 : -1;
  }

  /**
   * Matches Rising Launcher motion: Down (2 / 1 / 3) -> Up (8) within COMMAND_BUFFER_MS (420ms).
   * Strictly requires pure Up (8) as the terminal direction so it never conflicts with
   * quarter-circle forward (2 -> 3 -> 6) or sliding.
   */
  private detectRisingLauncherCommand(nowMs: number): boolean {
    const buf = this.dirBuffer;
    for (let k = buf.length - 1; k >= 1; k--) {
      const endEntry = buf[k];
      if (endEntry.dir === 5) continue;
      if (endEntry.dir !== 8) return false;
      if (nowMs - endEntry.endTime > InputManager.FINAL_DIR_GRACE_MS + 20) return false;

      for (let i = k - 1; i >= 0; i--) {
        const d = buf[i].dir;
        if (d === 2 || d === 1 || d === 3) {
          if (nowMs - buf[i].endTime <= InputManager.COMMAND_BUFFER_MS) {
            this.dirBuffer = [];
            return true;
          }
          return false;
        }
      }
      return false;
    }
    return false;
  }

  /** HUD and keyboard presses follow the same hitstop, menu and co-op rules. */
  public queueEclipse(action: EclipseAction): void {
    this.pendingEclipse ??= action;
  }

  public sample(nowMs: number): InputSnapshot {
    const pad = this.pollGamepad();

    let moveX = 0;
    let moveY = 0;
    if (this.isDown('LEFT') || this.isDown('A')) moveX -= 1;
    if (this.isDown('RIGHT') || this.isDown('D')) moveX += 1;
    if (this.isDown('UP') || this.isDown('W')) moveY -= 1;
    if (this.isDown('DOWN') || this.isDown('S')) moveY += 1;

    if (moveX === 0 && Math.abs(pad.axisX) > 0.25) moveX = Math.sign(pad.axisX);
    if (moveY === 0 && Math.abs(pad.axisY) > 0.25) moveY = Math.sign(pad.axisY);

    const currentDir = this.toNumpadDir(moveX, moveY);
    this.recordDirection(currentDir, nowMs);

    // Double-tap left/right or Shift for dash
    let dashTriggerDir: -1 | 0 | 1 = 0;
    const leftHeld = moveX < 0;
    const rightHeld = moveX > 0;
    const upHeld = moveY < 0;
    const wasHorizontal = this.prevLeftHeld || this.prevRightHeld;
    const leftJust = leftHeld && !this.prevLeftHeld;
    const rightJust = rightHeld && !this.prevRightHeld;
    const upJustPressed = upHeld && !this.prevUpHeld;
    this.prevLeftHeld = leftHeld;
    this.prevRightHeld = rightHeld;
    this.prevUpHeld = upHeld;

    if (leftJust) {
      if (this.lastTapDir === -1 && nowMs - this.lastTapTime < 260) {
        dashTriggerDir = -1;
        this.recentDoubleTapDir = -1;
        this.recentDoubleTapTime = nowMs;
        this.lastTapDir = 0;
      } else {
        this.lastTapDir = -1;
        this.lastTapTime = nowMs;
      }
    } else if (rightJust) {
      if (this.lastTapDir === 1 && nowMs - this.lastTapTime < 260) {
        dashTriggerDir = 1;
        this.recentDoubleTapDir = 1;
        this.recentDoubleTapTime = nowMs;
        this.lastTapDir = 0;
      } else {
        this.lastTapDir = 1;
        this.lastTapTime = nowMs;
      }
    }

    // Accept either order of the chord. Reversing while Shift is still down
    // ends the run without immediately starting another in the opposite direction.
    const shiftStartsDash = this.justDown('SHIFT') || (this.isDown('SHIFT') && !wasHorizontal);
    if (shiftStartsDash && moveX !== 0) {
      dashTriggerDir = moveX > 0 ? 1 : -1;
      this.lastTapDir = 0;
    }

    // Gamepad standard mapping:
    // 0 (A/Cross)=Jump, 2 (X/Square)=Attack, 1 (B/Circle)=Guard, 3 (Y/Triangle)=Special,
    // 4 (LB)=RingPrev, 5 (RB)=RingToggle, 6 (LT) / 7 (RT)=Slide shortcut
    const spaceJustDown = this.justDown('SPACE');
    const rawAttackPressed = this.justDown('J') || this.justDown('Z') || !!pad.btnJustDown[2];
    const attackHeld = this.isDown('J') || this.isDown('Z') || !!pad.btnDown[2];
    const rawJumpPressed = this.justDown('K') || this.justDown('X') || spaceJustDown || !!pad.btnJustDown[0];

    if (attackHeld && !this.prevAttackHeld) {
      this.attackHoldStartTime = nowMs;
      this.holdStrikeConsumed = false;
    } else if (!attackHeld) {
      this.attackHoldStartTime = -9999;
      this.holdStrikeConsumed = false;
    }
    this.prevAttackHeld = attackHeld;
    const attackHoldMs = attackHeld && this.attackHoldStartTime >= 0 ? Math.max(0, nowMs - this.attackHoldStartTime) : 0;

    // Top-priority simultaneous Attack + Jump detection (same frame or within 70ms grace window)
    let megaCrashPressed = false;
    if (rawAttackPressed && rawJumpPressed) {
      megaCrashPressed = true;
      this.lastAttackJustTime = -9999;
      this.lastJumpJustTime = -9999;
    } else if (rawAttackPressed) {
      if (nowMs - this.lastJumpJustTime <= InputManager.MEGA_CRASH_WINDOW_MS) {
        megaCrashPressed = true;
        this.lastAttackJustTime = -9999;
        this.lastJumpJustTime = -9999;
      } else {
        this.lastAttackJustTime = nowMs;
      }
    } else if (rawJumpPressed) {
      if (nowMs - this.lastAttackJustTime <= InputManager.MEGA_CRASH_WINDOW_MS) {
        megaCrashPressed = true;
        this.lastAttackJustTime = -9999;
        this.lastJumpJustTime = -9999;
      } else {
        this.lastJumpJustTime = nowMs;
      }
    }

    if (megaCrashPressed) {
      this.dirBuffer = [];
      this.holdStrikeConsumed = true;
    }

    const attackPressed = megaCrashPressed ? false : rawAttackPressed;
    const jumpPressed = megaCrashPressed ? false : rawJumpPressed;
    const slideShortcutPressed =
      this.justDown('I') || this.justDown('F') || !!pad.btnJustDown[6] || !!pad.btnJustDown[7];
    const slideTriggerDir = !megaCrashPressed && jumpPressed ? this.detectQuarterCircleCommand(nowMs) : 0;
    const risingLauncherPressed = !megaCrashPressed && attackPressed ? this.detectRisingLauncherCommand(nowMs) : false;
    const specialCommandDir =
      !megaCrashPressed && !risingLauncherPressed && attackPressed ? this.detectQuarterCircleCommand(nowMs) : 0;

    // Stun Heavy Strike trigger:
    // 1) Hold Forward + Attack >= 160ms (fires once per hold)
    // 2) Forward Double-Tap (→→ or ←←) + Attack within 340ms
    let stunStrikeDir: -1 | 0 | 1 = 0;
    if (!megaCrashPressed && !risingLauncherPressed && specialCommandDir === 0) {
      if (
        attackPressed &&
        this.recentDoubleTapDir !== 0 &&
        nowMs - this.recentDoubleTapTime <= InputManager.DOUBLE_TAP_ATTACK_WINDOW_MS
      ) {
        stunStrikeDir = this.recentDoubleTapDir;
        this.recentDoubleTapDir = 0;
        this.holdStrikeConsumed = true;
      } else if (
        attackHeld &&
        !this.holdStrikeConsumed &&
        moveX !== 0 &&
        attackHoldMs >= InputManager.STUN_HOLD_THRESHOLD_MS
      ) {
        stunStrikeDir = moveX > 0 ? 1 : -1;
        this.holdStrikeConsumed = true;
      }
    }

    const guardHeld = this.isDown('L') || this.isDown('C') || !!pad.btnDown[1];
    const eclipseAction = this.pendingEclipse ?? (pad.btnJustDown[11] ? (guardHeld ? 'release' : 'step') : null);
    this.pendingEclipse = null;
    const guardPressed = this.justDown('L') || this.justDown('C') || !!pad.btnJustDown[1];
    const throwPressed = attackPressed && (guardHeld || guardPressed || this.pendingThrow);
    this.pendingThrow = false;
    const specialPressed = this.justDown('U') || this.justDown('V') || !!pad.btnJustDown[3];
    const ringTogglePressed = this.justDown('TAB') || !!pad.btnJustDown[5];
    const ringPrevPressed = this.justDown('Q') || !!pad.btnJustDown[4];
    const ringNextPressed = this.justDown('E');
    const crtTogglePressed = this.justDown('F2');
    const muteTogglePressed = this.justDown('M');
    const helpTogglePressed = this.justDown('H');
    const confirmPressed =
      rawAttackPressed || this.justDown('ENTER') || spaceJustDown || !!pad.btnJustDown[0] || !!pad.btnJustDown[9];
    const cancelPressed = this.justDown('ESC') || this.justDown('BACKSPACE') || guardPressed;

    let quickSlotPressed: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0;
    if (this.justDown('ONE') || this.justDown('NUM1')) quickSlotPressed = 1;
    else if (this.justDown('TWO') || this.justDown('NUM2')) quickSlotPressed = 2;
    else if (this.justDown('THREE') || this.justDown('NUM3')) quickSlotPressed = 3;
    else if (this.justDown('FOUR') || this.justDown('NUM4')) quickSlotPressed = 4;
    else if (this.justDown('FIVE') || this.justDown('NUM5')) quickSlotPressed = 5;
    else if (this.justDown('SIX') || this.justDown('NUM6')) quickSlotPressed = 6;

    this.presses.clear();
    return {
      nowMs,
      moveX,
      moveY,
      currentDir,
      upJustPressed,
      attackPressed,
      throwPressed,
      attackHeld,
      attackHoldMs,
      jumpPressed,
      guardHeld,
      guardPressed,
      specialPressed,
      eclipseAction,
      specialCommandDir,
      stunStrikeDir,
      risingLauncherPressed,
      megaCrashPressed,
      ringTogglePressed,
      ringPrevPressed,
      ringNextPressed,
      dashTriggerDir,
      slideTriggerDir,
      slideShortcutPressed,
      crtTogglePressed,
      muteTogglePressed,
      helpTogglePressed,
      confirmPressed,
      cancelPressed,
      quickSlotPressed,
    };
  }

  public destroy(): void {
    this.keys = {};
    this.dirBuffer = [];
  }
}
