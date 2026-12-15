import Phaser from 'phaser';
import { CLASS_LIST } from '../data/classes';
import { createInitialRingSlots } from '../data/items';
import { STAGE_DEFS } from '../data/stages';
import { RingItemId, StageId } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame, GothicPortraitHandle, hasPortraitTexture } from '../graphics/PortraitUI';
import { drawHudPlate, UI_FONT } from '../systems/BattleHud';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { isIntroPlaying, triggerIntroReplay } from '../intro/introController';
import { coopManager } from '../net/CoopManager';
import {
  getExternalBackgroundKey,
  hasExternalBackground,
  resolveFighterSprite,
} from '../assets/AssetManifest';

const START_STAGE_OPTIONS: Array<{ id: StageId | 'shop'; label: string; color: number; hex: string }> = [
  { id: 'stage1', label: 'ST 1 · 대성당', color: 0xf4c85d, hex: '#ffe29c' },
  { id: 'shop', label: '행상인 상점', color: 0x7effa8, hex: '#9cffbe' },
  { id: 'stage2a', label: 'ST 2A · 납골당', color: 0x4cf0ff, hex: '#8cf2ff' },
  { id: 'stage2b', label: 'ST 2B · 수도원', color: 0xff5a78, hex: '#ff96aa' },
  { id: 'stage3', label: 'ST 3 · 용광로', color: 0xff8c2e, hex: '#ffbe70' },
  { id: 'stage4', label: 'ST 4 · 첨탑다리', color: 0x62d8ff, hex: '#9cf4ff' },
  { id: 'stage5', label: 'ST 5 · 알현실', color: 0xff4275, hex: '#ff8fb0' },
];

export class TitleScene extends Phaser.Scene {
  private backdrop?: Phaser.GameObjects.Image;
  private inputMgr!: InputManager;
  private selectedIdx = 0;
  private selectedStageIdx = 0;
  private navCooldown = 0;
  private cardContainers: Phaser.GameObjects.Container[] = [];
  private cardBorders: Phaser.GameObjects.Rectangle[] = [];
  private portraitHandles: Array<GothicPortraitHandle | null> = [];
  private spriteGlows: Phaser.GameObjects.Ellipse[] = [];
  private heroSprites: Phaser.GameObjects.Sprite[] = [];
  private heroSpriteBaseScale: number[] = [];
  private heroSpriteIsSingle: boolean[] = [];
  private stagePills: Array<{ rect: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }> = [];
  private detailTitle!: Phaser.GameObjects.Text;
  private detailRole!: Phaser.GameObjects.Text;
  private detailDesc!: Phaser.GameObjects.Text;
  private detailJump!: Phaser.GameObjects.Text;
  private detailSkills!: Phaser.GameObjects.Text;
  private statBars: Array<{ fill: Phaser.GameObjects.Rectangle; val: Phaser.GameObjects.Text }> = [];
  private crtBadge!: Phaser.GameObjects.Text;
  private muteBadge!: Phaser.GameObjects.Text;
  private introBadge!: Phaser.GameObjects.Text;
  private coopBadge!: Phaser.GameObjects.Text;
  private inputGuardMs = 0;

  constructor() {
    super('TitleScene');
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.selectedStageIdx = 0;
    this.inputGuardMs = 280;

    if (this.input.keyboard) {
      this.input.keyboard.enabled = true;
      this.input.keyboard.on('keydown-O', this.handleReplayKey, this);
      this.input.keyboard.on('keydown-T', this.startArena, this);
      this.input.keyboard.on('keydown-N', this.handleCoopKey, this);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-O', this.handleReplayKey, this);
      this.input.keyboard?.off('keydown-T', this.startArena, this);
      this.input.keyboard?.off('keydown-N', this.handleCoopKey, this);
    });

