import Phaser from 'phaser';
import { BaseStageScene } from './BaseStageScene';
import type { BossCallbacks } from '../entities/BossBase';
import { BossCrimsonDragon } from '../entities/BossCrimsonDragon';
import { FieldPickup } from '../entities/PropAndPickup';
import { STAGE_DEFS } from '../data/stages';
import { XP_REWARDS } from '../systems/HeroProgression';
import { MAX_ECLIPSE } from '../systems/EclipseGauge';
import { soundEngine } from '../audio/SoundEngine';
import type { StageSceneInitData } from '../types/game';

/**
 * Optional Hidden Boss Stage (D&D2 Red Dragon Synn position):
 * 홍련룡의 둥지 (Lair of the Crimson Wyrm).
 * High-risk challenge before Stage 5 offering +2,500 G, Dawn Legend weapon liberation,
 * and permanent +15% Dragon Slayer attack blessing for the final confrontation.
 */
export class DragonLairScene extends BaseStageScene {
  constructor() {
    super('DragonLairScene', 'stage3');
  }

  public override init(data?: StageSceneInitData): void {
    super.init({ ...data, stageId: 'stage3' });
    this.stageDef = {
      ...STAGE_DEFS.stage3,
      id: 'stage3',
      stageCode: 'HIDDEN',
      titleKo: '홍련룡의 둥지',
      titleEn: 'LAIR OF THE CRIMSON WYRM',
      bannerColor: '#ffb84d',
      bossType: 'crimson_dragon',
      bossNameKo: '홍련의 고룡 신나스',
      bossNameEn: 'SYNNATH, THE CRIMSON WYRM',
      clearBonusScore: 7500,
      bossGoldBonus: 2500,
      worldWidth: 960,
      bossArenaMinX: 0,
      bossArenaMaxX: 960,
      stageBgm: 'boss3',
      bossBgm: 'boss3',
      stageMechanic: 'none',
      hazards: [],
      gimmicks: [],
      secretDoors: [],
      props: [
        { type: 'urn', x: 140, groundY: 356, guaranteedDrop: 'meat' },
        { type: 'chest', x: 820, groundY: 356, guaranteedDrop: 'scroll' },
        { type: 'chest', x: 480, groundY: 460, guaranteedDrop: 'oil_pack' },
      ],
      waves: [
        {
          id: 1,
          triggerX: 0,
          lockMinX: 0,
          lockMaxX: 960,
          isBoss: true,
          bannerText: 'HIDDEN BOSS — 홍련의 고룡 신나스 출현! (+2,500 G & 여명의 성검 보상)',
          spawns: [],
        },
      ],
    };
  }

  protected override buildEnvironment(): void {
    super.buildEnvironment();
    // Draw glinting golden Dragon Hoard mounds at the back wall of the cavern
    const hoard = this.add.graphics().setDepth(-8);
    for (const [cx, cy, rw, rh] of [
      [270, 326, 98, 28],
      [485, 323, 134, 34],
      [705, 327, 108, 29],
    ]) {
      hoard.fillStyle(0x9b5f12, 0.92).fillEllipse(cx, cy, rw, rh);
      hoard.fillStyle(0xf2b949, 0.88).fillEllipse(cx, cy - 3, rw * 0.78, rh * 0.7);
      hoard.fillStyle(0xfff0a6, 0.82).fillEllipse(cx - rw * 0.14, cy - 5, rw * 0.28, rh * 0.36);
    }
  }

  protected override onStageIntro(): void {
    this.partyMembers.forEach((m, i) => {
      m.player.x = 180 + i * 42;
      m.player.facing = 1;
    });
    this.showGoBanner(false);
    this.showBanner('숨겨진 결전: 홍련의 고룡 신나스 — 용의 보물을 쟁취하라!', '#ffb84d', 2600);
  }

  protected override createStageBoss(x: number, groundY: number, callbacks: BossCallbacks) {
    return new BossCrimsonDragon(this, x, groundY, callbacks);
  }

  protected override finishBossEncounter(): void {
    if (this.bossDefeated || this.resultTransitionStarted) return;
    this.dragonSlain = true;
    for (const m of this.partyMembers) {
      m.player.dragonSlain = true;
      if (m.player.alive) m.player.heal(Math.round(m.player.maxHp * 0.4));
      m.player.eclipse.restore(MAX_ECLIPSE, m.player.eclipse.activeMs);
      this.acquireWeapon('dawn_legend', false, m);
      this.awardHeroXp(m, XP_REWARDS.bossKill);
    }
    const bx = this.boss?.x ?? 620;
    const by = this.boss?.groundY ?? 410;
    for (let i = 0; i < 8; i++) {
      const gx = Phaser.Math.Clamp(bx + (i - 3.5) * 44, 64, 896);
      const gy = Phaser.Math.Clamp(by + ((i % 3) - 1) * 28, 340, 466);
      this.pickups.push(new FieldPickup(this, 'gold', gx, gy, { goldValue: 100 }));
    }
    soundEngine.playTreasureFanfare();
    this.spawnFloatingText(this.player.x, this.player.groundY - 120, '🐉 용살자의 축복! 공격력 +15%', '#ffe878', '20px');
    super.finishBossEncounter();
  }
}
