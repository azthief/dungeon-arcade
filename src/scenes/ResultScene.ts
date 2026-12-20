import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { STAGE_DEFS } from '../data/stages';
import { difficultyConfig, isOneCoinClear, recordArcadeRunResult } from '../systems/ArcadeRun';
import { StageDestination, StageId, StageResultData } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame, hasPortraitTexture } from '../graphics/PortraitUI';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import { getExternalBackgroundKey, hasExternalBackground, resolveFighterSprite } from '../assets/AssetManifest';

interface ResultActionButton {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  baseText: string;
  focusedText: string;
  primary?: boolean;
  onExecute: () => void;
}

export class ResultScene extends Phaser.Scene {
  private resultData!: StageResultData;
  private inputMgr!: InputManager;
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private selectedAction = 0;
  private transitioning = false;
  private actionButtons: ResultActionButton[] = [];
  private coopUnsubs: Array<() => void> = [];

  constructor() {
    super('ResultScene');
  }

  public init(data?: StageResultData): void {
    const stageId: StageId = data?.stageId ?? 'stage1';
    const def = STAGE_DEFS[stageId];
    this.resultData = {
      stageId,
      stageTitleKo: data?.stageTitleKo ?? def.titleKo,
      bossNameKo: data?.bossNameKo ?? def.bossNameKo,
      victory: data?.victory ?? false,
      classId: data?.classId ?? 'paladin',
      score: data?.score ?? 0,
      baseScore: data?.baseScore ?? data?.score ?? 0,
      clearBonus: data?.clearBonus ?? 0,
      hpBonus: data?.hpBonus ?? 0,
      bossGoldBonus: data?.bossGoldBonus ?? 0,
      gold: data?.gold ?? 0,
      kills: data?.kills ?? 0,
      maxCombo: data?.maxCombo ?? 0,
      elapsedSeconds: data?.elapsedSeconds ?? 0,
      remainingHpRatio: data?.remainingHpRatio ?? 0,
      heroLevel: data?.heroLevel ?? data?.carryover?.heroLevel ?? 1,
      sunBellAwakened: data?.sunBellAwakened,
      difficulty: data?.difficulty ?? data?.carryover?.difficulty ?? 'normal',
      continuesUsed: data?.continuesUsed ?? data?.carryover?.continuesUsed ?? 0,
      dragonSlain: data?.dragonSlain ?? data?.carryover?.dragonSlain ?? false,
      dragonLairVictory: data?.dragonLairVictory,
      carryover: data?.carryover,
    };
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.inputLockMs = 520;
    this.navCooldownMs = 0;
    this.selectedAction = 0;
    this.transitioning = false;
    this.actionButtons = [];

    const stageId: StageId = this.resultData.stageId ?? 'stage1';
    const def = STAGE_DEFS[stageId];
    const victory = this.resultData.victory;
    const isDragonClear = Boolean(victory && this.resultData.dragonLairVictory);
    const isStage1Clear = !isDragonClear && victory && stageId === 'stage1';
    const isStage2Clear = !isDragonClear && victory && (stageId === 'stage2a' || stageId === 'stage2b');
    const isStage3Clear = !isDragonClear && victory && stageId === 'stage3';
    const isStage4Clear = !isDragonClear && victory && (stageId === 'stage4' || stageId === 'stage4b');
    const diff = this.resultData.difficulty ?? 'normal';
    const continues = this.resultData.continuesUsed ?? 0;
    recordArcadeRunResult({
      classId: this.resultData.classId,
      difficulty: diff,
      score: this.resultData.score,
      victory,
      finalClear: false,
      continuesUsed: continues,
      dragonSlain: this.resultData.dragonSlain,
    });

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = victory ? 0.1 : 0.45;
        fx.setThemeColors(def.lightColorRgb, def.vignetteColorRgb);
      }
    }

    soundEngine.playBgm(victory ? 'victory' : 'title');

    if (hasExternalBackground(this, stageId)) {
      this.add.image(width / 2, height / 2, getExternalBackgroundKey(stageId)).setDisplaySize(width, height);
    } else {
      this.add.image(width / 2, 170, def.skyKey).setDisplaySize(width, 340);
    }
    this.add.rectangle(width / 2, height / 2, width, height, 0x0b040c, 0.78);

    const cls = CLASS_MAP[this.resultData.classId];

    // Header badge & main title
    const diffCfg = difficultyConfig(diff);
    const clearTag = isOneCoinClear(victory, continues) ? ' · 1CC' : continues > 0 ? ` · CONT ${continues}` : '';
    const headerBadge = isDragonClear
      ? `HIDDEN LAIR CLEAR · ${diffCfg.badgeText}${clearTag}`
      : victory
        ? `${def.stageCode} CLEAR · ${diffCfg.badgeText}${clearTag}`
        : `GAME OVER — ${def.stageCode} · ${diffCfg.badgeText}`;
    const mainTitle = isDragonClear
      ? '홍련의 고룡 신나스 토벌!'
      : victory
        ? `${this.resultData.bossNameKo ?? def.bossNameKo} 격파!`
        : `${this.resultData.stageTitleKo ?? def.titleKo}에서 쓰러졌습니다`;

    this.add
      .text(width / 2, 38, headerBadge, {
        fontSize: '16px',
        fontStyle: 'bold',
        color: victory ? '#ffd46b' : '#ff4d63',
        letterSpacing: 5,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 76, mainTitle, {
        fontSize: '29px',
        fontStyle: 'bold',
        color: victory ? '#fff2cc' : '#ffccd2',
        stroke: '#290711',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    // Main Summary Box
    const summaryY = victory ? 206 : 254;
    const summaryH = victory ? 200 : 226;
    this.add
      .rectangle(width / 2, summaryY, 660, summaryH, 0x160b19, 0.94)
      .setStrokeStyle(2, victory ? 0xd9a648 : 0x99263c);

    // Hero portrait frame + mini sprite accent + Rank badge (on victory)
    const heroColX = width / 2 - 234;
    const art = resolveFighterSprite(this, `hero_${cls.id}`);
    const pose = `${art.textureKey}_${victory ? 'magic' : 'hurt'}`;
    const drawFighter = (x: number, y: number, height: number) => {
      const figure = this.add.sprite(x, y, art.textureKey, 0)
        .setOrigin(art.originX, art.originY)
        .setScale(art.scale * height / Math.max(1, art.displayHeight));
      if (!art.isSingleFrame && this.anims.exists(pose)) figure.play(pose);
    };
    if (hasPortraitTexture(this, cls.id)) {
      if (victory) {
        const rank = this.computeClearRank();
        const rankColors: Record<string, string> = { S: '#ffe66d', A: '#ff9f5a', B: '#8ce0ff', C: '#d4c4d9' };
        this.add
          .text(heroColX, summaryY - 78, `RANK ${rank}`, {
            fontSize: '19px',
            fontStyle: 'bold',
            color: rankColors[rank] ?? '#ffe66d',
            stroke: '#260812',
            strokeThickness: 4,
          })
          .setOrigin(0.5);

        createGothicPortraitFrame(this, {
          x: heroColX,
          y: summaryY - 6,
          size: 102,
          classId: cls.id,
          accentColor: cls.accentColor,
          outerColor: 0xf0c762,
          innerColor: cls.accentColor,
          glowAlpha: 0.3,
          cornerSize: 6,
        });
      } else {
        createGothicPortraitFrame(this, {
          x: heroColX,
          y: summaryY - 14,
          size: 108,
          classId: cls.id,
          accentColor: 0x9e3046,
          outerColor: 0x8f7a88,
          innerColor: 0xa64458,
          glowAlpha: 0.16,
          cornerSize: 6,
          tint: 0xb595a0,
          alpha: 0.92,
        });
      }

      drawFighter(heroColX + 46, summaryY + (victory ? 46 : 42), 66);

      this.add
        .text(heroColX, summaryY + (victory ? 63 : 60), cls.nameKo, {
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: cls.accentHex,
        })
        .setOrigin(0.5);

      this.add
        .text(heroColX, summaryY + (victory ? 80 : 78), cls.heroNameKo, {
          fontSize: '10.5px',
          color: '#d9c6d2',
        })
        .setOrigin(0.5);
    } else {
      drawFighter(heroColX, summaryY + 36, 97);

      this.add
        .text(heroColX, summaryY + 60, `${cls.nameKo}`, {
          fontSize: '12px',
          fontStyle: 'bold',
          color: cls.accentHex,
        })
        .setOrigin(0.5);

      if (victory) {
        const rank = this.computeClearRank();
        const rankColors: Record<string, string> = { S: '#ffe66d', A: '#ff9f5a', B: '#8ce0ff', C: '#d4c4d9' };
        this.add
          .text(heroColX, summaryY - 74, `RANK ${rank}`, {
            fontSize: '20px',
            fontStyle: 'bold',
            color: rankColors[rank] ?? '#ffe66d',
            stroke: '#260812',
            strokeThickness: 4,
          })
          .setOrigin(0.5);
      }
    }

    const mins = Math.floor(this.resultData.elapsedSeconds / 60);
    const secs = Math.floor(this.resultData.elapsedSeconds % 60);
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

    const clearBonus = this.resultData.clearBonus ?? 0;
    const hpBonus = this.resultData.hpBonus ?? 0;
    const bossGoldBonus = this.resultData.bossGoldBonus ?? 0;
    const totalBonus = clearBonus + hpBonus;

    const lv = this.resultData.heroLevel ?? 1;
    const modeLabel = `[${diffCfg.labelKo}] ${continues === 0 ? '1CC 진행' : `컨티뉴 ${continues}회`}`;
    const placeLabel = isDragonClear ? 'HIDDEN 용의 둥지' : `${def.stageCode} ${def.titleKo}`;
    const rows: Array<[string, string, string]> = victory
      ? [
          ['영웅 / 클리어 구역', `LV.${lv} ${cls.nameKo} · ${placeLabel} · ${modeLabel}`, '#f7ead9'],
          [
            '스테이지 클리어 보상',
            `+${clearBonus.toLocaleString()} (클리어) / +${hpBonus.toLocaleString()} (잔여 HP)`,
            '#96f0ff',
          ],
          ['누적 점수 (TOTAL SCORE)', `${this.resultData.score.toLocaleString()} pts (+${totalBonus.toLocaleString()})`, '#ffe07a'],
          [
            '보유 금화 (GOLD)',
            bossGoldBonus > 0
              ? `${this.resultData.gold.toLocaleString()} G (보스 전리품 +${bossGoldBonus} G)`
              : `${this.resultData.gold.toLocaleString()} G`,
            '#f4c85d',
          ],
          ['처치 / 최대 콤보', `${this.resultData.kills} 체  ·  MAX ${this.resultData.maxCombo} HITS`, '#f7ead9'],
          ['누적 시간 (TIME)', timeStr, '#e3d1dc'],
        ]
      : [
          ['선택 직업', `LV.${lv} ${cls.nameKo} (${cls.heroNameKo}) · ${modeLabel}`, '#f7ead9'],
          ['최종 점수 (SCORE)', `${this.resultData.score.toLocaleString()} pts`, '#ffe07a'],
          ['획득 금화 (GOLD)', `${this.resultData.gold.toLocaleString()} G`, '#f4c85d'],
          ['처치한 적 (SLAIN)', `${this.resultData.kills} 체`, '#f7ead9'],
          ['최대 콤보 (MAX COMBO)', `${this.resultData.maxCombo} HITS`, '#f7ead9'],
          ['전투 시간 (TIME)', timeStr, '#e3d1dc'],
        ];

    const rowStartY = summaryY - summaryH / 2 + 20;
    const rowStep = victory ? 27 : 31;
    rows.forEach(([label, val, valColor], idx) => {
      const ry = rowStartY + idx * rowStep;
      this.add.text(width / 2 - 142, ry, label, { fontSize: '12px', color: '#bda6b2' });
      this.add
        .text(width / 2 + 306, ry, val, {
          fontSize: idx === 2 && victory ? '14px' : '12.5px',
          fontStyle: 'bold',
          color: valColor,
        })
        .setOrigin(1, 0);
    });

    // Next Chapter Banner Card (Victory only)
    if (isDragonClear) {
      const nextY = 362;
      this.add.rectangle(width / 2, nextY, 660, 82, 0x280d12, 0.94).setStrokeStyle(1.5, 0xffaa44);
      this.add
        .text(width / 2, nextY - 22, 'DRAGON SLAYER — 고룡의 보물과 축복을 품고 STAGE 5 최종 결전으로!', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffe278',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 4,
          '용살자의 축복 (공격력 +15%) · 고룡의 보물 (+2,500 G · 여명의 전설 무기) 계승 완료!',
          { fontSize: '11px', color: '#ffe5d0' }
        )
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 24,
          '이제 일식의 군주 아슈바엘이 기다리는 심연의 알현실로 출정할 수 있습니다.',
          { fontSize: '10.5px', color: '#9ce6ff' }
        )
        .setOrigin(0.5);
    } else if (isStage1Clear) {
      const nextY = 362;
      this.add.rectangle(width / 2, nextY, 660, 82, 0x1b0d1f, 0.94).setStrokeStyle(1.5, 0xd4a454);

      this.add
        .text(width / 2, nextY - 26, 'NEXT CHAPTER — 행상인 상점 & STAGE 2 분기 루트 개방!', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffdf78',
          letterSpacing: 1,
        })
        .setOrigin(0.5);

      // Route A preview
      this.add.rectangle(width / 2 - 160, nextY + 11, 304, 40, 0x101c2b, 0.95).setStrokeStyle(1.2, 0x4cf0ff);
      this.add
        .text(width / 2 - 160, nextY + 2, 'ROUTE 2A · 지하 납골당 (Catacombs)', {
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#9ce6ff',
        })
        .setOrigin(0.5);
      this.add
        .text(width / 2 - 160, nextY + 19, '성화 화로 · 뼈 무더기 · 네크로맨서 리치', {
          fontSize: '10px',
          color: '#bdd8e6',
        })
        .setOrigin(0.5);

      // Route B preview
      this.add.rectangle(width / 2 + 160, nextY + 11, 304, 40, 0x240a16, 0.95).setStrokeStyle(1.2, 0xff5a78);
      this.add
        .text(width / 2 + 160, nextY + 2, 'ROUTE 2B · 핏빛 수도원 (Crimson Cloister)', {
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#ff96aa',
        })
        .setOrigin(0.5);
      this.add
        .text(width / 2 + 160, nextY + 19, '피 제단 파괴 · 샹들리에 · 보스: 혈거미 여왕 카밀라', {
          fontSize: '10px',
          color: '#e6bec8',
        })
        .setOrigin(0.5);
    } else if (isStage2Clear) {
      const nextY = 362;
      this.add.rectangle(width / 2, nextY, 660, 82, 0x240f0c, 0.94).setStrokeStyle(1.5, 0xff8c2e);

      this.add
        .text(width / 2, nextY - 22, 'NEXT CHAPTER — 행상인 상점 & STAGE 3 「피의 용광로 (BLOOD FOUNDRY)」 개방!', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffbe66',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 4,
          '용암 컨베이어 · 증기 밸브 · 벽면형 보스 「용광로 거수 이그니스 (양손 파괴→노심 개방)」!',
          {
            fontSize: '11px',
            color: '#f5dec9',
          }
        )
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 24,
          '행상인 상점에서 장비와 비급을 정비한 뒤 HP·골드·무기를 그대로 계승해 STAGE 3로 출정하세요!',
          {
            fontSize: '10.5px',
            color: '#9ce6ff',
          }
        )
        .setOrigin(0.5);
    } else if (isStage3Clear) {
      const nextY = 362;
      this.add.rectangle(width / 2, nextY, 660, 82, 0x0d1b2e, 0.94).setStrokeStyle(1.5, 0x62d8ff);

      this.add
        .text(width / 2, nextY - 22, 'NEXT CHAPTER — 행상인 상점 & STAGE 4 갈림길 개방!', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#9cf4ff',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 4,
          '4A 폭풍의 첨탑 다리 · 해골룡 베스페르　　　 4B 마안의 공중 회랑 · 비홀더 오시안',
          {
            fontSize: '11px',
            color: '#e0f4ff',
          }
        )
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 24,
          '상점에서 정비한 뒤 알현실로 이어지는 두 길 중 하나를 고르세요.',
          {
            fontSize: '10.5px',
            color: '#ffe082',
          }
        )
        .setOrigin(0.5);
    } else if (isStage4Clear) {
      const nextY = 362;
      this.add.rectangle(width / 2, nextY, 660, 82, 0x1b081a, 0.94).setStrokeStyle(1.5, 0xff4275);

      this.add
        .text(width / 2, nextY - 22, 'FINAL CHAPTER — 최종 행상인 상점 & STAGE 5 「심연의 알현실」 개방!', {
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ff8da8',
          letterSpacing: 1,
        })
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 4,
          '붉은 일식 심판 & 태양 안전지대 · 최종 보스 「일식의 군주 아슈바엘 (마룡 각성)」 강림!',
          {
            fontSize: '11px',
            color: '#f2d9e6',
          }
        )
        .setOrigin(0.5);
      this.add
        .text(
          width / 2,
          nextY + 24,
          '최종 상점에서 장비와 보급품을 완비하고 모든 능력치를 계승해 심연의 알현실로 진격하세요!',
          {
            fontSize: '10.5px',
            color: '#ffe082',
          }
        )
        .setOrigin(0.5);
    }

    // Build context-aware Action Buttons
    const btnY = victory ? 454 : 440;
    if (isDragonClear) {
      this.addActionButton(
        width / 2 - 222,
        btnY,
        290,
        46,
        '최종 결전: Stage 5 심연의 알현실',
        '▶ 최종 결전: Stage 5 심연의 알현실',
        true,
        () => this.proceedToStage5WithCarryover()
      );
      this.addActionButton(width / 2 + 58, btnY, 204, 46, '홍련룡 다시 도전', '▶ 홍련룡 다시 도전', false, () =>
        this.retryDragonLair()
      );
      this.addActionButton(width / 2 + 258, btnY, 166, 46, '타이틀 [Esc]', '▶ 타이틀', false, () =>
        this.returnToTitle()
      );
    } else if (isStage1Clear) {
      this.addActionButton(
        width / 2 - 222,
        btnY,
        280,
        46,
        '다음 스테이지 (상점 & 분기)',
        '▶ 다음 스테이지 (상점 & 분기)',
        true,
        () => this.proceedToMerchantAndBranch('stage2_branch', stageId)
      );
      this.addActionButton(width / 2 + 54, btnY, 212, 46, 'Stage 1 다시 플레이', '▶ Stage 1 다시 플레이', false, () =>
        this.startStage('stage1')
      );
      this.addActionButton(width / 2 + 258, btnY, 166, 46, '타이틀 [Esc]', '▶ 타이틀', false, () => this.returnToTitle());
    } else if (isStage2Clear) {
      const altStage: StageId = stageId === 'stage2a' ? 'stage2b' : 'stage2a';
      const altLabel = altStage === 'stage2b' ? 'Stage 2B 수도원 도전' : 'Stage 2A 납골당 도전';
      this.addActionButton(
        width / 2 - 222,
        btnY,
        282,
        46,
        '다음 스테이지 (상점 & Stage 3)',
        '▶ 다음 (상점 & Stage 3)',
        true,
        () => this.proceedToMerchantAndBranch('stage3', stageId)
      );
      this.addActionButton(width / 2 + 54, btnY, 210, 46, altLabel, `▶ ${altLabel}`, false, () =>
        this.startStage(altStage)
      );
      this.addActionButton(width / 2 + 258, btnY, 166, 46, '타이틀 [Esc]', '▶ 타이틀', false, () =>
        this.returnToTitle()
      );
    } else if (isStage3Clear) {
      this.addActionButton(
        width / 2 - 222,
        btnY,
        290,
        46,
        '다음 (상점 & Stage 4 갈림길)',
        '▶ 상점 & Stage 4 갈림길',
        true,
        () => this.proceedToMerchantAndBranch('stage4_branch', stageId)
      );
      this.addActionButton(width / 2 + 58, btnY, 204, 46, 'Stage 3 다시 도전', '▶ Stage 3 다시 도전', false, () =>
        this.startStage('stage3')
      );
      this.addActionButton(width / 2 + 258, btnY, 166, 46, '타이틀 [Esc]', '▶ 타이틀', false, () =>
        this.returnToTitle()
      );
    } else if (isStage4Clear) {
      this.addActionButton(
        width / 2 - 222,
        btnY,
        290,
        46,
        '다음 (최종 상점 & Stage 5)',
        '▶ 최종 상점 & Stage 5',
        true,
        () => this.proceedToMerchantAndBranch('stage5', stageId)
      );
      this.addActionButton(width / 2 + 58, btnY, 204, 46, 'Stage 4 다시 도전', '▶ Stage 4 다시 도전', false, () =>
        this.startStage(stageId)
      );
      this.addActionButton(width / 2 + 258, btnY, 166, 46, '타이틀 [Esc]', '▶ 타이틀', false, () =>
        this.returnToTitle()
      );
    } else {
      this.addActionButton(width / 2 - 140, btnY, 252, 46, '다시 플레이', '▶ 다시 플레이 [Enter/Space]', true, () =>
        this.startStage(stageId)
      );
      this.addActionButton(
        width / 2 + 140,
        btnY,
        248,
        46,
        '직업 변경 (타이틀) [Esc]',
        '▶ 직업 변경 (타이틀)',
        false,
        () => this.returnToTitle()
      );
    }

    // Input guide hint
    this.add
      .text(
        width / 2,
        btnY + 38,
        '←/→ 선택  |  Enter / J / Z / Space / 클릭: 실행  |  Esc / L / C: 타이틀(직업 변경)',
        {
          fontSize: '11px',
          color: '#cab7c2',
        }
      )
      .setOrigin(0.5);

    this.refreshButtonVisuals();

    // Co-op synchronization for ResultScene
    this.coopUnsubs = [];
    if (coopManager.isGuest()) {
      this.add
        .text(width / 2, btnY - 36, '🌐 CO-OP 게스트: 호스트가 다음 단계(상점/재도전)를 선택하면 함께 이동합니다...', {
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: 'rgba(14, 24, 38, 0.9)',
          padding: { x: 10, y: 4 },
        })
        .setOrigin(0.5);

      this.coopUnsubs.push(
        coopManager.on('from_host', ({ payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind === 'open_shop') {
            this.transitioning = true;
            coopManager.partyCarryovers = payload.partyCarryovers;
            this.scene.start('StageTransitionScene', {
              carryover: payload.partyCarryovers[coopManager.mySlot] ?? this.resultData.carryover,
              nextDestination: payload.nextDestination,
              fromStageId: payload.fromStageId,
            });
          } else if (payload.kind === 'launch_stage') {
            this.transitioning = true;
            coopManager.partyCarryovers = payload.partyCarryovers;
            const d = STAGE_DEFS[payload.stageId] ?? STAGE_DEFS.stage1;
            this.scene.start(d.sceneKey, {
              stageId: d.id,
              classId: this.resultData.classId,
              carryover: payload.partyCarryovers[coopManager.mySlot],
            });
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
      .rectangle(x, y, w, h, primary ? 0x3b1424 : 0x1b1224, 0.96)
      .setStrokeStyle(2, primary ? 0xf2c14e : 0x7c5b75)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.setSelectedAction(idx, true))
      .on('pointerdown', () => onExecute());

    const label = this.add
      .text(x, y, baseText, {
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: primary ? '#ffe699' : '#e3d1dc',
      })
      .setOrigin(0.5);

    this.actionButtons.push({ rect, label, baseText, focusedText, primary, onExecute });
  }

  private computeClearRank(): 'S' | 'A' | 'B' | 'C' {
    const score = this.resultData.score;
    const hpRatio = this.resultData.remainingHpRatio ?? 0;
    const isStage3 = this.resultData.stageId === 'stage3';
    const isStage2 = this.resultData.stageId === 'stage2a' || this.resultData.stageId === 'stage2b';
    const sThresh = isStage3 ? 28000 : isStage2 ? 20000 : 12000;
    const aThresh = isStage3 ? 20000 : isStage2 ? 14000 : 9000;
    const bThresh = isStage3 ? 13500 : isStage2 ? 9500 : 6500;
    if (score >= sThresh && hpRatio >= 0.5) return 'S';
    if (score >= aThresh) return 'A';
    if (score >= bThresh) return 'B';
    return 'C';
  }

  private setSelectedAction(idx: number, playSfx: boolean): void {
    const clamped = (idx + this.actionButtons.length) % this.actionButtons.length;
    if (this.selectedAction === clamped) return;
    this.selectedAction = clamped;
    if (playSfx) {
      soundEngine.playMenuTick();
    }
    this.refreshButtonVisuals();
  }

  private refreshButtonVisuals(): void {
    this.actionButtons.forEach((btn, i) => {
      const focused = i === this.selectedAction;
      if (btn.primary) {
        btn.rect
          .setFillStyle(focused ? 0x521930 : 0x260f1c, 0.96)
          .setStrokeStyle(focused ? 3 : 2, focused ? 0xffd559 : 0x7a4858);
        btn.label.setText(focused ? btn.focusedText : btn.baseText).setColor(focused ? '#ffeb99' : '#d9c0c8');
      } else {
        btn.rect
          .setFillStyle(focused ? 0x311d42 : 0x1b1224, 0.96)
          .setStrokeStyle(focused ? 3 : 2, focused ? 0xb591ff : 0x6b5075);
        btn.label.setText(focused ? btn.focusedText : btn.baseText).setColor(focused ? '#f5e6ff' : '#d6c5d6');
      }
    });
  }

  private proceedToMerchantAndBranch(
    nextDestination: StageDestination = 'stage2_branch',
    fromStageId: StageId = 'stage1'
  ): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    if (coopManager.isHost()) {
      coopManager.broadcastFromHost({
        kind: 'open_shop',
        nextDestination,
        fromStageId,
        partyCarryovers: coopManager.partyCarryovers,
      });
    }
    this.scene.start('StageTransitionScene', {
      carryover: this.resultData.carryover,
      nextDestination,
      fromStageId,
    });
  }

  private proceedToStage5WithCarryover(): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    if (coopManager.isHost()) {
      coopManager.broadcastFromHost({
        kind: 'launch_stage',
        stageId: 'stage5',
        partyCarryovers: coopManager.partyCarryovers,
      });
    }
    this.scene.start('Stage5Scene', {
      stageId: 'stage5',
      classId: this.resultData.classId,
      carryover: this.resultData.carryover,
      difficulty: this.resultData.difficulty,
    });
  }

  private retryDragonLair(): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    if (coopManager.isHost()) {
      coopManager.partyCarryovers = {};
      coopManager.broadcastFromHost({ kind: 'launch_dragon_lair', partyCarryovers: {} });
    }
    this.scene.start('DragonLairScene', {
      stageId: 'stage3',
      classId: this.resultData.classId,
      difficulty: this.resultData.difficulty,
    });
  }

  private startStage(stageId: StageId): void {
    if (this.transitioning || coopManager.isGuest()) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    if (coopManager.isHost()) {
      coopManager.partyCarryovers = {};
      coopManager.broadcastFromHost({
        kind: 'launch_stage',
        stageId,
        partyCarryovers: {},
      });
    }
    const def = STAGE_DEFS[stageId];
    this.scene.start(def.sceneKey, {
      stageId,
      classId: this.resultData.classId,
      difficulty: this.resultData.difficulty,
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
