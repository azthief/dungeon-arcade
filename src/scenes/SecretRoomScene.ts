import Phaser from 'phaser';
import { BaseStageScene } from './BaseStageScene';
import { STAGE_DEFS } from '../data/stages';
import { STAGE1_CONFIG } from '../data/stage1';
import { CarryoverState, SecretDoorPlacement, StageId } from '../types/game';
import { InputSnapshot } from '../systems/InputManager';
import { FieldPickup, OpenChest } from '../entities/PropAndPickup';
import type { Player, PlayerHitboxEvent } from '../entities/Player';
import { Projectile } from '../entities/Projectile';
import { SecretMidBoss } from '../entities/SecretMidBoss';
import { doorPrompt, mountSecretDoor } from '../graphics/SecretDoor';
import { mountSecretVault, preloadSecretVault, vaultExitX } from '../graphics/SecretVault';
import { shouldDropCursedWeapon, XP_REWARDS } from '../systems/HeroProgression';
import { getArcadePostFX } from '../graphics/Pipelines';
import { soundEngine } from '../audio/SoundEngine';
import { resolvePropSprite } from '../assets/AssetManifest';
import { coopManager } from '../net/CoopManager';
import { WorldSnapshot } from '../net/CoopProtocol';

export interface SecretRoomInitData {
  parentSceneKey: string;
  stageId: StageId;
  doorDef: SecretDoorPlacement;
  carryover: CarryoverState;
}

export class SecretRoomScene extends BaseStageScene {
  private parentSceneKey = 'Stage1Scene';
  private doorDef!: SecretDoorPlacement;
  private roomCleared = false;
  private chestSpawned = false;
  private openGrandChestState?: OpenChest;
  private exitingRoom = false;

  private exitDoorX = 128;
  private exitDoor!: ReturnType<typeof mountSecretDoor>;
  private exitPrompt?: Phaser.GameObjects.Container;
  private lockBanner?: Phaser.GameObjects.Container;

  private grandChestX = 520;
  private grandChestY = 402;
  private grandChestSprite?: Phaser.GameObjects.Sprite;
  private grandChestGlow?: Phaser.GameObjects.Ellipse;
  private grandChestPrompt?: Phaser.GameObjects.Text;

  constructor() {
    super('SecretRoomScene', 'stage1');
    this.isSecretRoomScene = true;
  }

  public override init(data?: SecretRoomInitData): void {
    const stageId: StageId = data?.stageId ?? 'stage1';
    this.exitDoorX = vaultExitX(stageId);
    this.parentSceneKey = data?.parentSceneKey ?? 'Stage1Scene';
    this.doorDef = data?.doorDef ?? STAGE_DEFS[stageId].secretDoors[0];
    super.init({
      stageId,
      classId: data?.carryover?.classId ?? 'paladin',
      carryover: data?.carryover,
    });
  }

  public override preload(): void {
    preloadSecretVault(this, this.stageDef.id);
    super.preload();
  }

