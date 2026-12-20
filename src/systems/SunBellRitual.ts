export const SUN_BELL_ID = 'st5_bell_1';
export const SUN_BELL_RINGS_REQUIRED = 3;
export const SUN_BELL_RING_COOLDOWN_MS = 1400;
export const SUN_BELL_BOSS_DAMAGE_MULT = 1.15;
export const SUN_BELL_ECLIPSE_BUFF_MS = 5000;
export const SUN_BELL_ECLIPSE_BUFF_ATK_MULT = 1.2;
export const SUN_BELL_SCORE_BONUS = 3000;
export const SUN_BELL_HEAL_HP = 35;

export interface SunBellRingOutcome {
  rings: number;
  newlyAwakened: boolean;
  dawnResonance: boolean;
  message: string;
}

/**
 * Pays off the 5-merchant lore arc in Stage 5:
 * Dorn secretly forged a decoy bell and hung the true Sun Bell back in the Throne Room.
 * Ringing it 3 times—or just once while carrying Sera's Dawn Shard—awakens Dawn Resonance,
 * purifying Stage 5's Blood Eclipse pulse and weakening Ashvael's eclipse barrier.
 */
export class SunBellTracker {
  public rings = 0;
  public awakened = false;
  public resonatedWithDawnShard = false;
  public bossWeakenedNotified = false;

  public reset(): void {
    this.rings = 0;
    this.awakened = false;
    this.resonatedWithDawnShard = false;
    this.bossWeakenedNotified = false;
  }

  public ring(hasDawnShard: boolean): SunBellRingOutcome {
    if (this.awakened) {
      return {
        rings: SUN_BELL_RINGS_REQUIRED,
        newlyAwakened: false,
        dawnResonance: false,
        message: '태양의 종이 황금빛으로 울려 퍼진다!',
      };
    }

    if (hasDawnShard) {
      this.rings = SUN_BELL_RINGS_REQUIRED;
      this.awakened = true;
      this.resonatedWithDawnShard = true;
      return {
        rings: this.rings,
        newlyAwakened: true,
        dawnResonance: true,
        message: '★ 여명의 별조각이 태양의 종과 공명한다! ★',
      };
    }

    this.rings = Math.min(SUN_BELL_RINGS_REQUIRED, this.rings + 1);
    if (this.rings >= SUN_BELL_RINGS_REQUIRED) {
      this.awakened = true;
      return {
        rings: this.rings,
        newlyAwakened: true,
        dawnResonance: false,
        message: '★ 천 년의 태양의 종이 깨어났다! 일식 정화! ★',
      };
    }

    return {
      rings: this.rings,
      newlyAwakened: false,
      dawnResonance: false,
      message:
        this.rings === 1
          ? `태양의 종이 맑게 울린다... (${this.rings}/${SUN_BELL_RINGS_REQUIRED})`
          : `천 년의 봉인이 깨어나려 한다! (${this.rings}/${SUN_BELL_RINGS_REQUIRED})`,
    };
  }
}
