import Phaser from 'phaser';
import { CLASS_MAP } from '../data/classes';
import { getWeaponDisplayName, WEAPON_MAP } from '../data/weapons';
import { getClassSkill } from '../data/skills';
import { CarryoverState, RingItemId, StageId } from '../types/game';
import { ARCADE_PIPELINE_KEY, getArcadePostFX } from '../graphics/Pipelines';
import { createGothicPortraitFrame } from '../graphics/PortraitUI';
import { InputManager } from '../systems/InputManager';
import { soundEngine } from '../audio/SoundEngine';
import { coopManager } from '../net/CoopManager';
import {
  applyIconToImage,
  getExternalBackgroundKey,
  hasExternalBackground,
  resolveFighterSprite,
} from '../assets/AssetManifest';
import {
  BranchVoteResult,
  decideStage2Branch,
  Stage2BranchId,
  TransitionMemberStatus,
  TransitionSyncPayload,
} from '../net/CoopProtocol';

import { UI_FONT } from '../systems/BattleHud';
import { merchantArt } from '../graphics/MerchantStall';
import {
  MERCHANT_STAGES,
  MERCHANTS,
  merchantStage,
  nextStall,
  prepareShopState,
  offerDetails,
  purchaseOffer,
  quoteOffer,
  shopCatalog,
  type MerchantStage,
  type ShopOffer,
  type ShopTab,
} from '../data/merchant';

export class StageTransitionScene extends Phaser.Scene {
  private carryover!: CarryoverState;
  private nextDestination: 'stage2_branch' | 'stage3' | 'stage4' | 'stage5' = 'stage2_branch';
  private catalog!: Record<ShopTab, ShopOffer[]>;
  private browsing = false;
  private fromStageId: MerchantStage = 'stage1';
  private inputMgr!: InputManager;
  private mode: 'shop' | 'branch' = 'shop';
  private activeTab: ShopTab = 'combat';
  private shopFocusIdx = 0; // 0..(offers.length-1) = offers, offers.length = proceed button
  private branchFocusIdx: 0 | 1 | 2 = 0; // stage2_branch: 0=2A, 1=2B, 2=back; stage3: 0=launch Stage3, 2=back
  private inputLockMs = 0;
  private navCooldownMs = 0;
  private transitioning = false;
  private keyR?: Phaser.Input.Keyboard.Key;

  // Co-op Shop / Ready / Voting state
  private myReady = false;
  private myVote: Stage2BranchId | undefined = undefined;
  private coopUnsubs: Array<() => void> = [];
  private hostMemberStates = new Map<number, { ready: boolean; vote?: Stage2BranchId; carryover: CarryoverState }>();
  private syncedMembers: TransitionMemberStatus[] = [];
  private syncedDecision?: BranchVoteResult;
  private coopReadyBannerText?: Phaser.GameObjects.Text;
  private shopReadyBtn?: Phaser.GameObjects.Rectangle;
  private shopReadyLabel?: Phaser.GameObjects.Text;
  private branchReadyBtn?: Phaser.GameObjects.Rectangle;
  private branchReadyLabel?: Phaser.GameObjects.Text;
  private routeAVoteBadge?: Phaser.GameObjects.Text;
  private routeBVoteBadge?: Phaser.GameObjects.Text;
  private voteDecisionBanner?: Phaser.GameObjects.Text;

  // Shared top status HUD
  private goldStatusText!: Phaser.GameObjects.Text;
  private hpStatusText!: Phaser.GameObjects.Text;
  private invStatusText!: Phaser.GameObjects.Text;
  private gearStatusText!: Phaser.GameObjects.Text;
  private shopGreeting!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;
  private toastTimerMs = 0;

  // Shop view containers/elements
  private shopContainer!: Phaser.GameObjects.Container;
  private combatTabBtn!: Phaser.GameObjects.Rectangle;
  private combatTabLabel!: Phaser.GameObjects.Text;
  private supplyTabBtn!: Phaser.GameObjects.Rectangle;
  private supplyTabLabel!: Phaser.GameObjects.Text;
  private cardNodes: Array<{
    container: Phaser.GameObjects.Container;
    card: Phaser.GameObjects.Rectangle;
    iconBg: Phaser.GameObjects.Arc;
    icon: Phaser.GameObjects.Image;
    titleTxt: Phaser.GameObjects.Text;
    descTxt: Phaser.GameObjects.Text;
    countTxt: Phaser.GameObjects.Text;
    priceTxt: Phaser.GameObjects.Text;
    cursor: Phaser.GameObjects.Text;
  }> = [];
  private proceedBtn!: Phaser.GameObjects.Rectangle;
  private proceedLabel!: Phaser.GameObjects.Text;

  // Branch / Next-stage view containers/elements
  private branchContainer!: Phaser.GameObjects.Container;
  private routeACard?: Phaser.GameObjects.Rectangle;
  private routeBCard?: Phaser.GameObjects.Rectangle;
  private stage3Card?: Phaser.GameObjects.Rectangle;
  private backShopBtn!: Phaser.GameObjects.Rectangle;
  private backShopLabel!: Phaser.GameObjects.Text;

  constructor() {
    super('StageTransitionScene');
  }

  public init(data?: {
    carryover?: CarryoverState;
    nextDestination?: 'stage2_branch' | 'stage3' | 'stage4' | 'stage5';
    fromStageId?: StageId;
    preview?: MerchantStage;
  }): void {
    this.browsing = !coopManager.isCoop() && !data?.fromStageId && !data?.nextDestination;
    this.fromStageId = merchantStage(this.browsing ? data?.preview : data?.fromStageId);
    this.nextDestination = data?.nextDestination ?? MERCHANTS[this.fromStageId].destination;
    const myCoopCarry = coopManager.isCoop() ? coopManager.partyCarryovers[coopManager.mySlot] : undefined;
    const incoming = myCoopCarry ?? data?.carryover;
    const fallbackClassId = coopManager.isCoop() ? (coopManager.getMyMember()?.classId ?? 'paladin') : 'paladin';
    this.carryover = prepareShopState(incoming, fallbackClassId);
  }

  private getCurrentOffers(): ShopOffer[] {
    return this.catalog[this.activeTab];
  }

  public create(): void {
    const { width, height } = this.scale;
    this.inputMgr = new InputManager(this);
    this.catalog = shopCatalog(this.fromStageId, this.carryover.classId);
    this.stage3Card = this.routeACard = this.routeBCard = undefined;
    this.routeAVoteBadge = this.routeBVoteBadge = this.voteDecisionBanner = undefined;
    this.mode = 'shop';
    this.activeTab = 'combat';
    this.shopFocusIdx = 0;
    this.branchFocusIdx = 0;
    this.inputLockMs = 300;
    this.navCooldownMs = 0;
    this.transitioning = false;
    this.toastTimerMs = 0;
    this.myReady = false;
    this.myVote = this.nextDestination === 'stage2_branch' ? 'stage2a' : undefined;
    this.hostMemberStates.clear();
    this.syncedMembers = [];
    this.syncedDecision = undefined;

    if (this.input.keyboard) {
      this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    }

    if (this.game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      this.cameras.main.setPostPipeline(ARCADE_PIPELINE_KEY);
      const fx = getArcadePostFX(this.cameras.main);
      if (fx) {
        fx.crtEnabled = Boolean(this.registry.get('crtEnabled'));
        fx.crimsonIntensity = 0.14;
        fx.setThemeColors([1.0, 0.62, 0.26], [0.32, 0.08, 0.14]);
        fx.setTorches([
          { nx: 0.12, ny: 0.68, intensity: 1.0 },
          { nx: 0.88, ny: 0.68, intensity: 1.0 },
        ]);
      }
    }

    soundEngine.playBgm('shop');

    // Warm dark cathedral-waystation backdrop (external painting if loaded, else procedural)
    const backdropSlot = hasExternalBackground(this, this.fromStageId)
      ? this.fromStageId
      : hasExternalBackground(this, 'stage1')
        ? 'stage1'
        : null;
    if (backdropSlot) {
      this.add.image(width / 2, height / 2, getExternalBackgroundKey(backdropSlot)).setDisplaySize(width, height);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b0510, 0.72);
    } else {
      this.add.image(width / 2, 170, 'bg_sky').setDisplaySize(width, 340);
      this.add.tileSprite(width / 2, 170, width, 340, 'bg_far_arches').setAlpha(0.55);
      this.add.tileSprite(width / 2, 430, width, 220, 'bg_floor').setAlpha(0.65);
      this.add.rectangle(width / 2, height / 2, width, height, 0x0b0510, 0.72);
    }
    this.add.sprite(108, 175, 'fx_torch').play('torch_burn').setScale(1.0);
    this.add
      .sprite(width - 108, 175, 'fx_torch')
      .play('torch_burn')
      .setScale(1.0);