  protected override buildEnvironment(): void {
    const { width, height } = this.scale;
    this.roomCleared = false;
    this.chestSpawned = false;
    this.openGrandChestState = undefined;
    this.exitingRoom = false;

    soundEngine.playBgm('secret');

    this.torchSprites.push(...mountSecretVault(this, this.stageDef.id));

    // Mystical floating gold & arcane dust particles
    this.add
      .particles(0, 0, 'fx_soul_mote', {
        x: { min: 40, max: width - 40 },
        y: { min: 140, max: height - 30 },
        speedX: { min: -10, max: 10 },
        speedY: { min: -28, max: -10 },
        alpha: { start: 0.65, end: 0 },
        scale: { start: 1.0, end: 0.25 },
        lifespan: 3400,
        frequency: 115,
        tint: this.stageDef.id === 'stage2b' ? [0xffd894, 0xff9371, 0xff4e5b] : [0xffe066, 0xc77dff, 0x7ef2ff],
      })
      .setScrollFactor(0)
      .setDepth(8);

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.setThemeColors(this.stageDef.lightColorRgb, this.stageDef.vignetteColorRgb);
        fx.crimsonIntensity = 0.2;
      }
    }
  }

  protected override buildStageEntities(): void {
    // Exit / Return portal door on the left wall (locked until ambush is cleared)
    const doorY = STAGE1_CONFIG.walkMinY + 2;
    this.exitDoor = mountSecretDoor(this, this.exitDoorX, doorY, true);

    // Party cards occupy the left side through y = 150.
    const labelY = coopManager.isCoop() ? 168 : this.exitDoor.top - 16;
    this.lockBanner = doorPrompt(this, this.exitDoorX, labelY, '중간보스 격파 시 개방', '#ff9f9e').setVisible(true);
    this.exitPrompt = doorPrompt(this, this.exitDoorX, labelY, '↑ / E   스테이지 복귀', '#a0f3bd');

    // Class passages and the bell keeper's armory are optional treasure
    // stops. Neither peer should run the guardian or award a guardian kill.
    if (this.doorDef.hiddenCache) {
      this.arenaMinX = 0;
      this.arenaMaxX = this.scale.width;
      this.roomCleared = true;
      this.waveActive = false;
      this.exitDoor.setState('open');
      this.lockBanner.setVisible(false);
      this.spawnGrandTreasureChest();
      return;
    }

    // Spawn Stage-Specific Secret Room Mid-Boss + Escort Guard (Host & Solo only; Guest renders from Host snapshots)
    this.waveActive = true;
    this.arenaMinX = 0;
    this.arenaMaxX = this.scale.width;
    if (coopManager.isGuest()) {
      this.pendingSpawns = 0;
      return;
    }

    // Spawn 2 escort enemies from doorDef + the iconic Secret Chamber Mid-Boss!
    const escorts = this.stageDef.id === 'stage2b' ? [] : this.doorDef.enemies.slice(0, 2);
    this.pendingSpawns = escorts.length;

    escorts.forEach((sp, idx) => {
      this.time.delayedCall(260 + idx * 260, () => {
        if (!this.scene.isActive() || this.stageEnded) {
          this.pendingSpawns = Math.max(0, this.pendingSpawns - 1);
          return;
        }
        this.drawRingBurstVfx(sp.x, sp.groundY - 24, 62, 0xc77dff, 340);
        this.spawnRegularEnemy(sp.type, sp.x, sp.groundY);
        this.pendingSpawns = Math.max(0, this.pendingSpawns - 1);
      });
    });

    // Spawn Secret Mid-Boss with Boss HP HUD!
    const midBoss = this.createGuardians(710, 405, {
      getAliveHeroes: () => this.getAlivePartyMembers().map(member => member.player),
      beforePhase2: (b, enter) => this.showBossPhase(b, enter),
      onPhase2Awaken: (b) => {
        this.cameras.main.shake(280, 0.011);
        this.showBanner(b.phase2BannerKo, '#ff8aa0', 1800);
      },
      onBossTargetHit: (hero, damage, knock, launch, sourceX) => {
        this.applyDamageToPlayer(damage, sourceX, knock, launch, hero);
      },
      onBossMeleeHit: (dmg, knockX, launchZ, magic) => {
        if (!this.boss) return;
        for (const m of this.getAlivePartyMembers()) {
          if (Math.abs(m.player.x - this.boss.x) <= 155 && Math.abs(m.player.groundY - this.boss.groundY) <= 64) {
            this.applyDamageToPlayer(dmg, this.boss.x, knockX, launchZ, m.player, { magic });
          }
        }
      },
      onSpawnProjectile: (kind, x, gy, z, vx, vy, dmg, lifeMs = 1850) => {
        this.projectiles.push(new (this.getProjectileCtor())(this, kind, false, x, gy, z, vx, 0, dmg, lifeMs, false, vy));
      },
      onSpawnPoisonProjectile: (kind, x, gy, z, vx, vy, dmg, lifeMs = 1850) => {
        const p = new (this.getProjectileCtor())(this, kind, false, x, gy, z, vx, 0, dmg, lifeMs, false, vy);
        p.inflictsPoison = true;
        p.sprite.setTint(0x5cff68);
        this.projectiles.push(p);
      },
      onSpawnTelegraphStrike: (x, gy, dmg, style, delayMs = 850, radiusX = 48, radiusY = 28, onHitPlayer) => {
        const gfx = this.add.graphics().setDepth(gy - 2);
        this.strikeTasks.push({
          x,
          groundY: gy,
          damage: dmg,
          timerMs: delayMs,
          totalMs: delayMs,
          style,
          radiusX,
          radiusY,
          onHitPlayer,
          gfx,
        });
      },
      onSummonMinion: (type, sx, sy) => {
        if (!this.stageEnded) this.spawnRegularEnemy(type, sx, sy);
      },
      onCameraShake: (dur, inten) => this.cameras.main.shake(dur, inten),
      onFloatingText: (x, y, text, color) => this.spawnFloatingText(x, y, text, color, '16px'),
      onBossImpactVfx: (ev) => this.emitBossImpactVfx(ev),
    });
    this.boss = midBoss;
    this.applyDifficultyToBoss(midBoss);
    midBoss.syncArtwork();
    if (!this.gargoyleAmbush) this.drawRingBurstVfx(710, 385, 110, midBoss.hudBorderColor, 480);
  }

  private getProjectileCtor() {
    return Projectile;
  }

  protected override onStageIntro(): void {
    if (this.stageDef.id === 'stage2b') {
      // Fit the banner between the quick slots and the eclipse in the glass.
      this.waveBannerText.setY(124).setFontSize(17).setPadding(12, 3);
    }
    this.stageHudLabel.setText(`SECRET ROOM · ${this.doorDef.roomTitleKo}`).setColor('#d8a6ff');
    this.cameras.main.fadeIn(280, 8, 4, 14);
    if (this.boss instanceof SecretMidBoss) {
      this.bossHudShown = true;
      this.bossHudFadeOut = false;
      this.bossHudContainer.setVisible(true).setAlpha(1);
      this.bossMeter.name.setText(`MID-BOSS · ${this.boss.displayNameKo}  |  ${this.boss.displayNameEn}`);
    }
    const introMsg =
      this.boss instanceof SecretMidBoss
        ? this.boss.introBannerKo
        : `숨겨진 밀실 — ${this.doorDef.roomTitleKo} (${this.doorDef.roomTitleEn})`;
    this.showBanner(introMsg, '#ffe082', 2600);
    this.showGoBanner(false);
    this.secretDoorCooldownMs = 420;
  }

  protected override finishBossEncounter(): void {
    // Secret Room Mid-Boss defeated! Award bonus score & gold and keep room alive until chest looted!
    if (!this.boss) return;
    const mid = this.boss;
    this.midBossClears.add(this.stageDef.id);
    this.boss = null;
    this.bossHudFadeOut = true;
    this.kills++;
    this.score += mid.scoreValue;
    this.gold += 250;
    for (const m of this.partyMembers) {
      if (m.player === this.player) {
        m.gold = this.gold;
        m.score = this.score;
        m.kills = this.kills;
      } else {
        m.gold += 250;
        m.score += mid.scoreValue;
      }
      this.awardHeroXp(m, 250 + XP_REWARDS.midBossKill);
    }
    soundEngine.playBossSlam();
    soundEngine.playTreasureFanfare();
    this.cameras.main.flash(260, 255, 232, 168);
    this.cameras.main.shake(320, 0.013);
    this.drawRingBurstVfx(mid.x, mid.groundY - 40, 140, 0xffe066, 520);
    this.spawnFloatingText(mid.x, mid.groundY - 96, `MID-BOSS 격파! +${mid.scoreValue} PTS`, '#ffe875', '19px');
    this.spawnFloatingText(mid.x, mid.groundY - 68, '+250 G 보너스!', '#ffd25a', '16px');
    mid.destroy();
    this.tweens.add({
      targets: this.bossHudContainer,
      alpha: 0,
      duration: 420,
      onComplete: () => this.bossHudContainer.setVisible(false),
    });
  }

  private spawnGrandTreasureChest(): void {
    if (this.chestSpawned) return;
    this.chestSpawned = true;
    soundEngine.playTreasureFanfare();
    this.drawPillarVfx(this.grandChestX, this.grandChestY, 64, 0xfff3a8, 0xf2b949, 580);
    this.cameras.main.shake(150, 0.006);

    this.grandChestGlow = this.add
      .ellipse(this.grandChestX, this.grandChestY - 20, 96, 44, 0xffe066, 0.32)
      .setDepth(this.grandChestY - 2);
    this.tweens.add({
      targets: this.grandChestGlow,
      alpha: 0.56,
      scaleX: 1.12,
      duration: 600,
      yoyo: true,
      repeat: -1,
    });

    const resolvedClosed = resolvePropSprite(this, 'pickup_chest', 'prop_grand_chest', 62, 0.92);
    this.grandChestSprite = this.add
      .sprite(this.grandChestX, this.grandChestY, resolvedClosed.textureKey, 0)
      .setOrigin(resolvedClosed.originX, resolvedClosed.originY)
      .setScale(resolvedClosed.scale)
      .setDepth(this.grandChestY + 6);

    this.grandChestPrompt = this.add
      .text(this.grandChestX, this.grandChestY - 78, '★ 보물상자 (타격 또는 접근하여 개봉) ★', {
        fontSize: '11.5px',
        fontStyle: 'bold',
        color: '#ffe680',
        stroke: '#1a0a10',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(4500);
  }

  private showOpenedGrandChest(): OpenChest | undefined {
    if (!this.chestSpawned || this.openGrandChestState || !this.grandChestSprite) return;
    this.grandChestPrompt?.setVisible(false);
    this.openGrandChestState = new OpenChest(this.grandChestSprite, this.grandChestGlow);
    return this.openGrandChestState;
  }

  private openGrandChest(): void {
    const chest = this.showOpenedGrandChest();
    if (!chest) return;

    soundEngine.playTreasureFanfare();
    this.cameras.main.flash(220, 255, 240, 190, false);
    this.spawnHitSparks(this.grandChestX, this.grandChestY - 26, 0xffe066, 18);
    this.spawnFloatingText(this.grandChestX, this.grandChestY - 68, 'TREASURE OPEN!', '#ffe875', '18px');

    // Drop large gold cache + rare primary weapon + bonus scroll/meat!
    const goldPerPile = Math.round(this.doorDef.rewardGold / 2);
    this.pickups.push(
      new FieldPickup(this, 'gold', this.grandChestX - 58, this.grandChestY + 14, { chest, goldValue: goldPerPile })
    );
    this.pickups.push(
      new FieldPickup(this, 'gold', this.grandChestX + 58, this.grandChestY + 14, {
        chest,
        goldValue: this.doorDef.rewardGold - goldPerPile,
      })
    );
    this.pickups.push(
      new FieldPickup(this, 'weapon', this.grandChestX, this.grandChestY + 26, {
        chest,
        weaponId: this.doorDef.rewardWeaponId,
      })
    );
    const partyNeedsCursed = this.partyMembers.some((m) => shouldDropCursedWeapon(this.stageDef.id, m.ownedWeapons));
    if (partyNeedsCursed && !this.doorDef.hiddenCache) {
      this.pickups.push(
        new FieldPickup(this, 'weapon', this.grandChestX + 74, this.grandChestY - 6, {
          chest,
          weaponId: 'cursed_blade',
        })
      );
      this.spawnFloatingText(this.grandChestX + 74, this.grandChestY - 58, '⚠ 저주받은 무기 발견!', '#cf8aff', '15px');
    }
    this.pickups.push(
      new FieldPickup(this, this.doorDef.rewardExtraDrop ?? 'scroll', this.grandChestX - 30, this.grandChestY - 12, { chest })
    );
    this.pickups.push(new FieldPickup(this, 'meat', this.grandChestX + 34, this.grandChestY - 10, { chest }));
  }

  protected override handlePlayerMeleeHitbox(
    evt: PlayerHitboxEvent,
    actor?: import('./BaseStageScene').PartyMemberState
  ): void {
    super.handlePlayerMeleeHitbox(evt, actor);
    if (
      this.chestSpawned &&
      !this.openGrandChestState &&
      Math.abs(this.grandChestX - evt.x) <= evt.rangeX + 24 &&
      Math.abs(this.grandChestY - evt.groundY) <= evt.rangeY + 18
    ) {
      this.openGrandChest();
    }
  }

  protected override getSecretRoomNetState(): WorldSnapshot['secretRoom'] {
    return {
      cleared: this.roomCleared,
      exitPrompt: this.exitPrompt?.visible || undefined,
      chestSpawned: this.chestSpawned,
      chestOpened: !!this.openGrandChestState,
      chestEmpty: this.openGrandChestState?.empty,
    };
  }

  protected override applySecretRoomNetState(state: NonNullable<WorldSnapshot['secretRoom']>): void {
    this.exitPrompt?.setVisible(state.cleared && !!state.exitPrompt);
    if (state.cleared && !this.roomCleared) {
      this.roomCleared = true;
      this.waveActive = false;
      this.exitDoor.setState('open');
      this.lockBanner?.setVisible(false);
    }
    if (state.chestSpawned && !this.chestSpawned) {
      this.spawnGrandTreasureChest();
    }
    if (state.chestOpened) this.showOpenedGrandChest();
    if (state.chestEmpty) this.openGrandChestState?.setEmpty();
  }

  protected override updateWaves(): void {
    if (this.stageEnded || this.roomCleared) return;
    if (this.encounterBosses.some(b => !b.alive || b.hp <= 0)) {
      this.onBossDefeated();
    }
    const anyAlive = this.enemies.some((e) => e.alive);
    const bossAlive = Boolean(this.boss && this.boss.alive);
    if (!anyAlive && !bossAlive && !this.gargoyleAmbush && this.pendingSpawns <= 0) {
      this.roomCleared = true;
      this.waveActive = false;
      this.spawnGrandTreasureChest();

      // Unlock the glowing return door on the left wall
      this.exitDoor.setState('open');
      this.lockBanner?.setVisible(false);
      this.showBanner('★ 중간보스 격파! 고급 보물상자 출현 & 귀환 문 개방 ★', '#8effb2', 2600);
    }
  }

  protected override nearDoor(player: Player): boolean {
    return this.roomCleared && Math.abs(player.x - this.exitDoorX) <= 64 && player.groundY <= 372 && player.z <= 8;
  }

  protected override updateSecretDoors(input: InputSnapshot, realDtMs: number): boolean {
    if (this.secretDoorCooldownMs > 0) {
      this.secretDoorCooldownMs = Math.max(0, this.secretDoorCooldownMs - realDtMs);
    }
    if (this.exitingRoom || this.stageEnded || coopManager.isGuest()) return false;

    // Auto-open grand chest if any alive party member walks right up to it
    if (this.chestSpawned && !this.openGrandChestState) {
      const nearChest = this.partyMembers.some(
        (m) =>
          m.player.alive &&
          Math.abs(m.player.x - this.grandChestX) <= 52 &&
          Math.abs(m.player.groundY - this.grandChestY) <= 36
      );
      if (nearChest) {
        this.openGrandChest();
      }
    }

    if (!this.roomCleared) {
      this.exitPrompt?.setVisible(false);
      return false;
    }

    let anyNearExit = false;
    let triggered = false;
    for (const m of this.partyMembers) {
      if (!m.player.alive) continue;
      const isLocal = m.player === this.player;
      const mInput = isLocal ? input : m.remoteInput;
      const mRingOpen = isLocal ? this.ringMenu.isOpen() : m.ringOpen;
      if (!mRingOpen && this.nearDoor(m.player)) {
        anyNearExit = true;
        if (this.secretDoorCooldownMs <= 0 && (mInput.upJustPressed || mInput.ringNextPressed)) {
          triggered = true;
          break;
        }
      }
    }
    this.exitPrompt?.setVisible(anyNearExit);

    if (triggered) {
      this.exitBackToParentStage();
      return true;
    }
    return false;
  }

  private exitBackToParentStage(): void {
    if (this.exitingRoom) return;
    this.exitingRoom = true;
    this.secretRoomEntering = true;
    this.exitPrompt?.setVisible(false);
    for (const m of this.partyMembers) {
      m.player.vx = 0;
      m.player.vy = 0;
    }
    soundEngine.playDoorEnter();

    const elapsedSoFar = this.carriedElapsedSeconds + this.stageElapsedSec;
    const updatedCarryover = this.buildCarryoverState(elapsedSoFar, false);

    if (coopManager.isHost()) {
      const partyCarryovers = this.buildAllPartyCarryovers(elapsedSoFar, false);
      coopManager.partyCarryovers = partyCarryovers;
      coopManager.broadcastFromHost({
        kind: 'return_secret_room',
        clearedDoorId: this.doorDef.id,
        partyCarryovers,
      });
    }

    this.cameras.main.fadeOut(240, 8, 4, 14);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const parent = this.scene.get(this.parentSceneKey) as BaseStageScene | null;
      this.scene.stop('SecretRoomScene');
      if (parent) {
        parent.returnFromSecretRoom(updatedCarryover, this.doorDef.id);
      }
    });
  }

  protected override exitSoloStage(): void {
    if (this.scene.isPaused(this.parentSceneKey)) this.scene.stop(this.parentSceneKey);
    super.exitSoloStage();
  }

  protected override finishStage(victory: boolean): void {
    // If the player dies inside the secret room, stop the paused parent scene cleanly before ResultScene
    if (!victory && this.scene.isPaused(this.parentSceneKey)) {
      this.scene.stop(this.parentSceneKey);
    }
    super.finishStage(victory);
  }
}
