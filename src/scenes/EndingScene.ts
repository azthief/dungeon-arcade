import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { ClassId, StageResultData } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame, hasPortraitTexture } from '../graphics/PortraitUI';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import {
  getBackgroundConfig,
  getExternalBackgroundKey,
  hasExternalBackground,
  resolveFighterSprite,
} from '../assets/AssetManifest';

interface ClassEpilogue {
  titleKo: string;
  linesKo: string[];
}

const CLASS_EPILOGUES: Record<ClassId, ClassEpilogue> = {
  paladin: {
    titleKo: '「성화의 서약을 완수한 기사 — 세르 바렌」',
    linesKo: [
      '일식의 군주 아슈바엘이 쓰러지자, 무너진 알현실 천장 사이로 백 년 만의 황금빛 여명이 쏟아져 내렸다.',
      '세르 바렌은 되찾은 태양의 성배를 폐허의 제단에 안치하고, 쓰러진 옛 동료들의 검을 나란히 꽂아 마지막 경례를 올렸다.',
      '부서졌던 기사단의 문장 위로 다시 타오른 성화는, 대륙에 새 시대의 아침이 밝았음을 조용히 증언하고 있었다.',
    ],
  },
  mercenary: {
    titleKo: '「전우의 넋을 해방한 붉은 칼날 — 카르그」',
    linesKo: [
      '심연의 왕좌가 무너지자, 아슈바엘의 저주에 묶여 울부짖던 옛 용병단 전우들의 망령이 붉은 안개와 함께 평온히 흩어졌다.',
      '카르그는 피와 재로 물든 처형인의 대도끼를 성채 앞 언덕에 깊이 꽂아 두고, 전리품 대신 전우들의 인식표만을 품에 넣었다.',
      '여명의 바람을 등진 핏빛 용병은 뒤돌아보지 않은 채, 이제야 비로소 자유로워진 발걸음으로 먼 지평선을 향해 걸어 나갔다.',
    ],
  },
  witchhunter: {
    titleKo: '「적월의 음모를 끝장낸 그림자 — 실비아 노크트」',
    linesKo: [
      '적월 교단이 깨운 심연의 군주는 은화살과 뇌전 사슬 아래 재로 돌아갔고, 하늘을 뒤덮던 핏빛 고리는 흔적도 없이 사라졌다.',
      '실비아는 교황청에 바칠 보고서 대신 부러진 적월의 인장 조각을 손에 쥔 채, 새벽빛이 번지는 첨탑 난간에 올라섰다.',
      '어둠이 완전히 사라지지 않는 한 사냥은 끝나지 않는다 — 그녀는 팔목 석궁을 다시 고쳐 매고 다음 그림자를 쫓아 도약했다.',
    ],
  },
  cleric: {
    titleKo: '「생과 사의 경계에 안식을 되돌린 사제 — 아즈라엘 수녀」',
    linesKo: [
      '검은 수도사의 마지막 퇴마 성역이 알현실을 감싸자, 천 년 동안 성채를 배회하던 망령과 저주가 맑은 새벽빛 속에 정화되었다.',
      '아즈라엘 수녀는 해골 성물함을 고이 닫고, 아슈바엘이 남긴 마지막 재 위에 안식의 기도문을 읊으며 두 손을 모았다.',
      '멀리 대성당의 종소리가 다시 울려 퍼지는 아침, 그녀는 빛과 어둠의 균형을 지키는 흑의 수도회로 조용히 귀환했다.',
    ],
  },
};

interface EndingActionButton {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseText: string;
  focusedText: string;
  primary: boolean;
  onExecute: () => void;
}

export class EndingScene extends Phaser.Scene {
  private resultData!: StageResultData;
  private inputMgr!: InputManager;
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private selectedAction = 0;
  private transitioning = false;
  private actionButtons: EndingActionButton[] = [];
  private coopUnsubs: Array<() => void> = [];

  constructor() {
    super('EndingScene');
  }