    // Top persistent Hero Status Bar
    const cls = CLASS_MAP[this.carryover.classId];
    this.add.rectangle(width / 2, 40, 926, 60, 0x150a1a, 0.94).setStrokeStyle(1.5, 0xc9933b);

    createGothicPortraitFrame(this, {
      x: 76,
      y: 42,
      size: 46,
      classId: cls.id,
      accentColor: cls.accentColor,
      outerColor: 0xdcb358,
      innerColor: cls.accentColor,
      glowAlpha: 0.24,
      cornerSize: 4,
    });

    this.add.text(114, 18, `${cls.nameKo} · ${cls.heroNameKo}`, {
      fontSize: '13.5px',
      fontStyle: 'bold',
      color: cls.accentHex,
    });
    this.hpStatusText = this.add.text(114, 38, '', {
      fontSize: '11.5px',
      fontStyle: 'bold',
      color: '#ff9ca8',
    });

    this.invStatusText = this.add
      .text(width / 2 + 12, 27, '', {
        fontSize: '11px',
        color: '#d9e6f5',
      })
      .setOrigin(0.5);

    this.gearStatusText = this.add
      .text(width / 2 + 12, 48, '', {
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffe082',
      })
      .setOrigin(0.5);

    this.goldStatusText = this.add
      .text(width - 45, 42, '', {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffe066',
      })
      .setOrigin(1, 0.5);

    // Floating feedback toast
    this.toastText = this.add
      .text(208, 474, '', {
        fontSize: '13px',
        fontStyle: 'bold',
        fontFamily: UI_FONT,
        resolution: 2,
        backgroundColor: '#1a1021',
        padding: { x: 10, y: 4 },
        color: '#8affb0',
        stroke: '#12060c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setVisible(false);

    if (coopManager.isCoop()) {
      this.coopReadyBannerText = this.add
        .text(width / 2, 81, 'CO-OP PARTY READY 0/2', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: 'rgba(15, 24, 38, 0.92)',
          padding: { x: 10, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(45);
    }

    this.buildShopView(width, height);
    this.buildBranchView(width, height);

    this.setupCoopTransitionSync();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const u of this.coopUnsubs) u();
      this.coopUnsubs = [];
    });

    this.setMode('shop');
    this.refreshStatusTexts();
    this.refreshShopVisuals();
    this.refreshBranchVisuals();
    this.refreshCoopBanner();
  }

  private buildShopView(width: number, height: number): void {
    this.shopContainer = this.add.container(0, 0);
    const shop = MERCHANTS[this.fromStageId];
    const coop = coopManager.isCoop();
    const text = (x: number, y: number, value: string, size: number, color: string, align = 0.5) =>
      this.add
        .text(x, y, value, { fontFamily: UI_FONT, resolution: 2, fontSize: size + 'px', color, fontStyle: 'bold' })
        .setOrigin(align, 0.5);
    const key = 'merchant_' + this.fromStageId;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, merchantArt(this.fromStageId));
    const booth = this.add.image(208, 294, key).setDisplaySize(400, 432);
    const title = text(208, 101, shop.sign, 19, '#ffdfa1');
    const name = text(208, 446, shop.name, 18, '#ffd57b');
    this.shopGreeting = text(208, 474, shop.greeting, 13, '#edd5cc');
    this.shopContainer.add([booth, title, name, this.shopGreeting]);
    // Pulsing lamplight and reflected glints on the goods.
    for (const [i, [x, y]] of [
      [60, 167],
      [356, 167],
      [246, 358],
      [107, 369],
    ].entries()) {
      const sparkle = text(x, y, '✦', i < 2 ? 23 : 15, '#fffad8').setBlendMode(Phaser.BlendModes.ADD);
      this.shopContainer.add(sparkle);
      this.tweens.add({
        targets: sparkle,
        scale: { from: 0.35, to: 1.1 },
        alpha: { from: 0.2, to: 0.95 },
        duration: 780 + i * 146,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    if (this.browsing) {
      for (const dir of [-1, 1]) {
        const x = 208 + dir * 150;
        const button = this.add
          .rectangle(x, 447, 41, 26, 0x4f2832, 1)
          .setStrokeStyle(1, 0xbc803d)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.browseMerchant(dir));
        this.shopContainer.add([button, text(x, 447, dir < 0 ? '◀ 3' : '4 ▶', 13, '#ffe895')]);
      }
      this.shopContainer.add(
        text(
          208,
          519,
          '3 / 4   다른 상점 둘러보기     ·     ' + (MERCHANT_STAGES.indexOf(this.fromStageId) + 1) + ' / 5',
          12,
          '#ffe0a6'
        )
      );
    }
    const cx = 681;
    const board = this.add.rectangle(cx, 290, 520, 410, 0x140d1a, 0.98).setStrokeStyle(3, 0x855134);
    const inner = this.add.rectangle(cx, 290, 513, 403, 0x241422, 1).setStrokeStyle(1, 0xe4ad57);
    this.shopContainer.add([board, inner]);
    const tab = (x: number, id: ShopTab) =>
      this.add
        .rectangle(x, 110, 247, 31, 0x211121)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.switchTab(id));
    this.combatTabBtn = tab(555, 'combat');
    this.supplyTabBtn = tab(807, 'supply');
    this.combatTabLabel = text(555, 110, '1 · Q    특산품 · 비급 · 무기', 14, '#ffe999');
    this.supplyTabLabel = text(807, 110, '2 · E    보급품과 체력 강화', 14, '#ffe999');
    this.shopContainer.add([this.combatTabBtn, this.combatTabLabel, this.supplyTabBtn, this.supplyTabLabel]);

    this.cardNodes = [];
    const focus = (idx: number) => {
      if (this.shopFocusIdx === idx || this.mode !== 'shop') return;
      this.shopFocusIdx = idx;
      soundEngine.playMenuTick();
      this.refreshShopVisuals();
    };
    for (let idx = 0; idx < 6; idx++) {
      const cy = 154 + idx * 51;
      const container = this.add.container(0, 0);
      const card = this.add
        .rectangle(cx, cy, 498, 48, 0x180d21)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => focus(idx))
        .on('pointerdown', () => {
          focus(idx);
          this.buyOffer(idx);
        });
      const iconBg = this.add.circle(463, cy, 19, 0x150c19, 0.96);
      const icon = this.add.image(463, cy, 'icon_potion');
      const titleTxt = text(494, cy - 9, '', 15, '#ffefce', 0);
      const descTxt = text(494, cy + 10, '', 12, '#dac7d2', 0);
      const countTxt = text(810, cy - 9, '', 12, '#f8ce82', 1);
      const priceTxt = text(914, cy, '', 16, '#ffe066', 1);
      const cursor = text(439, cy, '▶', 11, '#ffe66b');
      container.add([card, iconBg, icon, titleTxt, descTxt, countTxt, priceTxt, cursor]);
      this.shopContainer.add(container);
      this.cardNodes.push({ container, card, iconBg, icon, titleTxt, descTxt, countTxt, priceTxt, cursor });
    }