    // Attach PostFX pipeline (reset theme to warm cathedral torches)
    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = 0.25;
        fx.setThemeColors([1.0, 0.56, 0.22], [0.42, 0.04, 0.09]);
        fx.setTorches([
          { nx: 0.14, ny: 0.34, intensity: 1.0 },
          { nx: 0.86, ny: 0.34, intensity: 1.0 },
        ]);
      }
    }

    // Background layers (external Stage 1 painting if loaded, else procedural)
    if (hasExternalBackground(this, 'stage1')) {
      this.backdrop = this.add.image(width / 2, height / 2, getExternalBackgroundKey('stage1')).setDisplaySize(width, height);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b050d, 0.48);
    } else {
      this.add.image(width / 2, 170, 'bg_sky').setDisplaySize(width, 340);
      this.add.tileSprite(width / 2, 170, width, 340, 'bg_far_arches').setAlpha(0.75);
      this.add.tileSprite(width / 2, 430, width, 220, 'bg_floor').setAlpha(0.85);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b050d, 0.42);
    }

    // Flickering flanking torches
    this.add.sprite(135, 180, 'fx_torch').play('torch_burn').setScale(1.15);
    this.add.sprite(width - 135, 180, 'fx_torch').play('torch_burn').setScale(1.15);

    // Drifting crimson ash particles
    this.add.particles(0, 0, 'fx_ash', {
      x: { min: 0, max: width },
      y: { min: -10, max: height },
      speedX: { min: -24, max: -6 },
      speedY: { min: 14, max: 34 },
      alpha: { start: 0.7, end: 0 },
      scale: { start: 1.1, end: 0.4 },
      lifespan: 4500,
      frequency: 110,
      tint: [0xff7766, 0xffd1a8, 0xb83548],
    });

    // Framing rays and a pair of gilded sunbursts.
    const metal = this.add.graphics();
    for (const side of [-1, 1]) {
      const edge = width/2 + side*161;
      metal.lineStyle(1, 0xc28d53, 0.78);
      metal.lineBetween(edge + side*16, 53, edge + side*105, 53);
      metal.lineBetween(edge + side*21, 57, edge + side*68, 57);
      metal.fillStyle(0x30101c).fillCircle(edge, 54, 10);
      metal.strokeCircle(edge, 54, 10);
      for (let i=0; i<8; i++) {
        const dx = Math.cos(i * Math.PI/4), dy = Math.sin(i * Math.PI/4);
        metal.fillStyle(0xe5b56a).fillTriangle(edge+dx*9-dy*3,54+dy*9+dx*3,
          edge+dx*9+dy*3,54+dy*9-dx*3,edge+dx*16,54+dy*16);
      }
      metal.fillStyle(0xffb348).fillCircle(edge,54,6);
      metal.fillStyle(0x210e18).fillCircle(edge-side*2,52,5);
    }

    // Title Banner
    this.add
      .text(width / 2, 28, 'CITADEL OF THE BLOOD ECLIPSE', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '13px',
        fontStyle: 'bold',
        color: '#e06377',
        letterSpacing: 4,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 58, '붉은 일식의 성채', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '38px', letterSpacing: 2,
        fontStyle: 'bold',
        color: '#fce6bf',
        stroke: '#3a0b17',
        strokeThickness: 7,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 92, '←  →   영웅 선택           ◆           ↑  ↓   시작 지점 선택', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
        color: '#d9b8a3',
      })
      .setOrigin(0.5);

    // Intro replay badge (top-left)
    this.introBadge = this.add
      .text(16, 14, '[O]   오프닝 다시 보기', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffd996',
        backgroundColor: '#260d1c',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.introBadge.setStyle({ backgroundColor: '#3f152a', color: '#fff2cc' }))
      .on('pointerout', () => this.introBadge.setStyle({ backgroundColor: '#260d1c', color: '#ffd996' }))
      .on('pointerdown', () => this.replayIntro());

    // Online Co-op badge (top-left, right below Intro badge)
    this.coopBadge = this.add
      .text(16, 40, '[N]   온라인 협동  ·  최대 4인', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#9ceeff',
        backgroundColor: '#122233',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.coopBadge.setStyle({ backgroundColor: '#1d3852', color: '#e0faff' }))
      .on('pointerout', () => this.coopBadge.setStyle({ backgroundColor: '#122233', color: '#9ceeff' }))
      .on('pointerdown', () => this.openCoopLobby());

    // Status Badges (top-right)
    this.crtBadge = this.add
      .text(width - 16, 14, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', color: '#f2c879', backgroundColor: '#1a0c16', padding: { x: 6, y: 3 } })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleCrt());

    this.muteBadge = this.add
      .text(width - 16, 38, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', color: '#d4b8c8', backgroundColor: '#1a0c16', padding: { x: 6, y: 3 } })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.toggleMute());

    this.refreshBadges();

    // 4 Playable Class Cards
    this.cardContainers = [];
    this.cardBorders = [];
    this.portraitHandles = [];
    this.spriteGlows = [];
    this.heroSprites = [];
    this.heroSpriteBaseScale = [];
    this.heroSpriteIsSingle = [];
    const cardW = 196;
    const cardH = 178;
    const gap = 16;
    const startX = width / 2 - (cardW * 4 + gap * 3) / 2 + cardW / 2;
    const cardY = 200;

    CLASS_LIST.forEach((cls, idx) => {
      const cx = startX + idx * (cardW + gap);
      const container = this.add.container(cx, cardY);

      const border = this.add
        .rectangle(0, 0, cardW, cardH, 0x160c19, 0.9)
        .setStrokeStyle(2, 0x5c3648)
        .setInteractive({ useHandCursor: true });

      const hasPortrait = hasPortraitTexture(this, cls.id);
      let portraitHandle: GothicPortraitHandle | null = null;
      let glow: Phaser.GameObjects.Ellipse;
      let sprite: Phaser.GameObjects.Sprite;

      const resolvedHero = resolveFighterSprite(this, `hero_${cls.id}`);
      const cardScale = resolvedHero.isExternal
        ? ((hasPortrait ? 95 : 110) / Math.max(1, resolvedHero.displayHeight)) * resolvedHero.scale
        : (hasPortrait ? 0.72 : 1.16) * resolvedHero.scale;
      if (hasPortrait) {
        portraitHandle = createGothicPortraitFrame(this, {
          x: -34,
          y: -27,
          size: 102,
          classId: cls.id,
          accentColor: cls.accentColor,
          cornerSize: 6,
        });
        glow = this.add.ellipse(58, 18, 48, 14, cls.accentColor, 0.22);
        sprite = this.add
          .sprite(56, 22, resolvedHero.textureKey, 0)
          .setOrigin(resolvedHero.originX, resolvedHero.originY)
          .setScale(cardScale);
      } else {
        glow = this.add.ellipse(0, 14, 88, 28, cls.accentColor, 0.18);
        sprite = this.add
          .sprite(0, 22, resolvedHero.textureKey, 0)
          .setOrigin(resolvedHero.originX, resolvedHero.originY)
          .setScale(cardScale);
      }
      if (!resolvedHero.isSingleFrame && this.anims.exists(`${resolvedHero.textureKey}_idle`)) {
        sprite.play(`${resolvedHero.textureKey}_idle`);
      }
      this.heroSpriteBaseScale.push(cardScale);
      this.heroSpriteIsSingle.push(resolvedHero.isSingleFrame);

      const nameKo = this.add
        .text(0, 42, cls.nameKo, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '15px',
          fontStyle: 'bold',
          color: '#fff1d6',
        })
        .setOrigin(0.5);

      const nameEn = this.add
        .text(0, 59, cls.nameEn.toUpperCase(), {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          color: cls.accentHex,
        })
        .setOrigin(0.5);

      const weapon = this.add
        .text(0, 74, cls.weaponKo, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          color: '#bda7b0',
        })
        .setOrigin(0.5);

      border.on('pointerover', () => {
        if (this.selectedIdx !== idx) {
          this.selectClass(idx);
        }
      });
      border.on('pointerdown', () => {
        soundEngine.unlock();
        if (this.selectedIdx === idx) {
          this.startGame();
        } else {
          this.selectClass(idx);
        }
      });

      const cardChildren: Phaser.GameObjects.GameObject[] = [border];
      if (portraitHandle) {
        cardChildren.push(portraitHandle.container);
      }
      cardChildren.push(glow, sprite, nameKo, nameEn, weapon);
      container.add(cardChildren);

      this.cardContainers.push(container);
      this.cardBorders.push(border);
      this.portraitHandles.push(portraitHandle);
      this.spriteGlows.push(glow);
      this.heroSprites.push(sprite);
    });

    // Selected Hero Detail Panel
    const panelY = 370;
    drawHudPlate(metal, 64, panelY - 69, 832, 138);
    metal.fillStyle(0x9b7959, 0.52).fillRect(577, 322, 1, 96);

    this.detailTitle = this.add.text(90, panelY - 58, '', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '17px',
      fontStyle: 'bold',
      color: '#ffe5a8',
    });
    this.detailRole = this.add.text(90, panelY - 36, '', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
      color: '#e59a8c',
    });
    this.detailDesc = this.add.text(90, panelY - 18, '', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
      color: '#e0d2c8',
      wordWrap: { width: 480 },
    });
    this.detailJump = this.add.text(90, panelY + 18, '', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
      fontStyle: 'bold',
      color: '#9ce6ff',
    });
    this.detailSkills = this.add.text(90, panelY + 37, '', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
      color: '#d4c3f7',
      wordWrap: { width: 492 },
    });

    // Stat Bars on right side of detail panel (HP, ATK, SPD, JMP, DEF)
    this.statBars = [];
    const labels = ['HP', 'ATK', 'SPD', 'JMP', 'DEF'];
    const colors = [0xe84858, 0xf29f4b, 0x5cc8ff, 0x6ef2a8, 0xc792ff];
    labels.forEach((lbl, i) => {
      const sy = panelY - 45 + i * 22;
      this.add.text(594, sy, lbl, { fontFamily: UI_FONT, resolution: 2, fontSize: '11px', fontStyle: 'bold', color: '#d4c0b4' }).setOrigin(0, 0.5);
      this.add.rectangle(636, sy, 180, 10, 0x2a1829).setOrigin(0, 0.5).setStrokeStyle(1, 0x523149);
      const fill = this.add.rectangle(638, sy, 100, 6, colors[i]).setOrigin(0, 0.5);
      const val = this.add.text(824, sy, '', { fontFamily: UI_FONT, resolution: 2, fontSize: '12px', color: '#f7e6cf' }).setOrigin(0, 0.5);
      this.statBars.push({ fill, val });
    });

    // Compact Start Stage Selector Toggle (Default: Stage 1, supports Shop & direct jump to 2A / 2B / Stage 3 / Stage 4)
    const stageStripY = 456;
    this.add
      .text(width / 2 - 460, stageStripY, '시작 지점', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
        fontStyle: 'bold',
        color: '#d9c4b6',
      })
      .setOrigin(0, 0.5);

    this.stagePills = [];
    START_STAGE_OPTIONS.forEach((opt, i) => {
      const px = width / 2 - 348 + i * 116;
      const rect = this.add
        .rectangle(px, stageStripY, 110, 24, 0x1a0e20, 0.92)
        .setStrokeStyle(1.5, 0x593a4d)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.selectStage(i));
      const text = this.add
        .text(px, stageStripY, opt.label, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbb8c4',
        })
        .setOrigin(0.5);
      this.stagePills.push({ rect, text });
    });
    this.refreshStagePills();

    // Compact action command hint strip
    this.add
      .text(
        width / 2,
        482,
        '[L + J]  던지기     ·     [R]  섬광 돌파     ·     [L + R]  일식 해방          ◆          투기장의 수문장은 시작 지점에 따라 달라집니다',
        {
          fontFamily: UI_FONT, resolution: 2, fontSize: '11px',
          color: '#c9b4a8',
        }
      )
      .setOrigin(0.5);

    // Campaign, solo time trial and online co-op
    const solo = this.add.rectangle(width / 2 - 252, 512, 236, 32, 0xdfb770)
      .setStrokeStyle(1, 0xffecb5).setInteractive({ useHandCursor: true })
      .on('pointerover', () => solo.setFillStyle(0xffd98f))
      .on('pointerout', () => solo.setFillStyle(0xdfb770))
      .on('pointerdown', () => this.startGame());
    this.add
      .text(width / 2 - 252, 512, '▶    혼자 시작   [Enter]', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '14.5px',
        fontStyle: 'bold',
        color: '#260f15',
      })
      .setOrigin(0.5);

    const arena = this.add.rectangle(width / 2, 512, 236, 32, 0x461727)
      .setStrokeStyle(2, 0xff8269).setInteractive({ useHandCursor: true })
      .on('pointerover', () => arena.setFillStyle(0x812535))
      .on('pointerout', () => arena.setFillStyle(0x461727))
      .on('pointerdown', () => this.startArena());
    this.add.text(width / 2, 512, '◆    90초 투기장   [T]', {
      fontFamily: UI_FONT, resolution: 2, fontSize: '14px', fontStyle: 'bold', color: '#ffcb99',
    }).setOrigin(0.5);

    const coopCtaBg = this.add
      .rectangle(width / 2 + 252, 512, 236, 32, 0x15283d, 0.96)
      .setStrokeStyle(2, 0x5cd8ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => coopCtaBg.setFillStyle(0x214266, 0.98))
      .on('pointerout', () => coopCtaBg.setFillStyle(0x15283d, 0.96))
      .on('pointerdown', () => this.openCoopLobby());
    this.add
      .text(width / 2 + 252, 512, '온라인 협동   [N]', {
        fontFamily: UI_FONT, resolution: 2, fontSize: '13px',
        fontStyle: 'bold',
        color: '#a8f2ff',
      })
      .setOrigin(0.5);

    this.selectClass(0, false);

    // Show disconnect notice banner if returned from an ended co-op host session
    const disconnectNotice = coopManager.consumeDisconnectNotice();
    if (disconnectNotice) {
      const noticeBg = this.add
        .rectangle(width / 2, 108, 620, 30, 0x3b0c18, 0.96)
        .setStrokeStyle(2, 0xff5a78)
        .setDepth(100);
      const noticeTxt = this.add
        .text(width / 2, 108, `⚠ ${disconnectNotice}`, {
          fontFamily: UI_FONT, resolution: 2, fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffd6dc',
        })
        .setOrigin(0.5)
        .setDepth(101);
      this.time.delayedCall(5200, () => {
        if (noticeBg.active) {
          this.tweens.add({
            targets: [noticeBg, noticeTxt],
            alpha: 0,
            duration: 450,
            onComplete: () => {
              noticeBg.destroy();
              noticeTxt.destroy();
            },
          });
        }
      });
    }

    // Choosing replay can be the first gesture on this screen. That same
    // pointer/key event must not restart title music over the movie.
    const startTitleMusic = () => {
      if (isIntroPlaying()) return;
      soundEngine.unlock();
      soundEngine.playBgm('title');
    };
    if (soundEngine.isRunning()) startTitleMusic();
    else {
      this.input.once('pointerdown', startTitleMusic);
      this.input.keyboard?.once('keydown', startTitleMusic);
    }
  }

  public onReturnedFromIntro(): void {
    this.inputGuardMs = 300;
    this.refreshBadges();
    if (soundEngine.isRunning()) {
      soundEngine.playBgm('title');
    }
  }

  private handleReplayKey(): void {
    if (!this.scene.isActive('TitleScene')) return;
    this.replayIntro();
  }

  private handleCoopKey(): void {
    if (!this.scene.isActive('TitleScene') || this.inputGuardMs > 0) return;
    this.openCoopLobby();
  }

  public openCoopLobby(): void {
    soundEngine.unlock();
    soundEngine.playMenuOpen();
    const chosen = CLASS_LIST[this.selectedIdx];
    this.scene.start('LobbyScene', { classId: chosen.id });
  }

  private replayIntro(): void {
    if (this.inputGuardMs > 0) return;
    soundEngine.playMenuTick();
    triggerIntroReplay();
  }

  private selectStage(idx: number, playSfx = true): void {
    const next = (idx + START_STAGE_OPTIONS.length) % START_STAGE_OPTIONS.length;
    if (this.selectedStageIdx === next) return;
    this.selectedStageIdx = next;
    const id = START_STAGE_OPTIONS[next].id;
    const stage = id === 'shop' ? 'stage1' : id;
    if (this.backdrop && hasExternalBackground(this, stage)) {
      this.backdrop.setTexture(getExternalBackgroundKey(stage)).setDisplaySize(this.scale.width, this.scale.height);
      const def = STAGE_DEFS[stage];
      if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
        getArcadePostFX(this.cameras.main)?.setThemeColors(def.lightColorRgb, def.vignetteColorRgb);
      }
    }
    if (playSfx) soundEngine.playMenuTick();
    this.refreshStagePills();
  }

  private refreshStagePills(): void {
    START_STAGE_OPTIONS.forEach((opt, i) => {
      const active = i === this.selectedStageIdx;
      this.stagePills[i].rect
        .setFillStyle(active ? 0x331428 : 0x180c1e, 0.96)
        .setStrokeStyle(active ? 2.5 : 1.2, active ? opt.color : 0x52364a);
      this.stagePills[i].text.setColor(active ? opt.hex : '#9e8b9a');
    });
  }

  private selectClass(idx: number, playSfx = true): void {
    this.selectedIdx = (idx + CLASS_LIST.length) % CLASS_LIST.length;
    if (playSfx) {
      soundEngine.playMenuTick();
    }

    const cls = CLASS_LIST[this.selectedIdx];
    CLASS_LIST.forEach((c, i) => {
      const active = i === this.selectedIdx;
      this.cardBorders[i]
        .setStrokeStyle(active ? 3 : 2, active ? c.accentColor : 0x4b2b3d)
        .setFillStyle(active ? 0x2b1224 : 0x160c19, active ? 0.95 : 0.88);
      this.cardContainers[i].setScale(active ? 1.04 : 0.97).setDepth(active ? 10 : 1);
      this.portraitHandles[i]?.setActiveStyle(active);
      this.spriteGlows[i]?.setFillStyle(c.accentColor, active ? 0.34 : 0.08);
      const texKey = this.heroSprites[i].texture.key;
      const baseSc = this.heroSpriteBaseScale[i] ?? 1;
      const isSingle = this.heroSpriteIsSingle[i] ?? false;
      this.tweens.killTweensOf(this.heroSprites[i]);
      this.heroSprites[i].setScale(baseSc).setAngle(0);
      if (active) {
        this.heroSprites[i].clearTint().setAlpha(1);
        if (isSingle) {
          this.tweens.add({
            targets: this.heroSprites[i],
            scaleX: baseSc * 1.12,
            scaleY: baseSc * 0.94,
            angle: 6,
            duration: 120,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
        } else {
          if (this.anims.exists(`${texKey}_attack3`)) {
            this.heroSprites[i].play(`${texKey}_attack3`, false);
          }
          this.heroSprites[i].once('animationcomplete', () => {
            if (this.heroSprites[i]?.active && this.anims.exists(`${texKey}_idle`)) {
              this.heroSprites[i].play(`${texKey}_idle`, true);
            }
          });
        }
      } else {
        this.heroSprites[i].setTint(0xc1b8ca).setAlpha(0.92);
        if (!isSingle && this.anims.exists(`${texKey}_idle`)) {
          this.heroSprites[i].play(`${texKey}_idle`, true);
        }
      }
    });

    this.detailTitle.setText(`${cls.nameKo} — ${cls.heroNameKo} (${cls.heroNameEn})`);
    this.detailRole.setText(`${cls.roleKo}  |  무장: ${cls.weaponKo}`);
    this.detailDesc.setText(`★ 고유 패시브 [${cls.passiveNameKo}]: ${cls.passiveSummaryKo}`);
    this.detailJump.setText(`⚔ 특화 전투: ${cls.combatTraitKo}`);
    this.detailSkills.setText(
      `특수기 [↓→+공격/U]: ${cls.specialNameKo}  |  필살 [공격+점프]: ${cls.megaCrashNameKo}  |  마법: ${cls.magicNameKo}`
    );

    for (const line of [this.detailRole, this.detailJump, this.detailSkills]) {
      line.setScale(Math.min(1, 475 / Math.max(1, line.width)));
    }
    const ratings = [cls.stats.hpRating, cls.stats.atkRating, cls.stats.spdRating, cls.stats.jmpRating, cls.stats.defRating];
    ratings.forEach((r, i) => {
      this.statBars[i].fill.setDisplaySize(Math.round((r / 10) * 176), 6);
      this.statBars[i].val.setText(`${r}/10`);
    });
  }

  private toggleCrt(): void {
    const next = !Boolean(this.registry.get('crtEnabled'));
    this.registry.set('crtEnabled', next);
    const fx = getArcadePostFX(this.cameras.main);
    if (fx) fx.crtEnabled = next;
    soundEngine.playMenuTick();
    this.refreshBadges();
  }

  private toggleMute(): void {
    soundEngine.toggleMute();
    this.refreshBadges();
  }

  private refreshBadges(): void {
    const crt = Boolean(this.registry.get('crtEnabled'));
    this.crtBadge.setText(`CRT [F2]: ${crt ? 'ON' : 'OFF'}`);
    this.muteBadge.setText(`AUDIO [M]: ${soundEngine.isMuted() ? 'MUTE' : 'ON'}`);
  }

  private startArena(): void {
    if (!this.scene.isActive('TitleScene') || this.inputGuardMs > 0) return;
    coopManager.disconnectToSolo();
    soundEngine.unlock();
    soundEngine.playGoChime();
    const id = START_STAGE_OPTIONS[this.selectedStageIdx].id;
    this.scene.start('ArenaScene', {
      stageId: id === 'shop' ? 'stage1' : id,
      classId: CLASS_LIST[this.selectedIdx].id,
    });
  }

  private startGame(): void {
    coopManager.disconnectToSolo();
    soundEngine.unlock();
    soundEngine.playGoChime();
    const chosen = CLASS_LIST[this.selectedIdx];
    const stageOpt = START_STAGE_OPTIONS[this.selectedStageIdx];
    if (stageOpt.id === 'shop') {
      this.scene.start('StageTransitionScene', {
        carryover: {
          classId: chosen.id,
          hp: chosen.stats.hp,
          maxHp: chosen.stats.hp,
          score: 0,
          gold: 850,
          kills: 0,
          maxCombo: 0,
          elapsedSeconds: 0,
          ringSlots: createInitialRingSlots(chosen).map((s) => ({ id: s.id as RingItemId, count: s.count })),
          hpUpgradesPurchased: 0,
          unlockedSkills: [],
          ownedWeapons: ['iron_default'],
          equippedWeaponId: 'iron_default',
        },
      });
      return;
    }
    const def = STAGE_DEFS[stageOpt.id];
    const directCarryover =
      stageOpt.id !== 'stage1'
        ? {
            classId: chosen.id,
            hp: chosen.stats.hp,
            maxHp: chosen.stats.hp,
            score: 0,
            gold: stageOpt.id === 'stage5' ? 1200 : stageOpt.id === 'stage4' ? 950 : stageOpt.id === 'stage3' ? 750 : 450,
            kills: 0,
            maxCombo: 0,
            elapsedSeconds: 0,
            ringSlots: createInitialRingSlots(chosen).map((s) => ({ id: s.id as RingItemId, count: s.count })),
            hpUpgradesPurchased: 0,
            unlockedSkills: [],
            ownedWeapons: ['iron_default' as const],
            equippedWeaponId: 'iron_default' as const,
          }
        : undefined;
    this.scene.start(def.sceneKey, { stageId: stageOpt.id, classId: chosen.id, carryover: directCarryover });
  }

  public override update(time: number, delta: number): void {
    const snap = this.inputMgr.sample(time);
    if (this.navCooldown > 0) this.navCooldown -= delta;
    if (this.inputGuardMs > 0) {
      this.inputGuardMs -= delta;
      return;
    }

    if (snap.crtTogglePressed) this.toggleCrt();
    if (snap.muteTogglePressed) this.toggleMute();

    if (snap.quickSlotPressed >= 1 && snap.quickSlotPressed <= 6) {
      this.selectStage(snap.quickSlotPressed - 1);
    }

    if (this.navCooldown <= 0) {
      if (snap.moveX < 0) {
        this.selectClass(this.selectedIdx - 1);
        this.navCooldown = 190;
      } else if (snap.moveX > 0) {
        this.selectClass(this.selectedIdx + 1);
        this.navCooldown = 190;
      } else if (snap.moveY < 0) {
        this.selectStage(this.selectedStageIdx - 1);
        this.navCooldown = 190;
      } else if (snap.moveY > 0) {
        this.selectStage(this.selectedStageIdx + 1);
        this.navCooldown = 190;
      }
    }

    if (snap.confirmPressed) {
      this.startGame();
    }
  }
}