  public init(data?: StageResultData): void {
    this.resultData = {
      stageId: 'stage4',
      stageTitleKo: data?.stageTitleKo ?? '심연의 알현실',
      bossNameKo: data?.bossNameKo ?? '일식의 군주 아슈바엘',
      victory: true,
      classId: data?.classId ?? 'paladin',
      score: data?.score ?? 0,
      baseScore: data?.baseScore ?? data?.score ?? 0,
      clearBonus: data?.clearBonus ?? 6000,
      hpBonus: data?.hpBonus ?? 0,
      bossGoldBonus: data?.bossGoldBonus ?? 1500,
      gold: data?.gold ?? 0,
      kills: data?.kills ?? 0,
      maxCombo: data?.maxCombo ?? 0,
      elapsedSeconds: data?.elapsedSeconds ?? 0,
      remainingHpRatio: data?.remainingHpRatio ?? 1,
      carryover: data?.carryover,
    };
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.inputLockMs = 550;
    this.navCooldownMs = 0;
    this.selectedAction = 0;
    this.transitioning = false;
    this.actionButtons = [];

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = 0.08;
        fx.setThemeColors([1.0, 0.84, 0.52], [0.85, 0.45, 0.2]);
        fx.setTorches([
          { nx: 0.5, ny: 0.36, intensity: 1.15 },
          { nx: 0.2, ny: 0.5, intensity: 0.55 },
          { nx: 0.8, ny: 0.5, intensity: 0.55 },
        ]);
      }
    }

    soundEngine.playBgm('ending');
    this.cameras.main.fadeIn(650, 255, 238, 198);

    // Radiant Dawn Backdrop over the liberated Citadel (external 16:9 painting or procedural fallback)
    if (hasExternalBackground(this, 'ending_dawn')) {
      const extKey = getExternalBackgroundKey('ending_dawn');
      const bgCfg = getBackgroundConfig('ending_dawn');
      const texSrc = this.textures.get(extKey).source?.[0];
      const srcW = Math.max(1, texSrc?.width ?? width);
      const srcH = Math.max(1, texSrc?.height ?? height);
      const coverScale = Math.max(width / srcW, height / srcH);
      this.add
        .image(width / 2, height / 2, extKey)
        .setDisplaySize(Math.ceil(srcW * coverScale), Math.ceil(srcH * coverScale));
      this.add.rectangle(width / 2, height / 2, width, height, 0x0f0816, bgCfg?.overlayAlpha ?? 0.36);
    } else {
      this.add.image(width / 2, height / 2, 'bg_dawn_sky').setDisplaySize(width, height);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0f0816, 0.48);
    }

    // Rising golden dawn motes
    this.add.particles(0, 0, 'fx_soul_mote', {
      x: { min: 0, max: width },
      y: { min: 100, max: height },
      speedX: { min: -12, max: 12 },
      speedY: { min: -44, max: -16 },
      alpha: { start: 0.82, end: 0 },
      scale: { start: 1.2, end: 0.25 },
      lifespan: 3800,
      frequency: 75,
      tint: [0xfff4b8, 0xffd066, 0xffa65c],
    });

    const cls = CLASS_MAP[this.resultData.classId];
    const epilogue = CLASS_EPILOGUES[this.resultData.classId];
    const rank = this.computeFinalRank();
    const rankColors: Record<string, string> = { S: '#ffe866', A: '#ffad5c', B: '#8ce8ff', C: '#e0d0e8' };

    // Header
    this.add
      .text(width / 2, 26, 'TRUE ENDING  ·  DAWN OVER THE CITADEL', {
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd97a',
        letterSpacing: 4,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 58, '붉은 일식의 종언 — 성채 해방!', {
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#fff6d6',
        stroke: '#2b0d18',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    // Epilogue Narrative Card (Class-Specific Korean Ending)
    const epiY = 170;
    this.add.rectangle(width / 2, epiY, 820, 152, 0x160b1d, 0.88).setStrokeStyle(2, 0xe8b954);

    // Left Hero Portrait + Mini Hero Sprite
    const portX = width / 2 - 332;
    const resolvedHero = resolveFighterSprite(this, `hero_${cls.id}`);
    const miniScale = resolvedHero.isExternal
      ? (68 / Math.max(1, resolvedHero.displayHeight)) * resolvedHero.scale
      : 0.62 * resolvedHero.scale;
    const fullScale = resolvedHero.isExternal
      ? (104 / Math.max(1, resolvedHero.displayHeight)) * resolvedHero.scale
      : 1.25 * resolvedHero.scale;
    if (hasPortraitTexture(this, cls.id)) {
      createGothicPortraitFrame(this, {
        x: portX,
        y: epiY - 12,
        size: 98,
        classId: cls.id,
        accentColor: cls.accentColor,
        outerColor: 0xffd566,
        innerColor: cls.accentColor,
        glowAlpha: 0.34,
        cornerSize: 6,
      });
      const mini = this.add
        .sprite(portX + 46, epiY + 42, resolvedHero.textureKey, 0)
        .setOrigin(resolvedHero.originX, resolvedHero.originY)
        .setScale(miniScale);
      if (!resolvedHero.isSingleFrame && this.anims.exists(`${resolvedHero.textureKey}_magic`)) {
        mini.play(`${resolvedHero.textureKey}_magic`);
      }
    } else {
      const hero = this.add
        .sprite(portX, epiY + 26, resolvedHero.textureKey, 0)
        .setOrigin(resolvedHero.originX, resolvedHero.originY)
        .setScale(fullScale);
      if (!resolvedHero.isSingleFrame && this.anims.exists(`${resolvedHero.textureKey}_magic`)) {
        hero.play(`${resolvedHero.textureKey}_magic`);
      }
    }
    this.add
      .text(portX, epiY + 52, `${cls.nameKo}`, {
        fontSize: '12px',
        fontStyle: 'bold',
        color: cls.accentHex,
      })
      .setOrigin(0.5);

    // Epilogue Title & 3 Narrative Paragraphs
    this.add.text(width / 2 - 262, epiY - 62, epilogue.titleKo, {
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#ffe699',
    });
    this.add.text(width / 2 - 262, epiY - 36, epilogue.linesKo.join('\n'), {
      fontSize: '11.5px',
      color: '#f7eadc',
      lineSpacing: 7,
      wordWrap: { width: 650 },
    });

    // Final Clear Record & Rank Card
    const statsY = 330;
    this.add.rectangle(width / 2, statsY, 820, 136, 0x13091a, 0.9).setStrokeStyle(2, 0xc98a42);

    // Prominent Clear Rank Emblem on left
    const rankX = width / 2 - 318;
    this.add.circle(rankX, statsY, 46, 0x261029, 0.96).setStrokeStyle(3, 0xffd559);
    this.add
      .text(rankX, statsY - 26, 'CLEAR RANK', {
        fontSize: '9.5px',
        fontStyle: 'bold',
        color: '#e6c8a8',
        letterSpacing: 1,
      })
      .setOrigin(0.5);
    this.add
      .text(rankX, statsY + 8, rank, {
        fontSize: '42px',
        fontStyle: 'bold',
        color: rankColors[rank] ?? '#ffe866',
        stroke: '#290a14',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    const mins = Math.floor(this.resultData.elapsedSeconds / 60);
    const secs = Math.floor(this.resultData.elapsedSeconds % 60);
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

    const rows: Array<[string, string, string]> = [
      ['최종 점수 (TOTAL SCORE)', `${this.resultData.score.toLocaleString()} pts`, '#ffe27a'],
      ['최종 보유 금화 (GOLD)', `${this.resultData.gold.toLocaleString()} G`, '#f4c85d'],
      ['처치한 적 / 최대 콤보', `${this.resultData.kills} 체   ·   MAX ${this.resultData.maxCombo} HITS`, '#9ce6ff'],
      ['클리어 영웅 / 총 시간', `${cls.nameKo} (${cls.heroNameKo})   ·   ${timeStr}`, '#f5e4d7'],
    ];

    rows.forEach(([label, val, color], idx) => {
      const ry = statsY - 46 + idx * 28;
      this.add.text(width / 2 - 235, ry, label, { fontSize: '12px', color: '#cab3c0' });
      this.add
        .text(width / 2 + 382, ry, val, {
          fontSize: idx === 0 ? '15px' : '13px',
          fontStyle: 'bold',
          color,
        })
        .setOrigin(1, 0);
    });

    // Action Buttons: [처음부터 다시 플레이] / [타이틀 화면]
    const btnY = 446;
    this.addActionButton(
      width / 2 - 156,
      btnY,
      276,
      48,
      '처음부터 다시 플레이',
      '▶ 처음부터 다시 플레이',
      true,
      () => this.replayFromStart()
    );
    this.addActionButton(
      width / 2 + 156,
      btnY,
      276,
      48,
      '타이틀 화면 [Esc]',
      '▶ 타이틀 화면',
      false,
      () => this.returnToTitle()
    );

    this.add
      .text(width / 2, 496, 'THANK YOU FOR PLAYING 《붉은 일식의 성채》  |  ←/→ 선택 · Enter/J/Space/클릭 실행', {
        fontSize: '11px',
        color: '#e5d0be',
      })
      .setOrigin(0.5);

    this.refreshButtonVisuals();

    this.coopUnsubs = [];
    if (coopManager.isGuest()) {
      this.coopUnsubs.push(
        coopManager.on('from_host', ({ payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind === 'launch_stage') {
            this.transitioning = true;
            coopManager.partyCarryovers = payload.partyCarryovers;
            this.scene.start('Stage1Scene', { stageId: 'stage1', classId: this.resultData.classId });
          } else if (payload.kind === 'return_title') {
            this.transitioning = true;
            coopManager.disconnectToSolo(payload.reason);
            this.scene.start('TitleScene');
          }
        }),
        coopManager.on('host_left', ({ reason }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          this.transitioning = true;
          coopManager.disconnectNotice = reason;
          this.scene.start('TitleScene');
        })
      );
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const u of this.coopUnsubs) u();
      this.coopUnsubs = [];
    });
  }

  private computeFinalRank(): 'S' | 'A' | 'B' | 'C' {
    const score = this.resultData.score;
    const hpRatio = this.resultData.remainingHpRatio ?? 0;
    if (score >= 34000 || (score >= 22000 && hpRatio >= 0.45)) return 'S';
    if (score >= 20000 || (score >= 14000 && hpRatio >= 0.35)) return 'A';
    if (score >= 12000) return 'B';
    return 'C';
  }

  private addActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    baseText: string,
    focusedText: string,
    primary: boolean,
    onExecute: () => void
  ): void {
    const idx = this.actionButtons.length;
    const rect = this.add
      .rectangle(x, y, w, h, primary ? 0x3f1826 : 0x1c1228, 0.96)
      .setStrokeStyle(2, primary ? 0xf2c14e : 0x8a6494)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.setSelectedAction(idx, true))
      .on('pointerdown', () => onExecute());

    const label = this.add
      .text(x, y, baseText, {
        fontSize: '14.5px',
        fontStyle: 'bold',
        color: primary ? '#ffe699' : '#e8d8ee',
      })
      .setOrigin(0.5);

    this.actionButtons.push({ rect, label, baseText, focusedText, primary, onExecute });
  }

  private setSelectedAction(idx: number, playSfx: boolean): void {
    const clamped = (idx + this.actionButtons.length) % this.actionButtons.length;
    if (this.selectedAction === clamped) return;
    this.selectedAction = clamped;
    if (playSfx) soundEngine.playMenuTick();
    this.refreshButtonVisuals();
  }

  private refreshButtonVisuals(): void {
    this.actionButtons.forEach((btn, i) => {
      const focused = i === this.selectedAction;
      if (btn.primary) {
        btn.rect
          .setFillStyle(focused ? 0x5c2032 : 0x2b111e, 0.96)
          .setStrokeStyle(focused ? 3 : 2, focused ? 0xffe066 : 0x8c5c4a);
        btn.label.setText(focused ? btn.focusedText : btn.baseText).setColor(focused ? '#fff2aa' : '#dec4b8');
      } else {
        btn.rect
          .setFillStyle(focused ? 0x35204a : 0x1c1228, 0.96)
          .setStrokeStyle(focused ? 3 : 2, focused ? 0xc79eff : 0x6e5480);
        btn.label.setText(focused ? btn.focusedText : btn.baseText).setColor(focused ? '#ffffff' : '#d6c5df');
      }
    });
  }

  private replayFromStart(): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    if (coopManager.isHost()) {
      coopManager.partyCarryovers = {};
      coopManager.broadcastFromHost({ kind: 'launch_stage', stageId: 'stage1', partyCarryovers: {} });
    }
    this.scene.start('Stage1Scene', { stageId: 'stage1', classId: this.resultData.classId });
  }

  private returnToTitle(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.playMenuTick();
    if (coopManager.isHost()) {
      coopManager.broadcastFromHost({ kind: 'return_title', reason: '호스트가 타이틀 화면으로 이동했습니다.' });
    }
    if (coopManager.isCoop()) {
      coopManager.disconnectToSolo();
    }
    this.scene.start('TitleScene');
  }

  private toggleCrt(): void {
    const next = !Boolean(this.registry.get('crtEnabled'));
    this.registry.set('crtEnabled', next);
    const fx = getArcadePostFX(this.cameras.main);
    if (fx) fx.crtEnabled = next;
    soundEngine.playMenuTick();
  }

  public override update(time: number, delta: number): void {
    if (this.transitioning) return;
    const snap = this.inputMgr.sample(time);

    if (snap.crtTogglePressed) this.toggleCrt();
    if (snap.muteTogglePressed) soundEngine.toggleMute();

    if (this.inputLockMs > 0) {
      this.inputLockMs = Math.max(0, this.inputLockMs - Math.min(delta, 50));
      return;
    }
    if (this.navCooldownMs > 0) {
      this.navCooldownMs = Math.max(0, this.navCooldownMs - Math.min(delta, 50));
    }

    if (this.navCooldownMs <= 0) {
      if (snap.moveX < 0) {
        this.setSelectedAction(this.selectedAction - 1, true);
        this.navCooldownMs = 180;
      } else if (snap.moveX > 0) {
        this.setSelectedAction(this.selectedAction + 1, true);
        this.navCooldownMs = 180;
      }
    }

    if (snap.confirmPressed) {
      this.actionButtons[this.selectedAction]?.onExecute();
    } else if (snap.cancelPressed) {
      this.returnToTitle();
    }
  }
}
