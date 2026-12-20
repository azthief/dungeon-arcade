import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { CarryoverState, ClassId, RingItemId, StageResultData } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame } from '../graphics/PortraitUI';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import { createEndingCinematic, type CinematicPlayer } from '../intro/introController';
import { UI_FONT } from '../systems/BattleHud';
import { STAGE_DEFS } from '../data/stages';
import { createInitialRingSlots } from '../data/items';
import { difficultyConfig, isOneCoinClear, recordArcadeRunResult } from '../systems/ArcadeRun';
import { getBackgroundConfig, getExternalBackgroundKey, hasExternalBackground } from '../assets/AssetManifest';

const CLASS_EPILOGUES: Record<ClassId, [title: string, ...lines: string[]]> = {
  paladin: [
    '새벽의 서약',
    '아슈바엘이 쓰러지고 백 년 만에 태양의 성배가 제자리를 찾았다.',
    '바렌은 검을 나란히 세우고 쓰러진 전우들의 이름을 부르며 경례를 올렸다.',
    '산 아래 마을에 하나둘 불이 켜졌다. 이제 그가 지켜 낼 아침이었다.',
  ],
  mercenary: [
    '함께 가는 길',
    '왕좌가 무너지자 저주에 묶여 있던 전우들이 하나둘 모습을 드러냈다.',
    '익숙한 웃음소리가 멎을 때까지 카르그는 대도끼에 기대어 서 있었다.',
    '도끼를 언덕에 남겨 두고 고향으로 향하는 길, 품 안에서 인식표가 달그락거렸다.',
  ],
  witchhunter: [
    '남은 반쪽',
    '핏빛 고리가 사라진 하늘 아래, 실비아는 첨탑 난간에 올라섰다.',
    '그녀의 손에는 적월 교단의 인장이 반쪽만 남아 있었다.',
    '건너편 지붕에서 같은 문양이 번뜩이자 실비아는 망토를 펼치며 몸을 날렸다.',
  ],
  cleric: [
    '안식의 종소리',
    '아즈라엘 수녀가 두 손을 모으자 알현실을 떠돌던 망령들이 걸음을 멈췄다.',
    '천 년을 기다린 영혼들이 눈을 감았다. 수녀는 조용히 성물함을 닫았다.',
    '그녀가 수도원 문을 두드리자 오랫동안 잠잠하던 종이 울리기 시작했다.',
  ],
  mage: [
    '다섯 번째 별',
    '레오니스는 제자와 함께 그린 낡은 별자리를 펼쳤다.',
    '제자가 남겨 둔 빈자리에 작은 별 하나가 돌아왔다.',
    '“자, 이제 네가 길을 알려 다오.” 그는 별을 따라 고향으로 걸음을 옮겼다.',
  ],
};

interface EndingActionButton {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  text: string;
  onExecute: () => void;
}

export class EndingScene extends Phaser.Scene {
  private resultData!: StageResultData;
  private film?: CinematicPlayer;
  private inputMgr!: InputManager;
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private selectedAction = 0;
  private transitioning = false;
  private actionButtons: EndingActionButton[] = [];
  private coopUnsubs: Array<() => void> = [];
  private guestHint?: Phaser.GameObjects.Text;

  constructor() {
    super('EndingScene');
  }

  public init(data?: StageResultData): void {
    const finalStage = STAGE_DEFS.stage5;
    this.resultData = {
      stageId: finalStage.id,
      stageTitleKo: data?.stageTitleKo ?? finalStage.titleKo,
      bossNameKo: data?.bossNameKo ?? finalStage.bossNameKo,
      victory: true,
      classId: coopManager.getMyMember()?.classId ?? data?.classId ?? 'paladin',
      score: data?.score ?? 0,
      baseScore: data?.baseScore ?? data?.score ?? 0,
      clearBonus: data?.clearBonus ?? finalStage.clearBonusScore,
      hpBonus: data?.hpBonus ?? 0,
      bossGoldBonus: data?.bossGoldBonus ?? finalStage.bossGoldBonus,
      gold: data?.gold ?? 0,
      kills: data?.kills ?? 0,
      maxCombo: data?.maxCombo ?? 0,
      elapsedSeconds: data?.elapsedSeconds ?? 0,
      remainingHpRatio: data?.remainingHpRatio ?? 1,
      heroLevel: data?.heroLevel ?? data?.carryover?.heroLevel ?? 1,
      sunBellAwakened: data?.sunBellAwakened,
      difficulty: data?.difficulty ?? data?.carryover?.difficulty ?? 'normal',
      continuesUsed: data?.continuesUsed ?? data?.carryover?.continuesUsed ?? 0,
      dragonSlain: data?.dragonSlain ?? data?.carryover?.dragonSlain ?? false,
      carryover: data?.carryover,
    };
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.navCooldownMs = 0;
    this.selectedAction = 0;
    this.transitioning = false;
    this.actionButtons = [];
    this.guestHint = undefined;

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

    recordArcadeRunResult({
      classId: this.resultData.classId,
      difficulty: this.resultData.difficulty ?? 'normal',
      score: this.resultData.score,
      victory: true,
      finalClear: true,
      continuesUsed: this.resultData.continuesUsed ?? 0,
      dragonSlain: this.resultData.dragonSlain,
    });

    this.buildRecord();
    this.buildMenu();
    this.listenForParty();
    this.input.keyboard?.on('keydown', this.onMenuKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.transitioning = true;
      this.dismissFilm();
      this.input.keyboard?.off('keydown', this.onMenuKey, this);
      for (const unsub of this.coopUnsubs) unsub();
      this.coopUnsubs = [];
    });