    const proceedX = coop ? cx - 110 : cx;
    this.proceedBtn = this.add
      .rectangle(proceedX, 463, coop ? 278 : 498, 43, 0x3b1526)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => focus(this.getCurrentOffers().length))
      .on('pointerdown', () => this.setMode('branch'));
    const destination = {
      stage2_branch: coop ? '2장 경로 투표' : '2장 갈림길 선택',
      stage3: '3장 피의 용광로',
      stage4: '4장 폭풍의 첨탑 다리',
      stage5: '최종장 심연의 알현실',
    }[this.nextDestination];
    this.proceedLabel = text(proceedX, 463, '다음 여정    ·    ' + destination + '    ▶', 15, '#ffe699');
    this.shopContainer.add([this.proceedBtn, this.proceedLabel]);
    if (coop) {
      this.shopReadyBtn = this.add
        .rectangle(823, 463, 213, 43, 0x163226)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.toggleCoopReady());
      this.shopReadyLabel = text(823, 463, '', 13, '#9cffbe');
      this.shopContainer.add([this.shopReadyBtn, this.shopReadyLabel]);
    }
    this.shopContainer.add(
      text(
        this.browsing ? cx : width / 2,
        height - 21,
        '↑↓ 선택    ← → 분류    Enter / J / 클릭 구매·장착    Tab / Esc 다음 여정',
        13,
        '#e5d4d1'
      )
    );
  }

  private browseMerchant(direction: number): void {
    if (!this.browsing || this.transitioning || this.mode !== 'shop' || coopManager.isCoop()) return;
    this.transitioning = true;
    soundEngine.playMenuTick();
    this.scene.restart(nextStall(this.fromStageId, direction, this.carryover));
  }

  private switchTab(next: ShopTab): void {
    if (this.activeTab === next) return;
    this.activeTab = next;
    this.shopFocusIdx = 0;
    soundEngine.playMenuTick();
    this.refreshShopVisuals();
  }

  private buildBranchView(width: number, height: number): void {
    this.branchContainer = this.add.container(0, 0);
    this.routeACard = undefined;
    this.routeBCard = undefined;
    this.stage3Card = undefined;

    if (this.nextDestination === 'stage3' || this.nextDestination === 'stage4' || this.nextDestination === 'stage5') {
      const targetStage = this.nextDestination;
      const isStage5 = targetStage === 'stage5';
      const isStage4 = targetStage === 'stage4';
      const fromLabel = isStage5
        ? 'STAGE 4 폭풍의 첨탑 다리 (CLEAR)'
        : isStage4
          ? 'STAGE 3 피의 용광로 (CLEAR)'
          : this.fromStageId === 'stage2b'
            ? 'STAGE 2B 핏빛 수도원 (CLEAR)'
            : 'STAGE 2A 지하 납골당 (CLEAR)';
      const title = this.add
        .text(
          width / 2,
          106,
          isStage5
            ? 'FINAL STAGE — STAGE 5 「심연의 알현실」 최종 결전'
            : isStage4
              ? 'NEXT STAGE — STAGE 4 「폭풍의 첨탑 다리」 출정'
              : 'NEXT STAGE — STAGE 3 「피의 용광로」 출정',
          {
            fontSize: '21px',
            fontStyle: 'bold',
            color: isStage5 ? '#ff8fb0' : isStage4 ? '#9cf4ff' : '#ffba75',
            stroke: '#290908',
            strokeThickness: 5,
          }
        )
        .setOrigin(0.5);

      const mapGfx = this.add.graphics();
      mapGfx.lineStyle(2, isStage5 ? 0xff4275 : isStage4 ? 0x62d8ff : 0xff8c2e, 0.85);
      mapGfx.lineBetween(width / 2, 134, width / 2, 162);

      const mapTag = this.add
        .text(width / 2, 133, fromLabel, {
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: '#ffd98a',
          backgroundColor: '#1f0d14',
          padding: { x: 10, y: 2 },
        })
        .setOrigin(0.5);

      const cardW = 680;
      const cardH = 266;
      const cardY = 298;

      this.stage3Card = this.add
        .rectangle(width / 2, cardY, cardW, cardH, isStage5 ? 0x1e091f : isStage4 ? 0x0d1b2e : 0x240d0c, 0.96)
        .setStrokeStyle(3.5, isStage5 ? 0xff4275 : isStage4 ? 0x62d8ff : 0xff8c2e)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          if (this.branchFocusIdx !== 0) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
          }
        })
        .on('pointerdown', () => {
          if (coopManager.isCoop()) {
            this.toggleCoopReady();
          } else {
            this.launchStage(targetStage);
          }
        });

      const previewKey = hasExternalBackground(this, targetStage)
        ? getExternalBackgroundKey(targetStage)
        : isStage5
          ? 'bg_4_mid'
          : isStage4
            ? 'bg_spire_mid'
            : 'bg_3_mid';
      const preview = this.add
        .image(width / 2, cardY - 62, previewKey)
        .setDisplaySize(640, 102)
        .setAlpha(0.84);
      const bossBaseKey = isStage5 ? 'boss_preview_ashvael_dragon' : isStage4 ? 'enemy_vesper' : 'enemy_ignis';
      const isCustomPreview = isStage5 && this.textures.exists('boss_preview_ashvael_dragon');
      const resolvedBoss = isCustomPreview ? null : resolveFighterSprite(this, bossBaseKey);
      const bossSp = isCustomPreview
        ? this.add
            .image(width / 2 + 218, cardY - 60, 'boss_preview_ashvael_dragon')
            .setOrigin(0.5, 0.5)
            .setScale(0.74)
        : this.add
            .sprite(width / 2 + 218, cardY - 12, resolvedBoss!.textureKey, 0)
            .setOrigin(resolvedBoss!.originX, resolvedBoss!.originY)
            .setScale(
              resolvedBoss!.isExternal
                ? (116 / Math.max(1, resolvedBoss!.displayHeight)) * resolvedBoss!.scale
                : 0.76 * resolvedBoss!.scale
            )
            .setFlipX(resolvedBoss!.defaultFacing === 1);
      if (!isCustomPreview && resolvedBoss && !resolvedBoss.isSingleFrame && this.anims.exists(`${resolvedBoss.textureKey}_idle`)) {
        (bossSp as Phaser.GameObjects.Sprite).play(`${resolvedBoss.textureKey}_idle`);
      }
      const badge = this.add.text(
        width / 2 - 318,
        cardY - 118,
        isStage5
          ? '🌑 FINAL CLIMAX  ·  난이도 ★★★★★'
          : isStage4
            ? '⚡ NEW SKY BRIDGE  ·  난이도 ★★★★☆'
            : '🔥 CONVERGING PATH  ·  난이도 ★★★★',
        {
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: isStage5 ? '#ff8fb0' : isStage4 ? '#9cf4ff' : '#ffbe66',
        }
      );
      const sTitle = this.add.text(
        width / 2 - 318,
        cardY - 8,
        isStage5
          ? 'STAGE 5 · 심연의 알현실 (THRONE OF THE ECLIPSE)'
          : isStage4
            ? 'STAGE 4 · 폭풍의 첨탑 다리 (TEMPEST SPIRE BRIDGE)'
            : 'STAGE 3 · 피의 용광로 (BLOOD FOUNDRY)',
        {
          fontSize: '20px',
          fontStyle: 'bold',
          color: isStage5 ? '#ffe0ec' : isStage4 ? '#e0f7ff' : '#ffe5c4',
        }
      );
      const sBoss = this.add.text(
        width / 2 - 318,
        cardY + 18,
        isStage5
          ? 'FINAL BOSS: 일식의 군주 아슈바엘 — 2~3P 심연 마룡 각성!'
          : isStage4
            ? 'BOSS: 폭풍의 해골룡 베스페르 (VESPER, THE STORM WYRM)'
            : 'BOSS: 철혈의 용광로 거수 이그니스 (양손 & 노심 다중부위 보스!)',
        {
          fontSize: '11px',
          fontStyle: 'bold',
          color: isStage5 ? '#ff5e8a' : isStage4 ? '#7ef2ff' : '#ff9642',
        }
      );
      const sDesc = this.add.text(
        width / 2 - 318,
        cardY + 38,
        (isStage5
          ? [
              '• 기믹: 주기적 붉은 일식 심판 파동 → 빛나는 태양 문양 안전지대 대피 & 태양의 종 정화!',
              '• 구성: 압축된 최정예 2웨이브 돌파 후 바로 최종 보스전 돌입 + 왕좌 비밀 보물고',
              '• 3페이즈 최종 보스: 1P 대검 군주 → 2~3P 초대형 일식 마룡 각성 · 심연 브레스 · 연쇄 돌진',
              '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
            ]
          : isStage4
            ? [
                '• 기믹: 다리를 강타하는 폭풍 강풍(가드 저항) · 하늘 낙뢰 · 타격 방전 피뢰침!',
                '• 구성: 공중 매복대 & 강풍 낙뢰 돌파전 + 폭풍 첨탑의 비밀 병기고 (은빛 뇌전 무기)',
                '• 비인간형 보스: 거대 해골 폭풍룡 베스페르 — 공중 활공 급강하 · 연쇄 번개 브레스 · 꼬리 강타',
                '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
              ]
            : [
                '• 기믹: 이동하는 용암 컨베이어 벨트 돌파전 + 냉각 증기 밸브(용암 억제 & 적 경직)!',
                '• 함정 연동: 용암 간헐천 & 낙하 슬래그는 적을 밀어 넣어 대미지 가능!',
                '• 비인간형 거대 보스: 마법 면역 & 폐쇄 노심 피해 0! 양손을 부숴 노심을 열어야 물리 극딜!',
                '• 장비 계승: 현재 HP · 골드 · 보유 무기 · 필살기 비급 · 링 메뉴 아이템 전부 계승!',
              ]
        ).join('\n'),
        {
          fontSize: '10.8px',
          color: '#f2dfd4',
          lineSpacing: 5,
        }
      );

      const backX = coopManager.isCoop() ? width / 2 - 160 : width / 2;
      this.backShopBtn = this.add
        .rectangle(backX, height - 64, 260, 40, 0x1b1124, 0.95)
        .setStrokeStyle(2, 0x7c5b75)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          if (this.branchFocusIdx !== 2) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
          }
        })
        .on('pointerdown', () => this.setMode('shop'));

      this.backShopLabel = this.add
        .text(backX, height - 64, '← 행상인 상점으로 돌아가기 [Esc]', {
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: '#dfd0e6',
        })
        .setOrigin(0.5);

      if (coopManager.isCoop()) {
        this.branchReadyBtn = this.add
          .rectangle(width / 2 + 160, height - 64, 280, 40, 0x163226, 0.96)
          .setStrokeStyle(2.5, 0x6effa8)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.toggleCoopReady());
        this.branchReadyLabel = this.add
          .text(width / 2 + 160, height - 64, '[R] READY 토글 (0/2)', {
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#9cffbe',
          })
          .setOrigin(0.5);
        this.branchContainer.add([this.branchReadyBtn, this.branchReadyLabel]);
      }

      const hint = this.add
        .text(
          width / 2,
          height - 22,
          isStage5
            ? 'Enter / J / Z / Space / 클릭: STAGE 5 최종 결전 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기'
            : isStage4
              ? 'Enter / J / Z / Space / 클릭: STAGE 4 첨탑 다리 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기'
              : 'Enter / J / Z / Space / 클릭: STAGE 3 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기',
          {
            fontSize: '10.5px',
            color: '#cbb8c4',
          }
        )
        .setOrigin(0.5);

      this.branchContainer.add([
        title,
        mapGfx,
        mapTag,
        this.stage3Card,
        preview,
        bossSp,
        badge,
        sTitle,
        sBoss,
        sDesc,
        this.backShopBtn,
        this.backShopLabel,
        hint,
      ]);
      return;
    }

    const title = this.add
      .text(width / 2, 108, 'STAGE 2 분기 선택 — CHOOSE YOUR PATH', {
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffe49e',
        stroke: '#290912',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    const mapGfx = this.add.graphics();
    mapGfx.lineStyle(2, 0xd4a454, 0.85);
    mapGfx.lineBetween(width / 2, 134, width / 2, 148);
    mapGfx.lineBetween(width / 2 - 200, 148, width / 2 + 200, 148);
    mapGfx.lineBetween(width / 2 - 200, 148, width / 2 - 200, 162);
    mapGfx.lineBetween(width / 2 + 200, 148, width / 2 + 200, 162);

    const mapTag = this.add
      .text(width / 2, 133, 'STAGE 1 대성당 (CLEAR)', {
        fontSize: '10.5px',
        fontStyle: 'bold',
        color: '#ffd98a',
        backgroundColor: '#1b0d1f',
        padding: { x: 8, y: 2 },
      })
      .setOrigin(0.5);

    this.branchContainer.add([title, mapGfx, mapTag]);

    const cardW = 396;
    const cardH = 266;
    const leftX = width / 2 - 210;
    const rightX = width / 2 + 210;
    const cardY = 298;

    this.routeACard = this.add
      .rectangle(leftX, cardY, cardW, cardH, 0x0f1a29, 0.95)
      .setStrokeStyle(3, 0x4cf0ff)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 0) {
          this.branchFocusIdx = 0;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => {
        if (coopManager.isCoop()) {
          this.castBranchVote('stage2a');
        } else {
          this.launchStage('stage2a');
        }
      });

    const aPreviewKey = hasExternalBackground(this, 'stage2a')
      ? getExternalBackgroundKey('stage2a')
      : 'bg_2a_mid';
    const aPreview = this.add.image(leftX, cardY - 62, aPreviewKey).setDisplaySize(366, 98).setAlpha(0.82);
    const resolvedOssian = resolveFighterSprite(this, 'enemy_ossian');
    const aBossScale = resolvedOssian.isExternal
      ? (108 / Math.max(1, resolvedOssian.displayHeight)) * resolvedOssian.scale
      : 0.68 * resolvedOssian.scale;
    const aBoss = this.add
      .sprite(leftX + 106, cardY - 14, resolvedOssian.textureKey, 0)
      .setOrigin(resolvedOssian.originX, resolvedOssian.originY)
      .setScale(aBossScale)
      .setFlipX(resolvedOssian.defaultFacing === 1);
    if (!resolvedOssian.isSingleFrame && this.anims.exists(`${resolvedOssian.textureKey}_idle`)) {
      aBoss.play(`${resolvedOssian.textureKey}_idle`);
    }
    const aBadge = this.add.text(leftX - 178, cardY - 118, '◀ LEFT ROUTE  ·  난이도 ★★☆', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#7ef2ff',
    });
    const aTitle = this.add.text(leftX - 178, cardY - 10, 'STAGE 2A · 지하 납골당', {
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#d4fcff',
    });
    const aEn = this.add.text(leftX - 178, cardY + 14, 'THE CATACOMBS  |  BOSS: 심연의 백골 비홀더 오시안', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#72d4e8',
    });
    const aDesc = this.add.text(
      leftX - 178,
      cardY + 34,
      [
        '• 기믹: 납골당 암흑 시야(성화 화로 3개 점화로 해제!) + 해골 낙석 돌파전',
        '• 함정 연동: 바닥 가시 & 저주진에 적을 밀어 넣어 함정 대미지 가능!',
        '• 비인간형 보스: 부유 비홀더 — 마법 면역(반마법) · 석화 시선!',
        '• 특징: 비홀더는 마법·성수·스크롤 면역 — 물리 콤보 & 투척 단검으로 공략!',
      ].join('\n'),
      {
        fontSize: '10.5px',
        color: '#cde3ed',
        lineSpacing: 5,
      }
    );

    this.routeBCard = this.add
      .rectangle(rightX, cardY, cardW, cardH, 0x240b16, 0.95)
      .setStrokeStyle(3, 0xff4d6d)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 1) {
          this.branchFocusIdx = 1;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => {
        if (coopManager.isCoop()) {
          this.castBranchVote('stage2b');
        } else {
          this.launchStage('stage2b');
        }
      });

    const bPreviewKey = hasExternalBackground(this, 'stage2b')
      ? getExternalBackgroundKey('stage2b')
      : 'bg_2b_mid';
    const bPreview = this.add.image(rightX, cardY - 62, bPreviewKey).setDisplaySize(366, 98).setAlpha(0.84);
    const useArachnePreview = this.textures.exists('boss_preview_carmilla_arachne');
    const resolvedCarmilla = useArachnePreview ? null : resolveFighterSprite(this, 'enemy_carmilla');
    const bBoss = useArachnePreview
      ? this.add
          .image(rightX + 106, cardY - 62, 'boss_preview_carmilla_arachne')
          .setOrigin(0.5, 0.5)
          .setScale(0.68)
      : this.add
          .sprite(rightX + 106, cardY - 14, resolvedCarmilla!.textureKey, 0)
          .setOrigin(resolvedCarmilla!.originX, resolvedCarmilla!.originY)
          .setScale(
            resolvedCarmilla!.isExternal
              ? (108 / Math.max(1, resolvedCarmilla!.displayHeight)) * resolvedCarmilla!.scale
              : 0.68 * resolvedCarmilla!.scale
          )
          .setFlipX(resolvedCarmilla!.defaultFacing === 1);
    if (!useArachnePreview && resolvedCarmilla && !resolvedCarmilla.isSingleFrame && this.anims.exists(`${resolvedCarmilla.textureKey}_idle`)) {
      (bBoss as Phaser.GameObjects.Sprite).play(`${resolvedCarmilla.textureKey}_idle`);
    }
    const bBadge = this.add.text(rightX - 178, cardY - 118, 'RIGHT ROUTE ▶  ·  난이도 ★★★', {
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ff96aa',
    });
    const bTitle = this.add.text(rightX - 178, cardY - 10, 'STAGE 2B · 핏빛 수도원', {
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#ffe0e6',
    });
    const bEn = this.add.text(rightX - 178, cardY + 14, 'CRIMSON CLOISTER  |  BOSS: 혈거미 여왕 카밀라', {
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: '#ffd066',
    });
    const bDesc = this.add.text(
      rightX - 178,
      cardY + 34,
      [
        '• 기믹: 적월의 피 제단 파괴전 + 사슬 절단 샹들리에 낙하 강타!',
        '• 적군: 핏빛 기사(방패 가드), 지옥 사냥개, 흡혈박쥐, 광신도',
        '• 보스 변신: 1P 적월 대주교 → 2P 거대 혈거미 여왕 「블러드 아라크네」!',
        '• 특징: 고난이도 돌파 보상 — 풍성한 마법 스크롤 & 고득점!',
      ].join('\n'),
      {
        fontSize: '10.5px',
        color: '#edd4dc',
        lineSpacing: 5,
      }
    );

    const isCoop = coopManager.isCoop();
    const backX = isCoop ? width / 2 - 165 : width / 2;
    this.backShopBtn = this.add
      .rectangle(backX, height - 64, 265, 40, 0x1b1124, 0.95)
      .setStrokeStyle(2, 0x7c5b75)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        if (this.branchFocusIdx !== 2) {
          this.branchFocusIdx = 2;
          soundEngine.playMenuTick();
          this.refreshBranchVisuals();
        }
      })
      .on('pointerdown', () => this.setMode('shop'));

    this.backShopLabel = this.add
      .text(backX, height - 64, '← 행상인 상점으로 돌아가기 [Esc]', {
        fontSize: '12.5px',
        fontStyle: 'bold',
        color: '#dfd0e6',
      })
      .setOrigin(0.5);

    if (isCoop) {
      this.routeAVoteBadge = this.add
        .text(leftX + 178, cardY - 118, '투표: 0표', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cf2ff',
          backgroundColor: 'rgba(10, 24, 38, 0.9)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0);

      this.routeBVoteBadge = this.add
        .text(rightX + 178, cardY - 118, '투표: 0표', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ff96aa',
          backgroundColor: 'rgba(38, 10, 22, 0.9)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(1, 0);

      this.voteDecisionBanner = this.add
        .text(width / 2, 154, '다수결 투표 (동률 시 호스트 선택 우선) · 전원 READY 시 출정!', {
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe680',
          backgroundColor: 'rgba(28, 12, 34, 0.92)',
          padding: { x: 10, y: 2 },
        })
        .setOrigin(0.5);

      this.branchReadyBtn = this.add
        .rectangle(width / 2 + 165, height - 64, 280, 40, 0x163226, 0.96)
        .setStrokeStyle(2.5, 0x6effa8)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.toggleCoopReady());
      this.branchReadyLabel = this.add
        .text(width / 2 + 165, height - 64, '[R] READY 토글 (0/2)', {
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#9cffbe',
        })
        .setOrigin(0.5);

      this.branchContainer.add([
        this.routeAVoteBadge,
        this.routeBVoteBadge,
        this.voteDecisionBanner,
        this.branchReadyBtn,
        this.branchReadyLabel,
      ]);
    }

    const hint = this.add
      .text(width / 2, height - 22, '←/→ 루트 선택  |  Enter / J / Z / Space / 클릭: 출정  |  ↓ / Esc: 행상인 상점으로 돌아가기', {
        fontSize: '10.5px',
        color: '#cbb8c4',
      })
      .setOrigin(0.5);

    this.branchContainer.add([
      this.routeACard,
      aPreview,
      aBoss,
      aBadge,
      aTitle,
      aEn,
      aDesc,
      this.routeBCard,
      bPreview,
      bBoss,
      bBadge,
      bTitle,
      bEn,
      bDesc,
      this.backShopBtn,
      this.backShopLabel,
      hint,
    ]);
  }

  private setMode(next: 'shop' | 'branch'): void {
    this.mode = next;
    this.toastText.setVisible(false);
    this.shopGreeting.setVisible(true);
    this.shopContainer.setVisible(next === 'shop');
    this.branchContainer.setVisible(next === 'branch');
    soundEngine.playMenuOpen();
    this.refreshShopVisuals();
    this.refreshBranchVisuals();
  }

  private getSlotCount(id: RingItemId): number {
    return this.carryover.ringSlots.find((s) => s.id === id)?.count ?? 0;
  }

  private showToast(msg: string, color: string): void {
    this.shopGreeting.setVisible(false);
    if (this.mode === 'shop') this.toastText.setPosition(208, 474);
    else this.toastText.setPosition(this.scale.width / 2, coopManager.isCoop() ? 98 : 84);
    this.toastText.setText(msg).setColor(color).setVisible(true).setAlpha(1);
    this.toastText.setScale(Math.min(1, 352 / this.toastText.width));
    this.toastTimerMs = 1700;
  }

  private buyOffer(idx: number): void {
    const offer = this.getCurrentOffers()[idx];
    if (!offer || this.mode !== 'shop' || this.transitioning) return;
    const result = purchaseOffer(this.carryover, offer);
    if (!result.ok) {
      soundEngine.playGuard(false);
      this.showToast(result.message, '#ffca72');
      return;
    }
    const spent = result.state.gold < this.carryover.gold;
    this.carryover = result.state;
    if (spent) soundEngine.playCoinBuy();
    if (offer.kind === 'weapon') soundEngine.playWeaponEquip();
    if (offer.kind === 'skill' || offer.kind === 'charm') soundEngine.playMagic();
    if (offer.kind === 'meal' || offer.kind === 'boost') soundEngine.playHeal();
    this.showToast(result.message, '#8affa8');
    this.refreshStatusTexts();
    this.refreshShopVisuals();
    this.syncMyTransitionState();
  }

  private refreshStatusTexts(): void {
    const eqId = this.carryover.equippedWeaponId ?? 'iron_default';
    const wDef = WEAPON_MAP[eqId] ?? WEAPON_MAP.iron_default;
    const wName = getWeaponDisplayName(eqId, this.carryover.classId);
    const stunSk = getClassSkill(this.carryover.classId, 'stun_strike');
    const launchSk = getClassSkill(this.carryover.classId, 'rising_launcher');
    const skills = this.carryover.unlockedSkills ?? [];
    const skillTags = [
      skills.includes('stun_strike') ? stunSk.nameKo : null,
      skills.includes('rising_launcher') ? launchSk.nameKo : null,
    ].filter(Boolean);

    this.hpStatusText.setText(`HP ${this.carryover.hp} / ${this.carryover.maxHp}`);
    this.goldStatusText.setText(`GOLD ${this.carryover.gold.toLocaleString()} G`);
    this.invStatusText.setText(
      `단검 ×${this.getSlotCount('dagger')}  |  성수 ×${this.getSlotCount('holy_water')}  |  물약 ×${this.getSlotCount('potion')}  |  스크롤 ×${this.getSlotCount('magic_scroll')}`
    );
    this.gearStatusText
      .setText(
        `무기: ${wName} (+${wDef.atkBonus})   |   비급: ${skillTags.length > 0 ? skillTags.join(' · ') : '미습득'}`
      )
      .setColor(wDef.rarityHex);
  }

  private refreshShopVisuals(): void {
    const offers = this.getCurrentOffers();
    const combat = this.activeTab === 'combat';
    const tab = (button: Phaser.GameObjects.Rectangle, label: Phaser.GameObjects.Text, active: boolean) => {
      button.setFillStyle(active ? 0x7a3038 : 0x201827).setStrokeStyle(active ? 2 : 1, active ? 0xf7c56c : 0x644758);
      label.setColor(active ? '#fff1bb' : '#cbbac7');
    };
    tab(this.combatTabBtn, this.combatTabLabel, combat);
    tab(this.supplyTabBtn, this.supplyTabLabel, !combat);

    this.cardNodes.forEach((node, i) => {
      const offer = offers[i];
      node.container.setVisible(!!offer);
      if (!offer) return;
      const quote = quoteOffer(this.carryover, offer);
      const focused = this.shopFocusIdx === i;
      const affordable = this.carryover.gold >= quote.price;
      const price = quote.label ?? quote.price.toLocaleString() + ' G';
      const color = quote.blocked ? '#baa6b6' : quote.label ? '#8ef9bc' : affordable ? '#ffda73' : '#ff8585';
      const badge = offer.badge ?? (offer.kind === 'skill' ? '직업 비급' : offer.kind === 'weapon' ? '주무기' : '');
      applyIconToImage(this, node.icon, offer.iconKey, 34, 1);
      if (node.icon.displayWidth > 35 || node.icon.displayHeight > 35) {
        node.icon.setScale(35 / Math.max(node.icon.width, node.icon.height));
      }
      node.iconBg.setStrokeStyle(1.4, focused ? 0xffcf6a : 0x815542);
      node.titleTxt.setText(offer.titleKo).setColor(focused ? '#fff5cd' : '#f1ded3');
      node.descTxt.setText(offerDetails(this.carryover, offer, quote)).setColor(focused ? '#ffdfbc' : '#c5b6c9');
      node.descTxt.setScale(Math.min(1, 335 / Math.max(node.descTxt.width, 1)));
      node.countTxt
        .setText(quote.partial ? '소량 구매' : quote.label ? '' : badge)
        .setColor(offer.badge ? '#ffbe6f' : '#a4cedb');
      node.priceTxt.setText(price).setColor(color);
      node.card
        .setFillStyle(focused ? 0x562737 : i % 2 ? 0x271928 : 0x1e1523)
        .setStrokeStyle(focused ? 2 : 1, focused ? 0xffd762 : 0x543444);
      node.cursor.setVisible(focused);
    });
    const proceedFocused = this.shopFocusIdx === offers.length;
    this.proceedBtn
      .setFillStyle(proceedFocused ? 0x813343 : 0x4a202e)
      .setStrokeStyle(proceedFocused ? 3 : 1.5, proceedFocused ? 0xffe066 : 0xb57543);
    this.proceedLabel.setColor(proceedFocused ? '#fff2a8' : '#ffd594');
  }

  private refreshBranchVisuals(): void {
    const aSel = this.branchFocusIdx === 0;
    const bSel = this.branchFocusIdx === 1;
    const backSel = this.branchFocusIdx === 2;

    if (this.stage3Card) {
      const isStage5 = this.nextDestination === 'stage5';
      const isStage4 = this.nextDestination === 'stage4';
      this.stage3Card
        .setFillStyle(
          aSel
            ? isStage5
              ? 0x351038
              : isStage4
                ? 0x16304f
                : 0x3b1410
            : isStage5
              ? 0x1e091f
              : isStage4
                ? 0x0d1b2e
                : 0x240d0c,
          0.96
        )
        .setStrokeStyle(
          aSel ? 4 : 2,
          aSel
            ? isStage5
              ? 0xff5e8a
              : isStage4
                ? 0x7ef2ff
                : 0xffc852
            : isStage5
              ? 0x8c244f
              : isStage4
                ? 0x386680
                : 0x8c3b20
        );
    }

    if (this.routeACard) {
      this.routeACard
        .setFillStyle(aSel ? 0x142b42 : 0x0f1a29, 0.96)
        .setStrokeStyle(aSel ? 4 : 2, aSel ? 0x6ef2ff : 0x386680);
    }

    if (this.routeBCard) {
      this.routeBCard
        .setFillStyle(bSel ? 0x3b1022 : 0x240b16, 0.96)
        .setStrokeStyle(bSel ? 4 : 2, bSel ? 0xffd066 : 0x8a2c44);
    }

    this.backShopBtn
      .setFillStyle(backSel ? 0x321d42 : 0x1b1124, 0.96)
      .setStrokeStyle(backSel ? 3 : 1.5, backSel ? 0xd4a8ff : 0x6e5078);
    this.backShopLabel.setColor(backSel ? '#ffffff' : '#d6c4dc');
  }

  private launchStage(target: Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'>): void {
    if (this.transitioning) return;
    this.transitioning = true;
    soundEngine.playGoChime();
    const sceneKey =
      target === 'stage2a'
        ? 'Stage2AScene'
        : target === 'stage2b'
          ? 'Stage2BScene'
          : target === 'stage5'
            ? 'Stage5Scene'
            : target === 'stage4'
              ? 'Stage4Scene'
              : 'Stage3Scene';
    this.scene.start(sceneKey, {
      stageId: target,
      classId: this.carryover.classId,
      carryover: this.carryover,
    });
  }

  // ==================== CO-OP SHOP READY & BRANCH VOTING ====================

  private setupCoopTransitionSync(): void {
    this.coopUnsubs = [];
    if (!coopManager.isCoop()) return;

    if (coopManager.isHost()) {
      for (const m of coopManager.getMembers()) {
        const c = coopManager.partyCarryovers[m.slot] ?? this.carryover;
        this.hostMemberStates.set(m.slot, {
          ready: false,
          vote: this.nextDestination === 'stage2_branch' ? 'stage2a' : undefined,
          carryover: { ...c, ringSlots: c.ringSlots.map((s) => ({ ...s })) },
        });
      }
      this.hostMemberStates.set(coopManager.mySlot, {
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });

      this.coopUnsubs.push(
        coopManager.on('from_guest', ({ fromSlot, payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind !== 'transition_state') return;
          this.hostMemberStates.set(fromSlot, {
            ready: payload.ready,
            vote: payload.vote,
            carryover: payload.carryover,
          });
          coopManager.partyCarryovers[fromSlot] = payload.carryover;
          this.hostBroadcastAndCheckLaunch();
        }),
        coopManager.on('member_left', ({ slot }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          this.hostMemberStates.delete(slot);
          this.showToast(`P${slot + 1} 님이 퇴장했습니다. 남은 인원으로 진행합니다.`, '#ffb870');
          this.hostBroadcastAndCheckLaunch();
        })
      );

      this.hostBroadcastAndCheckLaunch();
    } else if (coopManager.isGuest()) {
      this.coopUnsubs.push(
        coopManager.on('from_host', ({ payload }) => {
          if (!this.scene.isActive() || this.transitioning) return;
          if (payload.kind === 'transition_sync') {
            this.syncedMembers = payload.members;
            this.syncedDecision = payload.decision;
            this.refreshCoopBanner();
          } else if (payload.kind === 'transition_launch') {
            coopManager.partyCarryovers = payload.partyCarryovers;
            const myCarry = payload.partyCarryovers[coopManager.mySlot];
            if (myCarry) this.carryover = myCarry;
            const target = payload.stageId as Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'>;
            this.launchStage(target);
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
      this.syncMyTransitionState();
    }
  }

  public castBranchVote(branch: Stage2BranchId): void {
    if (!coopManager.isCoop() || this.nextDestination !== 'stage2_branch') return;
    this.myVote = branch;
    soundEngine.playMenuTick();
    this.showToast(
      branch === 'stage2a' ? '투표 완료: STAGE 2A (지하 납골당)' : '투표 완료: STAGE 2B (핏빛 수도원)',
      branch === 'stage2a' ? '#8cf2ff' : '#ff96aa'
    );
    this.syncMyTransitionState();
  }

  public toggleCoopReady(): void {
    if (!coopManager.isCoop() || this.transitioning) return;
    this.myReady = !this.myReady;
    soundEngine.playMenuOpen();
    this.showToast(
      this.myReady ? '✓ READY 완료! 전원 준비 시 출정합니다.' : 'READY 해제 (장비 정비 중)',
      this.myReady ? '#7effa8' : '#ffd066'
    );
    this.syncMyTransitionState();
  }

  private syncMyTransitionState(): void {
    if (!coopManager.isCoop() || this.transitioning) return;
    coopManager.partyCarryovers[coopManager.mySlot] = this.carryover;
    if (coopManager.isHost()) {
      this.hostMemberStates.set(coopManager.mySlot, {
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });
      this.hostBroadcastAndCheckLaunch();
    } else if (coopManager.isGuest()) {
      coopManager.sendToHost({
        kind: 'transition_state',
        ready: this.myReady,
        vote: this.myVote,
        carryover: this.carryover,
      });
      this.refreshCoopBanner();
    }
  }

  private hostBroadcastAndCheckLaunch(): void {
    if (!coopManager.isHost() || this.transitioning) return;
    const activeMembers = coopManager.getMembers();
    const activeSlots = activeMembers.map((m) => m.slot);

    const votes: Record<number, Stage2BranchId | undefined> = {};
    const statusList: TransitionMemberStatus[] = activeMembers.map((m) => {
      const st = this.hostMemberStates.get(m.slot);
      const carry = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      const vote = this.nextDestination === 'stage2_branch' ? st?.vote ?? 'stage2a' : undefined;
      votes[m.slot] = vote;
      return {
        slot: m.slot,
        name: m.name,
        classId: m.classId,
        ready: st?.ready ?? false,
        vote,
        gold: carry.gold,
        hp: carry.hp,
        maxHp: carry.maxHp,
      };
    });

    const decision =
      this.nextDestination === 'stage2_branch'
        ? decideStage2Branch(votes, activeSlots, coopManager.getHostSlot())
        : undefined;

    this.syncedMembers = statusList;
    this.syncedDecision = decision;

    const syncMsg: TransitionSyncPayload = {
      kind: 'transition_sync',
      nextDestination: this.nextDestination,
      fromStageId: this.fromStageId,
      members: statusList,
      decision,
    };
    coopManager.broadcastFromHost(syncMsg);
    this.refreshCoopBanner();

    const allReady = activeSlots.length > 0 && statusList.every((m) => m.ready);
    if (allReady) {
      const targetStage: Extract<StageId, 'stage2a' | 'stage2b' | 'stage3' | 'stage4' | 'stage5'> =
        this.nextDestination === 'stage2_branch'
          ? decision?.winner ?? 'stage2a'
          : this.nextDestination === 'stage5'
            ? 'stage5'
            : this.nextDestination === 'stage4'
              ? 'stage4'
              : 'stage3';

      const partyCarryovers: Record<number, CarryoverState> = {};
      for (const m of activeMembers) {
        const st = this.hostMemberStates.get(m.slot);
        partyCarryovers[m.slot] = st?.carryover ?? coopManager.partyCarryovers[m.slot] ?? this.carryover;
      }
      coopManager.partyCarryovers = partyCarryovers;

      coopManager.broadcastFromHost({
        kind: 'transition_launch',
        stageId: targetStage,
        partyCarryovers,
      });
      this.launchStage(targetStage);
    }
  }

  private refreshCoopBanner(): void {
    if (!coopManager.isCoop()) return;
    const total = Math.max(1, this.syncedMembers.length || coopManager.getMembers().length);
    const readyCount = this.syncedMembers.filter((m) => m.ready).length;

    if (this.coopReadyBannerText) {
      const pills = this.syncedMembers
        .map((m) => {
          const pTag = m.slot === 0 ? 'P1★' : `P${m.slot + 1}`;
          const voteTag = m.vote ? (m.vote === 'stage2a' ? '·2A' : '·2B') : '';
          return `${pTag}[${m.ready ? 'READY' : '대기'}${voteTag}]`;
        })
        .join('  ');
      this.coopReadyBannerText.setText(`READY ${readyCount}/${total}   |   ${pills || '동기화 중...'}`);
    }

    const btnText = this.myReady
      ? `✓ READY 완료 (${readyCount}/${total}) [R 취소]`
      : `[R] READY (${readyCount}/${total})`;

    if (this.shopReadyBtn && this.shopReadyLabel) {
      this.shopReadyBtn
        .setFillStyle(this.myReady ? 0x1d5235 : 0x162b22, 0.96)
        .setStrokeStyle(this.myReady ? 3 : 2, this.myReady ? 0x7effa8 : 0x52a878);
      this.shopReadyLabel.setText(btnText).setColor(this.myReady ? '#d8ffe6' : '#9cffbe');
    }
    if (this.branchReadyBtn && this.branchReadyLabel) {
      this.branchReadyBtn
        .setFillStyle(this.myReady ? 0x1d5235 : 0x162b22, 0.96)
        .setStrokeStyle(this.myReady ? 3 : 2, this.myReady ? 0x7effa8 : 0x52a878);
      this.branchReadyLabel.setText(btnText).setColor(this.myReady ? '#d8ffe6' : '#9cffbe');
    }

    if (this.nextDestination === 'stage2_branch') {
      const votersA = this.syncedMembers.filter((m) => m.vote === 'stage2a').map((m) => (m.slot === 0 ? 'P1★' : `P${m.slot + 1}`));
      const votersB = this.syncedMembers.filter((m) => m.vote === 'stage2b').map((m) => (m.slot === 0 ? 'P1★' : `P${m.slot + 1}`));
      this.routeAVoteBadge?.setText(`투표: ${votersA.length}표${votersA.length ? ` (${votersA.join(',')})` : ''}`);
      this.routeBVoteBadge?.setText(`투표: ${votersB.length}표${votersB.length ? ` (${votersB.join(',')})` : ''}`);
      if (this.voteDecisionBanner && this.syncedDecision) {
        const d = this.syncedDecision;
        const winLabel = d.winner === 'stage2a' ? 'STAGE 2A · 지하 납골당' : 'STAGE 2B · 핏빛 수도원';
        const reason = d.isTie ? '동률 → 호스트 선택 우선!' : `다수결 (${d.votesA}:${d.votesB})`;
        this.voteDecisionBanner.setText(`현재 결정 예정: ${winLabel}  [${reason}]  ·  READY ${readyCount}/${total}`);
      }
    }
  }

  public getTransitionDebugState(): Record<string, unknown> {
    return {
      sceneKey: this.scene.key,
      mode: this.mode,
      merchantStage: this.fromStageId,
      merchant: MERCHANTS[this.fromStageId].name,
      browsing: this.browsing,
      tab: this.activeTab,
      selected: this.shopFocusIdx,
      charms: this.carryover.charms ?? [],
      offers: this.getCurrentOffers().map((o) => ({ id: o.id, price: quoteOffer(this.carryover, o).price })),
      coopMode: coopManager.mode,
      mySlot: coopManager.mySlot,
      nextDestination: this.nextDestination,
      myReady: this.myReady,
      myVote: this.myVote,
      gold: this.carryover.gold,
      readyCount: this.syncedMembers.filter((m) => m.ready).length,
      totalCount: this.syncedMembers.length,
      members: this.syncedMembers,
      decision: this.syncedDecision,
    };
  }

  private toggleCrt(): void {
    const next = !Boolean(this.registry.get('crtEnabled'));
    this.registry.set('crtEnabled', next);
    const fx = getArcadePostFX(this.cameras.main);
    if (fx) fx.crtEnabled = next;
    soundEngine.playMenuTick();
  }

  public override update(time: number, rawDelta: number): void {
    if (this.transitioning) return;
    const dtMs = Math.min(rawDelta, 50);
    const snap = this.inputMgr.sample(time);

    if (snap.crtTogglePressed) this.toggleCrt();
    if (snap.muteTogglePressed) soundEngine.toggleMute();

    if (this.toastTimerMs > 0) {
      this.toastTimerMs -= dtMs;
      if (this.toastTimerMs <= 0) {
        this.toastText.setVisible(false);
        this.shopGreeting.setVisible(true);
      }
    }

    if (this.inputLockMs > 0) {
      this.inputLockMs = Math.max(0, this.inputLockMs - dtMs);
      return;
    }

    if (this.navCooldownMs > 0) {
      this.navCooldownMs = Math.max(0, this.navCooldownMs - dtMs);
    }

    if (coopManager.isCoop() && this.keyR && Phaser.Input.Keyboard.JustDown(this.keyR)) {
      this.toggleCoopReady();
    }

    if (this.mode === 'shop') {
      if (snap.quickSlotPressed === 1 || snap.ringPrevPressed) {
        this.switchTab('combat');
      } else if (snap.quickSlotPressed === 2 || snap.ringNextPressed) {
        this.switchTab('supply');
      }

      if (this.browsing && (snap.quickSlotPressed === 3 || snap.quickSlotPressed === 4)) {
        this.browseMerchant(snap.quickSlotPressed === 3 ? -1 : 1);
        return;
      }

      const proceedIdx = this.getCurrentOffers().length;
      if (this.navCooldownMs <= 0) {
        if (snap.moveY !== 0) {
          const count = proceedIdx + 1;
          this.shopFocusIdx = (this.shopFocusIdx + Math.sign(snap.moveY) + count) % count;
          soundEngine.playMenuTick();
          this.refreshShopVisuals();
          this.navCooldownMs = 165;
        } else if (snap.moveX !== 0) {
          this.switchTab(snap.moveX < 0 ? 'combat' : 'supply');
          this.navCooldownMs = 165;
        }
      }

      if (snap.confirmPressed) {
        if (this.shopFocusIdx === proceedIdx) {
          this.setMode('branch');
        } else {
          this.buyOffer(this.shopFocusIdx);
        }
      } else if (snap.ringTogglePressed || snap.cancelPressed) {
        this.setMode('branch');
      }
    } else {
      if (this.navCooldownMs <= 0) {
        if (
          this.nextDestination === 'stage3' ||
          this.nextDestination === 'stage4' ||
          this.nextDestination === 'stage5'
        ) {
          if (snap.moveY > 0 && this.branchFocusIdx !== 2) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY < 0 && this.branchFocusIdx === 2) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          }
        } else {
          if (snap.moveX < 0) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveX > 0) {
            this.branchFocusIdx = 1;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY > 0) {
            this.branchFocusIdx = 2;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          } else if (snap.moveY < 0 && this.branchFocusIdx === 2) {
            this.branchFocusIdx = 0;
            soundEngine.playMenuTick();
            this.refreshBranchVisuals();
            this.navCooldownMs = 165;
          }
        }
      }

      if (snap.confirmPressed) {
        if (this.branchFocusIdx === 2) {
          this.setMode('shop');
        } else if (coopManager.isCoop()) {
          if (this.nextDestination === 'stage2_branch') {
            this.castBranchVote(this.branchFocusIdx === 0 ? 'stage2a' : 'stage2b');
          } else {
            this.toggleCoopReady();
          }
        } else if (this.nextDestination === 'stage5') {
          this.launchStage('stage5');
        } else if (this.nextDestination === 'stage4') {
          this.launchStage('stage4');
        } else if (this.nextDestination === 'stage3') {
          this.launchStage('stage3');
        } else if (this.branchFocusIdx === 0) {
          this.launchStage('stage2a');
        } else {
          this.launchStage('stage2b');
        }
      } else if (snap.cancelPressed) {
        this.setMode('shop');
      }
    }
  }
}