    this.playFilm(true);
  }

  private onMenuKey(event: KeyboardEvent): void {
    if (this.film || this.transitioning || this.inputLockMs > 0) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    // Enter and Escape can be tapped and released between two Phaser frames.
    if (event.code === 'KeyO') this.playFilm();
    else if (event.code === 'Escape') this.returnToTitle();
    else if (event.code === 'Enter') this.actionButtons[this.selectedAction]?.onExecute();
  }

  private playFilm(afterVictory = false): void {
    if (this.film || this.transitioning) return;
    this.film = createEndingCinematic(this.resultData.classId, () => this.showRecord(), afterVictory);
    if (!this.film) {
      this.showRecord();
      return;
    }

    // Keep the scene alive for host messages while the movie owns input.
    soundEngine.stopBgm();
    this.cameras.main.setVisible(false);
    this.input.enabled = false;
    if (this.input.keyboard) {
      this.input.keyboard.resetKeys();
      this.input.keyboard.enabled = false;
    }
    this.film.start();
  }

  private dismissFilm(): void {
    if (!this.film) return;
    this.film.dispose();
    this.film = undefined;
    this.game.canvas.focus({ preventScroll: true });
  }

  private showRecord(): void {
    if (this.transitioning) return;
    this.dismissFilm();
    this.input.enabled = true;
    if (this.input.keyboard) {
      this.input.keyboard.resetKeys();
      this.input.keyboard.enabled = true;
    }
    this.inputLockMs = 360;
    this.navCooldownMs = 0;
    this.cameras.main.setVisible(true).fadeIn(340, 12, 5, 13);
    soundEngine.playBgm('ending');
  }

  private listenForParty(): void {
    if (!coopManager.isGuest()) return;
    this.coopUnsubs.push(
      coopManager.on('from_host', ({ payload }) => {
        if (!this.scene.isActive() || this.transitioning) return;
        if (payload.kind === 'launch_stage') {
          this.transitioning = true;
          this.dismissFilm();
          coopManager.partyCarryovers = payload.partyCarryovers;
          this.scene.start(STAGE_DEFS[payload.stageId].sceneKey, {
            stageId: payload.stageId,
            classId: this.resultData.classId,
            carryover: payload.partyCarryovers[coopManager.mySlot],
          });
        } else if (payload.kind === 'return_title') {
          coopManager.disconnectToSolo(payload.reason);
          this.hostDeparted();
        }
      }),
      coopManager.on('host_left', ({ reason }) => {
        if (!this.scene.isActive() || this.transitioning) return;
        coopManager.disconnectNotice = reason;
        this.hostDeparted();
      })
    );
  }

  private hostDeparted(): void {
    // A guest has earned the epilogue even if the host returned first.
    if (this.film) {
      this.guestHint?.setText('파티가 종료되었습니다. 엔딩을 다시 보거나 타이틀로 돌아갈 수 있습니다.');
      return;
    }
    this.transitioning = true;
    this.scene.start('TitleScene');
  }

  private text(x: number, y: number, value: string, size: number, color: string, bold = true) {
    return this.add.text(x, y, value, {
      fontFamily: UI_FONT,
      fontSize: size + 'px',
      resolution: 2,
      fontStyle: bold ? 'bold' : 'normal',
      color,
    }).setOrigin(0.5);
  }

  private buildRecord(): void {
    const result = this.resultData;
    const cls = CLASS_MAP[result.classId];
    const { width } = this.scale;
    const center = width / 2;
    const gold = 0xe6b875;
    const frame = this.add.graphics();

    // A single illuminated panel leaves the sunrise visible around the record.
    frame.fillStyle(0x160e1c, 0.92).fillRect(62, 96, 836, 298);
    frame.fillStyle(0x070914, 0.58).fillRect(63, 270, 834, 123);
    frame.lineStyle(1, gold, 0.9).strokeRect(62, 96, 836, 298);
    frame.lineStyle(1, gold, 0.38).lineBetween(82, 270, 878, 270);
    for (const x of [62, 898]) {
      for (const y of [96, 394]) {
        this.add.rectangle(x, y, 7, 7, gold).setAngle(45);
      }
    }

    frame.lineStyle(1, gold, 0.85).lineBetween(286, 29, 366, 29).lineBetween(594, 29, 674, 29);
    this.text(center, 29, 'D A W N   O V E R   T H E   C I T A D E L', 11, '#ffe6aa').setStroke('#230c15', 3);
    this.text(center, 61, '붉은 일식의 종언', 32, '#fff1cf').setStroke('#29101a', 5);

    createGothicPortraitFrame(this, {
      x: 156,
      y: 183,
      size: 126,
      classId: cls.id,
      accentColor: cls.accentColor,
      outerColor: gold,
      innerColor: cls.accentColor,
      glowAlpha: 0.3,
    });
    const name = this.text(250, 136, cls.heroNameKo, 23, '#ffe29c').setOrigin(0, 0.5);
    this.text(name.x + name.width + 18, 138, cls.nameKo, 15, '#e3c5b4').setOrigin(0, 0.5);
    const [title, ...lines] = CLASS_EPILOGUES[cls.id];
    this.text(867, 136, '「' + title + '」', 16, '#efd0a3').setOrigin(1, 0.5);
    lines.forEach((line, i) => {
      const text = this.text(250, 175 + i * 28, line, 16, '#faeede', false).setOrigin(0, 0.5);
      if (text.width > 622) text.setScale(622 / text.width);
    });

    const rank = this.computeFinalRank();
    const rankColors = { S: '#ffe87a', A: '#ffb36d', B: '#93e6ff', C: '#e0d0e8' };
    frame.fillStyle(0x281824).fillCircle(156, 332, 46);
    frame.lineStyle(1, gold, 0.9).strokeCircle(156, 332, 46).strokeCircle(156, 332, 42);
    this.text(156, 310, `LV.${result.heroLevel ?? 1}  등급`, 12, '#e6c8a8');
    this.text(156, 343, rank, 40, rankColors[rank]);
    const continues = result.continuesUsed ?? 0;
    const oneCoin = isOneCoinClear(true, continues);
    const diffCfg = difficultyConfig(result.difficulty ?? 'normal');
    const seals = [
      oneCoin ? '★ 1CC 달성' : `컨티뉴 ${continues}회`,
      diffCfg.labelKo,
      result.sunBellAwakened ? '☀ 태양의 종' : null,
      result.dragonSlain ? '🐉 용살자' : null,
    ].filter(Boolean);
    this.text(center, 279, seals.join('   ·   '), 12, oneCoin ? '#ffe87a' : '#d8c4dd');

    const time = Math.floor(result.elapsedSeconds);
    const duration = Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
    const party = coopManager.isCoop();
    const columns: Array<[number, string, string, string]> = [
      [306, party ? '파티 점수' : '최종 점수', result.score.toLocaleString('ko-KR'), '#ffe28b'],
      [470, party ? '내 금화' : '보유 금화', result.gold.toLocaleString('ko-KR'), '#efc47d'],
      [602, '처치 수', String(result.kills), '#faeede'],
      [706, '최대 콤보', String(result.maxCombo), '#9fe7ff'],
      [816, '클리어 시간', duration, '#faeede'],
    ];
    frame.lineStyle(1, 0xcf9c77, 0.25);
    for (const x of [392, 548, 654, 758]) frame.lineBetween(x, 302, x, 363);
    columns.forEach(([x, label, value, color], i) => {
      this.text(x, 312, label, 14, '#d8bdaf');
      const number = this.text(x, 348, value, i === 0 ? 29 : 22, color);
      const maxWidth = i === 0 ? 156 : i === 1 ? 134 : 92;
      if (number.width > maxWidth) number.setScale(maxWidth / number.width);
    });
  }

  private buildMenu(): void {
    const guest = coopManager.isGuest();
    if (!guest) this.addActionButton(210, '2회차 루프 출정 (계승)', () => this.replayFromStart());
    this.addActionButton(guest ? 345 : 480, '엔딩 다시 보기   [O]', () => this.playFilm());
    this.addActionButton(guest ? 615 : 750, '타이틀 화면   [Esc]', () => this.returnToTitle());
    this.refreshButtonVisuals();

    if (guest) {
      this.guestHint = this.text(480, 487, '호스트가 새 여정을 시작하면 함께 출발합니다.', 14, '#aeecff').setStroke('#1a0c18', 3);
    }
    this.text(480, guest ? 511 : 501, '←  →  선택      Enter / J / Space  결정      M  소리', 13, '#fae6d6')
      .setStroke('#1a0c18', 3);
  }

  private addActionButton(x: number, text: string, onExecute: () => void): void {
    const idx = this.actionButtons.length;
    const rect = this.add.rectangle(x, 443, 250, 48, 0x1c1228, 0.96)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.setSelectedAction(idx))
      .on('pointerdown', () => {
        if (!this.film && !this.transitioning && this.inputLockMs <= 0) onExecute();
      });
    const label = this.text(x, 443, text, 16, '#efe0d3');
    this.actionButtons.push({ rect, label, text, onExecute });
  }

  private setSelectedAction(idx: number): void {
    const next = (idx + this.actionButtons.length) % this.actionButtons.length;
    if (this.selectedAction === next || this.film || this.transitioning) return;
    this.selectedAction = next;
    soundEngine.playMenuTick();
    this.refreshButtonVisuals();
  }

  private refreshButtonVisuals(): void {
    this.actionButtons.forEach((btn, i) => {
      const focused = i === this.selectedAction;
      btn.rect
        .setFillStyle(focused ? 0x652236 : 0x1b1123, 0.96)
        .setStrokeStyle(focused ? 2 : 1, focused ? 0xffdb85 : 0xa98376);
      btn.label.setText(focused ? '▶  ' + btn.text : btn.text).setColor(focused ? '#ffecae' : '#efe0d3');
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

  private replayFromStart(): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    const cls = CLASS_MAP[this.resultData.classId];
    const carry = this.resultData.carryover;
    const defaultRings = (c: typeof cls): Array<{ id: RingItemId; count: number }> =>
      createInitialRingSlots(c).map((s) => ({ id: s.id as RingItemId, count: s.count }));
    const loopCarry: CarryoverState = carry
      ? {
          ...carry,
          hp: carry.maxHp,
          score: 0,
          kills: 0,
          maxCombo: 0,
          elapsedSeconds: 0,
          ringSlots: defaultRings(cls),
          difficulty: 'loop2',
          continuesUsed: 0,
          dragonSlain: false,
        }
      : {
          classId: cls.id,
          hp: cls.stats.hp,
          maxHp: cls.stats.hp,
          score: 0,
          gold: 500,
          kills: 0,
          maxCombo: 0,
          elapsedSeconds: 0,
          ringSlots: defaultRings(cls),
          difficulty: 'loop2',
          continuesUsed: 0,
          dragonSlain: false,
        };
    if (coopManager.isHost()) {
      const partyCarryovers: Record<number, CarryoverState> = {};
      for (const m of coopManager.getMembers()) {
        const mc = coopManager.partyCarryovers[m.slot];
        const mCls = CLASS_MAP[m.classId];
        partyCarryovers[m.slot] = mc
          ? {
              ...mc,
              hp: mc.maxHp,
              score: 0,
              kills: 0,
              maxCombo: 0,
              elapsedSeconds: 0,
              ringSlots: defaultRings(mCls),
              difficulty: 'loop2',
              continuesUsed: 0,
              dragonSlain: false,
            }
          : {
              ...loopCarry,
              classId: m.classId,
              hp: mCls.stats.hp,
              maxHp: mCls.stats.hp,
              ringSlots: defaultRings(mCls),
            };
      }
      coopManager.partyCarryovers = partyCarryovers;
      coopManager.broadcastFromHost({ kind: 'launch_stage', stageId: 'stage1', partyCarryovers });
    }
    this.scene.start('Stage1Scene', {
      stageId: 'stage1',
      classId: this.resultData.classId,
      carryover: loopCarry,
      difficulty: 'loop2',
    });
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
    if (this.transitioning || this.film) return;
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
        this.setSelectedAction(this.selectedAction - 1);
        this.navCooldownMs = 180;
      } else if (snap.moveX > 0) {
        this.setSelectedAction(this.selectedAction + 1);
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
